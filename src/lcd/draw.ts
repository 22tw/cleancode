// Peças de desenho usadas por todos os elementos da tela da bomba: medidas de fonte, cores, degradês, caixas arredondadas,
// telas auxiliares e o valor que desliza até a leitura nova. Os arquivos de texto animado, medidores, barras, gráficos e
// formas usam estas mesmas peças, então tudo fica com o mesmo jeito.
import type { TextStyle, El } from './model';
import { fillOf, parseGrad, firstColor, lastColor } from './paint';

export const TAU = Math.PI * 2;
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const fontOf = (s: Pick<TextStyle, 'font' | 'size' | 'weight' | 'italic'>, size = s.size) => `${s.italic ? 'italic ' : ''}${s.weight} ${size}px "${s.font}", "Inter Variable", "Segoe UI", sans-serif`;

export function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), rr);
}

/** Degradê linear no ângulo dado (graus; 90 = da esquerda para a direita). Sem a segunda cor, devolve a cor sólida. */
export function grad(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, a: string, b: string, angle = 90): string | CanvasGradient {
  if (parseGrad(a)) return fillOf(ctx, a, x, y, w, h);
  if (!b) return a;
  const rad = ((angle - 90) * Math.PI) / 180;
  const cx = x + w / 2, cy = y + h / 2, len = (Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad))) / 2;
  const g = ctx.createLinearGradient(cx - Math.cos(rad) * len, cy - Math.sin(rad) * len, cx + Math.cos(rad) * len, cy + Math.sin(rad) * len);
  try { g.addColorStop(0, a); g.addColorStop(1, b); } catch { return a; }
  return g;
}

