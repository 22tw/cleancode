// Transições entre as telas da bomba (as básicas ficam em render.ts). Todas recebem a tela que sai (a), a que entra (b)
// e o ponto da transição (p, de 0 a 1), e desenham o resultado no contexto, no tamanho lógico do projeto (W x H).
//
// - Em 3D: a perspectiva é simulada desenhando a tela em fatias finas, cada uma com uma altura (ou largura) um pouco
//   diferente. Assim, um plano parece girar no espaço sem precisar de WebGL, e o desenho continua leve na bomba.
// - Mescla: trabalham pixel a pixel (grãos, brilho, separação de cores) ou deformam a imagem (ondas, redemoinho).
// - Formas: revelam a tela nova por recortes geométricos (coração, colmeia, persianas, vidro quebrando).
// A metamorfose (morph) liga elemento com elemento e precisa das telas inteiras; ela fica em render.ts.
import type { TransType } from './model';

type Img = OffscreenCanvas;
type G = CanvasRenderingContext2D;
export const TAU = Math.PI * 2;
export const c01 = (x: number) => Math.max(0, Math.min(1, x));
export const easeIO = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
export const smooth = (a: number, b: number, x: number) => { const t = c01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const bufs: Record<string, OffscreenCanvas> = {};
export function buf(name: string, w: number, h: number) {
  let c = bufs[name];
  if (!c || c.width !== w || c.height !== h) { c = new OffscreenCanvas(w, h); bufs[name] = c; }
  return c;
}
export const g2 = (c: OffscreenCanvas) => c.getContext('2d', { willReadFrequently: true }) as unknown as G;
export function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Ruído em manchas (valor de 0 a 1 por pixel), calculado uma vez por tamanho. */
const noiseCache: Record<string, Float32Array> = {};
export function noise(W: number, H: number) {
  const key = W + 'x' + H; if (noiseCache[key]) return noiseCache[key];
  const r = rng(7), out = new Float32Array(W * H);
  const layer = (cell: number, amp: number) => {
    const gw = Math.ceil(W / cell) + 2, gh = Math.ceil(H / cell) + 2, grid = new Float32Array(gw * gh).map(() => r());
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = grid[iy * gw + ix], b = grid[iy * gw + ix + 1], c = grid[(iy + 1) * gw + ix], d = grid[(iy + 1) * gw + ix + 1];
      out[y * W + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
    }
  };
  layer(28, 0.55); layer(9, 0.3); layer(3, 0.15);
  noiseCache[key] = out; return out;
}

/** Junta a e b pixel a pixel. mix(i) devolve quanto de b entra no pixel i (0 a 1); glow pinta a borda. */
export function pixels(g: G, a: Img, b: Img, W: number, H: number, mix: (i: number) => number, glow?: (i: number) => [number, number, number, number] | null) {
  const da = g2(a).getImageData(0, 0, W, H).data, db = g2(b).getImageData(0, 0, W, H).data;
  const out = buf('px', W, H), oc = g2(out), id = oc.createImageData(W, H), d = id.data;
  for (let i = 0, n = W * H; i < n; i++) {
    const k = mix(i), j = i * 4;
    d[j] = da[j] + (db[j] - da[j]) * k; d[j + 1] = da[j + 1] + (db[j + 1] - da[j + 1]) * k; d[j + 2] = da[j + 2] + (db[j + 2] - da[j + 2]) * k; d[j + 3] = 255;
    if (glow) { const c = glow(i); if (c) { d[j] = Math.min(255, d[j] + c[0] * c[3]); d[j + 1] = Math.min(255, d[j + 1] + c[1] * c[3]); d[j + 2] = Math.min(255, d[j + 2] + c[2] * c[3]); } }
  }
  oc.putImageData(id, 0, 0);
  g.drawImage(out, 0, 0);
}
/** Mistura simples de a para b num canvas à parte (base para as deformações). */
export function blend(a: Img, b: Img, W: number, H: number, k: number) {
  const t = buf('blend', W, H), c = g2(t);
  c.globalAlpha = 1; c.clearRect(0, 0, W, H); c.drawImage(a, 0, 0); c.globalAlpha = k; c.drawImage(b, 0, 0); c.globalAlpha = 1;
  return t;
}

/** Face em perspectiva no eixo X: a imagem (ou o trecho sx..sx+sw) vai de x0 a x1; hl e hr são a altura relativa das bordas. */
export function faceX(g: G, img: Img, x0: number, x1: number, hl: number, hr: number, shade = 0, sx = 0, sw = img.width) {
  const H = img.height, wd = x1 - x0; if (wd < 0.5) return;
  const n = Math.max(8, Math.min(64, Math.round(wd / 4))), dw = wd / n;
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n, h = H * (hl + (hr - hl) * k);
    g.drawImage(img, sx + (i * sw) / n, 0, sw / n + 0.4, H, x0 + i * dw, (H - h) / 2, dw + 0.7, h);
  }
  if (shade > 0.005) {
    g.fillStyle = `rgba(0,0,0,${Math.min(0.85, shade).toFixed(3)})`;
    g.beginPath(); g.moveTo(x0, (H - H * hl) / 2); g.lineTo(x1, (H - H * hr) / 2); g.lineTo(x1, (H + H * hr) / 2); g.lineTo(x0, (H + H * hl) / 2); g.closePath(); g.fill();
  }
}
/** Face em perspectiva no eixo Y: de y0 a y1, com wt e wb como a largura relativa das bordas de cima e de baixo. */
export function faceY(g: G, img: Img, y0: number, y1: number, wt: number, wb: number, shade = 0, sy = 0, sh = img.height) {
  const W = img.width, ht = y1 - y0; if (ht < 0.5) return;
  const n = Math.max(8, Math.min(64, Math.round(ht / 4))), dh = ht / n;
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n, w = W * (wt + (wb - wt) * k);
    g.drawImage(img, 0, sy + (i * sh) / n, W, sh / n + 0.4, (W - w) / 2, y0 + i * dh, w, dh + 0.7);
  }
  if (shade > 0.005) {
    g.fillStyle = `rgba(0,0,0,${Math.min(0.85, shade).toFixed(3)})`;
    g.beginPath(); g.moveTo((W - W * wt) / 2, y0); g.lineTo((W + W * wt) / 2, y0); g.lineTo((W + W * wb) / 2, y1); g.lineTo((W - W * wb) / 2, y1); g.closePath(); g.fill();
  }
}
function edgeGlow(g: G, draw: () => void, alpha: number) {
  if (alpha <= 0.01) return;
  g.save(); g.strokeStyle = `rgba(255,255,255,${alpha.toFixed(3)})`; g.lineWidth = 2; g.shadowColor = 'rgba(255,255,255,0.8)'; g.shadowBlur = 8; draw(); g.stroke(); g.restore();
}
export function clipDraw(g: G, img: Img, path: () => void) { g.save(); g.beginPath(); path(); g.clip(); g.drawImage(img, 0, 0); g.restore(); }

