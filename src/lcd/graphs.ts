// Gráficos novos da tela da bomba. Eles usam o histórico do sensor (sensors.series) e se mexem de jeitos diferentes:
// a curva tem uma ponta que pulsa, o osciloscópio varre a tela, as colunas nascem crescendo e andam para a esquerda, o
// pulso de luz corre pela linha e o gráfico circular gira com o tempo. O gráfico dos núcleos usa a carga de cada núcleo
// do processador, lida na hora.
import type { GraphEl } from './model';
import { sensors, fmtValue } from './sensors';
import { firstColor, parseGrad, fillOf } from './paint';
import { TAU, alpha, colorAt, mixHex, pct, rounded, glide, stateOf, type Pt } from './draw';
import { drawText } from './textfx';
import { t as tr } from '../lib/i18n';

export type GraphMore = 'smooth' | 'neon' | 'mirror' | 'scan' | 'radial' | 'blocks' | 'heat' | 'peaks' | 'stems' | 'layers' | 'pulse' | 'candles' | 'cores';
export const GRAPH_MORE: GraphMore[] = ['smooth', 'neon', 'mirror', 'scan', 'radial', 'blocks', 'heat', 'peaks', 'stems', 'layers', 'pulse', 'candles', 'cores'];
export const GRAPH_MORE_LABEL: Record<GraphMore, string> = {
  smooth: tr("Curva suave"), neon: tr("Linha neon"), mirror: tr("Onda espelhada"), scan: tr("Osciloscópio"), radial: tr("Gráfico circular"),
  blocks: tr("Matriz de LEDs"), heat: tr("Mapa de calor"), peaks: tr("Colunas com picos"), stems: tr("Pirulitos"), layers: tr("Camadas em 3D"),
  pulse: tr("Linha com pulso"), candles: tr("Velas"), cores: tr("Núcleos do processador"),
};

const HEAT = 'linear-gradient(90deg, #1e3a8a 0%, #06b6d4 28%, #22c55e 52%, #eab308 76%, #ef4444 100%)';
const noShadow = (ctx: CanvasRenderingContext2D) => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; };

/** Curva suave que passa por todos os pontos (Catmull-Rom convertida em curvas de Bézier). */
function smoothPath(ctx: CanvasRenderingContext2D, P: Pt[], move = true) {
  if (!P.length) return;
  if (move) ctx.moveTo(P[0][0], P[0][1]); else ctx.lineTo(P[0][0], P[0][1]);
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
}
interface Bucket { k: number; x0: number; x1: number; avg: number; min: number; max: number; first: number; last: number }

