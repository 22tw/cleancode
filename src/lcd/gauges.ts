// Medidores novos da tela da bomba. Cada estilo desenha o valor (0 a 1) num formato próprio: polígonos e quadrados com
// lados retos, pista de corrida, arco romano, trapézio, tacômetro em J, moldura tecnológica, raios, radar, esfera de
// líquido, espiral, anel ondulado, anel em 3D, arcos espelhados, escala com marcador, órbita com cometa, mira e degraus.
// Os caminhos com lados retos são cortados pelo ângulo a partir do centro, então a abertura do arco (sweep) vale para
// todos: o vão fica sempre embaixo, como nos arcos comuns.
import type { RingEl, TextStyle } from './model';
import type { SensorValue } from './sensors';
import { fmtValue } from './sensors';
import { fillOf, parseGrad, firstColor, lastColor } from './paint';
import { TAU, alpha, colorAt, shade, hash, cumLen, partial, pointAt, polyline, type Pt } from './draw';
import { drawText, measureText } from './textfx';
import { t as tr } from '../lib/i18n';

export type RingMore = 'poly' | 'rsquare' | 'stadium' | 'arch' | 'trap' | 'jtach' | 'chamfer' | 'radial' | 'radar' | 'liquid' | 'spiral' | 'wave' | 'tilt' | 'dual' | 'marker' | 'orbit' | 'hud' | 'steps';
export const RING_MORE: RingMore[] = ['poly', 'rsquare', 'stadium', 'arch', 'trap', 'jtach', 'chamfer', 'radial', 'radar', 'liquid', 'spiral', 'wave', 'tilt', 'dual', 'marker', 'orbit', 'hud', 'steps'];
export const RING_MORE_LABEL: Record<RingMore, string> = {
  poly: tr("Polígono"), rsquare: tr("Quadrado arredondado"), stadium: tr("Pista de corrida"), arch: tr("Arco romano"), trap: tr("Arco de lados retos"),
  jtach: tr("Tacômetro em J"), chamfer: tr("Moldura tecnológica"), radial: tr("Raios"), radar: tr("Radar"), liquid: tr("Esfera de líquido"),
  spiral: tr("Espiral"), wave: tr("Anel ondulado"), tilt: tr("Anel em 3D"), dual: tr("Arcos espelhados"), marker: tr("Escala com marcador"),
  orbit: tr("Órbita com cometa"), hud: tr("Mira tecnológica"), steps: tr("Degraus crescentes"),
};

/** Pontos de um caminho fechado e convexo (em volta do centro, no sentido do relógio) entre o ângulo a0 e a0 + sweep. */
export function cutOutline(outline: Pt[], cx: number, cy: number, a0: number, sweep: number): Pt[] {
  const n = outline.length;
  const rel = outline.map(([px, py]) => (((Math.atan2(py - cy, px - cx) - a0) % TAU) + TAU) % TAU);
  // onde o caminho cruza o ângulo de partida (o valor relativo cai de perto de 2π para perto de 0)
  let j = 0;
  for (let i = 0; i < n; i++) { const p = (i - 1 + n) % n; if (rel[i] < rel[p]) { j = i; break; } }
  const at = (p: Pt, q: Pt, ang: number): Pt => {
    const dx = Math.cos(ang), dy = Math.sin(ang), ex = q[0] - p[0], ey = q[1] - p[1];
    const den = ex * dy - ey * dx;
    if (Math.abs(den) < 1e-9) return p;
    const t = ((cx - p[0]) * dy - (cy - p[1]) * dx) / den;
    const k = Math.max(0, Math.min(1, t));
    return [p[0] + ex * k, p[1] + ey * k];
  };
  const prev = outline[(j - 1 + n) % n];
  const out: Pt[] = [at(prev, outline[j], a0)];
  const full = sweep >= TAU - 1e-3;
  for (let s = 0; s < n; s++) {
    const i = (j + s) % n, q = outline[i], pq = outline[(i - 1 + n) % n];
    if (!full && rel[i] >= sweep) { out.push(at(pq, q, a0 + sweep)); return out; }
    out.push(q);
  }
  out.push(at(outline[(j - 1 + n) % n], outline[j], a0));
  return out;
}