// ---------- formas (caminhos de tamanho 1, centrados em 0) ----------
export function heartPath(g: G, cx: number, cy: number, s: number) {
  g.moveTo(cx, cy + s * 0.35);
  g.bezierCurveTo(cx - s * 1.1, cy - s * 0.25, cx - s * 0.5, cy - s * 0.95, cx, cy - s * 0.42);
  g.bezierCurveTo(cx + s * 0.5, cy - s * 0.95, cx + s * 1.1, cy - s * 0.25, cx, cy + s * 0.35);
}
export function starPath(g: G, cx: number, cy: number, s: number, rot: number) {
  for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.45 : s, a = rot - Math.PI / 2 + (i * Math.PI) / 5; i ? g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) : g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  g.closePath();
}
export function hexPath(g: G, cx: number, cy: number, r: number) {
  for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; i ? g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) : g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  g.closePath();
}

// pedaços do vidro: triângulos de uma grade 8 x 6, cada um com direção, giro e atraso próprios
const shards: Record<string, { pts: [number, number][]; cx: number; cy: number; vx: number; vr: number; delay: number }[]> = {};
function shardsFor(W: number, H: number) {
  const key = W + 'x' + H; if (shards[key]) return shards[key];
  const r = rng(11), cols = 8, rows = 6, cw = W / cols, ch = H / rows, list: (typeof shards)[string] = [];
  const jit = (x: number, y: number): [number, number] => [x + (x > 0 && x < W ? (r() - 0.5) * cw * 0.5 : 0), y + (y > 0 && y < H ? (r() - 0.5) * ch * 0.5 : 0)];
  const P: [number, number][][] = [];
  for (let j = 0; j <= rows; j++) { P[j] = []; for (let i = 0; i <= cols; i++) P[j][i] = jit(i * cw, j * ch); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = P[j][i], b = P[j][i + 1], c = P[j + 1][i + 1], d = P[j + 1][i];
    for (const tri of [[a, b, c], [a, c, d]] as [number, number][][]) {
      const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
      const dist = Math.hypot(cx - W / 2, cy - H / 2) / Math.hypot(W / 2, H / 2);
      list.push({ pts: tri, cx, cy, vx: (cx - W / 2) / W * 2 + (r() - 0.5) * 0.6, vr: (r() - 0.5) * 3, delay: dist * 0.35 + r() * 0.1 });
    }
  }
  shards[key] = list; return list;
}
// ordem da espiral numa grade 10 x 8 (de fora para dentro)
const spirals: Record<string, number[]> = {};
function spiralOrder(cols: number, rows: number) {
  const key = cols + 'x' + rows; if (spirals[key]) return spirals[key];
  const order = new Array(cols * rows).fill(0); let top = 0, left = 0, bottom = rows - 1, right = cols - 1, n = 0;
  while (top <= bottom && left <= right) {
    for (let i = left; i <= right; i++) order[top * cols + i] = n++; top++;
    for (let j = top; j <= bottom; j++) order[j * cols + right] = n++; right--;
    if (top <= bottom) { for (let i = right; i >= left; i--) order[bottom * cols + i] = n++; bottom--; }
    if (left <= right) { for (let j = bottom; j >= top; j--) order[j * cols + left] = n++; left++; }
  }
  spirals[key] = order; return order;
}