export function drawGraphMore(ctx: CanvasRenderingContext2D, e: GraphEl, ms: number): boolean {
  const v = e.variant as string;
  if (!GRAPH_MORE.includes(v as GraphMore)) return false;
  const { x, y, w, h } = e;
  const col = firstColor(e.color) || '#38bdf8';
  const glow = { c: ctx.shadowColor, b: ctx.shadowBlur };
  const lit = () => { ctx.shadowColor = glow.c; ctx.shadowBlur = glow.b; };
  noShadow(ctx);
  const grid = (rows = 4) => {
    if (!e.grid) return;
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1;
    for (let i = 1; i < rows; i++) { const gy = Math.round(y + (h * i) / rows) + 0.5; ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke(); }
  };

  if (v === 'cores') {
    const list = sensors.cores(), n = Math.max(1, list.length || 8), labels = h >= 46 && w / n >= (n >= 10 ? 13 : 9);
    const lh = labels ? 10 : 0, gap = Math.max(1.5, (w / n) * 0.22), cw = (w - gap * (n - 1)) / n, ch = h - lh;
    for (let i = 0; i < n; i++) {
      const cx0 = x + i * (cw + gap), val = list.length ? glide(ctx, e.id + ':c' + i, list[i]) ?? 0 : 0, k = pct(val, e.auto ? 0 : e.min, e.auto ? 100 : e.max);
      rounded(ctx, cx0, y, cw, ch, Math.min(3, cw / 3)); ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fill();
      if (k > 0.002) {
        const g = ctx.createLinearGradient(0, y + ch, 0, y);
        const top = parseGrad(e.color) ? colorAt(e.color, k) : mixHex(col, '#ef4444', Math.max(0, (k - 0.6) / 0.4));
        g.addColorStop(0, alpha(col, 0.55)); g.addColorStop(1, top);
        lit(); rounded(ctx, cx0, y + ch * (1 - k), cw, ch * k, Math.min(3, cw / 3)); ctx.fillStyle = g; ctx.fill(); noShadow(ctx);
      }
      if (labels) drawText(ctx, { font: 'Inter Variable', size: 8, weight: 600, color: 'rgba(255,255,255,0.45)', align: 'center', shadow: false }, String(i + 1), cx0 - 4, y + ch + 1, cw + 8, 9, 8);
    }
    return true;
  }

  const pts = sensors.series(e.sensor, e.seconds);
  let lo = e.min, hi = e.max;
  if (e.auto && pts.length) { lo = Math.min(...pts.map((q) => q.v)); hi = Math.max(...pts.map((q) => q.v)); const pd = (hi - lo) * 0.15 || 1; lo -= pd; hi += pd; }
  const t1 = Date.now(), span = e.seconds * 1000, t0 = t1 - span;
  const px = (t: number) => x + ((t - t0) / span) * w;
  const py = (val: number) => y + h - pct(val, lo, hi) * h;
  const P: Pt[] = pts.map((q) => [px(q.t), py(q.v)]);
  // grupos de tempo alinhados ao relógio: as colunas andam para a esquerda aos poucos, em vez de pular
  const buckets = (n: number): Bucket[] => {
    const bms = span / n, out: Bucket[] = [];
    for (let k = Math.floor(t0 / bms); k <= Math.floor(t1 / bms); k++) {
      const a = k * bms, b = a + bms, inb = pts.filter((q) => q.t >= a && q.t < b);
      if (!inb.length) continue;
      const vs = inb.map((q) => q.v);
      out.push({ k, x0: Math.max(x, px(a)), x1: Math.min(x + w, px(b)), avg: vs.reduce((s, q) => s + q, 0) / vs.length, min: Math.min(...vs), max: Math.max(...vs), first: vs[0], last: vs[vs.length - 1] });
    }
    return out;
  };

  switch (v as GraphMore) {
    case 'smooth': case 'neon': case 'layers': case 'pulse': {
      grid();
      if (P.length < 2) break;
      if (v === 'layers') {
        // ecos do passado: cada camada de trás é a mesma janela, alguns segundos antes, deslocada para cima e para a direita
        for (let k = 3; k >= 1; k--) {
          const sh = k * span * 0.12, dx = k * w * 0.03, dy = -k * h * 0.09;
          const Q: Pt[] = sensors.series(e.sensor, e.seconds + sh / 1000).filter((q) => q.t <= t1 - sh).map((q) => [px(q.t + sh) + dx, py(q.v) + dy]);
          if (Q.length < 2) continue;
          ctx.beginPath(); smoothPath(ctx, Q); ctx.lineTo(Q[Q.length - 1][0], y + h + dy); ctx.lineTo(Q[0][0], y + h + dy); ctx.closePath();
          ctx.fillStyle = alpha(col, 0.07 + (3 - k) * 0.03); ctx.fill();
          ctx.beginPath(); smoothPath(ctx, Q); ctx.lineWidth = Math.max(1, e.line * 0.7); ctx.strokeStyle = alpha(col, 0.25 + (3 - k) * 0.12); ctx.stroke();
        }
      }
      if (v === 'smooth' || v === 'layers') {
        ctx.beginPath(); smoothPath(ctx, P); ctx.lineTo(P[P.length - 1][0], y + h); ctx.lineTo(P[0][0], y + h); ctx.closePath();
        const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, alpha(col, 0.45)); g.addColorStop(1, alpha(col, 0));
        ctx.fillStyle = g; ctx.fill();
      }
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (v === 'neon') {
        ctx.beginPath(); smoothPath(ctx, P); ctx.lineWidth = e.line * 4; ctx.strokeStyle = alpha(col, 0.14); ctx.shadowColor = col; ctx.shadowBlur = e.line * 6; ctx.stroke(); noShadow(ctx);
        ctx.beginPath(); smoothPath(ctx, P); ctx.lineWidth = e.line * 2; ctx.strokeStyle = alpha(col, 0.4); ctx.stroke();
        ctx.beginPath(); smoothPath(ctx, P); ctx.lineWidth = Math.max(1, e.line * 0.8); ctx.strokeStyle = mixHex(col, '#ffffff', 0.45); ctx.stroke();
      } else if (v === 'pulse') {
        ctx.beginPath(); smoothPath(ctx, P); ctx.lineWidth = e.line; ctx.strokeStyle = alpha(col, 0.45); ctx.stroke();
        const f = (ms / 1700) % 1, x1 = x + f * w * 1.15, x0 = x1 - w * 0.18;
        ctx.save(); ctx.beginPath(); ctx.rect(x0, y - 10, x1 - x0, h + 20); ctx.clip();
        const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, alpha(col, 0)); g.addColorStop(1, mixHex(col, '#ffffff', 0.55));
        ctx.beginPath(); smoothPath(ctx, P); ctx.lineWidth = e.line * 2.2; ctx.strokeStyle = g; ctx.shadowColor = col; ctx.shadowBlur = e.line * 5; ctx.stroke();
        ctx.restore(); noShadow(ctx);
      } else {
        lit(); ctx.beginPath(); smoothPath(ctx, P); ctx.lineWidth = e.line; ctx.strokeStyle = fillOf(ctx, e.color, x, y, w, h); ctx.stroke(); noShadow(ctx);
      }
      // ponta: um ponto que pulsa e, no neon, um anel que se abre
      const L = P[P.length - 1], pulse = 0.5 + 0.5 * Math.sin(ms / 260);
      if (v === 'neon') { const k = (ms % 1300) / 1300; ctx.beginPath(); ctx.arc(L[0], L[1], e.line * (1.5 + k * 6), 0, TAU); ctx.lineWidth = 1.2; ctx.strokeStyle = alpha(col, 1 - k); ctx.stroke(); }
      if (v !== 'pulse') { ctx.beginPath(); ctx.arc(L[0], L[1], Math.max(2, e.line * (1.3 + pulse * 0.5)), 0, TAU); ctx.fillStyle = mixHex(col, '#ffffff', 0.5); ctx.shadowColor = col; ctx.shadowBlur = 8; ctx.fill(); noShadow(ctx); }
      break;
    }
    case 'mirror': {
      const n = Math.max(12, Math.round(w / 3.2)), bs = buckets(n), cy = y + h / 2, lwid = Math.max(1, (w / n) * 0.6);
      ctx.fillStyle = alpha(col, 0.25); ctx.fillRect(x, cy - 0.5, w, 1);
      const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, alpha(col, 0.35)); g.addColorStop(0.5, mixHex(col, '#ffffff', 0.35)); g.addColorStop(1, alpha(col, 0.35));
      ctx.lineCap = 'round'; ctx.lineWidth = lwid; ctx.strokeStyle = g; lit();
      for (const b of bs) { const a = Math.max(0.5, pct(b.avg, lo, hi) * h * 0.48), mx = (b.x0 + b.x1) / 2; ctx.beginPath(); ctx.moveTo(mx, cy - a); ctx.lineTo(mx, cy + a); ctx.stroke(); }
      noShadow(ctx);
      break;
    }
    case 'scan': {
      // grade de osciloscópio
      ctx.lineWidth = 1;
      for (let i = 1; i < 8; i++) { const gx = Math.round(x + (w * i) / 8) + 0.5; ctx.strokeStyle = alpha(col, i === 4 ? 0.2 : 0.09); ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); ctx.stroke(); }
      for (let i = 1; i < 4; i++) { const gy = Math.round(y + (h * i) / 4) + 0.5; ctx.strokeStyle = alpha(col, i === 2 ? 0.2 : 0.09); ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke(); }
      const now = Date.now(), s = (now % span) / span, gapW = 0.07;
      const pos = (t: number) => (t % span) / span;
      const hidden = (f: number) => { const d = (f - s + 1) % 1; return d > 0 && d < gapW; };
      ctx.lineWidth = e.line; ctx.lineCap = 'round';
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        if (now - a.t > span) continue;
        const fa = pos(a.t), fb = pos(b.t);
        if (fb < fa || hidden(fa) || hidden(fb)) continue;
        ctx.strokeStyle = alpha(col, 0.25 + 0.75 * (1 - (now - b.t) / span));
        ctx.beginPath(); ctx.moveTo(x + fa * w, py(a.v)); ctx.lineTo(x + fb * w, py(b.v)); ctx.stroke();
      }
      const lastP = pts[pts.length - 1];
      if (lastP) {
        const hx = x + s * w, hy = py(lastP.v), fl = pos(lastP.t);
        if (fl <= s) { ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(x + fl * w, hy); ctx.lineTo(hx, hy); ctx.stroke(); }
        const g = ctx.createLinearGradient(hx - 14, 0, hx, 0); g.addColorStop(0, alpha(col, 0)); g.addColorStop(1, alpha(col, 0.25));
        ctx.fillStyle = g; ctx.fillRect(hx - 14, y, 14, h);
        ctx.beginPath(); ctx.arc(hx, hy, Math.max(2, e.line * 1.4), 0, TAU); ctx.fillStyle = mixHex(col, '#ffffff', 0.6); ctx.shadowColor = col; ctx.shadowBlur = 10; ctx.fill(); noShadow(ctx);
      }
      break;
    }
    case 'radial': {
      const cx = x + w / 2, cy = y + h / 2, rOut = Math.min(w, h) / 2 - 2, rIn = rOut * 0.36;
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      for (const k of [1, 0.68]) { ctx.beginPath(); ctx.arc(cx, cy, rIn + (rOut - rIn) * k, 0, TAU); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(cx, cy, rIn, 0, TAU); ctx.stroke();
      if (pts.length > 1) {
        const ang = (t: number) => -Math.PI / 2 - ((t1 - t) / span) * TAU * 0.985;
        const Q: Pt[] = pts.map((q) => { const a = ang(q.t), r = rIn + pct(q.v, lo, hi) * (rOut - rIn); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
        ctx.beginPath(); Q.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
        for (let i = pts.length - 1; i >= 0; i--) { const a = ang(pts[i].t); ctx.lineTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn); }
        ctx.closePath();
        const g = ctx.createRadialGradient(cx, cy, rIn, cx, cy, rOut); g.addColorStop(0, alpha(col, 0.05)); g.addColorStop(1, alpha(col, 0.5));
        ctx.fillStyle = g; ctx.fill();
        lit(); ctx.beginPath(); Q.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.lineWidth = e.line; ctx.lineJoin = 'round'; ctx.strokeStyle = col; ctx.stroke(); noShadow(ctx);
        const L = Q[Q.length - 1];
        ctx.beginPath(); ctx.moveTo(cx, cy - rIn); ctx.lineTo(cx, cy - rOut); ctx.lineWidth = 1; ctx.strokeStyle = alpha(col, 0.6); ctx.stroke();
        ctx.beginPath(); ctx.arc(L[0], L[1], Math.max(2, e.line * 1.4), 0, TAU); ctx.fillStyle = mixHex(col, '#ffffff', 0.5); ctx.fill();
        const cur = sensors.value(e.sensor);
        drawText(ctx, { font: 'Inter Variable', size: rIn * 0.62, weight: 800, color: '#ffffff', align: 'center', shadow: false }, fmtValue(cur.value, 0), cx - rIn, cy - rIn * 0.4, rIn * 2, rIn * 0.8, rIn * 0.62);
      }
      break;
    }
    case 'blocks': {
      const rows = Math.max(4, Math.round(h / 9)), cs = h / rows, n = Math.max(6, Math.floor(w / cs)), bs = buckets(n), cw = w / n, gp = Math.max(1, cs * 0.18);
      for (let c = 0; c < n; c++) for (let r = 0; r < rows; r++) { rounded(ctx, x + c * cw + gp / 2, y + r * cs + gp / 2, cw - gp, cs - gp, cs * 0.2); ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fill(); }
      lit();
      for (const b of bs) {
        const c = Math.floor(((b.x0 + b.x1) / 2 - x) / cw); if (c < 0 || c >= n) continue;
        const on = Math.round(pct(b.avg, lo, hi) * rows);
        for (let r = 0; r < on; r++) {
          const k = rows > 1 ? r / (rows - 1) : 0;
          rounded(ctx, x + c * cw + gp / 2, y + h - (r + 1) * cs + gp / 2, cw - gp, cs - gp, cs * 0.2);
          ctx.fillStyle = parseGrad(e.color) ? colorAt(e.color, k) : mixHex(col, '#ffffff', k * 0.4); ctx.fill();
        }
      }
      noShadow(ctx);
      break;
    }
    case 'heat': {
      const n = Math.max(8, Math.round(w / 6)), bs = buckets(n), scale = parseGrad(e.color) ? e.color : HEAT;
      rounded(ctx, x, y, w, h, Math.min(6, h / 4)); ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fill();
      ctx.save(); rounded(ctx, x, y, w, h, Math.min(6, h / 4)); ctx.clip();
      for (const b of bs) { ctx.fillStyle = colorAt(scale, pct(b.avg, lo, hi)); ctx.fillRect(b.x0, y, Math.max(1, b.x1 - b.x0 - 1), h); }
      if (P.length > 1) { ctx.beginPath(); smoothPath(ctx, P); ctx.lineWidth = Math.max(1, e.line * 0.6); ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.stroke(); }
      ctx.restore();
      break;
    }
    case 'peaks': case 'stems': case 'candles': {
      grid();
      const n = v === 'candles' ? Math.max(6, Math.round(w / 11)) : Math.max(8, Math.round(w / (v === 'stems' ? 9 : 7))), bs = buckets(n);
      const st = stateOf(ctx, 'gr:' + e.id, () => new Map<number, number>());
      const keep = new Set(bs.map((b) => b.k));
      for (const k of [...st.keys()]) if (!keep.has(k)) st.delete(k);
      bs.forEach((b, i) => {
        const bw = b.x1 - b.x0, mx = (b.x0 + b.x1) / 2, last = i === bs.length - 1;
        // só a coluna mais nova nasce do zero; as outras já aparecem na altura certa (por exemplo, nas miniaturas)
        const target = pct(b.avg, lo, hi), cur = st.get(b.k) ?? (last ? 0 : target), nv = cur + (target - cur) * 0.12;
        st.set(b.k, Math.abs(target - nv) < 0.002 ? target : nv);
        const hv = st.get(b.k)! * h;
        if (v === 'peaks') {
          const cw = Math.max(1, bw * 0.62), g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, col); g.addColorStop(1, alpha(col, 0.2));
          lit(); rounded(ctx, mx - cw / 2, y + h - hv, cw, hv, Math.min(2, cw / 2)); ctx.fillStyle = g; ctx.fill(); noShadow(ctx);
          const cap = y + h - pct(b.max, lo, hi) * h - 3;
          ctx.fillStyle = mixHex(col, '#ffffff', 0.5); ctx.fillRect(mx - cw / 2, Math.min(cap, y + h - hv - 3), cw, 2);
        } else if (v === 'stems') {
          const r = Math.max(2, Math.min(bw * 0.3, 4)), top = y + h - hv;
          ctx.fillStyle = alpha(col, 0.5); ctx.fillRect(mx - 0.5, top, 1, y + h - top);
          lit(); ctx.beginPath(); ctx.arc(mx, top, last ? r * (1 + 0.25 * Math.sin(ms / 200)) : r, 0, TAU); ctx.fillStyle = col; ctx.fill(); noShadow(ctx);
          if (last) { const k = (ms % 1200) / 1200; ctx.beginPath(); ctx.arc(mx, top, r + k * r * 3, 0, TAU); ctx.lineWidth = 1; ctx.strokeStyle = alpha(col, 1 - k); ctx.stroke(); }
        } else {
          const yo = py(b.first), yc = py(b.last), up = b.last >= b.first, cw = Math.max(2, bw * 0.6);
          ctx.fillStyle = alpha(col, 0.75); ctx.fillRect(mx - 0.5, py(b.max), 1, py(b.min) - py(b.max));
          const top = Math.min(yo, yc), bh = Math.max(1.5, Math.abs(yc - yo));
          rounded(ctx, mx - cw / 2, top, cw, bh, 1);
          if (up) { lit(); ctx.fillStyle = col; ctx.fill(); noShadow(ctx); } else { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = col; ctx.stroke(); }
        }
      });
      break;
    }
  }
  return true;
}