/** Retângulo arredondado como lista de pontos, no sentido do relógio, começando no meio da borda de baixo. */
export function roundRectPts(x: number, y: number, w: number, h: number, r: number, steps = 10): Pt[] {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  const pts: Pt[] = [[x + w / 2, y + h]];
  const corner = (cx: number, cy: number, a0: number) => { for (let i = 0; i <= steps; i++) { const a = a0 + (i / steps) * (Math.PI / 2); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
  corner(x + r, y + h - r, Math.PI / 2); corner(x + r, y + r, Math.PI); corner(x + w - r, y + r, Math.PI * 1.5); corner(x + w - r, y + h - r, 0);
  return pts;
}

/** Tinta que acompanha o caminho: cada trecho recebe a cor do ponto correspondente do degradê (pelo ângulo em volta do centro). */
function pathPaint(ctx: CanvasRenderingContext2D, pts: Pt[], cum: number[], cx: number, cy: number, c1: string, c2: string, lw: number): string | CanvasGradient {
  if (!parseGrad(c1) && (!c2 || c2 === c1)) return c1;
  const r0 = Math.hypot(pts[0][0] - cx, pts[0][1] - cy), pad = Math.min(Math.PI / 4, lw / 2 / Math.max(1, r0) + 0.03);
  const a0 = Math.atan2(pts[0][1] - cy, pts[0][0] - cx) - pad;
  const g = ctx.createConicGradient(a0, cx, cy);
  const N = 28; let prev = 0;
  g.addColorStop(0, colorAt(c1, 0, c2));
  for (let i = 0; i <= N; i++) {
    const pt = pointAt(pts, cum, i / N);
    let rel = ((((Math.atan2(pt.y - cy, pt.x - cx) - a0) % TAU) + TAU) % TAU) / TAU;
    if (i === N && rel < prev) rel = 1;
    if (rel < prev) rel = prev;
    try { g.addColorStop(rel, colorAt(c1, i / N, c2)); } catch { /* cor inválida */ }
    prev = rel;
  }
  try { g.addColorStop(1, colorAt(c1, 1, c2)); } catch { /* */ }
  return g;
}
/** Traço em pedaços, cada um com a sua cor (para caminhos que dão mais de uma volta, como a espiral). */
function strokeChunks(ctx: CanvasRenderingContext2D, pts: Pt[], cum: number[], p: number, c1: string, c2: string) {
  const total = cum[cum.length - 1], N = Math.max(8, Math.round(48 * p));
  for (let k = 1; k <= N; k++) {
    const f0 = ((k - 1) / N) * p, f1 = (k / N) * p, a = pointAt(pts, cum, f0), b = pointAt(pts, cum, f1);
    const seg: Pt[] = [[a.x, a.y]];
    for (let i = 0; i < pts.length; i++) if (cum[i] > f0 * total && cum[i] < f1 * total) seg.push(pts[i]);
    seg.push([b.x, b.y]);
    polyline(ctx, seg); ctx.strokeStyle = colorAt(c1, f1, c2); ctx.stroke();
  }
}

// unidades curtas aparecem junto do número; as longas (MHz, RPM, MB/s) ficam para a legenda
const SHORT_UNIT = ['W', 'V', 'GB'];
const valueStr = (raw: SensorValue, e: RingEl) => fmtValue(raw.value, e.decimals) + (raw.unit === '%' || raw.unit === '°C' ? raw.unit : SHORT_UNIT.includes(raw.unit) ? ' ' + raw.unit : '');
/** Valor e legenda no ponto (cx, cy), no tamanho size. Se o valor passar da largura maxW, a letra diminui até caber. */
function center(ctx: CanvasRenderingContext2D, e: RingEl, raw: SensorValue, cx: number, cy: number, size: number, maxW = size * 3.4, labelAbove = false) {
  if (!e.value) return;
  const str = valueStr(raw, e);
  const base: TextStyle = { font: e.font, size, weight: 700, color: e.valueColor, align: 'center', shadow: false };
  const tw = measureText(ctx, base, str);
  if (tw > maxW) size = Math.max(size * 0.5, size * (maxW / tw));
  const st: TextStyle = { ...base, size };
  const W = size * 8, vy = e.label ? cy + (labelAbove ? size * 0.2 : -size * 0.18) : cy;
  const sh = { c: ctx.shadowColor, b: ctx.shadowBlur };
  drawText(ctx, st, str, cx - W / 2, vy - size * 0.6, W, size * 1.2, size);
  if (e.label) {
    const lw0 = measureText(ctx, { ...st, size: size * 0.38, weight: 600 }, e.label), ls = size * 0.38 * Math.min(1, (maxW * 1.1) / Math.max(1, lw0)), ly = labelAbove ? vy - size * 0.78 : vy + size * 0.8;
    drawText(ctx, { ...st, size: ls, weight: 600, color: alpha(e.valueColor, 0.7) }, e.label, cx - W / 2, ly - ls * 0.6, W, ls * 1.2, ls);
  }
  ctx.shadowColor = sh.c; ctx.shadowBlur = sh.b;
}
const noShadow = (ctx: CanvasRenderingContext2D) => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; };

/** Desenha os medidores novos. Devolve false quando o estilo não é um deles. */
export function drawGaugeMore(ctx: CanvasRenderingContext2D, e: RingEl, raw: SensorValue, p: number, c1: string, c2: string, ms: number): boolean {
  const v = e.variant as string;
  if (!RING_MORE.includes(v as RingMore)) return false;
  const { x, y, w, h } = e;
  const cx = x + w / 2, cy = y + h / 2, lw = Math.max(1, e.thickness);
  const R = Math.max(2, Math.min(w, h) / 2 - lw / 2);
  const sweep = (Math.max(30, Math.min(360, e.sweep)) * Math.PI) / 180;
  const start = Math.PI / 2 + (TAU - sweep) / 2;
  const track = fillOf(ctx, e.track, x, y, w, h);
  const head = lastColor(colorAt(c1, p, c2));
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // caminho com trilho e progresso: o trilho por inteiro e o progresso até p, com a tinta que segue o caminho
  const run = (pts: Pt[], ccx: number, ccy: number, width = lw, cap: CanvasLineCap = 'round', join: CanvasLineJoin = 'round') => {
    const cum = cumLen(pts);
    ctx.lineCap = cap; ctx.lineJoin = join; ctx.lineWidth = width;
    const glow = { c: ctx.shadowColor, b: ctx.shadowBlur };
    noShadow(ctx); polyline(ctx, pts); ctx.strokeStyle = track; ctx.stroke();
    ctx.shadowColor = glow.c; ctx.shadowBlur = glow.b;
    if (p > 0.001) { polyline(ctx, partial(pts, cum, p)); ctx.strokeStyle = pathPaint(ctx, pts, cum, ccx, ccy, c1, c2, width); ctx.stroke(); }
    return cum;
  };

  switch (v as RingMore) {
    case 'poly': {
      const n = Math.max(3, Math.min(12, Math.round(e.sides || 6)));
      const ph = Math.PI / 2 + Math.PI / n;
      const raw0: Pt[] = Array.from({ length: n }, (_, i) => [Math.cos(ph + (i * TAU) / n), Math.sin(ph + (i * TAU) / n)]);
      const xs = raw0.map((q) => q[0]), ys = raw0.map((q) => q[1]);
      const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
      const s = Math.min((w - lw) / bw, (h - lw) / bh);
      const ox = cx - ((Math.max(...xs) + Math.min(...xs)) / 2) * s, oy = cy - ((Math.max(...ys) + Math.min(...ys)) / 2) * s;
      const outline: Pt[] = raw0.map(([a, b]) => [ox + a * s, oy + b * s]);
      // o centro de verdade da figura (a média dos cantos): no triângulo, ele fica mais para baixo que o meio da caixa
      const mx = outline.reduce((q, p) => q + p[0], 0) / n, my = outline.reduce((q, p) => q + p[1], 0) / n;
      run(cutOutline(outline, mx, my, start, sweep), mx, my);
      center(ctx, e, raw, mx, my, s * 0.5 * Math.min(1, 0.55 + n * 0.08), (s * 2 * Math.cos(Math.PI / n) - lw * 2) * 0.8);
      break;
    }
    case 'rsquare': case 'stadium': {
      const rr = v === 'stadium' ? Math.min(w, h) / 2 : Math.min(w, h) * 0.24;
      run(cutOutline(roundRectPts(x + lw / 2, y + lw / 2, w - lw, h - lw, rr), cx, cy, start, sweep), cx, cy);
      center(ctx, e, raw, cx, cy, Math.min(w, h) * 0.3, (w - lw * 3) * 0.85);
      break;
    }
    case 'chamfer': {
      const c = Math.min(w, h) * 0.2, x0 = x + lw / 2, y0 = y + lw / 2, x1 = x + w - lw / 2, y1 = y + h - lw / 2;
      const outline: Pt[] = [[cx, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c], [x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1]];
      run(cutOutline(outline, cx, cy, start, sweep), cx, cy, lw, 'butt', 'miter');
      // moldura fina por dentro e marcas nos cantos
      noShadow(ctx);
      const i = lw * 1.6, ci = c * 0.8;
      const inner: Pt[] = [[x0 + i + ci, y1 - i], [x0 + i, y1 - i - ci], [x0 + i, y0 + i + ci], [x0 + i + ci, y0 + i], [x1 - i - ci, y0 + i], [x1 - i, y0 + i + ci], [x1 - i, y1 - i - ci], [x1 - i - ci, y1 - i]];
      polyline(ctx, inner, true); ctx.lineWidth = 1; ctx.lineJoin = 'miter'; ctx.strokeStyle = alpha(firstColor(c1), 0.35); ctx.stroke();
      center(ctx, e, raw, cx, cy, Math.min(w, h) * 0.26, (w - lw * 5) * 0.85);
      break;
    }
    case 'arch': {
      const x0 = x + lw / 2, x1 = x + w - lw / 2, ra = (x1 - x0) / 2, yt = y + lw / 2, yb = y + h - lw / 2;
      const yc = Math.min(yb, yt + ra);
      const pts: Pt[] = [[x0, yb], [x0, yc]];
      for (let i = 1; i < 40; i++) { const a = Math.PI + (i / 40) * Math.PI; pts.push([cx + Math.cos(a) * ra, yc + Math.sin(a) * ra]); }
      pts.push([x1, yc], [x1, yb]);
      const cum = run(pts, cx, yc);
      // marcas por dentro do arco, a cada 10%
      noShadow(ctx); ctx.lineCap = 'butt';
      for (let k = 0; k <= 10; k++) {
        const q = pointAt(pts, cum, k / 10), nx = Math.cos(q.a + Math.PI / 2), ny = Math.sin(q.a + Math.PI / 2), r0 = lw * 0.9, r1 = r0 + (k % 5 === 0 ? lw * 0.9 : lw * 0.5);
        ctx.beginPath(); ctx.moveTo(q.x + nx * r0, q.y + ny * r0); ctx.lineTo(q.x + nx * r1, q.y + ny * r1);
        ctx.lineWidth = k % 5 === 0 ? 1.6 : 1; ctx.strokeStyle = alpha(e.valueColor, k / 10 <= p ? 0.75 : 0.3); ctx.stroke();
      }
      center(ctx, e, raw, cx, yc + (yb - yc) * 0.25, Math.min(ra * 0.6, (yb - yt) * 0.3), (ra * 2 - lw * 3.2) * 0.9);
      break;
    }
    case 'trap': {
      const x0 = x + lw / 2, x1 = x + w - lw / 2, yt = y + lw / 2, yb = y + h - lw / 2, ins = w * 0.2;
      const pts: Pt[] = [[x0, yb], [x0 + ins, yt], [x1 - ins, yt], [x1, yb]];
      const cum = run(pts, cx, y + h * 0.72, lw, 'butt', 'miter');
      // marcas por dentro, nos lados retos
      noShadow(ctx); ctx.lineCap = 'butt';
      for (let k = 0; k <= 20; k++) {
        const q = pointAt(pts, cum, k / 20), nx = Math.cos(q.a + Math.PI / 2), ny = Math.sin(q.a + Math.PI / 2), big = k % 5 === 0;
        const r0 = lw * 0.85, r1 = r0 + (big ? lw * 0.8 : lw * 0.4);
        ctx.beginPath(); ctx.moveTo(q.x + nx * r0, q.y + ny * r0); ctx.lineTo(q.x + nx * r1, q.y + ny * r1);
        ctx.lineWidth = big ? 1.6 : 1; ctx.strokeStyle = alpha(e.valueColor, k / 20 <= p ? 0.7 : 0.25); ctx.stroke();
      }
      center(ctx, e, raw, cx, y + h * 0.6, Math.min(h * 0.32, (w - ins * 2) * 0.3), (w - ins * 2 - lw * 2) * 0.95);
      break;
    }
    case 'jtach': {
      const x0 = x + lw, x1 = x + w - lw * 0.8, yt = y + lw, yb = y + h - lw * 0.5, rr = Math.min(w, h) * 0.42;
      const ccx = x0 + rr, ccy = yt + rr;
      const pts: Pt[] = [[x0, yb], [x0, ccy]];
      for (let i = 1; i < 24; i++) { const a = Math.PI + (i / 24) * (Math.PI / 2); pts.push([ccx + Math.cos(a) * rr, ccy + Math.sin(a) * rr]); }
      pts.push([ccx, yt], [x1, yt]);
      const cum = cumLen(pts);
      // faixa que engrossa do começo para o fim
      const ribbon = (to: number, w0: number, w1: number) => {
        const N = 60, L: Pt[] = [], Rr: Pt[] = [];
        for (let i = 0; i <= N; i++) {
          const k = (i / N) * to, q = pointAt(pts, cum, k), hw = (w0 + (w1 - w0) * k) / 2;
          const nx = Math.cos(q.a + Math.PI / 2), ny = Math.sin(q.a + Math.PI / 2);
          L.push([q.x + nx * hw, q.y + ny * hw]); Rr.push([q.x - nx * hw, q.y - ny * hw]);
        }
        polyline(ctx, [...L, ...Rr.reverse()], true);
      };
      const glow = { c: ctx.shadowColor, b: ctx.shadowBlur };
      noShadow(ctx);
      ribbon(1, lw * 0.6, lw * 1.7); ctx.fillStyle = track; ctx.fill();
      // zona vermelha nos últimos 15%
      ctx.save(); ribbon(1, lw * 0.6, lw * 1.7); ctx.clip();
      const rz = pointAt(pts, cum, 0.85);
      ctx.fillStyle = alpha(e.critColor || '#ef4444', 0.45); ctx.fillRect(rz.x, y - lw, x + w - rz.x + lw, lw * 4);
      ctx.restore();
      ctx.shadowColor = glow.c; ctx.shadowBlur = glow.b;
      if (p > 0.001) { ribbon(p, lw * 0.6, lw * 1.7); ctx.fillStyle = pathPaint(ctx, pts, cum, ccx, ccy, c1, c2, lw); ctx.fill(); }
      noShadow(ctx); ctx.lineCap = 'butt';
      for (let k = 0; k <= 20; k++) {
        const q = pointAt(pts, cum, k / 20), nx = Math.cos(q.a - Math.PI / 2), ny = Math.sin(q.a - Math.PI / 2), big = k % 5 === 0, hw = (lw * 0.6 + lw * 1.1 * (k / 20)) / 2;
        const r0 = -hw - 2, r1 = r0 - (big ? lw * 0.9 : lw * 0.45);
        ctx.beginPath(); ctx.moveTo(q.x - nx * r0, q.y - ny * r0); ctx.lineTo(q.x - nx * r1, q.y - ny * r1);
        ctx.lineWidth = big ? 1.6 : 1; ctx.strokeStyle = alpha(e.valueColor, 0.45); ctx.stroke();
      }
      if (e.value) {
        const size = Math.min(h * 0.36, (x1 - ccx) * 0.28), vx = ccx + (x1 - ccx) * 0.52, vy = y + h * 0.66;
        center(ctx, e, raw, vx, vy, size, (x1 - ccx) * 0.85);
      }
      break;
    }
    case 'radial': {
      const n = Math.max(8, Math.min(90, e.ticks || 40)), rOut = Math.min(w, h) / 2 - 1, L0 = Math.max(lw * 1.5, rOut * 0.18);
      const on = p * n, lwid = Math.max(1.5, ((rOut * sweep) / n) * 0.42);
      ctx.lineCap = 'round'; ctx.lineWidth = lwid;
      const glow = { c: ctx.shadowColor, b: ctx.shadowBlur };
      for (let i = 0; i < n; i++) {
        const a = start + (n > 1 ? (i / (n - 1)) * sweep : 0), active = i < on, k = n > 1 ? i / (n - 1) : 0;
        const len = active ? L0 * (0.6 + 0.6 * k) : L0 * 0.45;
        const r1 = rOut - lwid / 2, r0 = r1 - len;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0 + cx, Math.sin(a) * r0 + cy); ctx.lineTo(Math.cos(a) * r1 + cx, Math.sin(a) * r1 + cy);
        if (active) { ctx.shadowColor = glow.c; ctx.shadowBlur = glow.b; ctx.strokeStyle = colorAt(c1, k, c2); } else { noShadow(ctx); ctx.strokeStyle = track; }
        ctx.stroke();
      }
      center(ctx, e, raw, cx, cy, (rOut - L0 * 1.2) * 0.62, (rOut - L0 * 1.2) * 1.75);
      break;
    }
    case 'radar': {
      const r = Math.min(w, h) / 2 - 2, a1 = start + sweep * p;
      noShadow(ctx);
      // círculos e cruz de fundo
      ctx.lineWidth = 1; ctx.strokeStyle = track;
      for (const k of [1, 0.66, 0.33]) { ctx.beginPath(); ctx.arc(cx, cy, r * k, 0, TAU); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();
      if (p > 0.001) {
        const g = ctx.createConicGradient(start, cx, cy);
        const span = sweep * p / TAU;
        g.addColorStop(0, alpha(colorAt(c1, 0, c2), 0.05)); g.addColorStop(Math.max(0.0001, span * 0.999), alpha(head, 0.55)); g.addColorStop(Math.min(1, span + 0.0001), 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, start, a1); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
        // borda de fora acesa e o raio que lidera
        const arcPts: Pt[] = []; for (let i = 0; i <= 40; i++) { const a = start + (i / 40) * sweep; arcPts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
        ctx.beginPath(); ctx.arc(cx, cy, r, start, a1); ctx.lineWidth = Math.max(2, lw * 0.35); ctx.lineCap = 'round';
        ctx.strokeStyle = pathPaint(ctx, arcPts, cumLen(arcPts), cx, cy, c1, c2, lw); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r); ctx.lineWidth = 2; ctx.strokeStyle = head; ctx.stroke();
        // um ponto que pisca na borda
        const blink = 0.5 + 0.5 * Math.sin(ms / 180);
        ctx.beginPath(); ctx.arc(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, Math.max(2.5, lw * 0.35) * (1 + blink * 0.5), 0, TAU); ctx.fillStyle = head; ctx.fill();
      }
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 6; center(ctx, e, raw, cx, cy, r * 0.42, r * 1.6); ctx.restore();
      break;
    }
    case 'liquid': {
      const ro = Math.min(w, h) / 2 - 1, ri = ro - Math.max(3, lw * 0.7), t = ms / 1000;
      noShadow(ctx);
      ctx.beginPath(); ctx.arc(cx, cy, ro - Math.max(1, lw * 0.18), 0, TAU); ctx.lineWidth = Math.max(1.5, lw * 0.3); ctx.strokeStyle = track; ctx.stroke();
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, ri, 0, TAU); ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fillRect(cx - ri, cy - ri, ri * 2, ri * 2);
      const surf = cy + ri - ri * 2 * p, amp = Math.max(1.5, ri * 0.06);
      const wave = (ph: number, k: number, fill: string | CanvasGradient) => {
        ctx.beginPath(); ctx.moveTo(cx - ri, cy + ri);
        for (let xx = cx - ri; xx <= cx + ri + 2; xx += 2) ctx.lineTo(xx, surf + Math.sin((xx - cx) / ri * Math.PI * k + ph) * amp);
        ctx.lineTo(cx + ri, cy + ri); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
      };
      wave(t * 2.2 + 1.3, 1.6, alpha(lastColor(c2 || c1), 0.45));
      const lg = ctx.createLinearGradient(0, surf, 0, cy + ri); lg.addColorStop(0, firstColor(colorAt(c1, 1, c2))); lg.addColorStop(1, firstColor(colorAt(c1, 0, c2)));
      wave(-t * 2.8, 1.2, lg);
      // bolhas subindo
      for (let i = 0; i < 7; i++) {
        const sp = 0.25 + hash(i) * 0.35, ph = (t * sp + hash(i + 9)) % 1, bx = cx - ri * 0.7 + hash(i + 3) * ri * 1.4 + Math.sin(t * 2 + i) * 2;
        const by = cy + ri - ph * (cy + ri - surf);
        if (by < surf + 2) continue;
        ctx.beginPath(); ctx.arc(bx, by, Math.max(1, ri * (0.025 + hash(i + 5) * 0.03)), 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
      }
      // reflexo de vidro
      const gl = ctx.createLinearGradient(cx - ri, cy - ri, cx, cy); gl.addColorStop(0, 'rgba(255,255,255,0.22)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.beginPath(); ctx.ellipse(cx - ri * 0.35, cy - ri * 0.45, ri * 0.45, ri * 0.22, -0.6, 0, TAU); ctx.fillStyle = gl; ctx.fill();
      ctx.restore();
      // o número fica por cima do líquido: uma sombra escura por trás deixa o número legível mesmo com cores claras
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = Math.max(4, ri * 0.12); center(ctx, e, raw, cx, cy, ri * 0.52, ri * 1.7); ctx.shadowBlur = Math.max(2, ri * 0.05); center(ctx, e, raw, cx, cy, ri * 0.52, ri * 1.7); ctx.restore();
      break;
    }
    case 'spiral': {
      const turns = 1.55, r0 = Math.min(w, h) / 2 - lw * 0.35, r1 = r0 * 0.45, total = TAU * turns, N = 180;
      const pts: Pt[] = [];
      for (let i = 0; i <= N; i++) { const k = i / N, a = start + k * total, r = r0 + (r1 - r0) * k; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
      const cum = cumLen(pts), lw2 = Math.max(2, lw * 0.55);
      ctx.lineWidth = lw2; ctx.lineCap = 'round';
      const glow = { c: ctx.shadowColor, b: ctx.shadowBlur };
      noShadow(ctx); polyline(ctx, pts); ctx.strokeStyle = track; ctx.stroke();
      ctx.shadowColor = glow.c; ctx.shadowBlur = glow.b;
      if (p > 0.001) strokeChunks(ctx, pts, cum, p, c1, c2);
      const q = pointAt(pts, cum, p);
      if (p > 0.001) { noShadow(ctx); ctx.beginPath(); ctx.arc(q.x, q.y, lw2 * 0.85, 0, TAU); ctx.fillStyle = '#ffffff'; ctx.fill(); }
      center(ctx, e, raw, cx, cy, r1 * 0.62, r1 * 1.75);
      break;
    }
    case 'wave': {
      const amp = Math.max(1.5, lw * 0.45), waves = 12, ph = ms / 1000 * 2.4, rr = R - amp, N = 220;
      noShadow(ctx); ctx.lineWidth = Math.max(1, lw * 0.22);
      ctx.beginPath(); ctx.arc(cx, cy, rr, start, start + sweep); ctx.strokeStyle = track; ctx.stroke();
      if (p > 0.001) {
        const pts: Pt[] = [];
        for (let i = 0; i <= N; i++) { const k = i / N, a = start + k * sweep * p, r = rr + Math.sin(a * waves + ph) * amp; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
        const full: Pt[] = [];
        for (let i = 0; i <= 40; i++) { const a = start + (i / 40) * sweep; full.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
        ctx.lineWidth = Math.max(2, lw * 0.5); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        polyline(ctx, pts); ctx.strokeStyle = pathPaint(ctx, full, cumLen(full), cx, cy, c1, c2, lw); ctx.stroke();
        const last = pts[pts.length - 1];
        noShadow(ctx); ctx.beginPath(); ctx.arc(last[0], last[1], Math.max(2.5, lw * 0.45), 0, TAU); ctx.fillStyle = head; ctx.fill();
      }
      center(ctx, e, raw, cx, cy, (rr - amp * 2) * 0.62, (rr - amp * 2) * 1.75);
      break;
    }
    case 'tilt': {
      const rx = w / 2 - lw, ry = Math.min(rx * 0.36, h * 0.26), ecy = y + h * 0.6, d = Math.max(3, lw * 0.9), N = 90;
      const ring = (frac: number, dy: number): Pt[] => { const pts: Pt[] = []; for (let i = 0; i <= N; i++) { const a = start + (i / N) * sweep * frac; pts.push([cx + Math.cos(a) * rx, ecy + dy + Math.sin(a) * ry]); } return pts; };
      const full = ring(1, 0), cum = cumLen(full);
      ctx.lineWidth = lw; ctx.lineCap = 'round';
      const glow = { c: ctx.shadowColor, b: ctx.shadowBlur };
      noShadow(ctx);
      // lateral do anel (a espessura em 3D), de baixo para cima
      for (let k = d; k >= 1; k--) {
        polyline(ctx, ring(1, k)); ctx.strokeStyle = shade(firstColor(e.track), -0.35); ctx.stroke();
        if (p > 0.001) { polyline(ctx, ring(p, k)); ctx.strokeStyle = shade(colorAt(c1, 0.5, c2), -0.5); ctx.stroke(); }
      }
      polyline(ctx, full); ctx.strokeStyle = track; ctx.stroke();
      ctx.shadowColor = glow.c; ctx.shadowBlur = glow.b;
      if (p > 0.001) { polyline(ctx, ring(p, 0)); ctx.strokeStyle = pathPaint(ctx, full, cum, cx, ecy, c1, c2, lw); ctx.stroke(); }
      // reflexo que corre pelo anel
      noShadow(ctx);
      const hp = (ms / 2600) % 1, hs = ring(1, 0), hq = pointAt(hs, cum, hp);
      ctx.beginPath(); ctx.ellipse(hq.x, hq.y, lw * 0.9, lw * 0.35, hq.a, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
      if (e.value) {
        const size = Math.min(h * 0.3, rx * 0.5);
        const st: TextStyle = { font: e.font, size, weight: 800, color: e.valueColor, align: 'center', shadow: false };
        drawText(ctx, st, valueStr(raw, e), x, ecy - ry - size * 1.15, w, size * 1.2, size);
        if (e.label) drawText(ctx, { ...st, size: size * 0.4, weight: 600, color: alpha(e.valueColor, 0.7) }, e.label, x, ecy - size * 0.25, w, size * 0.5, size * 0.4);
      }
      break;
    }
    case 'dual': {
      const half = sweep / 2, gap = (TAU - sweep) / 2, la = Math.PI / 2 + gap, ra = Math.PI / 2 - gap;
      ctx.lineWidth = lw; ctx.lineCap = 'round';
      const g = ctx.createLinearGradient(0, cy + R, 0, cy - R);
      try { g.addColorStop(0, colorAt(c1, 0, c2)); g.addColorStop(0.5, colorAt(c1, 0.5, c2)); g.addColorStop(1, colorAt(c1, 1, c2)); } catch { /* */ }
      const glow = { c: ctx.shadowColor, b: ctx.shadowBlur };
      noShadow(ctx);
      ctx.beginPath(); ctx.arc(cx, cy, R, la, la + half); ctx.strokeStyle = track; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, R, ra - half, ra); ctx.strokeStyle = track; ctx.stroke();
      ctx.shadowColor = glow.c; ctx.shadowBlur = glow.b;
      if (p > 0.001) {
        ctx.beginPath(); ctx.arc(cx, cy, R, la, la + half * p); ctx.strokeStyle = g; ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, R, ra - half * p, ra); ctx.strokeStyle = g; ctx.stroke();
      }
      // fio fino por dentro
      noShadow(ctx); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R - lw * 0.95, 0, TAU); ctx.strokeStyle = alpha(e.valueColor, 0.12); ctx.stroke();
      center(ctx, e, raw, cx, cy, R * 0.55, (R - lw) * 1.75);
      break;
    }
    case 'marker': {
      const rr = Math.min(w, h) / 2 - lw * 1.6, thin = Math.max(2, lw * 0.32), n = Math.max(2, e.ticks || 10);
      const sg = ctx.createConicGradient(start - 0.05, cx, cy);
      try { const end = sweep / TAU; sg.addColorStop(0, colorAt(c1, 0, c2)); for (let i = 1; i <= 8; i++) sg.addColorStop(Math.min(1, 0.05 / TAU + (end * i) / 8), colorAt(c1, i / 8, c2)); } catch { /* */ }
      noShadow(ctx);
      ctx.lineWidth = thin; ctx.lineCap = 'butt';
      ctx.globalAlpha *= 0.3; ctx.beginPath(); ctx.arc(cx, cy, rr, start, start + sweep); ctx.strokeStyle = sg; ctx.stroke(); ctx.globalAlpha /= 0.3;
      if (p > 0.001) { ctx.beginPath(); ctx.arc(cx, cy, rr, start, start + sweep * p); ctx.strokeStyle = sg; ctx.stroke(); }
      // marcas por fora: grandes e pequenas
      for (let i = 0; i <= n * 4; i++) {
        const a = start + (i / (n * 4)) * sweep, big = i % 4 === 0, r0 = rr + thin, r1 = r0 + (big ? lw * 0.9 : lw * 0.45);
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.lineWidth = big ? 1.6 : 1; ctx.strokeStyle = alpha(e.valueColor, big ? 0.6 : 0.3); ctx.stroke();
      }
      // marcador em triângulo, por fora, apontando para o trilho
      const a = start + sweep * p, tr0 = rr - thin * 0.5, tr1 = rr + lw * 1.5, s2 = lw * 0.6;
      const tip: Pt = [cx + Math.cos(a) * tr0, cy + Math.sin(a) * tr0], bx = cx + Math.cos(a) * tr1, by = cy + Math.sin(a) * tr1;
      const px = -Math.sin(a) * s2, py = Math.cos(a) * s2;
      ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(bx + px, by + py); ctx.lineTo(bx - px, by - py); ctx.closePath();
      ctx.fillStyle = head; ctx.shadowColor = head; ctx.shadowBlur = lw; ctx.fill(); noShadow(ctx);
      center(ctx, e, raw, cx, cy, rr * 0.55, rr * 1.65);
      break;
    }
    case 'orbit': {
      const rr = R, thin = Math.max(2, lw * 0.5);
      noShadow(ctx);
      ctx.setLineDash([1, Math.max(3, rr * 0.07)]); ctx.lineWidth = Math.max(1.5, thin * 0.5); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy, rr, start, start + sweep); ctx.strokeStyle = track; ctx.stroke(); ctx.setLineDash([]);
      if (p > 0.001) {
        const pts: Pt[] = []; for (let i = 0; i <= 60; i++) { const a = start + (i / 60) * sweep; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
        ctx.lineWidth = thin; ctx.beginPath(); ctx.arc(cx, cy, rr, start, start + sweep * p); ctx.strokeStyle = pathPaint(ctx, pts, cumLen(pts), cx, cy, c1, c2, thin); ctx.stroke();
        // cometa: corre do começo até o valor, com uma cauda que some
        const f = ((ms / 1700) % 1) * p;
        for (let k = 14; k >= 0; k--) {
          const ff = f - k * 0.012; if (ff < 0) continue;
          const a = start + sweep * ff, rad = (thin * 0.9 + lw * 0.25) * (1 - k / 16);
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, Math.max(0.6, rad), 0, TAU);
          ctx.fillStyle = k === 0 ? '#ffffff' : alpha(colorAt(c1, ff / Math.max(0.01, p), c2), 0.75 * (1 - k / 15)); ctx.fill();
        }
        const ae = start + sweep * p;
        ctx.beginPath(); ctx.arc(cx + Math.cos(ae) * rr, cy + Math.sin(ae) * rr, thin * 0.9, 0, TAU); ctx.fillStyle = head; ctx.fill();
      }
      center(ctx, e, raw, cx, cy, rr * 0.55, rr * 1.65);
      break;
    }
    case 'hud': {
      const ro = Math.min(w, h) / 2 - 1.5, rm = ro - lw * 1.2 - lw / 2, ri = rm - lw * 0.95;
      noShadow(ctx);
      // anel de traços que gira devagar
      ctx.lineWidth = 1.5; ctx.setLineDash([2, 5]); ctx.lineDashOffset = -ms / 60;
      ctx.beginPath(); ctx.arc(cx, cy, ro, 0, TAU); ctx.strokeStyle = alpha(firstColor(c1), 0.55); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
      // colchetes nos quatro cantos
      ctx.lineWidth = Math.max(1.5, lw * 0.3); ctx.lineCap = 'butt'; ctx.strokeStyle = alpha(lastColor(c2 || c1), 0.85);
      for (let q = 0; q < 4; q++) { const a = Math.PI / 4 + q * Math.PI / 2 + Math.sin(ms / 900) * 0.05; ctx.beginPath(); ctx.arc(cx, cy, ro - lw * 0.55, a - 0.2, a + 0.2); ctx.stroke(); }
      // trilho e valor em blocos
      ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cx, cy, rm, start, start + sweep); ctx.strokeStyle = track; ctx.stroke();
      if (p > 0.001) {
        const pts: Pt[] = []; for (let i = 0; i <= 60; i++) { const a = start + (i / 60) * sweep; pts.push([cx + Math.cos(a) * rm, cy + Math.sin(a) * rm]); }
        ctx.setLineDash([Math.max(3, rm * 0.17), Math.max(1.5, rm * 0.035)]);
        ctx.beginPath(); ctx.arc(cx, cy, rm, start, start + sweep * p); ctx.strokeStyle = pathPaint(ctx, pts, cumLen(pts), cx, cy, c1, c2, lw); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, ri, 0, TAU); ctx.strokeStyle = alpha(e.valueColor, 0.2); ctx.stroke();
      center(ctx, e, raw, cx, cy, ri * 0.62, ri * 1.75);
      break;
    }
    case 'steps': {
      const n = Math.max(6, Math.min(48, e.ticks || 16)), gap = Math.min(0.12, (sweep / n) * 0.3), on = Math.round(p * n), rOut = Math.min(w, h) / 2 - 1;
      ctx.lineCap = 'butt';
      const glow = { c: ctx.shadowColor, b: ctx.shadowBlur };
      for (let i = 0; i < n; i++) {
        const k = n > 1 ? i / (n - 1) : 0, th = lw * (0.35 + 0.95 * k), rr = rOut - th / 2;
        const a0 = start + (i * sweep) / n + gap / 2, a1 = start + ((i + 1) * sweep) / n - gap / 2;
        ctx.lineWidth = th; ctx.beginPath(); ctx.arc(cx, cy, rr, a0, a1);
        if (i < on) { ctx.shadowColor = glow.c; ctx.shadowBlur = glow.b; ctx.strokeStyle = colorAt(c1, k, c2); } else { noShadow(ctx); ctx.strokeStyle = track; }
        ctx.stroke();
      }
      center(ctx, e, raw, cx, cy, (rOut - lw * 1.4) * 0.6, (rOut - lw * 1.4) * 1.75);
      break;
    }
  }
  return true;
}