/** Aplica a caixa das letras escolhida. O versalete é feito pela fonte (fontVariantCaps), então o texto fica igual. */
export function caseText(s: Pick<TextStyle, 'case' | 'upper'>, str: string) {
  const c = s.case || (s.upper ? 'upper' : '');
  if (c === 'upper') return str.toLocaleUpperCase();
  if (c === 'lower') return str.toLocaleLowerCase();
  if (c === 'title') return str.toLocaleLowerCase().replace(/(^|[\s\-(])(\p{L})/gu, (_m, a: string, b: string) => a + b.toLocaleUpperCase());
  return str;
}

/** A cor com transparência (a = 0 a 1), para qualquer formato de cor do CSS. */
export const alpha = (c: string, a: number) => `color-mix(in srgb, ${firstColor(c)} ${Math.round(clamp01(a) * 100)}%, transparent)`;
export const pct = (v: number | null, min: number, max: number) => (v === null || max <= min ? 0 : clamp01((v - min) / (max - min)));
export const unitOf = (u: string) => (u === '%' || u === '°C' ? u : u ? ' ' + u : '');

const HEX = /^#[0-9a-f]{6}$/i;
const rgbOf = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** Mistura duas cores no ponto k (0 a 1). Em hexadecimal (#rrggbb), a conta é direta; nas outras, o navegador mistura. */
export function mixHex(a: string, b: string, k: number) {
  a = firstColor(a); b = lastColor(b || a);
  if (HEX.test(a) && HEX.test(b)) {
    const pa = rgbOf(a), pb = rgbOf(b);
    return '#' + pa.map((c, i) => Math.round(c + (pb[i] - c) * clamp01(k)).toString(16).padStart(2, '0')).join('');
  }
  if (!b || a === b) return a;
  return `color-mix(in srgb, ${b} ${Math.round(clamp01(k) * 100)}%, ${a})`;
}
/** Cor no ponto k (0 a 1) de uma cor, de um degradê ou de duas cores (spec e c2). */
export function colorAt(spec: string, k: number, c2 = ''): string {
  const g = parseGrad(spec);
  if (!g) return c2 ? mixHex(spec, c2, k) : spec;
  const pos = clamp01(k) * 100, st = g.stops;
  if (pos <= st[0].pos) return st[0].color;
  for (let i = 1; i < st.length; i++) {
    if (pos <= st[i].pos) { const a = st[i - 1], b = st[i]; return mixHex(a.color, b.color, (pos - a.pos) / Math.max(0.001, b.pos - a.pos)); }
  }
  return st[st.length - 1].color;
}
/** Escurece (k negativo) ou clareia (k positivo) uma cor. */
export const shade = (c: string, k: number) => (k < 0 ? `color-mix(in srgb, ${firstColor(c)} ${Math.round((1 + k) * 100)}%, #000000)` : `color-mix(in srgb, ${firstColor(c)} ${Math.round((1 - k) * 100)}%, #ffffff)`);

/** Cor do valor conforme as faixas do elemento: a partir de critAt, critColor; a partir de warnAt, warnColor. */
export function zone(el: El, v: number | null, base: string) {
  if (v === null) return base;
  if (el.critAt && el.critColor && v >= el.critAt) return el.critColor;
  if (el.warnAt && el.warnColor && v >= el.warnAt) return el.warnColor;
  return base;
}

/** Número de 0 a 1 que parece sorteado, mas é sempre o mesmo para a mesma entrada (as animações não tremem). */
export function hash(n: number) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
/** Ruído suave no tempo: muda devagar e sem saltos. */
export function noise(seed: number, t: number) {
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
  return hash(seed * 17.3 + i) * (1 - u) + hash(seed * 17.3 + i + 1) * u;
}

/**
 * Valor dos elementos gráficos (arco, barra e ícone de nível): quando chega uma leitura nova, ele desliza até ela em vez de
 * saltar. Os números continuam mostrando a leitura direta.
 * O valor anda uns 63% da distância a cada 0,25 segundo (curva exponencial), separado por tela e por elemento.
 */
const shown = new WeakMap<object, Map<string, { v: number; last: number }>>();
export function glide(ctx: CanvasRenderingContext2D, id: string, raw: number | null): number | null {
  if (raw === null || raw === undefined || !isFinite(raw)) return raw ?? null;
  const now = performance.now();
  let m = shown.get(ctx.canvas); if (!m) { m = new Map(); shown.set(ctx.canvas, m); }
  const st = m.get(id);
  if (!st) { m.set(id, { v: raw, last: now }); return raw; }
  const dt = Math.min(1, (now - st.last) / 1000); st.last = now;
  st.v += (raw - st.v) * (1 - Math.exp(-dt / 0.25));
  if (Math.abs(raw - st.v) < 1e-3) st.v = raw;
  return st.v;
}

/** Guarda um estado pequeno por tela (canvas) e por chave: números que rolam, picos dos gráficos e outros. */
const states = new WeakMap<object, Map<string, any>>();
export function stateOf<T>(ctx: CanvasRenderingContext2D, key: string, init: () => T): T {
  let m = states.get(ctx.canvas); if (!m) { m = new Map(); states.set(ctx.canvas, m); }
  if (!m.has(key)) m.set(key, init());
  return m.get(key) as T;
}

/** Escala atual do desenho (a prévia ampliada e as miniaturas desenham o mesmo elemento em tamanhos diferentes). */
export function scaleOf(ctx: CanvasRenderingContext2D) {
  const m = ctx.getTransform();
  return Math.max(0.25, Math.min(8, Math.hypot(m.a, m.b)));
}

/**
 * Desenha numa tela auxiliar do tamanho da caixa (na resolução atual) e cola o resultado no lugar. Serve para os efeitos
 * que pintam só por cima do que já foi desenhado (brilho que passa, líquido dentro das letras), sem sujar o fundo.
 */
const pool: OffscreenCanvas[] = [];
type Blit = (src: OffscreenCanvas, x: number, y: number, w: number, h: number) => void;
export function layer(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, paint: (g: CanvasRenderingContext2D, take: () => CanvasRenderingContext2D) => void, blit?: Blit) {
  const k = scaleOf(ctx), bw = Math.max(1, Math.ceil(w * k)), bh = Math.max(1, Math.ceil(h * k));
  if (bw * bh > 4096 * 4096) return;
  const used: OffscreenCanvas[] = [];
  const take = () => {
    const c = pool.pop() || new OffscreenCanvas(bw, bh);
    if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; }
    used.push(c);
    const g = c.getContext('2d') as unknown as CanvasRenderingContext2D;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, bw, bh); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.filter = 'none';
    g.setTransform(k, 0, 0, k, -x * k, -y * k);
    return g;
  };
  const g = take();
  try { paint(g, take); if (blit) blit(used[0], x, y, w, h); else ctx.drawImage(used[0], x, y, w, h); } finally { pool.push(...used); }
}
/** A tela auxiliar de um layer (para colar uma dentro da outra). */
export const canvasOf = (g: CanvasRenderingContext2D) => g.canvas as unknown as CanvasImageSource;
/** Cola uma tela auxiliar dentro de outra, as duas com a mesma caixa. */
export function paste(dst: CanvasRenderingContext2D, src: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  dst.save(); dst.drawImage(canvasOf(src), x, y, w, h); dst.restore();
}

/** Ponto e lista de pontos usados pelos caminhos dos medidores e das formas. */
export type Pt = [number, number];
/** Comprimento acumulado de uma lista de pontos. */
export function cumLen(pts: Pt[]) {
  const out = [0];
  for (let i = 1; i < pts.length; i++) out.push(out[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return out;
}
/** Os pontos do começo do caminho até a fração p (0 a 1) do comprimento total. */
export function partial(pts: Pt[], cum: number[], p: number): Pt[] {
  const total = cum[cum.length - 1], target = clamp01(p) * total;
  if (target <= 0 || pts.length < 2) return [pts[0]];
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (cum[i] <= target) { out.push(pts[i]); continue; }
    const k = (target - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
    out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k]);
    break;
  }
  return out;
}
/** Ponto e direção na fração p do caminho. */
export function pointAt(pts: Pt[], cum: number[], p: number): { x: number; y: number; a: number } {
  const total = cum[cum.length - 1], target = clamp01(p) * total;
  let i = 1; while (i < pts.length - 1 && cum[i] < target) i++;
  const a = pts[i - 1], b = pts[i], k = (target - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
  return { x: a[0] + (b[0] - a[0]) * clamp01(k), y: a[1] + (b[1] - a[1]) * clamp01(k), a: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}
export function polyline(ctx: CanvasRenderingContext2D, pts: Pt[], close = false) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  if (close) ctx.closePath();
}
