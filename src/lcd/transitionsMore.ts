// Transições extras (a lista e os nomes ficam em transCatalog.ts). Todas recebem a tela que sai (a), a que entra (b) e
// o ponto da transição (p, de 0 a 1), e desenham o resultado no contexto, no tamanho lógico do projeto (W x H).
//
// Regras para quem for criar uma transição nova:
// - Nunca leia pixels do contexto de destino (g): no seletor do editor, ele tem a escala da tela (devicePixelRatio).
//   Para trabalhar pixel a pixel, use os canvas à parte (buf, tmp, mask) e desenhe o resultado em g no fim.
// - Use sempre medidas relativas a W e H, porque a mesma transição roda na prévia pequena (72 x 46) e na bomba.
// - Para sortear posições, use rng com uma semente fixa. Assim, a transição fica igual em todos os quadros.
// - Em p = 0, o resultado precisa ser a tela a; em p = 1, a tela b. Sem isso, a troca dá um salto.
import type { MoreTrans } from './transCatalog';
import {
  TAU, c01, easeIO, easeOut, smooth, buf, g2, rng, noise, pixels, blend, faceX, faceY, starPath, drawTransition,
} from './transitions';

type Img = OffscreenCanvas;
type G = CanvasRenderingContext2D;
type Fx = (g: G, a: Img, b: Img, p: number, W: number, H: number) => void;
type DrawId = Exclude<MoreTrans, `morph${string}`>;

// ---------- auxiliares ----------
const S = (p: number) => Math.sin(p * Math.PI);
const lerp = (x: number, y: number, k: number) => x + (y - x) * k;
const easeIn = (x: number) => x * x * x;
const backOut = (x: number) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const elasticOut = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * (TAU / 3)) + 1);
const bounceOut = (x: number) => {
  const n = 7.5625, d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) { x -= 1.5 / d; return n * x * x + 0.75; }
  if (x < 2.5 / d) { x -= 2.25 / d; return n * x * x + 0.9375; }
  x -= 2.625 / d; return n * x * x + 0.984375;
};
const A = (x: number) => c01(x).toFixed(3);
const black = (g: G, W: number, H: number) => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); };
const maxD = (W: number, H: number) => Math.max(W, H);

/** Desenha img com o centro em (cx, cy), com escala, giro e transparência. */
function put(g: G, img: Img, cx: number, cy: number, sx = 1, sy = sx, rot = 0, alpha = 1) {
  if (alpha <= 0.002 || Math.abs(sx) < 1e-3 || Math.abs(sy) < 1e-3) return;
  g.save(); g.globalAlpha *= c01(alpha); g.translate(cx, cy); if (rot) g.rotate(rot); g.scale(sx, sy);
  g.drawImage(img, -img.width / 2, -img.height / 2); g.restore();
}
function fade(g: G, a: Img, b: Img, k: number) {
  g.drawImage(a, 0, 0);
  if (k > 0) { g.save(); g.globalAlpha = c01(k); g.drawImage(b, 0, 0); g.restore(); }
}
function over(g: G, color: string, alpha: number, W: number, H: number, op?: GlobalCompositeOperation) {
  if (alpha <= 0.002) return;
  g.save(); if (op) g.globalCompositeOperation = op; g.fillStyle = color; g.globalAlpha = c01(alpha); g.fillRect(0, 0, W, H); g.restore();
}
/** Cópia de img com um filtro do CSS (desfoque, sépia, inversão de cores). */
function filt(name: string, img: Img, f: string) {
  const o = buf(name, img.width, img.height), x = g2(o);
  x.save(); x.clearRect(0, 0, o.width, o.height); x.filter = f; x.drawImage(img, 0, 0); x.restore();
  return o;
}
/** Canvas à parte, limpo, com o desenho de draw. */
function tmp(name: string, W: number, H: number, draw: (x: G) => void) {
  const o = buf(name, W, H), x = g2(o);
  x.save(); x.clearRect(0, 0, W, H); draw(x); x.restore();
  return o;
}
/** Máscara: draw pinta de branco onde a tela nova aparece. soft desfoca a borda. */
function mask(W: number, H: number, draw: (m: G) => void, soft = 0) {
  const m = tmp('mk', W, H, (x) => { x.fillStyle = '#fff'; x.strokeStyle = '#fff'; x.lineCap = 'round'; x.lineJoin = 'round'; draw(x); });
  return soft > 0.05 ? filt('mks', m, `blur(${soft.toFixed(1)}px)`) : m;
}
function masked(img: Img, m: Img) {
  const o = buf('rv', img.width, img.height), x = g2(o);
  x.save(); x.globalCompositeOperation = 'copy'; x.drawImage(img, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(m, 0, 0); x.restore();
  return o;
}
/** Mostra b por cima de a só onde a máscara está pintada. Com end, b termina de aparecer por inteiro no fim. */
function reveal(g: G, a: Img, b: Img, W: number, H: number, draw: (m: G) => void, soft = 0, end?: number) {
  g.drawImage(a, 0, 0);
  g.drawImage(masked(b, mask(W, H, draw, soft)), 0, 0);
  if (end !== undefined && end > 0.85) { g.save(); g.globalAlpha = smooth(0.85, 1, end); g.drawImage(b, 0, 0); g.restore(); }
}
/** Rastro de movimento: a imagem desenhada várias vezes ao longo de (dx, dy), com o mesmo peso em cada cópia. */
function smear(g: G, img: Img, dx: number, dy: number, n = 8) {
  g.save();
  for (let i = 0; i < n; i++) { const k = n > 1 ? i / (n - 1) - 0.5 : 0; g.globalAlpha = 1 / (i + 1); g.drawImage(img, dx * k, dy * k); }
  g.restore();
}
/** Desloca cada faixa horizontal (rows) ou vertical (cols) da imagem. */
function rows(g: G, img: Img, W: number, H: number, step: number, dx: (y: number) => number) {
  for (let y = 0; y < H; y += step) { const h = Math.min(step, H - y); g.drawImage(img, 0, y, W, h, dx(y), y, W, h); }
}
function cols(g: G, img: Img, W: number, H: number, step: number, dy: (x: number) => number) {
  for (let x = 0; x < W; x += step) { const w = Math.min(step, W - x); g.drawImage(img, x, 0, w, H, x, dy(x), w, H); }
}
/** Lente: a imagem em círculos concêntricos, cada um com a própria escala (r vai de 0 no centro a 1 na borda). */
function radial(g: G, img: Img, W: number, H: number, scaleAt: (r: number) => number, n = 16, cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 2) {
  for (let i = n; i >= 1; i--) {
    const s = scaleAt(i / n);
    g.save(); g.beginPath(); g.arc(cx, cy, (i / n) * R, 0, TAU); g.clip();
    g.translate(cx, cy); g.scale(s, s); g.drawImage(img, -cx, -cy); g.restore();
  }
}
/** Muda a cor de cada pixel de img com fn e desenha o resultado. */
function mapPx(g: G, img: Img, W: number, H: number, fn: (d: Uint8ClampedArray, i: number) => void) {
  const src = g2(img).getImageData(0, 0, W, H), d = src.data;
  for (let i = 0; i < d.length; i += 4) fn(d, i);
  const o = buf('mp', W, H); g2(o).putImageData(src, 0, 0); g.drawImage(o, 0, 0);
}
/** Separa os canais vermelho, verde e azul em três canvas. */
function chans(t: Img, W: number, H: number) {
  return (['#f00', '#0f0', '#00f'] as const).map((c, k) => {
    const o = buf('ch' + k, W, H), x = g2(o);
    x.save(); x.globalCompositeOperation = 'copy'; x.drawImage(t, 0, 0);
    x.globalCompositeOperation = 'multiply'; x.fillStyle = c; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(t, 0, 0); x.restore();
    return o;
  });
}
/** Grade de peças: cols colunas e linhas quase quadradas. */
function cells(W: number, H: number, n: number) {
  const cw = W / n, rowsN = Math.max(2, Math.round(H / cw)), ch = H / rowsN, list: { i: number; j: number; x: number; y: number }[] = [];
  for (let j = 0; j < rowsN; j++) for (let i = 0; i < n; i++) list.push({ i, j, x: i * cw, y: j * ch });
  return { cw, ch, rows: rowsN, list };
}
/** Tamanho dos grãos das partículas. */
const grainOf = (W: number, H: number) => Math.max(2, Math.round(maxD(W, H) / 70));
/** Desenha a linha pts até a fração t do comprimento total. */
function zig(m: G, pts: [number, number][], t: number) {
  const L: number[] = []; let tot = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(l); tot += l; }
  let rem = tot * c01(t); if (rem <= 0) return;
  m.beginPath(); m.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length && rem > 0; i++) { const k = Math.min(1, rem / L[i - 1]); m.lineTo(lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k)); rem -= L[i - 1]; }
  m.stroke();
}
/** Caminho do pincel em zigue-zague: n passadas na horizontal (ou na vertical). */
function zigPath(W: number, H: number, n: number, vert: boolean, lw: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const c = ((i + 0.5) / n) * (vert ? W : H), s0 = -lw, s1 = (vert ? H : W) + lw, [u, v] = i % 2 ? [s1, s0] : [s0, s1];
    if (vert) { pts.push([c, u], [c, v]); } else { pts.push([u, c], [v, c]); }
  }
  return pts;
}
const FONT = '"Inter Variable", "Segoe UI", sans-serif';