/** Desenha uma das transições deste arquivo. Devolve false se o tipo não for daqui. */
export function drawTransition(g: G, a: Img, b: Img, type: TransType, p: number, W: number, H: number): boolean {
  const e = easeIO(p), s = Math.sin(p * Math.PI);
  g.save();
  switch (type) {
    // ======================= 3D =======================
    case 'cubeLeft': case 'carousel': {
      const th = e * Math.PI / 2, cw = Math.cos(th), sw = Math.sin(th);
      if (type === 'carousel') { const k = 1 - 0.2 * s; g.translate(W / 2, H / 2); g.scale(k, k); g.translate(-W / 2, -H / 2); }
      const gap = type === 'carousel' ? 10 * s : 0;
      faceX(g, a, -gap / 2, W * cw - gap / 2, 1 - 0.24 * sw, 1, sw * 0.55);
      faceX(g, b, W * cw + gap / 2, W + gap / 2, 1, 1 - 0.24 * cw, cw * 0.55);
      break;
    }
    case 'cubeUp': {
      const th = e * Math.PI / 2, ch = Math.cos(th), sh = Math.sin(th);
      faceY(g, a, 0, H * ch, 1 - 0.24 * sh, 1, sh * 0.55);
      faceY(g, b, H * ch, H, 1, 1 - 0.24 * ch, ch * 0.55);
      break;
    }
    case 'flipX': case 'flipY': {
      const first = e < 0.5, img = first ? a : b, c = Math.abs(Math.cos(e * Math.PI)), k = Math.sin(e * Math.PI) * 0.18;
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      if (type === 'flipX') faceX(g, img, W / 2 * (1 - c), W / 2 * (1 + c), first ? 1 + k : 1 - k, first ? 1 - k : 1 + k, (1 - c) * 0.5);
      else faceY(g, img, H / 2 * (1 - c), H / 2 * (1 + c), first ? 1 + k : 1 - k, first ? 1 - k : 1 + k, (1 - c) * 0.5);
      break;
    }
    case 'doors3d': {
      const th = e * Math.PI / 2, c = Math.cos(th), sn = Math.sin(th), k = 0.9 + 0.1 * e;
      g.save(); g.globalAlpha = 0.4 + 0.6 * e; g.translate(W / 2, H / 2); g.scale(k, k); g.drawImage(b, -W / 2, -H / 2); g.restore();
      faceX(g, a, 0, (W / 2) * c, 1, 1 + 0.28 * sn, sn * 0.6, 0, W / 2);
      faceX(g, a, W - (W / 2) * c, W, 1 + 0.28 * sn, 1, sn * 0.6, W / 2, W / 2);
      break;
    }
    case 'fold': {
      const th = e * Math.PI / 2, c = Math.cos(th), sn = Math.sin(th);
      g.globalAlpha = e; g.drawImage(b, 0, 0); g.globalAlpha = 1;
      faceX(g, a, W / 2 - (W / 2) * c, W / 2, 1 + 0.22 * sn, 1, sn * 0.65, 0, W / 2);
      faceX(g, a, W / 2, W / 2 + (W / 2) * c, 1, 1 + 0.22 * sn, sn * 0.65, W / 2, W / 2);
      break;
    }
    case 'tiltZoom': {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      g.save(); const ka = 1 - 0.35 * e; g.globalAlpha = 1 - e; g.translate(W / 2, H / 2); g.scale(ka, ka); g.translate(-W / 2, -H / 2);
      faceY(g, a, 0, H, 1 - 0.45 * e, 1, e * 0.5); g.restore();
      g.save(); const kb = 1.25 - 0.25 * e; g.globalAlpha = e; g.translate(W / 2, H / 2 + (1 - e) * H * 0.25); g.scale(kb, kb); g.translate(-W / 2, -H / 2);
      faceY(g, b, 0, H, 1, 1 + 0.35 * (1 - e), (1 - e) * 0.4); g.restore();
      break;
    }
    case 'pageTurn': {
      const x = W * (1 - e), flap = Math.min(x, (W - x) * 0.5);
      g.drawImage(b, 0, 0);
      g.save(); g.beginPath(); g.rect(0, 0, x, H); g.clip(); g.drawImage(a, 0, 0); g.restore();
      // sombra da página sobre a tela nova
      const sh = g.createLinearGradient(x, 0, x + 26, 0); sh.addColorStop(0, 'rgba(0,0,0,0.45)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sh; g.fillRect(x, 0, 26, H);
      // verso da página dobrada: a parte de a espelhada, clara, com degradê de curvatura
      if (flap > 1) {
        g.save(); g.beginPath(); g.rect(x - flap, 0, flap, H); g.clip();
        g.translate(2 * x, 0); g.scale(-1, 1); g.globalAlpha = 0.35; g.drawImage(a, 0, 0); g.restore();
        const fg = g.createLinearGradient(x - flap, 0, x, 0); fg.addColorStop(0, 'rgba(255,255,255,0.15)'); fg.addColorStop(0.7, 'rgba(255,255,255,0.55)'); fg.addColorStop(1, 'rgba(120,120,120,0.6)');
        g.fillStyle = fg; g.fillRect(x - flap, 0, flap, H);
      }
      break;
    }
    case 'tilesFlip': {
      const cols = 8, rows = 6, tw = W / cols, th = H / rows;
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const d = ((c + r) / (cols + rows - 2)) * 0.55, q = c01((p - d) / 0.45), img = q < 0.5 ? a : b, k = Math.abs(Math.cos(q * Math.PI));
        const x = c * tw, y = r * th, w = tw * k;
        g.drawImage(img, x, y, tw, th, x + (tw - w) / 2, y, w, th);
        if (k < 0.98) { g.fillStyle = `rgba(0,0,0,${((1 - k) * 0.5).toFixed(3)})`; g.fillRect(x + (tw - w) / 2, y, w, th); }
      }
      break;
    }
    case 'tunnel': {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      g.save(); const kb = 0.2 + 0.8 * easeOut(p); g.globalAlpha = c01(p * 1.6); g.translate(W / 2, H / 2); g.scale(kb, kb); g.drawImage(b, -W / 2, -H / 2); g.restore();
      g.save(); const ka = 1 + 2.4 * e * e; g.globalAlpha = 1 - e; g.translate(W / 2, H / 2); g.scale(ka, ka); g.drawImage(a, -W / 2, -H / 2); g.restore();
      break;
    }
    case 'rotateZoom': {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      g.save(); g.globalAlpha = 1 - e; g.translate(W / 2, H / 2); g.rotate(e * 0.6); g.scale(1 - 0.8 * e, 1 - 0.8 * e); g.drawImage(a, -W / 2, -H / 2); g.restore();
      g.save(); g.globalAlpha = e; g.translate(W / 2, H / 2); g.rotate(-(1 - e) * 0.6); g.scale(1.6 - 0.6 * e, 1.6 - 0.6 * e); g.drawImage(b, -W / 2, -H / 2); g.restore();
      break;
    }
    // ======================= mescla =======================
    case 'dissolve': {
      const n = noise(W, H), t = e * 1.08 - 0.04;
      pixels(g, a, b, W, H, (i) => smooth(n[i] - 0.03, n[i] + 0.03, t));
      break;
    }
    case 'burn': {
      const n = noise(W, H), t = e * 1.15 - 0.08;
      pixels(g, a, b, W, H, (i) => (n[i] < t ? 1 : 0), (i) => { const d = Math.abs(n[i] - t); if (d > 0.06) return null; const k = 1 - d / 0.06; return [255, 140 + 100 * k, 40 * k, k * 0.9]; });
      break;
    }
    case 'pixelate': {
      const size = Math.max(1, Math.round(s * 24)), src = p < 0.5 ? a : b;
      if (size <= 1) { g.drawImage(src, 0, 0); break; }
      const w = Math.max(1, Math.ceil(W / size)), h = Math.max(1, Math.ceil(H / size)), t = buf('pix', w, h), tc = g2(t);
      tc.imageSmoothingEnabled = true; tc.clearRect(0, 0, w, h); tc.drawImage(src, 0, 0, w, h);
      g.imageSmoothingEnabled = false; g.drawImage(t, 0, 0, w, h, 0, 0, w * size, h * size); g.imageSmoothingEnabled = true;
      break;
    }
    case 'lumaWipe': {
      const db = g2(b).getImageData(0, 0, W, H).data, t = 1 - e * 1.2;
      pixels(g, a, b, W, H, (i) => { const j = i * 4, l = (db[j] * 0.3 + db[j + 1] * 0.59 + db[j + 2] * 0.11) / 255; return smooth(t - 0.08, t + 0.08, l); });
      break;
    }
    case 'ink': {
      g.drawImage(a, 0, 0);
      const R = Math.hypot(W, H);
      const path = () => {
        const r = rng(5);
        for (let k = 0; k < 9; k++) {
          const cx = r() * W, cy = r() * H, rad = R * e * (0.35 + 0.6 * r()), ph = r() * 6;
          for (let i = 0; i <= 28; i++) { const an = (i / 28) * TAU, rr = rad * (1 + 0.14 * Math.sin(5 * an + ph + p * 4)); i ? g.lineTo(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr) : g.moveTo(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr); }
          g.closePath();
        }
      };
      clipDraw(g, b, path);
      g.save(); g.strokeStyle = `rgba(0,0,0,${(0.5 * s).toFixed(3)})`; g.lineWidth = 3; g.beginPath(); path(); g.stroke(); g.restore();
      break;
    }
    case 'glitch': {
      const base = p < 0.5 ? a : b, other = p < 0.5 ? b : a, r = rng(Math.floor(p * 30) + 1), k = s;
      g.drawImage(base, 0, 0);
      for (let i = 0; i < 12; i++) {
        const y = r() * H, h = 2 + r() * H * 0.12, dx = (r() - 0.5) * 70 * k, src = r() < 0.35 * k ? other : base;
        g.drawImage(src, 0, y, W, h, dx, y, W, h);
      }
      g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.35 * k;
      g.drawImage(base, -6 * k, 0); g.drawImage(base, 6 * k, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      if (k > 0.5) { g.fillStyle = `rgba(255,255,255,${((k - 0.5) * 0.2).toFixed(3)})`; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1); }
      break;
    }
    case 'rgbSplit': {
      const t = blend(a, b, W, H, e), d = s * 14;
      const chan = (name: string, color: string) => {
        const c = buf(name, W, H), x = g2(c);
        x.globalCompositeOperation = 'copy'; x.drawImage(t, 0, 0);
        x.globalCompositeOperation = 'multiply'; x.fillStyle = color; x.fillRect(0, 0, W, H);
        x.globalCompositeOperation = 'destination-in'; x.drawImage(t, 0, 0); x.globalCompositeOperation = 'source-over';
        return c;
      };
      const R = chan('chR', '#ff0000'), Gc = chan('chG', '#00ff00'), B = chan('chB', '#0000ff');
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
      g.drawImage(R, -d, 0); g.drawImage(Gc, 0, d * 0.3); g.drawImage(B, d, 0);
      break;
    }
    case 'ripple': {
      const t = blend(a, b, W, H, e), amp = s * 16;
      for (let y = 0; y < H; y += 2) { const dx = Math.sin(y * 0.06 + p * 16) * amp * (0.6 + 0.4 * Math.sin(y * 0.013)); g.drawImage(t, 0, y, W, 2, dx, y, W, 2); }
      break;
    }
    case 'swirl': {
      const t = blend(a, b, W, H, e), R = Math.hypot(W, H) / 2, rings = 16;
      g.drawImage(t, 0, 0);
      for (let i = 0; i < rings; i++) {
        const r0 = (i * R) / rings, r1 = ((i + 1) * R) / rings, ang = s * (1 - i / rings) * 2.6;
        g.save(); g.beginPath(); g.arc(W / 2, H / 2, r1, 0, TAU); g.arc(W / 2, H / 2, r0, 0, TAU, true); g.clip();
        g.translate(W / 2, H / 2); g.rotate(ang); g.drawImage(t, -W / 2, -H / 2); g.restore();
      }
      break;
    }
    case 'lightLeak': {
      g.drawImage(a, 0, 0); g.globalAlpha = e; g.drawImage(b, 0, 0); g.globalAlpha = 1;
      g.globalCompositeOperation = 'screen';
      for (const [px, py, col] of [[0.2 + 0.6 * p, 0.3, '255,170,90'], [0.9 - 0.5 * p, 0.75, '255,90,140'], [0.5, 0.5, '255,240,210']] as [number, number, string][]) {
        const gr = g.createRadialGradient(px * W, py * H, 0, px * W, py * H, W * 0.8);
        gr.addColorStop(0, `rgba(${col},${(0.85 * s).toFixed(3)})`); gr.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
      }
      break;
    }
    case 'dipBlack': {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      if (p < 0.5) { g.globalAlpha = 1 - easeIO(p * 2); g.drawImage(a, 0, 0); } else { g.globalAlpha = easeIO(p * 2 - 1); g.drawImage(b, 0, 0); }
      break;
    }
    case 'zoomBlur': {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      for (const [img, al, dir] of [[a, 1 - e, 1], [b, e, -1]] as [Img, number, number][]) {
        if (al <= 0.01) continue;
        const z = dir > 0 ? e : 1 - e;
        for (let i = 0; i < 7; i++) {
          const k = 1 + z * 0.5 + i * 0.03 * s;
          g.save(); g.globalAlpha = al * (i ? 0.16 : 1); g.translate(W / 2, H / 2); g.scale(k, k); g.drawImage(img, -W / 2, -H / 2); g.restore();
        }
      }
      break;
    }
    case 'crossZoom': {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      g.filter = `blur(${(s * 6).toFixed(1)}px)`;
      g.save(); g.globalAlpha = 1 - e; g.translate(W / 2, H / 2); g.scale(1 + 0.7 * e, 1 + 0.7 * e); g.drawImage(a, -W / 2, -H / 2); g.restore();
      g.save(); g.globalAlpha = e; g.translate(W / 2, H / 2); g.scale(1.7 - 0.7 * e, 1.7 - 0.7 * e); g.drawImage(b, -W / 2, -H / 2); g.restore();
      g.filter = 'none';
      break;
    }
    // ======================= formas =======================
    case 'heart': case 'star': case 'diamond': {
      const R = Math.hypot(W, H) * (type === 'heart' ? 1.25 : type === 'star' ? 1.5 : 0.75), sz = R * e;
      const path = () => {
        if (type === 'heart') heartPath(g, W / 2, H / 2 + sz * 0.1, sz);
        else if (type === 'star') starPath(g, W / 2, H / 2, sz, e * 0.8);
        else { g.moveTo(W / 2, H / 2 - sz); g.lineTo(W / 2 + sz, H / 2); g.lineTo(W / 2, H / 2 + sz); g.lineTo(W / 2 - sz, H / 2); g.closePath(); }
      };
      g.drawImage(a, 0, 0); clipDraw(g, b, path);
      edgeGlow(g, () => { g.beginPath(); path(); }, 0.8 * s);
      break;
    }
    case 'hexagons': {
      const r = 20, hw = Math.sqrt(3) * r, D = Math.hypot(W / 2, H / 2);
      g.drawImage(a, 0, 0);
      const path = () => {
        for (let row = -1, y = 0; y < H + r * 2; row++, y = row * r * 1.5) for (let col = -1; col * hw < W + hw; col++) {
          const cx = col * hw + (row % 2 ? hw / 2 : 0), cy = y, dn = Math.hypot(cx - W / 2, cy - H / 2) / D;
          const q = c01(p * 1.7 - dn * 0.7); if (q <= 0) continue;
          hexPath(g, cx, cy, r * 1.08 * easeOut(q));
        }
      };
      clipDraw(g, b, path);
      break;
    }
    case 'clockWipe': {
      const a0 = -Math.PI / 2, a1 = a0 + e * TAU, R = Math.hypot(W, H);
      g.drawImage(a, 0, 0);
      clipDraw(g, b, () => { g.moveTo(W / 2, H / 2); g.arc(W / 2, H / 2, R, a0, a1); g.closePath(); });
      edgeGlow(g, () => { g.beginPath(); g.moveTo(W / 2, H / 2); g.lineTo(W / 2 + Math.cos(a1) * R, H / 2 + Math.sin(a1) * R); }, 0.9 * s);
      break;
    }
    case 'blinds': {
      const n = 10, bh = H / n;
      g.drawImage(a, 0, 0);
      clipDraw(g, b, () => { for (let i = 0; i < n; i++) { const q = easeOut(c01(p * 1.4 - i * 0.04)); g.rect(0, i * bh + (bh * (1 - q)) / 2, W, bh * q); } });
      break;
    }
    case 'checker': {
      const cols = 8, rows = 6, cw = W / cols, ch = H / rows;
      g.drawImage(a, 0, 0);
      clipDraw(g, b, () => {
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const q = easeOut((c + r) % 2 ? c01(p * 2 - 1) : c01(p * 2)); if (q <= 0) continue;
          g.rect(c * cw + (cw * (1 - q)) / 2, r * ch + (ch * (1 - q)) / 2, cw * q, ch * q);
        }
      });
      break;
    }
    case 'stripes': {
      const n = 9, ang = -Math.PI / 6, L = Math.hypot(W, H), bw = (L * 1.2) / n;
      g.drawImage(a, 0, 0);
      clipDraw(g, b, () => {
        for (let i = 0; i < n; i++) {
          const q = easeOut(c01(p * 1.6 - i * 0.07)); if (q <= 0) continue;
          const x0 = -L * 0.6 + i * bw, pts: [number, number][] = [[x0, -L], [x0 + bw * q, -L], [x0 + bw * q, L], [x0, L]];
          pts.forEach(([x, y], k) => { const X = W / 2 + x * Math.cos(ang) - y * Math.sin(ang), Y = H / 2 + x * Math.sin(ang) + y * Math.cos(ang); k ? g.lineTo(X, Y) : g.moveTo(X, Y); });
          g.closePath();
        }
      });
      break;
    }
    case 'split': {
      const k = 1.12 - 0.12 * e; g.save(); g.translate(W / 2, H / 2); g.scale(k, k); g.drawImage(b, -W / 2, -H / 2); g.restore();
      const d = (H / 2) * e;
      g.drawImage(a, 0, 0, W, H / 2, 0, -d, W, H / 2);
      g.drawImage(a, 0, H / 2, W, H / 2, 0, H / 2 + d, W, H / 2);
      const sh = g.createLinearGradient(0, H / 2 - d - 14, 0, H / 2 - d); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, `rgba(0,0,0,${(0.5 * s).toFixed(3)})`);
      g.fillStyle = sh; g.fillRect(0, H / 2 - d - 14, W, 14);
      break;
    }
    case 'curtain': {
      const k = 1.08 - 0.08 * e; g.save(); g.translate(W / 2, H / 2); g.scale(k, k); g.drawImage(b, -W / 2, -H / 2); g.restore();
      for (const side of [-1, 1]) {
        const off = (W / 2) * easeIO(p) * side;
        g.save(); g.beginPath();
        const edge = (y: number) => W / 2 + off + Math.sin(y * 0.07 + p * 7) * 7 * s;
        if (side < 0) { g.moveTo(off - 2, 0); for (let y = 0; y <= H; y += 8) g.lineTo(edge(y), y); g.lineTo(off - 2, H); }
        else { g.moveTo(W + off + 2, 0); for (let y = 0; y <= H; y += 8) g.lineTo(edge(y), y); g.lineTo(W + off + 2, H); }
        g.closePath(); g.clip(); g.drawImage(a, off, 0);
        // dobras do pano
        g.globalCompositeOperation = 'multiply';
        for (let x = 0; x < W; x += 22) { const gr = g.createLinearGradient(x + off, 0, x + off + 22, 0); gr.addColorStop(0, `rgba(0,0,0,${(0.35 * s).toFixed(3)})`); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${(0.35 * s).toFixed(3)})`); g.fillStyle = gr; g.fillRect(x + off, 0, 22, H); }
        g.restore();
      }
      break;
    }
    case 'shatter': {
      g.drawImage(b, 0, 0);
      for (const sh of shardsFor(W, H)) {
        const t = c01((p - sh.delay) / 0.6); if (t >= 1) continue;
        const dx = sh.vx * t * W * 0.35, dy = t * t * H * 1.3, rot = sh.vr * t;
        g.save(); g.globalAlpha = 1 - t * 0.5;
        g.translate(sh.cx + dx, sh.cy + dy); g.rotate(rot); g.translate(-sh.cx, -sh.cy);
        g.beginPath(); sh.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip();
        g.drawImage(a, 0, 0);
        g.strokeStyle = `rgba(255,255,255,${(0.5 * (1 - t)).toFixed(3)})`; g.lineWidth = 1; g.stroke();
        g.restore();
      }
      break;
    }
    case 'bars': {
      const n = 12, bw = W / n;
      g.drawImage(a, 0, 0);
      for (let i = 0; i < n; i++) {
        const q = easeOut(c01(p * 1.45 - i * 0.035)); if (q <= 0) continue;
        const dy = (1 - q) * H * (i % 2 ? 1 : -1);
        g.drawImage(b, i * bw, 0, bw + 0.5, H, i * bw, dy, bw + 0.5, H);
      }
      break;
    }
    case 'spiral': {
      const cols = 10, rows = 8, cw = W / cols, ch = H / rows, ord = spiralOrder(cols, rows), N = cols * rows;
      g.drawImage(a, 0, 0);
      for (let i = 0; i < N; i++) {
        const q = c01((p * (N + 8) - ord[i]) / 8); if (q <= 0) continue;
        const c = i % cols, r = Math.floor(i / cols);
        g.globalAlpha = q; g.drawImage(b, c * cw, r * ch, cw + 0.5, ch + 0.5, c * cw, r * ch, cw + 0.5, ch + 0.5);
      }
      break;
    }
    default: g.restore(); return false;
  }
  g.restore();
  return true;
}