// ---------- famílias reaproveitadas ----------
const dip = (color: string): Fx => (g, a, b, p, W, H) => { g.drawImage(p < 0.5 ? a : b, 0, 0); over(g, color, smooth(0, 1, 1 - Math.abs(p - 0.5) * 2), W, H); };
const whip = (vert: boolean): Fx => (g, a, b, p, W, H) => {
  const e = easeIO(p), k = S(p);
  const t = tmp('wp', W, H, (x) => { if (vert) { x.drawImage(a, 0, -H * e); x.drawImage(b, 0, H * (1 - e)); } else { x.drawImage(a, -W * e, 0); x.drawImage(b, W * (1 - e), 0); } });
  black(g, W, H); smear(g, t, vert ? 0 : W * 0.35 * k, vert ? H * 0.35 * k : 0, 10);
};
const motion = (vert: boolean): Fx => (g, a, b, p, W, H) => { const t = blend(a, b, W, H, easeIO(p)), k = S(p); black(g, W, H); smear(g, t, vert ? 0 : W * 0.25 * k, vert ? H * 0.25 * k : 0, 10); };
const dual = (op: GlobalCompositeOperation): Fx => (g, a, b, p) => {
  const first = p < 0.5, k = first ? p * 2 : (1 - p) * 2;
  g.drawImage(first ? a : b, 0, 0); g.save(); g.globalCompositeOperation = op; g.globalAlpha = smooth(0, 1, k); g.drawImage(first ? b : a, 0, 0); g.restore();
};
const filterFade = (f: (k: number) => string): Fx => (g, a, b, p, W, H) => { const t = blend(a, b, W, H, smooth(0.3, 0.7, p)); g.save(); g.filter = f(S(p)); g.drawImage(t, 0, 0); g.restore(); };
const brush = (mk: (W: number, H: number) => { pts: [number, number][]; lw: number }): Fx => (g, a, b, p, W, H) => {
  const { pts, lw } = mk(W, H), t = easeIO(p) * 1.02;
  reveal(g, a, b, W, H, (m) => {
    m.lineWidth = lw; zig(m, pts, t);
    m.globalAlpha = 0.75; m.lineWidth = lw * 1.16; m.setLineDash([lw * 0.07, lw * 0.05, lw * 0.12, lw * 0.04]); zig(m, pts, t * 0.99);
  }, 0.6, p);
};
/** Texto como máscara: a tela nova aparece dentro das letras, e as letras crescem até cobrir a tela. */
const word = (txt: string, mode: 'grow' | 'spin' | 'slide' | 'tilt' | 'outline' | 'stack'): Fx => (g, a, b, p, W, H) => {
  const fs = H * 0.42, font = `900 ${fs.toFixed(1)}px ${FONT}`;
  const grow = (q: number) => 0.35 * Math.pow(70, Math.pow(c01(q), 1.6));
  const place = (m: G) => {
    m.font = font; m.textAlign = 'center'; m.textBaseline = 'middle';
    if (mode === 'stack') {
      const n = 4, rh = H / n, k = rh / fs * 1.15;
      for (let i = 0; i < n; i++) {
        const q = easeOut(c01(p * 1.8 - i * 0.12)), dir = i % 2 ? 1 : -1;
        m.save(); m.translate(W / 2 + dir * W * (1 - q), rh * (i + 0.5)); m.scale(k * (1 + smooth(0.55, 1, p) * 2), k * (1 + smooth(0.55, 1, p) * 3)); m.fillText(txt, 0, 0); m.restore();
      }
      return;
    }
    let s = grow(p), rot = 0, x = W / 2;
    if (mode === 'spin') rot = (1 - easeOut(c01(p * 1.6))) * Math.PI * 1.5;
    if (mode === 'tilt') rot = -0.25;
    if (mode === 'slide') { x = lerp(W * 1.4, W / 2, easeOut(c01(p / 0.35))); s = grow(c01((p - 0.3) / 0.7)); }
    if (mode === 'outline') s = grow(c01((p - 0.25) / 0.75));
    m.save(); m.translate(x, H / 2); m.rotate(rot); m.scale(s, s); m.fillText(txt, 0, 0); m.restore();
  };
  g.drawImage(a, 0, 0);
  if (mode === 'outline' && p < 0.6) {
    g.save(); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = `rgba(255,255,255,${A(S(p / 0.6))})`; g.lineWidth = Math.max(1, H / 90);
    const s = grow(c01((p - 0.25) / 0.75)); g.translate(W / 2, H / 2); g.scale(s, s); g.lineWidth /= s; g.strokeText(txt, 0, 0); g.restore();
  }
  g.drawImage(masked(b, mask(W, H, place)), 0, 0);
  if (p > 0.7) { g.save(); g.globalAlpha = smooth(0.7, 1, p); g.drawImage(b, 0, 0); g.restore(); }
};
/** Mergulho: b mora numa janelinha dentro de a, e a câmera entra nela até b ocupar a tela inteira. */
function dive(g: G, a: Img, b: Img, W: number, H: number, e: number, p: number, o: { ax?: number; ay?: number; phi?: number; circle?: boolean; nest?: boolean } = {}) {
  const Z = 6, s = Math.pow(Z, e), Ax = (o.ax ?? 0.5) * W, Ay = (o.ay ?? 0.5) * H, phi = o.phi ?? 0;
  const Cx = lerp(Ax, W / 2, c01(e)), Cy = lerp(Ay, H / 2, c01(e)), w = W / Z, h = H / Z;
  black(g, W, H);
  g.save(); g.translate(Cx, Cy); g.rotate(-phi * e); g.scale(s, s); g.translate(-Ax, -Ay);
  g.drawImage(a, 0, 0);
  g.translate(Ax, Ay); g.rotate(phi);
  g.save(); g.beginPath();
  if (o.circle) g.arc(0, 0, Math.min(w, h) / 2 * (1 + e * 1.4), 0, TAU); else g.rect(-w / 2, -h / 2, w, h);
  g.clip(); g.drawImage(b, -w / 2, -h / 2, w, h);
  if (o.nest) { g.globalAlpha = 1 - c01(e); g.drawImage(b, -w / (2 * Z), -h / (2 * Z), w / Z, h / Z); g.drawImage(a, -w / (2 * Z * Z), -h / (2 * Z * Z), w / (Z * Z), h / (Z * Z)); }
  g.restore();
  g.strokeStyle = `rgba(255,255,255,${A((1 - c01(e)) * 0.8)})`; g.lineWidth = 1.5 / s; g.beginPath();
  if (o.circle) g.arc(0, 0, Math.min(w, h) / 2 * (1 + e * 1.4), 0, TAU); else g.rect(-w / 2, -h / 2, w, h);
  g.stroke(); g.restore();
  if (p > 0.85) { g.save(); g.globalAlpha = smooth(0.85, 1, p); g.drawImage(b, 0, 0); g.restore(); }
}
/** Ruído em nuvens como textura transparente (cor fixa, transparência pelo ruído), calculada uma vez por tamanho. */
const texCache: Record<string, OffscreenCanvas> = {};
function cloudTex(W: number, H: number, rgb: [number, number, number], lo: number, hi: number) {
  const key = `${W}x${H}:${rgb.join(',')}:${lo}:${hi}`; if (texCache[key]) return texCache[key];
  const n = noise(W, H), o = new OffscreenCanvas(W, H), x = g2(o), id = x.createImageData(W, H), d = id.data;
  for (let i = 0; i < W * H; i++) { d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = 255 * smooth(lo, hi, n[i]); }
  x.putImageData(id, 0, 0); texCache[key] = o; return o;
}
function blackBuf(W: number, H: number) { return tmp('blk', W, H, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); }); }
/** Tela de contagem do começo dos filmes antigos. */
function leader(g: G, W: number, H: number, t: number) {
  const n = 3 - Math.min(2, Math.floor(t * 3)), f = (t * 3) % 1, cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.42;
  g.fillStyle = '#bdb6a6'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, Math.hypot(W, H), -Math.PI / 2, -Math.PI / 2 + f * TAU); g.closePath(); g.fill();
  g.strokeStyle = '#222'; g.lineWidth = Math.max(1, W / 160); g.beginPath();
  g.arc(cx, cy, R, 0, TAU); g.moveTo(cx + R * 0.8, cy); g.arc(cx, cy, R * 0.8, 0, TAU);
  g.moveTo(0, cy); g.lineTo(W, cy); g.moveTo(cx, 0); g.lineTo(cx, H); g.stroke();
  g.fillStyle = '#111'; g.font = `800 ${Math.round(R * 1.1)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), cx, cy + R * 0.05);
}

// ---------- efeitos por cima, para as combinadas ----------
type Post = (g: G, t: Img, p: number, W: number, H: number) => void;
const pGlitch: Post = (g, t, p, W, H) => {
  const k = S(p), r = rng(Math.floor(p * 30) + 141); g.drawImage(t, 0, 0);
  for (let i = 0; i < 10; i++) { const y = r() * H, h = 2 + r() * H * 0.1, dx = (r() - 0.5) * W * 0.25 * k; g.drawImage(t, 0, y, W, h, dx, y, W, h); }
  g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.3 * k; g.drawImage(t, -W * 0.02 * k, 0); g.drawImage(t, W * 0.02 * k, 0); g.restore();
};
const pBlur: Post = (g, t, p, W, H) => { g.save(); g.filter = `blur(${(maxD(W, H) * 0.025 * S(p)).toFixed(1)}px)`; g.drawImage(t, 0, 0); g.restore(); };
const pSpin: Post = (g, t, p, W, H) => { const k = S(p); black(g, W, H); for (let i = 0; i < 6; i++) put(g, t, W / 2, H / 2, 1, 1, (i - 2.5) * 0.06 * k, 1 / (i + 1)); };
const pFlash: Post = (g, t, p, W, H) => { g.drawImage(t, 0, 0); over(g, '#fff', Math.pow(S(p), 4) * 0.85, W, H); };
const pShake: Post = (g, t, p, W, H) => { const k = S(p), r = rng(Math.floor(p * 40) + 142), m = Math.min(W, H) * 0.05 * k; black(g, W, H); g.drawImage(t, (r() - 0.5) * 2 * m, (r() - 0.5) * 2 * m); };
const pRgb: Post = (g, t, p, W, H) => {
  const d = W * 0.03 * S(p), [R, Gc, B] = chans(t, W, H); black(g, W, H);
  g.save(); g.globalCompositeOperation = 'lighter'; g.drawImage(R, -d, 0); g.drawImage(Gc, 0, 0); g.drawImage(B, d, 0); g.restore();
};
const pGlow: Post = (g, t, p, W, H) => {
  g.drawImage(t, 0, 0); const k = S(p); if (k < 0.02) return;
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.7 * k; g.filter = `blur(${(maxD(W, H) * 0.03).toFixed(1)}px)`; g.drawImage(t, 0, 0); g.restore();
};
const pHue: Post = (g, t, p) => { g.save(); g.filter = `hue-rotate(${Math.round(360 * p)}deg) saturate(${(1 + S(p)).toFixed(2)})`; g.drawImage(t, 0, 0); g.restore(); };
const combo = (base: Fx, post: Post): Fx => (g, a, b, p, W, H) => { const t = tmp('cb', W, H, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); base(x, a, b, p, W, H); }); post(g, t, p, W, H); };
const old = (type: Parameters<typeof drawTransition>[3]): Fx => (g, a, b, p, W, H) => { drawTransition(g, a, b, type, p, W, H); };

// =====================================================================================================================
const M: Record<DrawId, Fx> = {
  // ======================= luz e fades =======================
  dipWhite: dip('#fff'),
  dipColor: dip('#0f766e'),
  flash: (g, a, b, p, W, H) => { fade(g, a, b, smooth(0.4, 0.6, p)); over(g, '#fff', Math.pow(c01(1 - Math.abs(p - 0.5) * 4), 1.5), W, H); },
  overexpose: (g, a, b, p, W, H) => {
    const img = p < 0.5 ? a : b, k = S(p); g.drawImage(img, 0, 0);
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = k; g.drawImage(img, 0, 0); g.globalAlpha = k * k; g.drawImage(img, 0, 0); g.restore();
    over(g, '#fff', Math.pow(k, 4) * 0.85, W, H);
  },
  lightSweep: (g, a, b, p, W, H) => {
    const x = lerp(-H * 0.6, W + H * 0.6, easeIO(p)), sk = H * 0.5, w = Math.max(8, W * 0.12);
    reveal(g, a, b, W, H, (m) => { m.beginPath(); m.moveTo(-sk - 10, 0); m.lineTo(x, 0); m.lineTo(x - sk, H); m.lineTo(-sk - 10, H); m.fill(); });
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = S(p);
    const gr = g.createLinearGradient(x - w, 0, x + w * 0.3, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, 0); g.lineTo(x + w * 0.3, 0); g.lineTo(x + w * 0.3 - sk, H); g.lineTo(x - w - sk, H); g.fill(); g.restore();
  },
  lensFlare: (g, a, b, p, W, H) => {
    fade(g, a, b, easeIO(p)); const k = S(p), cx = lerp(-W * 0.1, W * 1.1, p), cy = lerp(H * 0.25, H * 0.45, p);
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = k;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, H * 0.7); gr.addColorStop(0, 'rgba(255,240,220,0.95)'); gr.addColorStop(0.2, 'rgba(255,190,120,0.35)'); gr.addColorStop(1, 'rgba(255,160,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(200,230,255,0.5)'; g.fillRect(0, cy - 1, W, 2);
    for (let i = 1; i <= 4; i++) { const t = i * 0.35; g.fillStyle = `rgba(${120 + 30 * i},${200 - 20 * i},255,0.18)`; g.beginPath(); g.arc(cx + (W / 2 - cx) * t * 2, cy + (H / 2 - cy) * t * 2, H * (0.05 + 0.04 * i), 0, TAU); g.fill(); }
    g.restore();
  },
  strobe: (g, a, b, p, W, H) => { const n = 7, i = Math.floor(p * n), f = p * n - i; g.drawImage(p > 0.8 || i % 2 ? b : a, 0, 0); if (p < 0.85 && i > 0) over(g, '#fff', (1 - f) * 0.6, W, H); },
  godRays: (g, a, b, p, W, H) => {
    fade(g, a, b, easeIO(p)); const k = S(p); if (k < 0.01) return;
    const cx = W / 2, cy = H * 0.45, R = Math.hypot(W, H);
    g.save(); g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.7); gr.addColorStop(0, `rgba(255,240,200,${A(0.6 * k)})`); gr.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = gr;
    for (let i = 0; i < 14; i++) { const an = (i / 14) * TAU + p * 1.2, w = 0.09; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(an - w) * R, cy + Math.sin(an - w) * R); g.lineTo(cx + Math.cos(an + w) * R, cy + Math.sin(an + w) * R); g.fill(); }
    g.restore();
  },
  blackout: (g, a, b, p, W, H) => {
    g.drawImage(p < 0.5 ? a : b, 0, 0); const k = smooth(0, 1, 1 - Math.abs(p - 0.5) * 2), r = (Math.hypot(W, H) / 2) * (1 - k); if (k < 0.002) return; g.globalAlpha = Math.min(1, k * 4);
    const gr = g.createRadialGradient(W / 2, H / 2, r * 0.6, W / 2, H / 2, r + 1); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  },
  bloom: (g, a, b, p, W, H) => {
    const t = blend(a, b, W, H, easeIO(p)), k = S(p); g.drawImage(t, 0, 0); if (k < 0.02) return;
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.8 * k; g.filter = `blur(${(maxD(W, H) * 0.03 * k + 0.5).toFixed(1)}px)`; g.drawImage(t, 0, 0); g.restore();
  },
  sunrise: (g, a, b, p, W, H) => {
    const y = lerp(H * 1.2, -H * 0.4, easeIO(p)), k = S(p);
    reveal(g, a, b, W, H, (m) => m.fillRect(-W, y, W * 3, H * 3), H * 0.12, p);
    g.save(); g.globalCompositeOperation = 'lighter';
    const gr = g.createLinearGradient(0, y - H * 0.3, 0, y + H * 0.2); gr.addColorStop(0, 'rgba(255,150,60,0)'); gr.addColorStop(0.6, `rgba(255,170,80,${A(0.55 * k)})`); gr.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
  },

  // ======================= movimentos de câmera =======================
  whipLeft: whip(false),
  whipUp: whip(true),
  shake: (g, a, b, p, W, H) => {
    const k = S(p), r = rng(Math.floor(p * 40) + 3), m = Math.min(W, H) * 0.07 * k; black(g, W, H);
    g.save(); g.translate(W / 2 + (r() - 0.5) * 2 * m, H / 2 + (r() - 0.5) * 2 * m); g.rotate((r() - 0.5) * 0.08 * k); g.scale(1 + 0.08 * k, 1 + 0.08 * k); g.translate(-W / 2, -H / 2);
    fade(g, a, b, smooth(0.3, 0.7, p)); g.restore();
  },
  dolly: (g, a, b, p, W, H) => { const k = S(p), t = blend(a, b, W, H, smooth(0.35, 0.65, p)); black(g, W, H); radial(g, t, W, H, (r) => 1 + k * 0.9 * r * r - k * 0.2, 16); },
  orbit: (g, a, b, p, W, H) => {
    const th = easeIO(p) * Math.PI; black(g, W, H);
    [{ img: a, an: th }, { img: b, an: th - Math.PI }].map((o) => ({ ...o, z: Math.cos(o.an) })).sort((x, y) => x.z - y.z)
      .forEach((o) => { const s = 0.62 + 0.38 * (o.z + 1) / 2; put(g, o.img, W / 2 + Math.sin(o.an) * W * 0.55, H / 2, s, s, 0, 0.35 + 0.65 * (o.z + 1) / 2); });
  },
  rackFocus: (g, a, b, p, W, H) => {
    const e = easeIO(p), m = maxD(W, H) * 0.035; black(g, W, H);
    g.save(); g.filter = `blur(${(m * e).toFixed(1)}px)`; put(g, a, W / 2, H / 2, 1 + 0.06 * e); g.restore();
    g.save(); g.filter = `blur(${(m * (1 - e)).toFixed(1)}px)`; put(g, b, W / 2, H / 2, 1.06 - 0.06 * e, undefined, 0, e); g.restore();
  },
  crane: (g, a, b, p, W, H) => { const e = easeIO(p); black(g, W, H); put(g, a, W / 2, H / 2 + H * e, 1 - 0.12 * e, undefined, 0, 1 - 0.3 * e); put(g, b, W / 2, H / 2 - H * 1.15 * (1 - e), 1.12 - 0.12 * e); },
  pushIn: (g, a, b, p, W, H) => { const e = easeIO(p); black(g, W, H); put(g, a, W / 2, H / 2, 1 + e * 3, undefined, 0, 1 - smooth(0.3, 0.75, p)); put(g, b, W / 2, H / 2, 0.35 + 0.65 * e, undefined, 0, smooth(0.25, 0.7, p)); },
  pullOut: (g, a, b, p, W, H) => { const e = easeIO(p); black(g, W, H); put(g, b, W / 2, H / 2, 4 - 3 * e, undefined, 0, smooth(0.25, 0.7, p)); put(g, a, W / 2, H / 2, 1 - 0.65 * e, undefined, 0, 1 - smooth(0.3, 0.75, p)); },
  tiltDown: (g, a, b, p, W, H) => {
    const e = easeIO(p); black(g, W, H);
    faceY(g, a, -H * e * 0.9, H * (1 - e), 1 - 0.3 * e, 1, 0.5 * e);
    faceY(g, b, H * (1 - e), H + H * (1 - e) * 0.1, 1, 1 - 0.3 * (1 - e), 0.5 * (1 - e));
  },
  handheld: (g, a, b, p, W, H) => {
    const k = S(p); black(g, W, H);
    g.save(); g.translate(W / 2 + Math.sin(p * 9) * W * 0.03 * k, H / 2 + Math.cos(p * 7) * H * 0.03 * k); g.rotate(Math.sin(p * 6) * 0.035 * k); g.scale(1 + 0.06 * k, 1 + 0.06 * k); g.translate(-W / 2, -H / 2);
    fade(g, a, b, easeIO(p)); g.restore();
  },
  dutch: (g, a, b, p, W, H) => { const k = S(p); black(g, W, H); g.save(); g.translate(W / 2, H / 2); g.rotate(0.3 * k); g.scale(1 + 0.35 * k, 1 + 0.35 * k); g.translate(-W / 2, -H / 2); fade(g, a, b, smooth(0.35, 0.65, p)); g.restore(); },
  pan: (g, a, b, p, W, H) => {
    const e = easeIO(p), k = S(p), s = 1 + 0.15 * k;
    const t = tmp('pn', W, H, (x) => { x.translate(W / 2, H / 2); x.scale(s, s); x.translate(-W / 2, -H / 2); x.drawImage(a, -W * e, 0); x.drawImage(b, W * (1 - e), 0); });
    black(g, W, H); smear(g, t, W * 0.08 * k, 0, 5);
  },

  // ======================= giros =======================
  spin360: (g, a, b, p, W, H) => { const e = easeIO(p); black(g, W, H); put(g, a, W / 2, H / 2, 1 - e, undefined, e * TAU, 1 - e * 0.5); put(g, b, W / 2, H / 2, e, undefined, (e - 1) * TAU); },
  cornerSpin: (g, a, b, p, W, H) => {
    const e = easeIO(p); black(g, W, H);
    g.save(); g.rotate(e * Math.PI / 2); g.globalAlpha = 1 - e * 0.5; g.drawImage(a, 0, 0); g.restore();
    g.save(); g.rotate(-(1 - e) * Math.PI / 2); g.drawImage(b, 0, 0); g.restore();
  },
  pinwheel: (g, a, b, p, W, H) => {
    const e = easeIO(p), R = Math.hypot(W, H), n = 8, base = e * Math.PI;
    reveal(g, a, b, W, H, (m) => { for (let i = 0; i < n; i++) { const a0 = base + (i * TAU) / n; m.beginPath(); m.moveTo(W / 2, H / 2); m.arc(W / 2, H / 2, R, a0, a0 + (TAU / n) * e * 1.01); m.closePath(); m.fill(); } });
  },
  roulette: (g, a, b, p, W, H) => { const ang = easeIO(p) * TAU * 2, img = p < 0.5 ? a : b, k = S(p), s = 1 - 0.25 * k; black(g, W, H); for (let i = 0; i < 6; i++) put(g, img, W / 2, H / 2, s, s, ang - i * 0.12 * k, 1 / (i + 1)); },
  kaleido: (g, a, b, p, W, H) => {
    const t = blend(a, b, W, H, easeIO(p)), k = S(p), n = 6, R = Math.hypot(W, H); g.drawImage(t, 0, 0); if (k < 0.02) return;
    g.save(); g.globalAlpha = k;
    for (let i = 0; i < n; i++) {
      g.save(); g.beginPath(); g.moveTo(W / 2, H / 2); g.arc(W / 2, H / 2, R, (i * TAU) / n, ((i + 1) * TAU) / n); g.closePath(); g.clip();
      g.translate(W / 2, H / 2); g.rotate((i * TAU) / n + p * Math.PI); if (i % 2) g.scale(1, -1); g.translate(-W / 2, -H / 2); g.drawImage(t, 0, 0); g.restore();
    }
    g.restore();
  },
  cyclone: (g, a, b, p, W, H) => {
    const t = blend(a, b, W, H, easeIO(p)), k = S(p), R = Math.hypot(W, H) / 2, n = 10; g.drawImage(t, 0, 0);
    for (let i = n - 1; i >= 0; i--) {
      g.save(); g.beginPath(); g.arc(W / 2, H / 2, ((i + 1) * R) / n, 0, TAU); g.clip();
      g.translate(W / 2, H / 2); g.rotate(k * (i % 2 ? 1 : -1) * (1.2 - i / n) * 1.5); g.translate(-W / 2, -H / 2); g.drawImage(t, 0, 0); g.restore();
    }
  },
  coinSpin: (g, a, b, p, W, H) => {
    const ang = easeIO(p) * 3 * Math.PI, c = Math.cos(ang), seg = Math.floor((ang + Math.PI / 2) / Math.PI), img = seg % 2 ? b : a, w = Math.abs(c), k = Math.sin(ang) * 0.12;
    black(g, W, H); faceX(g, img, (W / 2) * (1 - w), (W / 2) * (1 + w), 1 + k, 1 - k, (1 - w) * 0.5);
  },
  top: (g, a, b, p, W, H) => { const k = S(p); black(g, W, H); put(g, p < 0.5 ? a : b, W / 2 + Math.sin(p * 14) * W * 0.04 * k, H / 2, 1 - 0.45 * k, 1 - 0.45 * k, easeIO(p) * TAU * 2); },
  propeller: (g, a, b, p, W, H) => {
    const e = easeIO(p); black(g, W, H); put(g, b, W / 2, H / 2, 0.85 + 0.15 * e);
    for (const half of [0, 1]) {
      g.save(); g.translate(W / 2, H / 2); g.rotate((half ? 1 : -1) * e * Math.PI * 0.6); g.scale(1 - e, 1 - e);
      g.beginPath(); g.rect(-W / 2, half ? 0 : -H / 2, W, H / 2); g.clip(); g.drawImage(a, -W / 2, -H / 2); g.restore();
    }
  },
  spiralIn: (g, a, b, p, W, H) => {
    const e = easeIO(p), r = (1 - e) * Math.hypot(W, H) * 0.5, th = (1 - e) * TAU * 1.25;
    g.drawImage(a, 0, 0); over(g, '#000', e * 0.6, W, H); put(g, b, W / 2 + Math.cos(th) * r, H / 2 + Math.sin(th) * r, e, e, -(1 - e) * TAU * 0.75);
  },
  twirl: (g, a, b, p, W, H) => { const e = easeIO(p); black(g, W, H); put(g, a, W / 2, H / 2, 1 + e * 1.5, undefined, e * Math.PI, 1 - e); put(g, b, W / 2, H / 2, 0.4 + 0.6 * e, undefined, -(1 - e) * Math.PI, e); },

  // ======================= em 3D =======================
  cubeRight: (g, a, b, p, W, H) => { drawTransition(g, b, a, 'cubeLeft', 1 - p, W, H); },
  cubeDown: (g, a, b, p, W, H) => { drawTransition(g, b, a, 'cubeUp', 1 - p, W, H); },
  stripsFlip: (g, a, b, p, W, H) => {
    const n = 8, sw = W / n; black(g, W, H);
    for (let i = 0; i < n; i++) {
      const e = easeIO(c01(p * 1.6 - (i / n) * 0.6)), c = Math.abs(Math.cos(e * Math.PI)), k = Math.sin(e * Math.PI) * 0.12, cx = i * sw + sw / 2;
      faceX(g, e < 0.5 ? a : b, cx - (sw / 2) * c, cx + (sw / 2) * c, 1 + k, 1 - k, (1 - c) * 0.5, i * sw, sw);
    }
  },
  dominoes: (g, a, b, p, W, H) => {
    const n = 6, sh = H / n; black(g, W, H);
    for (let i = 0; i < n; i++) {
      const e = easeIO(c01(p * 1.6 - (i / n) * 0.6)), c = Math.abs(Math.cos(e * Math.PI)), k = Math.sin(e * Math.PI) * 0.12, cy = i * sh + sh / 2;
      faceY(g, e < 0.5 ? a : b, cy - (sh / 2) * c, cy + (sh / 2) * c, 1 + k, 1 - k, (1 - c) * 0.5, i * sh, sh);
    }
  },
  fallAway: (g, a, b, p, W, H) => {
    const e = easeIO(p), th = p * p * Math.PI / 2, c = Math.cos(th); black(g, W, H);
    put(g, b, W / 2, H / 2, 0.9 + 0.1 * e, undefined, 0, 0.3 + 0.7 * e);
    faceY(g, a, H - H * c, H, 1 - 0.35 * Math.sin(th), 1, Math.sin(th) * 0.7);
  },
  ribbon: (g, a, b, p, W, H) => {
    black(g, W, H); const step = Math.max(1, Math.round(H / 60)), e = easeIO(p);
    for (let y = 0; y < H; y += step) {
      const th = c01(e * 1.5 - (y / H) * 0.5) * Math.PI, c = Math.cos(th), w = W * Math.abs(c), h = Math.min(step, H - y); if (w < 0.5) continue;
      g.drawImage(c >= 0 ? a : b, 0, y, W, h, (W - w) / 2, y, w, h + 0.5);
      const sh = (1 - Math.abs(c)) * 0.55; if (sh > 0.01) { g.fillStyle = `rgba(0,0,0,${A(sh)})`; g.fillRect((W - w) / 2, y, w, h + 0.5); }
    }
  },

  // ======================= desfoques =======================
  deepBlur: (g, a, b, p, W, H) => {
    const k = S(p); black(g, W, H);
    g.save(); g.filter = `blur(${(maxD(W, H) * 0.06 * k).toFixed(1)}px)`; g.translate(W / 2, H / 2); g.scale(1 + 0.1 * k, 1 + 0.1 * k); g.translate(-W / 2, -H / 2); fade(g, a, b, easeIO(p)); g.restore();
  },
  motionH: motion(false),
  motionV: motion(true),
  frosted: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, easeIO(p));
    g.save(); g.filter = `blur(${(maxD(W, H) * 0.025 * k).toFixed(1)}px)`; g.drawImage(t, 0, 0); g.restore();
    over(g, '#e6f0ff', 0.22 * k, W, H);
    const r = rng(Math.floor(p * 20) + 9), n = Math.round((W * H) / 40 * k); g.fillStyle = `rgba(255,255,255,${A(0.25 * k)})`;
    for (let i = 0; i < n; i++) g.fillRect(r() * W, r() * H, 1, 1);
  },
  focusWipe: (g, a, b, p, W, H) => {
    const k = S(p), x = lerp(-W * 0.3, W * 1.3, easeIO(p)), f = `blur(${(maxD(W, H) * 0.02 * k).toFixed(1)}px)`;
    reveal(g, filt('fa', a, f), filt('fb', b, f), W, H, (m) => m.fillRect(-W, -H, x + W, H * 3), W * 0.12, p);
  },
  bokeh: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, easeIO(p));
    g.save(); g.filter = `blur(${(maxD(W, H) * 0.03 * k).toFixed(1)}px)`; g.drawImage(t, 0, 0); g.restore(); if (k < 0.02) return;
    const r = rng(21); g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 22; i++) { const x = r() * W, y = r() * H, rad = Math.min(W, H) * (0.04 + r() * 0.1), hue = r() * 360; g.fillStyle = `hsla(${hue | 0},80%,75%,${A(0.22 * k)})`; g.beginPath(); g.arc(x + Math.sin(p * 3 + i) * W * 0.03, y, rad, 0, TAU); g.fill(); }
    g.restore();
  },
  tiltShift: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, easeIO(p)); g.drawImage(t, 0, 0);
    const bl = filt('ts', t, `blur(${(maxD(W, H) * 0.02 * k + 0.1).toFixed(1)}px) saturate(${(1 + 0.6 * k).toFixed(2)})`), band = H * 0.42 * k;
    g.save(); g.beginPath(); g.rect(0, 0, W, band); g.rect(0, H - band, W, band); g.clip(); g.drawImage(bl, 0, 0); g.restore();
  },
  softCircle: (g, a, b, p, W, H) => { reveal(g, a, b, W, H, (m) => { m.beginPath(); m.arc(W / 2, H / 2, Math.hypot(W, H) * 0.62 * easeIO(p), 0, TAU); m.fill(); }, Math.min(W, H) * 0.12, p); },
  dreamy: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, easeIO(p)); g.drawImage(t, 0, 0); if (k < 0.02) return;
    g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.75 * k; g.filter = `blur(${(maxD(W, H) * 0.04 * k).toFixed(1)}px) saturate(1.4)`; g.drawImage(t, 0, 0); g.restore();
    over(g, '#ffd6f0', 0.12 * k, W, H, 'soft-light');
  },
  boxBlur: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, easeIO(p)), f = 1 + k * 14, w = Math.max(1, Math.round(W / f)), h = Math.max(1, Math.round(H / f));
    const s = buf('bx', w, h), x = g2(s); x.imageSmoothingEnabled = true; x.clearRect(0, 0, w, h); x.drawImage(t, 0, 0, w, h);
    g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, w, h, 0, 0, W, H); g.restore();
  },
  doubleVision: (g, a, b, p, W, H) => { const k = S(p), t = blend(a, b, W, H, easeIO(p)), d = W * 0.07 * k; black(g, W, H); g.save(); g.drawImage(t, -d, 0); g.globalAlpha = 0.5; g.drawImage(t, d, 0); g.restore(); },

  // ======================= falhas digitais =======================
  vhs: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, smooth(0.35, 0.65, p)), r = rng(Math.floor(p * 30) + 5), band = ((p * 2.3) % 1) * H; black(g, W, H);
    rows(g, t, W, H, Math.max(1, Math.round(H / 80)), (y) => (Math.sin(y * 0.7 + p * 50) * 1.5 + (r() < 0.06 ? (r() - 0.5) * W * 0.15 : 0) + (Math.abs(y - band) < H * 0.08 ? W * 0.05 : 0)) * k);
    g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.35 * k; g.drawImage(filt('vr', t, 'sepia(1) hue-rotate(-50deg) saturate(5)'), W * 0.02 * k, 0); g.restore();
    g.fillStyle = `rgba(255,255,255,${A(0.15 * k)})`; g.fillRect(0, band, W, H * 0.03);
  },
  static: (g, a, b, p, W, H) => {
    fade(g, a, b, smooth(0.4, 0.6, p)); const k = Math.pow(S(p), 0.7); if (k < 0.02) return;
    const nb = buf('st', W, H), x = g2(nb), id = x.createImageData(W, H), d = id.data;
    for (let i = 0; i < d.length; i += 4) { const v = Math.random() * 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
    x.putImageData(id, 0, 0); g.save(); g.globalAlpha = k; g.drawImage(nb, 0, 0); g.restore();
  },
  scanSweep: (g, a, b, p, W, H) => {
    const first = p < 0.5, q = easeIO(first ? p * 2 : (1 - p) * 2), step = Math.max(2, Math.round(H / 60)); g.drawImage(first ? a : b, 0, 0);
    if (q < 0.001) return; g.fillStyle = '#000'; for (let y = 0; y < H; y += step) g.fillRect(0, y, W, step * q + 0.3);
  },
  datamosh: (g, a, b, p, W, H) => {
    const k = S(p), bs = Math.max(4, Math.round(W / 20)), r = rng(31), rf = rng(Math.floor(p * 12) + 2), e = easeIO(p);
    for (let y = 0; y < H; y += bs) for (let x = 0; x < W; x += bs) {
      const src = r() < e ? b : a, drift = rf() < 0.5 * k ? (rf() - 0.3) * bs * 4 * k : 0, dx = rf() < 0.2 * k ? (rf() - 0.5) * bs * 3 : 0;
      g.drawImage(src, x + dx, y - drift, bs, bs, x, y, bs, bs);
    }
  },
  bitCrush: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, smooth(0.3, 0.7, p)), lv = Math.max(2, Math.round(2 + (1 - k) * 40)); if (lv >= 40) { g.drawImage(t, 0, 0); return; }
    const q = 255 / (lv - 1); mapPx(g, t, W, H, (d, i) => { d[i] = Math.round(d[i] / q) * q; d[i + 1] = Math.round(d[i + 1] / q) * q; d[i + 2] = Math.round(d[i + 2] / q) * q; });
  },
  sliceShift: (g, a, b, p, W, H) => {
    const k = S(p), n = 10, sh = H / n; black(g, W, H);
    for (let i = 0; i < n; i++) { const img = smooth(0.3, 0.7, p + ((i % 3) - 1) * 0.08) > 0.5 ? b : a, dx = (i % 2 ? 1 : -1) * W * 0.3 * k * (0.5 + ((i * 37) % 10) / 20); g.drawImage(img, 0, i * sh, W, sh, dx, i * sh, W, sh); }
  },
  blocks: (g, a, b, p, W, H) => {
    const { cw, ch, list } = cells(W, H, 8), r = rng(41), rf = rng(Math.floor(p * 16) + 1); g.drawImage(a, 0, 0);
    for (const c of list) {
      const th = 0.1 + r() * 0.8, hue = rf() * 360;
      if (p > th) g.drawImage(b, c.x, c.y, cw, ch, c.x, c.y, cw, ch);
      if (Math.abs(p - th) < 0.08) { g.fillStyle = `hsla(${hue | 0},90%,60%,0.6)`; g.fillRect(c.x, c.y, cw, ch); }
    }
  },
  interference: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, smooth(0.35, 0.65, p)), r = rng(Math.floor(p * 25) + 7); black(g, W, H);
    rows(g, t, W, H, Math.max(1, Math.round(H / 120)), (y) => (Math.sin((y / H) * TAU * 10 + p * 40) * W * 0.03 + (r() < 0.03 ? (r() - 0.5) * W * 0.3 : 0)) * k);
    g.fillStyle = `rgba(255,255,255,${A(0.2 * k)})`; for (let i = 0; i < 4; i++) g.fillRect(0, r() * H, W, 1 + r() * 2);
  },
  chromaWave: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, easeIO(p)), [R, Gc, B] = chans(t, W, H), step = Math.max(1, Math.round(H / 80)); black(g, W, H);
    g.save(); g.globalCompositeOperation = 'lighter';
    rows(g, R, W, H, step, (y) => Math.sin((y / H) * TAU * 3 + p * 20) * W * 0.04 * k); g.drawImage(Gc, 0, 0); rows(g, B, W, H, step, (y) => -Math.sin((y / H) * TAU * 3 + p * 20 + 1) * W * 0.04 * k);
    g.restore();
  },
  pixelDrip: (g, a, b, p, W, H) => {
    const e = easeIO(p), step = Math.max(1, Math.round(W / 100)), r = rng(51); g.drawImage(a, 0, 0);
    for (let x = 0; x < W; x += step) {
      const d = r(), hgt = H * c01(e * 1.6 - d * 0.6), w = Math.min(step, W - x); if (hgt <= 0) continue;
      g.drawImage(b, x, 0, w, hgt, x, 0, w, hgt);
      if (hgt < H) g.drawImage(b, x, Math.max(0, hgt - 1), w, 1, x, hgt, w, Math.min(H - hgt, H * 0.15 * S(p)));
    }
  },
  jpeg: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, smooth(0.3, 0.7, p)), n = 6, rowsN = 4, cw = W / n, ch = H / rowsN, r = rng(Math.floor(p * 10) + 61); g.drawImage(t, 0, 0);
    const s = buf('jp', Math.ceil(cw), Math.ceil(ch)), x = g2(s); g.save(); g.imageSmoothingEnabled = false;
    for (let j = 0; j < rowsN; j++) for (let i = 0; i < n; i++) {
      const on = r() < 0.6 * k, f = Math.max(2, Math.round(2 + r() * 12 * k)); if (!on) continue;
      const w = Math.max(1, Math.round(cw / f)), h = Math.max(1, Math.round(ch / f)); x.clearRect(0, 0, s.width, s.height); x.drawImage(t, i * cw, j * ch, cw, ch, 0, 0, w, h); g.drawImage(s, 0, 0, w, h, i * cw, j * ch, cw, ch);
    }
    g.restore();
  },
  invert: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, smooth(0.35, 0.65, p)), r = rng(Math.floor(p * 18) + 71), inv = r() < 0.55 * k, bar = r() < 0.4 * k, y = r() * H, dx = (r() - 0.5) * W * 0.1;
    g.save(); if (inv) g.filter = 'invert(1)'; g.drawImage(t, 0, 0); g.restore();
    if (bar) { const h = H * 0.15; g.save(); g.filter = 'invert(1) hue-rotate(90deg)'; g.drawImage(t, 0, y, W, h, dx, y, W, h); g.restore(); }
  },

  // ======================= distorção e líquido =======================
  wavesV: (g, a, b, p, W, H) => { const t = blend(a, b, W, H, easeIO(p)); black(g, W, H); cols(g, t, W, H, Math.max(1, Math.round(W / 100)), (x) => Math.sin((x / W) * TAU * 3 + p * 16) * H * 0.07 * S(p)); },
  melt: (g, a, b, p, W, H) => {
    g.drawImage(b, 0, 0); const step = Math.max(1, Math.round(W / 100));
    for (let x = 0; x < W; x += step) {
      const u = x / W, d = 0.5 + 0.25 * Math.sin(u * 13.1) + 0.15 * Math.sin(u * 31.7 + 1) + 0.1 * Math.sin(u * 71.3 + 2), q = c01(p * 1.7 - d * 0.7), dy = H * 1.05 * q * q;
      if (dy < H) g.drawImage(a, x, 0, Math.min(step, W - x), H, x, dy, Math.min(step, W - x), H);
    }
  },
  drop: (g, a, b, p, W, H) => { const t = blend(a, b, W, H, easeIO(p)); black(g, W, H); radial(g, t, W, H, (r) => 1 + (0.04 + Math.sin(r * 22 - p * 18) * 0.035) * S(p), 24); },
  bulge: (g, a, b, p, W, H) => { const t = blend(a, b, W, H, easeIO(p)); black(g, W, H); radial(g, t, W, H, (r) => 1 + 0.7 * S(p) * (1 - r) * (1 - r), 18); },
  pinch: (g, a, b, p, W, H) => { const t = blend(a, b, W, H, easeIO(p)); black(g, W, H); radial(g, t, W, H, (r) => 1 - 0.55 * S(p) * (1 - r) * (1 - r), 18); },
  bubble: (g, a, b, p, W, H) => {
    const e = easeIO(p), R = (Math.hypot(W, H) / 2) * 1.05 * e; g.drawImage(a, 0, 0); if (R < 1) return;
    g.save(); g.beginPath(); g.arc(W / 2, H / 2, R, 0, TAU); g.clip(); radial(g, b, W, H, (r) => 1 + 0.35 * (1 - r) * (1 - e), 12, W / 2, H / 2, R); g.restore();
    g.save(); g.strokeStyle = `rgba(255,255,255,${A(0.6 * (1 - e))})`; g.lineWidth = Math.max(1.5, H / 100); g.beginPath(); g.arc(W / 2, H / 2, R, 0, TAU); g.stroke();
    g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,255,255,${A(0.35 * (1 - e))})`; g.beginPath(); g.arc(W / 2 - R * 0.45, H / 2 - R * 0.45, R * 0.12, 0, TAU); g.fill(); g.restore();
  },
  heatHaze: (g, a, b, p, W, H) => { const t = blend(a, b, W, H, easeIO(p)); black(g, W, H); rows(g, t, W, H, Math.max(1, Math.round(H / 120)), (y) => Math.sin((y / H) * TAU * 20 + p * 40) * W * 0.008 * S(p)); },
  water: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, easeIO(p));
    const t2 = tmp('wa', W, H, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); rows(x, t, W, H, Math.max(1, Math.round(H / 80)), (y) => Math.sin((y / H) * TAU * 4 + p * 12) * W * 0.03 * k); });
    black(g, W, H); cols(g, t2, W, H, Math.max(1, Math.round(W / 100)), (x) => Math.sin((x / W) * TAU * 5 + p * 10) * H * 0.03 * k);
  },
  jelly: (g, a, b, p, W, H) => { const k = S(p), w = Math.sin(p * 22) * 0.15 * k; black(g, W, H); put(g, blend(a, b, W, H, easeIO(p)), W / 2, H / 2, 1 + w, 1 - w); },
  funhouse: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, easeIO(p)), n = 40, sw = W / n, ws: number[] = []; let tot = 0;
    for (let i = 0; i < n; i++) { const w = 1 + 0.85 * k * Math.sin((i / n) * TAU * 2 + p * 6); ws.push(w); tot += w; }
    let x = 0; for (let i = 0; i < n; i++) { const dw = (ws[i] / tot) * W; g.drawImage(t, i * sw, 0, sw, H, x, 0, dw + 0.5, H); x += dw; }
  },
  liquidWipe: (g, a, b, p, W, H) => {
    const x0 = lerp(-W * 0.15, W * 1.15, easeIO(p)), amp = W * 0.06;
    reveal(g, a, b, W, H, (m) => {
      m.beginPath(); m.moveTo(-W, -1);
      for (let i = 0; i <= 24; i++) { const y = (i / 24) * H; m.lineTo(x0 + Math.sin((y / H) * TAU * 1.5 + p * 8) * amp + Math.sin((y / H) * TAU * 4 - p * 5) * amp * 0.4, y); }
      m.lineTo(-W, H + 1); m.closePath(); m.fill();
    });
  },

  // ======================= mescla =======================
  additive: dual('lighter'),
  multiply: dual('multiply'),
  screenB: dual('screen'),
  difference: dual('difference'),
  overlayB: dual('overlay'),
  lumaInv: (g, a, b, p, W, H) => {
    const db = g2(b).getImageData(0, 0, W, H).data, t = lerp(-0.1, 1.1, easeIO(p));
    pixels(g, a, b, W, H, (i) => { const j = i * 4, l = (db[j] * 0.3 + db[j + 1] * 0.59 + db[j + 2] * 0.11) / 255; return 1 - smooth(t - 0.08, t + 0.08, l); });
  },
  blobs: (g, a, b, p, W, H) => {
    const n = noise(W, H), t = lerp(-0.08, 1.08, easeIO(p));
    pixels(g, a, b, W, H, (i) => { const x = i % W, y = (i / W) | 0, v = n[((y / 3) | 0) * W + ((x / 3) | 0)]; return smooth(v - 0.04, v + 0.04, t); });
  },
  hue: (g, a, b, p, W, H) => { const t = blend(a, b, W, H, easeIO(p)); g.save(); g.filter = `hue-rotate(${Math.round(360 * easeIO(p))}deg) saturate(${(1 + S(p)).toFixed(2)})`; g.drawImage(t, 0, 0); g.restore(); },
  desat: filterFade((k) => `grayscale(${k.toFixed(2)})`),
  gradWipe: (g, a, b, p, W, H) => { const t = lerp(-0.25, 1.25, easeIO(p)); pixels(g, a, b, W, H, (i) => 1 - smooth(t - 0.2, t + 0.2, ((i % W) / W) * 0.7 + (((i / W) | 0) / H) * 0.3)); },
  sepia: filterFade((k) => `sepia(${k.toFixed(2)}) contrast(${(1 - 0.1 * k).toFixed(2)})`),
  negative: filterFade((k) => `invert(${k.toFixed(2)})`),

  // ======================= formas =======================
  triangle: (g, a, b, p, W, H) => {
    const s = easeIO(p) * Math.hypot(W, H) * 1.6;
    reveal(g, a, b, W, H, (m) => { m.beginPath(); for (let i = 0; i < 3; i++) { const an = -Math.PI / 2 + (i * TAU) / 3 + p * 0.6; m.lineTo(W / 2 + Math.cos(an) * s, H / 2 + Math.sin(an) * s); } m.closePath(); m.fill(); });
  },
  dots: (g, a, b, p, W, H) => {
    const n = 10, cw = W / n, rowsN = Math.ceil(H / cw);
    reveal(g, a, b, W, H, (m) => { for (let j = 0; j < rowsN; j++) for (let i = 0; i < n; i++) { const r = cw * 0.75 * easeOut(c01(p * 1.7 - ((i / n + j / rowsN) / 2) * 0.7)); if (r > 0.2) { m.beginPath(); m.arc(i * cw + cw / 2, j * cw + cw / 2, r, 0, TAU); m.fill(); } } });
  },
  chevron: (g, a, b, p, W, H) => {
    const x = lerp(-H * 0.1, W + H * 0.7, easeIO(p)), d = H * 0.5;
    reveal(g, a, b, W, H, (m) => { m.beginPath(); m.moveTo(-d - 2, 0); m.lineTo(x - d, 0); m.lineTo(x, H / 2); m.lineTo(x - d, H); m.lineTo(-d - 2, H); m.closePath(); m.fill(); });
    g.save(); g.strokeStyle = `rgba(255,255,255,${A(0.6 * S(p))})`; g.lineWidth = Math.max(1.5, H * 0.015);
    for (let i = 1; i <= 2; i++) { const xx = x + i * H * 0.12; g.beginPath(); g.moveTo(xx - d, 0); g.lineTo(xx, H / 2); g.lineTo(xx - d, H); g.stroke(); }
    g.restore();
  },
  plus: (g, a, b, p, W, H) => {
    const e = easeIO(p), th = e * maxD(W, H) * 1.05, len = Math.hypot(W, H) * Math.min(1, e * 2.5);
    reveal(g, a, b, W, H, (m) => { m.translate(W / 2, H / 2); m.rotate((Math.PI / 4) * (1 - e)); m.fillRect(-len, -th / 2, len * 2, th); m.fillRect(-th / 2, -len, th, len * 2); });
  },
  rings: (g, a, b, p, W, H) => {
    const R = Math.hypot(W, H) / 2, n = 6, w = R / n;
    reveal(g, a, b, W, H, (m) => { for (let i = 0; i < n; i++) { const lw = w * easeIO(c01(p * 1.6 - (i / n) * 0.6)); if (lw < 0.2) continue; m.lineWidth = lw + 0.8; m.beginPath(); m.arc(W / 2, H / 2, i * w + w / 2, 0, TAU); m.stroke(); } });
  },
  polySpin: (g, a, b, p, W, H) => {
    const e = easeIO(p), r = e * Math.hypot(W, H) * 0.56;
    reveal(g, a, b, W, H, (m) => { m.beginPath(); for (let i = 0; i < 8; i++) { const an = (i * TAU) / 8 + e * Math.PI; m.lineTo(W / 2 + Math.cos(an) * r, H / 2 + Math.sin(an) * r); } m.closePath(); m.fill(); });
  },

  // ======================= mosaicos e grades =======================
  tilesFly: (g, a, b, p, W, H) => {
    const { cw, ch, list } = cells(W, H, 8), r = rng(81); g.drawImage(b, 0, 0);
    for (const c of list) {
      const d = r(), vx = (r() - 0.5) * 2, vy = (r() - 0.7) * 2, vr = (r() - 0.5) * 4, q = c01(p * 1.6 - d * 0.6); if (q >= 1) continue;
      const e = q * q; g.save(); g.globalAlpha = 1 - q; g.translate(c.x + cw / 2 + vx * W * 0.6 * e, c.y + ch / 2 + vy * H * 0.6 * e + H * 0.5 * e * e); g.rotate(vr * e); g.scale(1 - 0.5 * e, 1 - 0.5 * e);
      g.drawImage(a, c.x, c.y, cw, ch, -cw / 2, -ch / 2, cw + 0.5, ch + 0.5); g.restore();
    }
  },
  tilesDrop: (g, a, b, p, W, H) => {
    const { cw, ch, rows: rn, list } = cells(W, H, 8), r = rng(82); g.drawImage(a, 0, 0);
    for (const c of list) { const d = ((rn - 1 - c.j) / rn) * 0.6 + r() * 0.25, q = c01((p - d * 0.6) / 0.4); if (q <= 0) continue; g.drawImage(b, c.x, c.y, cw, ch, c.x, c.y - (1 - bounceOut(q)) * H * 1.1, cw + 0.5, ch + 0.5); }
  },
  puzzle: (g, a, b, p, W, H) => {
    const { cw, ch, list } = cells(W, H, 6), r = rng(83), tab = Math.min(cw, ch) * 0.18; g.drawImage(a, 0, 0);
    for (const c of list) {
      const d = r(), rot = (r() - 0.5) * 1.2, q = easeOut(c01((p - d * 0.6) / 0.4)); if (q <= 0) continue;
      g.save(); g.translate(c.x + cw / 2, c.y + ch / 2); g.rotate((1 - q) * rot); g.scale(q, q);
      g.beginPath(); g.rect(-cw / 2, -ch / 2, cw, ch); g.moveTo(cw / 2 + tab, 0); g.arc(cw / 2, 0, tab, 0, TAU); g.moveTo(tab, ch / 2); g.arc(0, ch / 2, tab, 0, TAU);
      g.save(); g.clip(); g.drawImage(b, -c.x - cw / 2, -c.y - ch / 2); g.restore();
      g.strokeStyle = `rgba(0,0,0,${A(0.4 * (1 - q))})`; g.lineWidth = 1 / Math.max(q, 0.2); g.stroke(); g.restore();
    }
  },
  pixelRain: (g, a, b, p, W, H) => {
    const n = 16, cw = W / n, r = rng(84); g.drawImage(a, 0, 0);
    for (let i = 0; i < n; i++) { const d = r(), q = c01((p - d * 0.55) / 0.45); if (q <= 0) continue; g.drawImage(b, i * cw, 0, cw, H, i * cw, -H * (1 - q * q), cw + 0.5, H); }
  },
  diagGrow: (g, a, b, p, W, H) => {
    const { cw, ch, rows: rn, list } = cells(W, H, 10);
    reveal(g, a, b, W, H, (m) => { for (const c of list) { const q = easeIO(c01(p * 1.7 - ((c.i / 10 + c.j / rn) / 2) * 0.7)); if (q > 0) m.fillRect(c.x + (cw / 2) * (1 - q), c.y + (ch / 2) * (1 - q), cw * q + 0.6, ch * q + 0.6); } });
  },
  randomSwap: (g, a, b, p, W, H) => {
    const { cw, ch, list } = cells(W, H, 10), r = rng(85); g.drawImage(a, 0, 0);
    for (const c of list) {
      const th = 0.05 + r() * 0.85; if (p <= th) continue;
      g.drawImage(b, c.x, c.y, cw, ch, c.x, c.y, cw, ch); const f = 1 - (p - th) / 0.1; if (f > 0) { g.fillStyle = `rgba(255,255,255,${A(0.7 * f)})`; g.fillRect(c.x, c.y, cw, ch); }
    }
  },
  shrinkGrow: (g, a, b, p, W, H) => {
    const { cw, ch, list } = cells(W, H, 8), R = Math.hypot(W, H) / 2; black(g, W, H);
    for (const c of list) {
      const d = Math.hypot(c.x + cw / 2 - W / 2, c.y + ch / 2 - H / 2) / R, t = c01((p - d * 0.3) / 0.7), first = t < 0.5, s = easeIO(first ? 1 - t * 2 : t * 2 - 1); if (s <= 0.01) continue;
      g.drawImage(first ? a : b, c.x, c.y, cw, ch, c.x + (cw / 2) * (1 - s), c.y + (ch / 2) * (1 - s), cw * s + 0.5, ch * s + 0.5);
    }
  },
  tilesRotate: (g, a, b, p, W, H) => {
    const { cw, ch, rows: rn, list } = cells(W, H, 8); black(g, W, H);
    for (const c of list) {
      const q = easeIO(c01(p * 1.6 - ((c.i + c.j) / (8 + rn)) * 0.6)), first = q < 0.5, s = 1 - Math.sin(q * Math.PI) * 0.5;
      g.save(); g.translate(c.x + cw / 2, c.y + ch / 2); g.rotate(first ? q * Math.PI : (q - 1) * Math.PI); g.scale(s, s); g.drawImage(first ? a : b, c.x, c.y, cw, ch, -cw / 2, -ch / 2, cw + 0.5, ch + 0.5); g.restore();
    }
  },
  triMosaic: (g, a, b, p, W, H) => {
    const { cw, ch, list } = cells(W, H, 8), r = rng(86); g.drawImage(a, 0, 0);
    for (const c of list) for (let t = 0; t < 2; t++) {
      const q = easeOut(c01((p - r() * 0.6) / 0.4)); if (q <= 0) continue;
      const pts = t ? [[c.x, c.y], [c.x + cw, c.y], [c.x, c.y + ch]] : [[c.x + cw, c.y], [c.x + cw, c.y + ch], [c.x, c.y + ch]];
      const mx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3, my = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
      g.save(); g.beginPath(); for (const [x, y] of pts) g.lineTo(mx + (x - mx) * q * 1.04, my + (y - my) * q * 1.04); g.closePath(); g.clip(); g.drawImage(b, 0, 0); g.restore();
    }
  },
  slidePuzzle: (g, a, b, p, W, H) => {
    const n = 6, sh = H / n;
    for (let i = 0; i < n; i++) { const q = easeIO(c01(p * 1.5 - (i / n) * 0.5)), dir = i % 2 ? 1 : -1, y = i * sh; g.drawImage(a, 0, y, W, sh, dir * W * q, y, W, sh + 0.5); g.drawImage(b, 0, y, W, sh, dir * W * (q - 1), y, W, sh + 0.5); }
  },
  blocksBuild: (g, a, b, p, W, H) => {
    const { cw, ch, rows: rn, list } = cells(W, H, 8), r = rng(87); g.drawImage(a, 0, 0);
    for (const c of list) { const d = (rn - 1 - c.j + r() * 0.9) / rn, q = c01((p - d * 0.65) / 0.3); if (q <= 0) continue; g.save(); g.globalAlpha = c01(q * 2); g.drawImage(b, c.x, c.y, cw, ch, c.x, c.y - (1 - q) * (1 - q) * ch * 3, cw + 0.5, ch + 0.5); g.restore(); }
  },

  // ======================= tela dividida =======================
  split2V: (g, a, b, p, W, H) => { const e = easeIO(p); g.drawImage(a, 0, 0); g.drawImage(b, 0, 0, W / 2, H, 0, -H * (1 - e), W / 2, H); g.drawImage(b, W / 2, 0, W / 2, H, W / 2, H * (1 - e), W / 2, H); },
  split2H: (g, a, b, p, W, H) => { const e = easeIO(p); g.drawImage(a, 0, 0); g.drawImage(b, 0, 0, W, H / 2, -W * (1 - e), 0, W, H / 2); g.drawImage(b, 0, H / 2, W, H / 2, W * (1 - e), H / 2, W, H / 2); },
  split3: (g, a, b, p, W, H) => { const sw = W / 3; g.drawImage(a, 0, 0); for (let i = 0; i < 3; i++) { const q = easeIO(c01(p * 1.4 - i * 0.2)); g.drawImage(b, i * sw, 0, sw, H, i * sw, (i % 2 ? 1 : -1) * H * (1 - q), sw + 0.5, H); } },
  split4: (g, a, b, p, W, H) => {
    g.drawImage(a, 0, 0);
    [[0, 0], [1, 1], [1, 0], [0, 1]].forEach(([qx, qy], k) => { const e = easeIO(c01(p * 1.3 - k * 0.1)); g.drawImage(b, qx * W / 2, qy * H / 2, W / 2, H / 2, qx * W / 2 + (qx ? 1 : -1) * (W / 2) * (1 - e), qy * H / 2 + (qy ? 1 : -1) * (H / 2) * (1 - e), W / 2 + 0.5, H / 2 + 0.5); });
  },
  colsStagger: (g, a, b, p, W, H) => { const n = 6, sw = W / n; g.drawImage(a, 0, 0); for (let i = 0; i < n; i++) { const q = easeOut(c01(p * 1.6 - (i / n) * 0.6)); g.drawImage(b, i * sw, 0, sw, H, i * sw, -H * (1 - q), sw + 0.5, H); } },
  rowsStagger: (g, a, b, p, W, H) => { const n = 6, sh = H / n; g.drawImage(a, 0, 0); for (let i = 0; i < n; i++) { const q = easeOut(c01(p * 1.6 - (i / n) * 0.6)); g.drawImage(b, 0, i * sh, W, sh, (i % 2 ? 1 : -1) * W * (1 - q), i * sh, W, sh + 0.5); } },
  panelsOut: (g, a, b, p, W, H) => { const sw = W / 3; g.drawImage(b, 0, 0); for (let i = 0; i < 3; i++) { const q = easeIn(c01(p * 1.4 - i * 0.2)); g.drawImage(a, i * sw, 0, sw, H, i * sw, (i % 2 ? 1 : -1) * H * q, sw + 0.5, H); } },
  diagSplit: (g, a, b, p, W, H) => {
    const L = Math.hypot(W, H), d = L * 0.6 * easeIO(p), nx = H / L, ny = W / L; g.drawImage(b, 0, 0);
    for (const s of [1, -1]) {
      g.save(); g.translate(s * nx * d, -s * ny * d); g.beginPath();
      if (s > 0) { g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, H); } else { g.moveTo(0, 0); g.lineTo(0, H); g.lineTo(W, H); }
      g.closePath(); g.clip(); g.drawImage(a, 0, 0); g.restore();
    }
  },
  grid9: (g, a, b, p, W, H) => {
    const cw = W / 3, ch = H / 3; g.drawImage(a, 0, 0);
    [4, 0, 8, 2, 6, 1, 7, 3, 5].forEach((k, idx) => { const i = k % 3, j = (k / 3) | 0, s = backOut(c01((p - idx * 0.07) / 0.4)); if (s <= 0) return; g.save(); g.translate(i * cw + cw / 2, j * ch + ch / 2); g.scale(s, s); g.drawImage(b, i * cw, j * ch, cw, ch, -cw / 2, -ch / 2, cw + 0.5, ch + 0.5); g.restore(); });
  },
  stripPush: (g, a, b, p, W, H) => {
    const n = 8, sw = W / n;
    for (let i = 0; i < n; i++) { const q = easeIO(c01(p * 1.5 - (i / n) * 0.5)), dir = i % 2 ? 1 : -1; g.drawImage(a, i * sw, 0, sw, H, i * sw, dir * H * q, sw + 0.5, H); g.drawImage(b, i * sw, 0, sw, H, i * sw, dir * H * (q - 1), sw + 0.5, H); }
  },
  crossOut: (g, a, b, p, W, H) => {
    const e = easeIn(p); black(g, W, H); put(g, b, W / 2, H / 2, 0.9 + 0.1 * easeIO(p));
    for (const [qx, qy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g.drawImage(a, qx * W / 2, qy * H / 2, W / 2, H / 2, qx * W / 2 + (qx ? 1 : -1) * (W / 2) * e, qy * H / 2 + (qy ? 1 : -1) * (H / 2) * e, W / 2 + 0.5, H / 2 + 0.5);
  },

  // ======================= partículas =======================
  sand: (g, a, b, p, W, H) => {
    g.drawImage(b, 0, 0); const s = grainOf(W, H), r = rng(91);
    for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) {
      const d = (x / W) * 0.65 + r() * 0.35, rx = r(), ry = r(), q = c01((p - d * 0.6) / 0.4); if (q >= 1) continue;
      if (q <= 0) { g.drawImage(a, x, y, s, s, x, y, s, s); continue; }
      g.globalAlpha = 1 - q; g.drawImage(a, x, y, s, s, x + q * q * W * (0.3 + rx * 0.4), y - q * H * (0.15 + ry * 0.3) + Math.sin(q * 6 + rx * 6) * s * 2, s, s); g.globalAlpha = 1;
    }
  },
  dust: (g, a, b, p, W, H) => {
    g.drawImage(b, 0, 0); const s = grainOf(W, H), r = rng(92);
    for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) {
      const d = (1 - x / W) * 0.6 + r() * 0.4, rx = r(), ry = r(), q = c01((p - d * 0.6) / 0.4); if (q >= 1) continue;
      if (q <= 0) { g.drawImage(a, x, y, s, s, x, y, s, s); continue; }
      g.globalAlpha = 1 - q; g.drawImage(a, x, y, s, s, x - q * W * (0.4 + rx * 0.5), y - q * H * 0.4 * ry + Math.sin(q * 9 + ry * 9) * s * 3, s * (1 - q * 0.5), s * (1 - q * 0.5)); g.globalAlpha = 1;
    }
  },
  explode: (g, a, b, p, W, H) => {
    g.drawImage(b, 0, 0); const s = grainOf(W, H) * 2, r = rng(93), R = Math.hypot(W, H) / 2;
    for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) {
      const dx = x + s / 2 - W / 2, dy = y + s / 2 - H / 2, dist = Math.hypot(dx, dy) / R, sp = 0.6 + r() * 0.8, q = c01((p - dist * 0.3) / 0.7); if (q >= 1) continue;
      const e = easeIn(q) * 1.5; g.globalAlpha = 1 - q; g.drawImage(a, x, y, s, s, x + dx * e * sp * 2, y + dy * e * sp * 2, s, s); g.globalAlpha = 1;
    }
  },
  assemble: (g, a, b, p, W, H) => {
    black(g, W, H); g.save(); g.globalAlpha = 1 - smooth(0.2, 0.8, p); g.drawImage(a, 0, 0); g.restore();
    const s = grainOf(W, H) * 2, r = rng(94);
    for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) {
      const d = r(), an = r() * TAU, dd = 0.3 + r() * 0.7, q = c01((p - d * 0.6) / 0.4); if (q <= 0) continue;
      const k = 1 - easeOut(q); g.globalAlpha = c01(q * 2); g.drawImage(b, x, y, s, s, x + Math.cos(an) * W * dd * k, y + Math.sin(an) * H * dd * k, s + 0.5, s + 0.5); g.globalAlpha = 1;
    }
  },
  sparks: (g, a, b, p, W, H) => {
    fade(g, a, b, smooth(0.3, 0.7, p)); const k = S(p); if (k < 0.02) return;
    const r = rng(95), R = Math.hypot(W, H) * 0.6; g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineWidth = Math.max(1, W / 220);
    for (let i = 0; i < 70; i++) {
      const an = r() * TAU, sp = 0.3 + r() * 0.9, d0 = r() * 0.3, gc = (150 + r() * 90) | 0, q = c01((p - d0) / 0.7); if (q <= 0 || q >= 1) continue;
      const rr = R * sp * easeOut(q), x = W / 2 + Math.cos(an) * rr, y = H / 2 + Math.sin(an) * rr + H * 0.3 * q * q, len = Math.max(2, W * 0.04 * (1 - q));
      g.strokeStyle = `rgba(255,${gc},60,${A(1 - q)})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.cos(an) * len, y - Math.sin(an) * len); g.stroke();
    }
    g.restore();
  },
  confetti: (g, a, b, p, W, H) => {
    fade(g, a, b, smooth(0.35, 0.75, p)); g.globalAlpha = 1 - smooth(0.8, 1, p); const r = rng(96), C = ['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#facc15'];
    for (let i = 0; i < 90; i++) {
      const x0 = r() * W, d = r() * 0.5, sp = 0.8 + r() * 0.6, c = C[(r() * 6) | 0], sz = Math.max(2, W * 0.018 * (0.6 + r())), y = (p * 1.8 - d * 1.2) * H * sp - H * 0.05;
      if (y < -sz || y > H + sz) continue;
      g.save(); g.translate(x0 + Math.sin(p * 8 + i) * W * 0.03, y); g.rotate(p * 6 + i); g.fillStyle = c; g.fillRect(-sz / 2, -sz * 0.3, sz * Math.max(0.15, Math.abs(Math.cos(p * 12 + i))), sz * 0.6); g.restore();
    }
  },
  snow: (g, a, b, p, W, H) => {
    fade(g, a, b, easeIO(p)); const k = S(p), r = rng(97); if (k < 0.02) return; g.fillStyle = `rgba(255,255,255,${A(0.9 * k)})`;
    for (let i = 0; i < 120; i++) { const x0 = r() * W, y0 = r(), sp = 0.4 + r() * 0.8, sz = Math.max(0.8, Math.min(W, H) * 0.012 * (0.5 + r())), y = (((y0 + p * sp * 1.2) % 1.1) - 0.05) * H; g.beginPath(); g.arc(x0 + Math.sin(p * 5 + i) * W * 0.02, y, sz, 0, TAU); g.fill(); }
  },
  smoke: (g, a, b, p, W, H) => {
    const r = rng(98), R = maxD(W, H);
    reveal(g, a, b, W, H, (m) => { for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * H, d = r() * 0.55, rad = R * 0.32 * easeOut(c01((p - d) / 0.45)); if (rad < 0.5) continue; m.beginPath(); m.arc(x, y, rad, 0, TAU); m.fill(); } }, R * 0.04, p);
  },
  bubbles: (g, a, b, p, W, H) => {
    const r = rng(99), R = maxD(W, H);
    const list = Array.from({ length: 24 }, () => ({ x: r() * W, d: r() * 0.5, rad: R * (0.12 + r() * 0.18), ph: r() * 6 })).map((o) => {
      const q = c01((p - o.d) / 0.5); return { q, x: o.x + Math.sin(q * 6 + o.ph) * W * 0.04, y: H * (1.15 - q) + o.rad * (1 - q), r: o.rad * easeOut(q) * 1.4 };
    });
    reveal(g, a, b, W, H, (m) => { for (const o of list) if (o.r > 0.5) { m.beginPath(); m.arc(o.x, o.y, o.r, 0, TAU); m.fill(); } }, 0, p);
    g.save(); g.lineWidth = Math.max(1, H / 140);
    for (const o of list) if (o.r > 0.5 && o.q < 1) { g.strokeStyle = `rgba(255,255,255,${A(0.6 * (1 - o.q))})`; g.beginPath(); g.arc(o.x, o.y, o.r, 0, TAU); g.stroke(); }
    g.restore();
  },
  starburst: (g, a, b, p, W, H) => {
    reveal(g, a, b, W, H, (m) => { m.beginPath(); m.arc(W / 2, H / 2, (Math.hypot(W, H) / 2) * easeIO(p) * 1.02, 0, TAU); m.fill(); });
    const k = S(p), r = rng(100), R = Math.hypot(W, H) * 0.55 * easeOut(p); g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,240,180,${A(k)})`;
    for (let i = 0; i < 36; i++) { const an = r() * TAU, sp = 0.5 + r() * 0.8, sz = Math.max(1.5, Math.min(W, H) * 0.03 * (0.5 + r())); g.beginPath(); starPath(g, W / 2 + Math.cos(an) * R * sp, H / 2 + Math.sin(an) * R * sp, sz, p * 4); g.fill(); }
    g.restore();
  },
  fireflies: (g, a, b, p, W, H) => {
    fade(g, a, b, easeIO(p)); const k = S(p), r = rng(101); if (k < 0.02) return; g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 40; i++) {
      const x = (r() + Math.sin(p * 3 + i) * 0.08) * W, y = (r() + Math.cos(p * 2.5 + i * 1.3) * 0.08) * H, fl = 0.5 + 0.5 * Math.sin(p * 20 + i * 2), rad = Math.max(2, Math.min(W, H) * 0.04);
      const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(220,255,120,${A(k * fl)})`); gr.addColorStop(1, 'rgba(220,255,120,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    g.restore();
  },
  magic: (g, a, b, p, W, H) => {
    const x = lerp(-W * 0.2, W * 1.2, easeIO(p));
    reveal(g, a, b, W, H, (m) => { m.beginPath(); m.moveTo(-W, 0); m.lineTo(x + H * 0.3, 0); m.lineTo(x - H * 0.3, H); m.lineTo(-W, H); m.fill(); }, W * 0.05, p);
    const r = rng(Math.floor(p * 30) + 102); g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 40; i++) { const yy = r() * H, xx = x + H * 0.3 - (yy / H) * H * 0.6 + (r() - 0.5) * W * 0.12, sz = Math.max(1, Math.min(W, H) * 0.02 * r()), hue = (40 + r() * 200) | 0; g.fillStyle = `hsla(${hue},100%,80%,${A(S(p) * 0.9)})`; g.beginPath(); starPath(g, xx, yy, sz * 2, 0); g.fill(); }
    g.restore();
  },

  // ======================= elementos da natureza =======================
  fire: (g, a, b, p, W, H) => {
    const n = noise(W, H), t = lerp(-0.1, 1.25, easeIO(p)), v = (i: number) => (1 - ((i / W) | 0) / H) * 0.75 + n[i] * 0.4;
    pixels(g, a, b, W, H, (i) => (v(i) < t ? 1 : 0), (i) => { const d = t - v(i); if (d < 0 || d > 0.1) return null; const k = 1 - d / 0.1; return [255, 90 + 140 * k, 20 * k, k]; });
  },
  waterRise: (g, a, b, p, W, H) => {
    const lvl = lerp(H * 1.1, -H * 0.15, easeIO(p)), amp = H * 0.04, k = S(p);
    const path = (m: G) => { m.beginPath(); m.moveTo(0, H * 2); for (let i = 0; i <= 24; i++) { const x = (i / 24) * W; m.lineTo(x, lvl + Math.sin((x / W) * TAU * 2 + p * 10) * amp + Math.sin((x / W) * TAU * 5 - p * 7) * amp * 0.4); } m.lineTo(W, H * 2); m.closePath(); };
    reveal(g, a, b, W, H, (m) => { path(m); m.fill(); });
    g.save(); path(g); g.clip(); const gr = g.createLinearGradient(0, lvl - amp, 0, lvl + H * 0.25); gr.addColorStop(0, `rgba(80,180,255,${A(0.45 * k)})`); gr.addColorStop(1, 'rgba(30,100,200,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
    g.save(); g.strokeStyle = `rgba(255,255,255,${A(0.7 * k)})`; g.lineWidth = Math.max(1, H / 120); path(g); g.stroke(); g.restore();
  },
  lightning: (g, a, b, p, W, H) => {
    g.drawImage(p < 0.5 ? a : b, 0, 0); const k = c01(1 - Math.abs(p - 0.5) * 3.5); over(g, '#dfe9ff', k * 0.85, W, H); if (k < 0.05) return;
    const r = rng(Math.floor(p * 8) + 103); g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(200,220,255,0.95)'; g.shadowColor = '#9cf'; g.shadowBlur = Math.max(4, W * 0.03); g.lineWidth = Math.max(1.5, W / 120);
    let x = W * (0.3 + r() * 0.4), y = 0; g.beginPath(); g.moveTo(x, y); while (y < H) { y += H * (0.05 + r() * 0.08); x += (r() - 0.5) * W * 0.12; g.lineTo(x, y); } g.stroke(); g.restore();
  },
  frost: (g, a, b, p, W, H) => {
    const n = noise(W, H), t = lerp(-0.1, 1.15, easeIO(p)), m = Math.min(W, H) / 2;
    const v = (i: number) => { const x = i % W, y = (i / W) | 0; return (Math.min(x, W - x, y, H - y) / m) * 0.7 + n[i] * 0.4; };
    pixels(g, a, b, W, H, (i) => (v(i) < t ? 1 : 0), (i) => { const d = t - v(i); if (d < 0 || d > 0.08) return null; const k = 1 - d / 0.08; return [200, 230, 255, k * 0.9]; });
  },
  mist: (g, a, b, p, W, H) => { const n = noise(W, H), t = lerp(-0.3, 1.3, easeIO(p)); pixels(g, a, b, W, H, (i) => smooth(n[i] - 0.25, n[i] + 0.25, t)); over(g, '#d8dde3', 0.45 * S(p), W, H); },
  lava: (g, a, b, p, W, H) => {
    const n = noise(W, H), t = lerp(-0.1, 1.15, easeIO(p)), v = (i: number) => n[(((i / W) | 0) / 3 | 0) * W + (((i % W) / 3) | 0)];
    pixels(g, a, b, W, H, (i) => (v(i) < t ? 1 : 0), (i) => { const d = Math.abs(v(i) - t); if (d > 0.07) return null; const k = 1 - d / 0.07; return [255, 60 + 120 * k, 10, k]; });
  },
  wind: (g, a, b, p, W, H) => {
    const e = easeIO(p), n = 12, sh = H / n, r = rng(104); g.drawImage(a, 0, 0);
    for (let i = 0; i < n; i++) { const x = W * c01(e * 1.5 - r() * 0.5); if (x > 0.5) g.drawImage(b, 0, i * sh, x, sh, 0, i * sh, x, sh + 0.5); }
    const rr = rng(Math.floor(p * 20) + 105); g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(255,255,255,${A(0.35 * S(p))})`; g.lineWidth = 1;
    for (let i = 0; i < 14; i++) { const y = rr() * H, x0 = rr() * W, len = W * (0.1 + rr() * 0.3); g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + len, y); g.stroke(); }
    g.restore();
  },
  rain: (g, a, b, p, W, H) => {
    const r = rng(106), R = maxD(W, H), drops = Array.from({ length: 60 }, () => ({ x: r() * W, y: r() * H, d: r() * 0.6, s: 0.08 + r() * 0.12 }));
    reveal(g, a, b, W, H, (m) => { for (const o of drops) { const q = easeOut(c01((p - o.d) / 0.4)); if (q <= 0) continue; m.beginPath(); m.ellipse(o.x, o.y + q * H * 0.05, R * o.s * q * 1.2, R * o.s * q * 1.35, 0, 0, TAU); m.fill(); } }, R * 0.01, p);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const o of drops) { const q = c01((p - o.d) / 0.4); if (q <= 0 || q >= 1) continue; g.fillStyle = `rgba(255,255,255,${A(0.35 * (1 - q))})`; g.beginPath(); g.arc(o.x - R * o.s * q * 0.4, o.y - R * o.s * q * 0.4, Math.max(0.8, R * o.s * q * 0.2), 0, TAU); g.fill(); }
    g.restore();
  },
  sandstorm: (g, a, b, p, W, H) => {
    const k = S(p); fade(g, a, b, smooth(0.35, 0.65, p)); over(g, '#c2965a', 0.65 * k, W, H);
    const r = rng(Math.floor(p * 30) + 107); g.fillStyle = `rgba(255,230,190,${A(0.5 * k)})`; for (let i = 0, n = Math.round(160 * k); i < n; i++) g.fillRect(r() * W, r() * H, Math.max(2, W * 0.03 * r()), 1);
  },
  quake: (g, a, b, p, W, H) => {
    const k = S(p), r = rng(Math.floor(p * 45) + 108), m = Math.min(W, H) * 0.06 * k; black(g, W, H);
    g.save(); g.translate((r() - 0.5) * 2 * m, (r() - 0.5) * 2 * m); g.drawImage(p < 0.55 ? a : b, 0, 0);
    if (p < 0.55) {
      const rc = rng(109), q = c01(p / 0.5); g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineWidth = Math.max(1, W / 150);
      for (let c = 0; c < 5; c++) {
        const an = rc() * TAU, steps = Array.from({ length: 8 }, () => an + (rc() - 0.5) * 1.2); let x = W / 2, y = H / 2; g.beginPath(); g.moveTo(x, y);
        for (let s = 0; s < steps.length * q; s++) { x += Math.cos(steps[s]) * W * 0.08; y += Math.sin(steps[s]) * H * 0.08; g.lineTo(x, y); }
        g.stroke();
      }
    }
    g.restore();
  },
  electric: (g, a, b, p, W, H) => {
    const n = noise(W, H), t = lerp(-0.1, 1.15, easeIO(p)), fl = 0.7 + 0.3 * Math.sin(p * 90);
    pixels(g, a, b, W, H, (i) => (n[i] < t ? 1 : 0), (i) => { const d = Math.abs(n[i] - t); if (d > 0.05) return null; const k = (1 - d / 0.05) * fl; return [120 + 100 * k, 200, 255, k]; });
  },

  // ======================= pinceladas =======================
  brushH: brush((W, H) => { const lw = (H / 4) * 1.45; return { pts: zigPath(W, H, 4, false, lw), lw }; }),
  brushV: brush((W, H) => { const lw = (W / 5) * 1.45; return { pts: zigPath(W, H, 5, true, lw), lw }; }),
  brushDiag: brush((W, H) => {
    const n = 5, s = (W + H) / n, lw = (s / Math.SQRT2) * 1.5, pts: [number, number][] = [];
    for (let i = 0; i < n; i++) { const c = -H + (i + 0.5) * s, p0: [number, number] = [c - lw, H + lw], p1: [number, number] = [c + H + lw, -lw]; if (i % 2) pts.push(p1, p0); else pts.push(p0, p1); }
    return { pts, lw };
  }),
  spray: (g, a, b, p, W, H) => {
    const r = rng(111), R = maxD(W, H), N = 700, lim = N * easeIO(p) * 1.05;
    reveal(g, a, b, W, H, (m) => { for (let i = 0; i < N; i++) { const x = ((i / N) * 1.15 - 0.075) * W + (r() - 0.5) * W * 0.12, y = r() * H, rad = R * (0.01 + r() * 0.05); if (i < lim) { m.beginPath(); m.arc(x, y, rad, 0, TAU); m.fill(); } } }, 0.8, p);
  },
  scribble: (g, a, b, p, W, H) => {
    const r = rng(112), pts: [number, number][] = []; for (let i = 0; i < 14; i++) pts.push([i % 2 ? W * (0.9 + r() * 0.25) : W * (0.1 - r() * 0.25), (i / 13) * H]);
    reveal(g, a, b, W, H, (m) => { m.lineWidth = H / 5; zig(m, pts, easeIO(p) * 1.02); }, 0.5, p);
  },
  roller: (g, a, b, p, W, H) => { const n = noise(W, H), t = lerp(-0.12, 1.12, easeIO(p)); pixels(g, a, b, W, H, (i) => ((i % W) / W + (n[i] - 0.5) * 0.15 < t ? 1 : 0)); },
  watercolor: (g, a, b, p, W, H) => {
    const r = rng(113), R = maxD(W, H);
    reveal(g, a, b, W, H, (m) => {
      for (let i = 0; i < 18; i++) {
        const x = r() * W, y = r() * H, d = r() * 0.5, rad = R * (0.15 + r() * 0.2), q = easeOut(c01((p - d) / 0.5)); if (q <= 0) continue;
        m.globalAlpha = 0.55; for (let k = 0; k < 3; k++) { m.beginPath(); m.arc(x + (k - 1) * rad * 0.2 * q, y + (((k * 7) % 3) - 1) * rad * 0.15 * q, rad * q * (0.8 + k * 0.15), 0, TAU); m.fill(); }
      }
    }, R * 0.03, p);
  },
  splatter: (g, a, b, p, W, H) => {
    const r = rng(114), R = maxD(W, H);
    const sp = Array.from({ length: 7 }, () => ({ x: r() * W, y: r() * H, d: r() * 0.45, rad: R * (0.18 + r() * 0.16), spikes: Array.from({ length: 9 }, () => ({ an: r() * TAU, l: 1.2 + r() * 0.8, w: 0.12 + r() * 0.1 })), drops: Array.from({ length: 6 }, () => ({ an: r() * TAU, dd: 1.3 + r() * 0.9, s: 0.06 + r() * 0.08 })) }));
    reveal(g, a, b, W, H, (m) => {
      for (const o of sp) {
        const q = easeOut(c01((p - o.d) / 0.4)); if (q <= 0) continue; const rr = o.rad * q;
        m.beginPath(); m.arc(o.x, o.y, rr, 0, TAU); m.fill();
        for (const s of o.spikes) { m.beginPath(); m.moveTo(o.x + Math.cos(s.an - s.w) * rr * 0.9, o.y + Math.sin(s.an - s.w) * rr * 0.9); m.lineTo(o.x + Math.cos(s.an) * rr * s.l, o.y + Math.sin(s.an) * rr * s.l); m.lineTo(o.x + Math.cos(s.an + s.w) * rr * 0.9, o.y + Math.sin(s.an + s.w) * rr * 0.9); m.fill(); }
        for (const d of o.drops) { m.beginPath(); m.arc(o.x + Math.cos(d.an) * rr * d.dd, o.y + Math.sin(d.an) * rr * d.dd, rr * d.s, 0, TAU); m.fill(); }
      }
    }, 0, p);
  },
  spiralStroke: (g, a, b, p, W, H) => {
    const R = Math.hypot(W, H) / 2, turns = 3.2, lw = (R / turns) * 1.25, pts: [number, number][] = [];
    for (let i = 0; i <= 120; i++) { const t = i / 120, an = t * turns * TAU, rr = t * R * 1.05; pts.push([W / 2 + Math.cos(an) * rr, H / 2 + Math.sin(an) * rr]); }
    reveal(g, a, b, W, H, (m) => { m.lineWidth = lw; zig(m, pts, easeIO(p) * 1.01); }, 0.5, p);
  },
  dryBrush: (g, a, b, p, W, H) => {
    const r = rng(115), bristles = Array.from({ length: 14 }, () => ({ o: r() - 0.5, w: 0.05 + r() * 0.1, lag: r() * 0.12 })), lw = (H / 4) * 1.3, pts = zigPath(W, H, 4, false, lw), e = easeIO(p);
    reveal(g, a, b, W, H, (m) => {
      for (const s of bristles) { m.lineWidth = lw * s.w * 1.6; m.save(); m.translate(0, s.o * lw * 0.9); zig(m, pts, e * 1.05 - s.lag); m.restore(); }
      m.globalAlpha = smooth(0.6, 1, p); m.lineWidth = lw; zig(m, pts, e);
    }, 0, p);
  },
  chalk: (g, a, b, p, W, H) => {
    const lw = (H / 4) * 1.35, pts = zigPath(W, H, 4, false, lw), mk = mask(W, H, (m) => { m.lineWidth = lw; zig(m, pts, easeIO(p) * 1.02); }), x = g2(mk), r = rng(116);
    x.save(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000';
    for (let i = 0, n = Math.round(((W * H) / 6) * (1 - smooth(0.5, 1, p))); i < n; i++) x.fillRect(r() * W, r() * H, 1.5, 1.5);
    x.restore(); g.drawImage(a, 0, 0); g.drawImage(masked(b, mk), 0, 0);
  },

  // ======================= letras e palavras =======================
  tCpu: word('CPU', 'grow'),
  tGpu: word('GPU', 'spin'),
  tFps: word('FPS', 'slide'),
  tDeg: word('°C', 'grow'),
  tPct: word('100%', 'grow'),
  tRpm: word('RPM', 'tilt'),
  tHash: word('#', 'spin'),
  tPlus: word('+', 'spin'),
  tX: word('X', 'grow'),
  tO: word('O', 'grow'),
  tOutline: word('GPU', 'outline'),
  tStack: word('FPS', 'stack'),

  // ======================= esticar e quicar =======================
  squeezeH: (g, a, b, p, W, H) => { const first = p < 0.5, q = first ? 1 - easeIn(p * 2) : easeOut(p * 2 - 1); black(g, W, H); put(g, first ? a : b, W / 2, H / 2, Math.max(0.002, q), 1 + 0.1 * S(p)); },
  squeezeV: (g, a, b, p, W, H) => { const first = p < 0.5, q = first ? 1 - easeIn(p * 2) : easeOut(p * 2 - 1); black(g, W, H); put(g, first ? a : b, W / 2, H / 2, 1 + 0.1 * S(p), Math.max(0.002, q)); },
  bounceDrop: (g, a, b, p, W, H) => { g.drawImage(a, 0, 0); over(g, '#000', 0.4 * easeIO(p), W, H); g.drawImage(b, 0, -H * (1 - bounceOut(p))); },
  elastic: (g, a, b, p, W, H) => { g.drawImage(a, 0, 0); put(g, b, W / 2, H / 2, elasticOut(p)); },
  squashSlide: (g, a, b, p, W, H) => {
    g.drawImage(a, 0, 0); const x = W * (1 - easeIn(c01(p / 0.6))), t = c01((p - 0.6) / 0.4), w = Math.sin(t * Math.PI) * (1 - t * 0.5);
    g.save(); g.translate(x, H); g.scale(1 - 0.22 * w, 1 + 0.12 * w); g.drawImage(b, 0, -H); g.restore();
  },
  rubber: (g, a, b, p, W, H) => { g.drawImage(a, 0, 0); const s0 = easeOut(c01(p / 0.3)), w = 0.25 * Math.sin(p * 18) * (1 - p); put(g, b, W / 2, H / 2, s0 * (1 + w), s0 * (1 - w)); },
  jellyPop: (g, a, b, p, W, H) => {
    black(g, W, H); g.save(); g.translate(W / 2, H);
    if (p < 0.4) { const q = easeIn(p / 0.4); g.scale(1 + 0.3 * q, Math.max(0.01, 1 - 0.95 * q)); g.drawImage(a, -W / 2, -H); }
    else { const q = backOut(c01((p - 0.4) / 0.6)); g.scale(1 + 0.2 * (1 - q), Math.max(0.01, q)); g.drawImage(b, -W / 2, -H); }
    g.restore();
  },
  spring: (g, a, b, p, W) => { g.drawImage(a, 0, 0); g.drawImage(b, -W * (1 - backOut(p)), 0); },
  bounceUp: (g, a, b, p, W, H) => { g.drawImage(a, 0, 0); g.drawImage(b, 0, H * (1 - bounceOut(p))); },
  popOut: (g, a, b, p, W, H) => { black(g, W, H); put(g, b, W / 2, H / 2, 0.85 + 0.15 * backOut(c01(p * 1.2))); const q = c01(p / 0.5); put(g, a, W / 2, H / 2, 1 + 0.35 * easeOut(q), undefined, 0, 1 - q); },
  wobble: (g, a, b, p, W, H) => { g.drawImage(a, 0, 0); put(g, b, W / 2, H / 2, 1, 1, Math.sin(p * 14) * 0.25 * (1 - p), smooth(0, 0.4, p)); },
  skew: (g, a, b, p, W, H) => {
    const e = easeIO(p), k = S(p); black(g, W, H);
    for (const [img, x] of [[a, -W * e], [b, W * (1 - e)]] as [Img, number][]) { g.save(); g.translate(x, 0); g.transform(1, 0, -0.5 * k, 1, H * 0.25 * k, 0); g.drawImage(img, 0, 0); g.restore(); }
  },

  // ======================= zoom infinito =======================
  zoomInto: (g, a, b, p, W, H) => dive(g, a, b, W, H, easeIO(p), p),
  zoomOutOf: (g, a, b, p, W, H) => {
    const e = easeIO(p), Z = 6, s = 1 / Math.pow(Z, e); black(g, W, H); put(g, b, W / 2, H / 2, Z * s); put(g, a, W / 2, H / 2, s, undefined, 0, 1 - smooth(0.8, 1, p));
    g.save(); g.strokeStyle = `rgba(255,255,255,${A(0.8 * e * (1 - smooth(0.8, 1, p)))})`; g.lineWidth = 1.5; g.strokeRect(W / 2 - (W * s) / 2, H / 2 - (H * s) / 2, W * s, H * s); g.restore();
  },
  droste: (g, a, b, p, W, H) => dive(g, a, b, W, H, easeIO(p), p, { nest: true }),
  zoomSpin: (g, a, b, p, W, H) => dive(g, a, b, W, H, easeIO(p), p, { phi: Math.PI / 2 }),
  portal: (g, a, b, p, W, H) => dive(g, a, b, W, H, easeIO(p), p, { circle: true }),
  zoomCorner: (g, a, b, p, W, H) => dive(g, a, b, W, H, easeIO(p), p, { ax: 0.82, ay: 0.2 }),
  warp: (g, a, b, p, W, H) => {
    const e = easeIO(p), k = S(p); black(g, W, H); put(g, a, W / 2, H / 2, 1 + e * 2, undefined, 0, 1 - smooth(0.3, 0.6, p)); put(g, b, W / 2, H / 2, 0.2 + 0.8 * e, undefined, 0, smooth(0.4, 0.7, p));
    if (k < 0.02) return; const r = rng(117), R = Math.hypot(W, H) / 2; g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(220,235,255,${A(0.8 * k)})`; g.lineWidth = Math.max(1, W / 240);
    for (let i = 0; i < 80; i++) { const an = r() * TAU, r0 = ((r() + p * 2 * (0.5 + r())) % 1) * R, len = R * 0.18 * k; g.beginPath(); g.moveTo(W / 2 + Math.cos(an) * r0, H / 2 + Math.sin(an) * r0); g.lineTo(W / 2 + Math.cos(an) * (r0 + len), H / 2 + Math.sin(an) * (r0 + len)); g.stroke(); }
    g.restore();
  },
  hyper: (g, a, b, p, W, H) => {
    black(g, W, H);
    if (p < 0.5) { const q = easeIn(p * 2); for (let i = 0; i < 6; i++) put(g, a, W / 2, H / 2, 1 + q * 5 * (1 - i * 0.08), undefined, 0, 1 / (i + 1)); }
    else { const q = easeOut(p * 2 - 1); for (let i = 0; i < 6; i++) put(g, b, W / 2, H / 2, Math.max(0.05, q * (1 + (1 - q) * i * 0.15)), undefined, 0, 1 / (i + 1)); }
    over(g, '#fff', c01(1 - Math.abs(p - 0.5) * 6), W, H);
  },
  zoomBounce: (g, a, b, p, W, H) => dive(g, a, b, W, H, backOut(p), p),
  circleOut: (g, a, b, p, W, H) => {
    const e = easeIO(p), R = (Math.hypot(W, H) / 2) * (1 - e); g.drawImage(b, 0, 0); if (R < 0.5) return;
    g.save(); g.beginPath(); g.arc(W / 2, H / 2, R, 0, TAU); g.clip(); put(g, a, W / 2, H / 2, 1 - e * 0.7); g.restore();
    g.save(); g.strokeStyle = `rgba(255,255,255,${A(0.5 * S(p))})`; g.lineWidth = 2; g.beginPath(); g.arc(W / 2, H / 2, R, 0, TAU); g.stroke(); g.restore();
  },
  spiralZoom: (g, a, b, p, W, H) => dive(g, a, b, W, H, easeIO(p), p, { ax: 0.68, ay: 0.64, phi: Math.PI }),

  // ======================= texturas =======================
  tearV: (g, a, b, p, W, H) => tear(g, a, b, p, W, H, true),
  tearH: (g, a, b, p, W, H) => tear(g, a, b, p, W, H, false),
  smokeOver: (g, a, b, p, W, H) => {
    fade(g, a, b, smooth(0.35, 0.65, p)); const k = S(p); if (k < 0.02) return; const tex = cloudTex(W, H, [200, 200, 205], 0.3, 0.75);
    g.save(); g.globalAlpha = k; for (const [s, v] of [[1.6, 1], [2.2, -0.7]]) put(g, tex, W / 2 + (p - 0.5) * W * v, H / 2, s); g.restore();
  },
  clouds: (g, a, b, p, W, H) => {
    g.drawImage(p < 0.5 ? a : b, 0, 0); const k = S(p), tex = cloudTex(W, H, [255, 255, 255], 0.25, 0.55);
    g.save(); g.globalAlpha = k; for (const [s, v] of [[1.8, 1.2], [2.4, -0.8], [3, 0.5]]) put(g, tex, W / 2 - (p - 0.5) * W * v, H / 2, s); g.restore();
    over(g, '#fff', Math.pow(k, 5) * 0.75, W, H);
  },
  inkWash: (g, a, b, p, W, H) => { const n = noise(W, H), k = S(p); pixels(g, p < 0.5 ? a : b, blackBuf(W, H), W, H, (i) => smooth(n[i] - 0.12, n[i] + 0.02, k * 1.2)); },
  grain: (g, a, b, p, W, H) => { const k = S(p), t = blend(a, b, W, H, easeIO(p)); if (k < 0.02) { g.drawImage(t, 0, 0); return; } mapPx(g, t, W, H, (d, i) => { const v = (Math.random() - 0.5) * 160 * k; d[i] += v; d[i + 1] += v; d[i + 2] += v; }); },
  crumple: (g, a, b, p, W, H) => {
    const e = easeIO(p); g.drawImage(b, 0, 0); over(g, '#000', 0.4 * (1 - e), W, H);
    const r = rng(118), n = 6, rn = 4, cw = W / n, ch = H / rn, P: [number, number][][] = [];
    for (let j = 0; j <= rn; j++) { P[j] = []; for (let i = 0; i <= n; i++) P[j][i] = [i * cw + (i > 0 && i < n ? (r() - 0.5) * cw * 0.6 : 0), j * ch + (j > 0 && j < rn ? (r() - 0.5) * ch * 0.6 : 0)]; }
    g.save(); g.globalAlpha = 1 - smooth(0.85, 1, p);
    for (let j = 0; j < rn; j++) for (let i = 0; i < n; i++) for (const tri of [[P[j][i], P[j][i + 1], P[j + 1][i + 1]], [P[j][i], P[j + 1][i + 1], P[j + 1][i]]]) {
      const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3, vr = (r() - 0.5) * 2, sh = r() * 0.6;
      g.save(); g.translate(lerp(cx, W / 2, e), lerp(cy, H / 2, e)); g.rotate(vr * e); g.scale(1 - e * 0.95, 1 - e * 0.95); g.translate(-cx, -cy);
      g.beginPath(); g.moveTo(tri[0][0], tri[0][1]); g.lineTo(tri[1][0], tri[1][1]); g.lineTo(tri[2][0], tri[2][1]); g.closePath(); g.clip(); g.drawImage(a, 0, 0);
      g.fillStyle = `rgba(0,0,0,${A(sh * Math.min(1, e * 3))})`; g.fillRect(0, 0, W, H); g.restore();
    }
    g.restore();
  },
  halftone: (g, a, b, p, W, H) => {
    const cell = Math.max(4, Math.round(Math.min(W, H) / 14)), t = lerp(-0.3, 1.3, easeIO(p));
    reveal(g, a, b, W, H, (m) => { for (let y = 0; y < H + cell; y += cell) for (let x = 0; x < W + cell; x += cell) { const q = c01((t - ((x / W) * 0.6 + (y / H) * 0.4)) / 0.3); if (q > 0) { m.beginPath(); m.arc(x, y, cell * 0.75 * q, 0, TAU); m.fill(); } } });
  },
  hatch: (g, a, b, p, W, H) => hatchFx(g, a, b, p, W, H, false),
  crosshatch: (g, a, b, p, W, H) => hatchFx(g, a, b, p, W, H, true),
  paperStrips: (g, a, b, p, W, H) => {
    g.drawImage(b, 0, 0); const n = 6, sw = W / n, r = rng(119);
    const E = Array.from({ length: n + 1 }, (_, k) => Array.from({ length: 9 }, () => (k > 0 && k < n ? (r() - 0.5) * sw * 0.15 : 0)));
    for (let i = 0; i < n; i++) {
      const d = r(), vr = (r() - 0.5) * 0.6, q = easeIn(c01((p - d * 0.4) / 0.6)), cx = i * sw + sw / 2;
      g.save(); g.translate(cx, H / 2 + q * H * 1.3); g.rotate(vr * q); g.translate(-cx, -H / 2); g.beginPath();
      for (let k = 0; k < 9; k++) g.lineTo(i * sw + E[i][k], (k / 8) * H);
      for (let k = 8; k >= 0; k--) g.lineTo((i + 1) * sw + E[i + 1][k], (k / 8) * H);
      g.closePath(); g.clip(); g.drawImage(a, 0, 0); g.restore();
    }
  },

  // ======================= tecnologia e retrô =======================
  tvOff: (g, a, b, p, W, H) => {
    black(g, W, H); const first = p < 0.5, q = first ? p * 2 : (1 - p) * 2, sy = Math.max(0.006, 1 - smooth(0, 0.6, q)), sx = 1 - smooth(0.6, 1, q) * 0.995;
    g.save(); g.translate(W / 2, H / 2); g.scale(sx, sy); g.filter = `brightness(${(1 + q * 2).toFixed(2)})`; g.drawImage(first ? a : b, -W / 2, -H / 2); g.restore();
    if (q > 0.55) { g.fillStyle = `rgba(255,255,255,${A(q)})`; g.fillRect(W / 2 - (W * sx) / 2, H / 2 - 1, W * sx, 2); }
  },
  terminal: (g, a, b, p, W, H) => {
    const rn = 10, rh = H / rn, pos = c01(p * 1.05) * rn, full = Math.floor(pos), part = pos - full, k = 1 - smooth(0.7, 1, p);
    g.drawImage(a, 0, 0); over(g, '#001a08', 0.6 * S(p), W, H);
    g.save(); g.beginPath(); g.rect(0, 0, W, full * rh); if (full < rn) g.rect(0, full * rh, W * part, rh); g.clip(); g.drawImage(b, 0, 0); over(g, '#00ff66', 0.5 * k, W, H, 'multiply'); g.restore();
    if (full < rn && p > 0.02 && Math.floor(p * 12) % 2 === 0) { g.fillStyle = '#4ade80'; g.fillRect(W * part, full * rh + rh * 0.15, rh * 0.5, rh * 0.7); }
  },
  matrix: (g, a, b, p, W, H) => {
    const n = Math.max(8, Math.round(W / 12)), cw = W / n, fs = cw * 1.1, r = rng(120), CH = '0123456789ABCDEF', gk = smooth(0, 0.06, p) * (1 - smooth(0.85, 1, p));
    g.drawImage(a, 0, 0); over(g, '#000', 0.55 * S(p), W, H);
    g.save(); g.font = `700 ${fs.toFixed(1)}px Consolas, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      const d = r(), sp = 0.9 + r() * 0.6, seed = (r() * 100) | 0, head = (p * 1.7 - d * 0.6) * H * sp * 1.2, top = Math.max(0, Math.min(H, head - H * 0.3));
      if (top > 0) g.drawImage(b, i * cw, 0, cw, top, i * cw, 0, cw + 0.5, top);
      for (let k = 0; k < 12; k++) { const y = head - k * fs; if (y < -fs || y > H + fs) continue; g.fillStyle = k === 0 ? `rgba(232,255,232,${A(gk)})` : `rgba(74,222,128,${A((1 - k / 12) * gk)})`; g.fillText(CH[(seed + k + Math.floor(p * 20)) % CH.length], i * cw + cw / 2, y); }
    }
    g.restore();
    if (p > 0.85) { g.save(); g.globalAlpha = smooth(0.85, 1, p); g.drawImage(b, 0, 0); g.restore(); }
  },
  scanner: (g, a, b, p, W, H) => {
    const y = lerp(-H * 0.05, H * 1.05, easeIO(p)); g.drawImage(a, 0, 0);
    g.save(); g.beginPath(); g.rect(0, 0, W, y); g.clip(); g.drawImage(b, 0, 0);
    const gr = g.createLinearGradient(0, y - H * 0.35, 0, y); gr.addColorStop(0, 'rgba(0,255,140,0)'); gr.addColorStop(1, `rgba(0,255,140,${A(0.35 * S(p))})`); g.fillStyle = gr; g.fillRect(0, y - H * 0.35, W, H * 0.35); g.restore();
    g.save(); g.shadowColor = '#3f8'; g.shadowBlur = Math.max(4, H * 0.04); g.fillStyle = 'rgba(200,255,220,0.95)'; g.fillRect(0, y - 1, W, Math.max(2, H / 100)); g.restore();
  },
  radar: (g, a, b, p, W, H) => {
    const a0 = -Math.PI / 2, an = a0 + easeIO(p) * TAU, R = Math.hypot(W, H), k = S(p); g.drawImage(a, 0, 0);
    g.save(); g.beginPath(); g.moveTo(W / 2, H / 2); g.arc(W / 2, H / 2, R, a0, an); g.closePath(); g.clip(); g.drawImage(b, 0, 0); g.restore(); if (k < 0.02) return;
    g.save(); g.globalCompositeOperation = 'lighter';
    const cg = g.createConicGradient(an - 0.9, W / 2, H / 2); cg.addColorStop(0, 'rgba(60,255,140,0)'); cg.addColorStop(0.9 / TAU, `rgba(60,255,140,${A(0.45 * k)})`); cg.addColorStop(0.9 / TAU + 0.001, 'rgba(60,255,140,0)'); cg.addColorStop(1, 'rgba(60,255,140,0)');
    g.fillStyle = cg; g.fillRect(0, 0, W, H);
    g.strokeStyle = `rgba(120,255,170,${A(0.4 * k)})`; g.lineWidth = 1; g.beginPath(); for (let i = 1; i <= 3; i++) { g.moveTo(W / 2 + (i * Math.min(W, H)) / 6, H / 2); g.arc(W / 2, H / 2, (i * Math.min(W, H)) / 6, 0, TAU); } g.stroke();
    g.strokeStyle = `rgba(200,255,220,${A(k)})`; g.lineWidth = Math.max(1.5, W / 160); g.beginPath(); g.moveTo(W / 2, H / 2); g.lineTo(W / 2 + Math.cos(an) * R, H / 2 + Math.sin(an) * R); g.stroke(); g.restore();
  },
  hologram: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, easeIO(p)), r = rng(Math.floor(p * 20) + 121), fl = r() < 0.3 ? 0.55 : 1, dx = (r() - 0.5) * W * 0.03 * k; black(g, W, H);
    g.save(); g.globalAlpha = 1 - k; g.drawImage(t, 0, 0); g.globalAlpha = k * fl; g.filter = `sepia(1) hue-rotate(150deg) saturate(${(1 + 3 * k).toFixed(2)}) brightness(1.2)`; g.drawImage(t, dx, 0); g.restore();
    g.fillStyle = `rgba(0,30,40,${A(0.45 * k)})`; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  },
  retro8: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, smooth(0.3, 0.7, p)); g.drawImage(t, 0, 0); if (k < 0.02) return;
    const f = 1 + Math.round(k * 10), w = Math.max(1, Math.ceil(W / f)), h = Math.max(1, Math.ceil(H / f)), s = buf('r8', w, h), x = g2(s); x.clearRect(0, 0, w, h); x.drawImage(t, 0, 0, w, h);
    const id = x.getImageData(0, 0, w, h), d = id.data, q = 255 / 3; for (let i = 0; i < d.length; i += 4) { d[i] = Math.round(d[i] / q) * q; d[i + 1] = Math.round(d[i + 1] / q) * q; d[i + 2] = Math.round(d[i + 2] / q) * q; } x.putImageData(id, 0, 0);
    g.save(); g.globalAlpha = smooth(0, 0.3, k); g.imageSmoothingEnabled = false; g.drawImage(s, 0, 0, w, h, 0, 0, w * f, h * f); g.restore();
  },
  circuit: (g, a, b, p, W, H) => {
    const { cw, ch, rows: rn, list } = cells(W, H, 10), r = rng(122), k = S(p), lp = c01(p * 2.5); g.drawImage(a, 0, 0);
    for (const c of list) { const th = 0.25 + r() * 0.6; if (p > th) { g.drawImage(b, c.x, c.y, cw, ch, c.x, c.y, cw, ch); const f = 1 - (p - th) / 0.12; if (f > 0) { g.fillStyle = `rgba(34,211,238,${A(0.5 * f)})`; g.fillRect(c.x, c.y, cw, ch); } } }
    g.save(); g.strokeStyle = `rgba(34,211,238,${A(0.8 * k)})`; g.lineWidth = 1; g.shadowColor = '#22d3ee'; g.shadowBlur = 4; g.beginPath();
    for (let i = 0; i <= 10; i++) { g.moveTo(i * cw, 0); g.lineTo(i * cw, H * lp); } for (let j = 0; j <= rn; j++) { g.moveTo(0, j * ch); g.lineTo(W * lp, j * ch); }
    g.stroke(); g.restore();
  },
  gameboy: (g, a, b, p, W, H) => {
    const k = S(p), t = blend(a, b, W, H, smooth(0.35, 0.65, p)); g.drawImage(t, 0, 0); if (k < 0.02) return;
    const pal = [[15, 56, 15], [48, 98, 48], [139, 172, 15], [155, 188, 15]];
    g.save(); g.globalAlpha = smooth(0, 0.4, k); mapPx(g, t, W, H, (d, i) => { const c = pal[Math.min(3, Math.floor(((d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 256) * 4))]; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; }); g.restore();
  },
  rewind: (g, a, b, p, W, H) => {
    const k = S(p), img = p < 0.5 ? a : b, off = (easeIO(p) * H * 4) % H, r = rng(Math.floor(p * 30) + 123);
    g.drawImage(img, 0, -off); g.drawImage(img, 0, H - off); g.fillStyle = `rgba(0,0,0,${A(0.8 * k)})`; g.fillRect(0, H - off - H * 0.04, W, H * 0.04);
    g.fillStyle = `rgba(255,255,255,${A(0.4 * k)})`; for (let i = 0; i < 6; i++) g.fillRect(0, r() * H, W, 1);
  },
  binary: (g, a, b, p, W, H) => {
    const n = Math.max(8, Math.round(W / 9)), cw = W / n, rn = Math.max(4, Math.round(H / (cw * 1.3))), ch = H / rn, r = rng(124); g.drawImage(a, 0, 0);
    g.save(); g.font = `700 ${Math.round(ch * 0.9)}px Consolas, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let j = 0; j < rn; j++) for (let i = 0; i < n; i++) {
      const t1 = r() * 0.4, t2 = 0.5 + r() * 0.4, bit = r() < 0.5 ? '0' : '1', x = i * cw, y = j * ch;
      if (p >= t2) g.drawImage(b, x, y, cw, ch, x, y, cw, ch);
      else if (p > t1) { g.fillStyle = '#03140a'; g.fillRect(x, y, cw + 0.5, ch + 0.5); g.fillStyle = '#4ade80'; g.fillText(bit, x + cw / 2, y + ch / 2); }
    }
    g.restore();
  },
  crtRoll: (g, a, b, p, W, H) => {
    const k = S(p), img = p < 0.5 ? a : b, off = (easeIO(p) * W * 3) % W; black(g, W, H);
    g.save(); g.transform(1, 0, -0.15 * k, 1, H * 0.075 * k, 0); g.filter = `brightness(${(1 + 0.4 * k * Math.sin(p * 60)).toFixed(2)})`; g.drawImage(img, -off, 0); g.drawImage(img, W - off, 0); g.restore();
    g.fillStyle = `rgba(0,0,0,${A(0.9 * k)})`; g.fillRect(W - off - W * 0.03, 0, W * 0.03, H);
  },

  // ======================= cinema =======================
  letterbox: (g, a, b, p, W, H) => { const first = p < 0.5, h = (H / 2) * easeIO(first ? p * 2 : (1 - p) * 2); g.drawImage(first ? a : b, 0, 0); if (h < 0.01) return; g.fillStyle = '#000'; g.fillRect(0, 0, W, h + 0.5); g.fillRect(0, H - h - 0.5, W, h + 1); },
  iris: (g, a, b, p, W, H) => { const first = p < 0.5, R = (Math.hypot(W, H) / 2) * easeIO(first ? 1 - p * 2 : p * 2); black(g, W, H); if (R < 0.5) return; g.save(); g.beginPath(); g.arc(W / 2, H / 2, R, 0, TAU); g.clip(); g.drawImage(first ? a : b, 0, 0); g.restore(); },
  filmBurn: (g, a, b, p, W, H) => {
    fade(g, a, b, smooth(0.4, 0.6, p)); const k = S(p), r = rng(125); g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) { const x = r() * W, y = r() * H, rad = maxD(W, H) * (0.25 + r() * 0.4) * (0.4 + k), gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(255,240,200,${A(0.9 * k * k)})`); gr.addColorStop(0.35, `rgba(255,120,30,${A(0.6 * k)})`); gr.addColorStop(1, 'rgba(120,20,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
    g.restore();
  },
  countdown: (g, a, b, p, W, H) => {
    const t = c01((p - 0.1) / 0.8);
    if (p < 0.1) { g.drawImage(a, 0, 0); g.save(); g.globalAlpha = p / 0.1; leader(g, W, H, 0); g.restore(); }
    else if (p > 0.9) { leader(g, W, H, 0.999); g.save(); g.globalAlpha = (p - 0.9) / 0.1; g.drawImage(b, 0, 0); g.restore(); }
    else leader(g, W, H, t);
  },
  filmStrip: (g, a, b, p, W, H) => {
    const e = easeIO(p), k = S(p), m = W * 0.08, fw = W - 2 * m, fh = H * 0.86, gap = H - fh, off = e * H;
    const t = tmp('fs', W, H, (x) => {
      x.fillStyle = '#111'; x.fillRect(0, 0, W, H); x.drawImage(a, m, gap / 2 - off, fw, fh); x.drawImage(b, m, H + gap / 2 - off, fw, fh);
      x.fillStyle = '#ddd'; const hp = H / 6; for (let y = -hp + (((-off % hp) + hp) % hp); y < H; y += hp) { x.fillRect(m * 0.3, y, m * 0.4, hp * 0.5); x.fillRect(W - m * 0.7, y, m * 0.4, hp * 0.5); }
    });
    black(g, W, H); const z = smooth(0, 0.6, k); put(g, t, W / 2, H / 2, lerp(W / fw, 1, z), lerp(H / fh, 1, z));
  },
  oldFilm: (g, a, b, p, W, H) => {
    const k = S(p), r = rng(Math.floor(p * 24) + 126), t = blend(a, b, W, H, easeIO(p));
    g.save(); g.filter = `sepia(${k.toFixed(2)}) brightness(${(1 + (r() - 0.5) * 0.3 * k).toFixed(2)})`; g.drawImage(t, (r() - 0.5) * W * 0.01 * k, (r() - 0.5) * H * 0.015 * k); g.restore();
    g.strokeStyle = `rgba(30,20,10,${A(0.6 * k)})`; g.lineWidth = 1; for (let i = 0; i < 3; i++) { const x = r() * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - 0.5) * 6, H); g.stroke(); }
    g.fillStyle = `rgba(20,15,10,${A(0.7 * k)})`; for (let i = 0; i < 12; i++) g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
    const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) / 2); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${A(0.5 * k)})`); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  },
  spotlight: (g, a, b, p, W, H) => {
    const x = W * (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(p * 5))), y = H * (0.5 + 0.3 * Math.sin(p * 7)), rad = lerp(Math.min(W, H) * 0.18, Math.hypot(W, H) * 0.75, smooth(0.4, 1, p)) * smooth(0, 0.2, p) + 0.01;
    g.drawImage(a, 0, 0); over(g, '#000', 0.85 * smooth(0, 0.25, p), W, H);
    g.drawImage(masked(b, mask(W, H, (m) => { m.beginPath(); m.arc(x, y, rad, 0, TAU); m.fill(); }, rad * 0.25)), 0, 0);
    if (p > 0.85) { g.save(); g.globalAlpha = smooth(0.85, 1, p); g.drawImage(b, 0, 0); g.restore(); }
  },
  flicker: (g, a, b, p, W, H) => { const r = rng(Math.floor(p * 22) + 127), k = S(p), pick = r(), col = r() < 0.5 ? '#000' : '#fff', amt = r() * 0.5; g.drawImage(p < 0.35 ? a : p > 0.65 ? b : pick < 0.5 ? a : b, 0, 0); over(g, col, amt * k, W, H); },
  widescreen: (g, a, b, p, W, H) => {
    const bh = H * 0.13 * smooth(0, 0.25, p) * (1 - smooth(0.75, 1, p)), q = easeIO(c01((p - 0.25) / 0.5));
    g.drawImage(a, -W * q, 0); g.drawImage(b, W * (1 - q), 0); g.fillStyle = '#000'; g.fillRect(0, 0, W, bh); g.fillRect(0, H - bh, W, bh);
  },
  clapper: (g, a, b, p, W, H) => {
    const first = p < 0.5, q = first ? p * 2 : (1 - p) * 2, h = (H / 2) * (first ? easeIn(q) : easeOut(q)), sb = Math.min(h, H * 0.12), sw = W / 8;
    g.drawImage(first ? a : b, 0, 0);
    if (h < 0.01) return;
    const jaw = (y0: number, band: number) => {
      g.fillStyle = '#111'; g.fillRect(0, y0, W, h + 0.5); if (sb < 1) return;
      g.save(); g.beginPath(); g.rect(0, band, W, sb); g.clip(); g.fillStyle = '#eee';
      for (let i = -2; i < 10; i++) { const x = i * sw; g.beginPath(); g.moveTo(x, band); g.lineTo(x + sw / 2, band); g.lineTo(x + sw / 2 + sb, band + sb); g.lineTo(x + sb, band + sb); g.fill(); }
      g.restore();
    };
    jaw(0, h - sb); jaw(H - h - 0.5, H - h);
  },
  projector: (g, a, b, p, W, H) => {
    black(g, W, H); if (p < 0.3) { g.save(); g.globalAlpha = 1 - p / 0.3; g.drawImage(a, 0, 0); g.restore(); return; }
    const q = (p - 0.3) / 0.7, r = rng(Math.floor(p * 25) + 128), fl = q < 0.6 ? (r() < 0.5 ? 0.3 : 1) * q : 1;
    g.save(); g.globalAlpha = c01(fl + smooth(0.6, 1, q)); g.filter = `brightness(${(1 + (1 - q) * 1.5).toFixed(2)}) contrast(${(1 + (1 - q) * 0.5).toFixed(2)})`; g.drawImage(b, 0, 0); g.restore();
    const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2); gr.addColorStop(0, `rgba(255,250,235,${A(0.4 * (1 - q))})`); gr.addColorStop(1, 'rgba(255,250,235,0)');
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
  },

  // ======================= combinadas =======================
  cZoomGlitch: combo((x, a, b, p, W, H) => { x.drawImage(a, 0, 0); put(x, b, W / 2, H / 2, 0.7 + 0.3 * easeIO(p), undefined, 0, easeIO(p)); }, pGlitch),
  cSpinBlur: combo((x, a, b, p, W, H) => M.spin360(x, a, b, p, W, H), pSpin),
  cCubeBlur: combo(old('cubeLeft'), pBlur),
  cCubeFlash: combo(old('cubeLeft'), pFlash),
  cPushShake: combo((x, a, b, p, W) => { const e = easeIO(p); x.drawImage(a, -W * e, 0); x.drawImage(b, W * (1 - e), 0); }, pShake),
  cDissolveRgb: combo(old('dissolve'), pRgb),
  cCircleGlow: combo((x, a, b, p, W, H) => { x.drawImage(a, 0, 0); x.save(); x.beginPath(); x.arc(W / 2, H / 2, (Math.hypot(W, H) / 2) * easeIO(p), 0, TAU); x.clip(); x.drawImage(b, 0, 0); x.restore(); }, pGlow),
  cFlipGlitch: combo(old('flipX'), pGlitch),
  cRippleHue: combo(old('ripple'), pHue),
  cShatterFlash: combo(old('shatter'), pFlash),
  cPixelGlitch: combo(old('pixelate'), pGlitch),
  cHeartGlow: combo(old('heart'), pGlow),
};

/** Papel rasgando: a tela que sai se parte numa linha irregular, e as duas metades se afastam. */
function tear(g: G, a: Img, b: Img, p: number, W: number, H: number, vert: boolean) {
  const e = easeIO(p), r = rng(vert ? 131 : 132), n = 14, M2 = vert ? W : H, pts = Array.from({ length: n + 1 }, () => M2 / 2 + (r() - 0.5) * M2 * 0.12), off = M2 * 0.65 * e, rot = 0.12 * e;
  g.drawImage(b, 0, 0);
  for (const side of [-1, 1]) {
    g.save();
    if (vert) g.translate(side * off, H * 0.08 * e); else g.translate(W * 0.08 * e, side * off);
    g.translate(W / 2, H / 2); g.rotate(side * rot); g.translate(-W / 2, -H / 2);
    g.beginPath();
    if (vert) { g.moveTo(side < 0 ? 0 : W, 0); for (let i = 0; i <= n; i++) g.lineTo(pts[i], (i / n) * H); g.lineTo(side < 0 ? 0 : W, H); }
    else { g.moveTo(0, side < 0 ? 0 : H); for (let i = 0; i <= n; i++) g.lineTo((i / n) * W, pts[i]); g.lineTo(W, side < 0 ? 0 : H); }
    g.closePath(); g.save(); g.clip(); g.drawImage(a, 0, 0); g.restore();
    g.strokeStyle = `rgba(255,255,255,${A(0.85 * smooth(0, 0.12, p))})`; g.lineWidth = Math.max(1.5, M2 / 90); g.stroke(); g.restore();
  }
}
/** Hachuras: linhas diagonais que engrossam até cobrir a tela (cruzadas, com a segunda direção). */
function hatchFx(g: G, a: Img, b: Img, p: number, W: number, H: number, cross: boolean) {
  const sp = Math.max(4, Math.min(W, H) / 10), t = lerp(-0.3, 1.3, easeIO(p));
  reveal(g, a, b, W, H, (m) => {
    for (const dir of cross ? [1, -1] : [1]) for (let c = -H; c < W + sp; c += sp) {
      const q = c01((t - (c + H) / (W + H)) / 0.3); if (q <= 0) continue; m.lineWidth = sp * 1.05 * q; m.beginPath();
      if (dir > 0) { m.moveTo(c, H + sp); m.lineTo(c + H + 2 * sp, -sp); } else { m.moveTo(W - c, H + sp); m.lineTo(W - c - H - 2 * sp, -sp); }
      m.stroke();
    }
  });
}

/** Desenha uma das transições deste arquivo. Devolve false se o tipo não for daqui. */
export function drawMore(g: G, a: Img, b: Img, type: string, p: number, W: number, H: number): boolean {
  const f = (M as Record<string, Fx>)[type];
  if (!f) return false;
  g.save();
  try { f(g, a, b, p, W, H); } finally { g.restore(); }
  return true;
}
