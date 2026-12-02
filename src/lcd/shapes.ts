// Formas novas da tela da bomba: polígono, estrela, retângulo chanfrado, cantoneiras de mira, paralelogramo, trapézio,
// seta, cruz, coração, balão de fala, faixa com pontas, aba de pasta, escudo, onda, bolha, pontos, listras e brilho.
// As quatro últimas e a onda se mexem sozinhas. O arredondamento do elemento arredonda os cantos das formas com lados retos.
import type { RectEl } from './model';
import { fillOf } from './paint';
import { TAU, grad, noise, polyline, rounded, type Pt } from './draw';
import { t as tr } from '../lib/i18n';

export type ShapeMore = 'poly' | 'star' | 'chamfer' | 'hud' | 'para' | 'trap' | 'arrow' | 'cross' | 'heart' | 'bubble' | 'ribbon' | 'tab' | 'shield' | 'wave' | 'blob' | 'dots' | 'hatch' | 'sparkle';
export const SHAPE_MORE: ShapeMore[] = ['poly', 'star', 'chamfer', 'hud', 'para', 'trap', 'arrow', 'cross', 'heart', 'bubble', 'ribbon', 'tab', 'shield', 'wave', 'blob', 'dots', 'hatch', 'sparkle'];
export const SHAPE_MORE_LABEL: Record<ShapeMore, string> = {
  poly: tr("Polígono"), star: tr("Estrela"), chamfer: tr("Chanfrado"), hud: tr("Cantoneiras"), para: tr("Paralelogramo"), trap: tr("Trapézio"),
  arrow: tr("Seta"), cross: tr("Cruz"), heart: tr("Coração"), bubble: tr("Balão de fala"), ribbon: tr("Faixa com pontas"), tab: tr("Aba de pasta"),
  shield: tr("Escudo"), wave: tr("Onda"), blob: tr("Bolha"), dots: tr("Pontos"), hatch: tr("Listras"), sparkle: tr("Brilho"),
};

/** Polígono com os cantos arredondados (raio r, limitado pela metade do lado mais curto de cada canto). */
function roundPoly(ctx: CanvasRenderingContext2D, pts: Pt[], r: number) {
  const n = pts.length;
  if (r <= 0.5) { polyline(ctx, pts, true); return; }
  ctx.beginPath();
  const m0: Pt = [(pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2];
  ctx.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n], o = pts[(i - 1 + n) % n];
    const rr = Math.min(r, Math.hypot(p[0] - o[0], p[1] - o[1]) / 2, Math.hypot(q[0] - p[0], q[1] - p[1]) / 2);
    ctx.arcTo(p[0], p[1], q[0], q[1], rr);
  }
  ctx.closePath();
}
/** Pontos de uma figura regular (polígono ou estrela) ajustados para caber na caixa, com a ponta para cima. */
function regular(x: number, y: number, w: number, h: number, n: number, inner = 1): Pt[] {
  const m = inner < 1 ? n * 2 : n, raw: Pt[] = [];
  for (let i = 0; i < m; i++) { const a = -Math.PI / 2 + (i * TAU) / m, r = inner < 1 && i % 2 ? inner : 1; raw.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const xs = raw.map((q) => q[0]), ys = raw.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return raw.map(([a, b]) => [x + ((a - x0) / (x1 - x0)) * w, y + ((b - y0) / (y1 - y0)) * h]);
}
/** Curva fechada e suave que passa pelos pontos. */
function closedSmooth(ctx: CanvasRenderingContext2D, P: Pt[]) {
  const n = P.length;
  ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]);
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  ctx.closePath();
}

export function drawShapeMore(ctx: CanvasRenderingContext2D, e: RectEl, ms: number): boolean {
  const kind = e.shape as string;
  if (!SHAPE_MORE.includes(kind as ShapeMore)) return false;
  const { x, y, w, h } = e, t = ms / 1000, r = Math.max(0, e.radius || 0);
  const fill = grad(ctx, x, y, w, h, e.fill, e.fill2, e.angle);
  const stroke = () => {
    if (!e.stroke || !(e.strokeW > 0)) return;
    ctx.shadowColor = 'transparent'; ctx.setLineDash(e.dashed ? [e.strokeW * 3, e.strokeW * 2] : []);
    ctx.lineWidth = e.strokeW; ctx.lineJoin = 'round'; ctx.strokeStyle = fillOf(ctx, e.stroke, x, y, w, h); ctx.stroke(); ctx.setLineDash([]);
  };
  const solid = () => { ctx.fillStyle = fill; ctx.fill(); stroke(); };
  switch (kind as ShapeMore) {
    case 'poly': roundPoly(ctx, regular(x, y, w, h, Math.max(3, Math.min(12, Math.round(e.sides || 6)))), Math.min(r, 30)); solid(); break;
    case 'star': roundPoly(ctx, regular(x, y, w, h, Math.max(3, Math.min(12, Math.round(e.sides || 5))), 0.46), Math.min(r, 6)); solid(); break;
    case 'chamfer': {
      const c = Math.max(2, Math.min(r || Math.min(w, h) * 0.18, w / 2, h / 2));
      polyline(ctx, [[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]], true); solid();
      break;
    }
    case 'hud': {
      const len = Math.min(w, h) * 0.24, lw = Math.max(2, e.strokeW || 3);
      if (e.stroke) { ctx.save(); rounded(ctx, x + lw, y + lw, w - lw * 2, h - lw * 2, r); ctx.lineWidth = 1; ctx.strokeStyle = fillOf(ctx, e.stroke, x, y, w, h); ctx.setLineDash(e.dashed ? [3, 3] : []); ctx.stroke(); ctx.restore(); ctx.setLineDash([]); }
      ctx.lineWidth = lw; ctx.lineCap = 'square'; ctx.lineJoin = 'miter'; ctx.strokeStyle = fill;
      const o = lw / 2;
      ctx.beginPath();
      ctx.moveTo(x + o, y + o + len); ctx.lineTo(x + o, y + o); ctx.lineTo(x + o + len, y + o);
      ctx.moveTo(x + w - o - len, y + o); ctx.lineTo(x + w - o, y + o); ctx.lineTo(x + w - o, y + o + len);
      ctx.moveTo(x + w - o, y + h - o - len); ctx.lineTo(x + w - o, y + h - o); ctx.lineTo(x + w - o - len, y + h - o);
      ctx.moveTo(x + o + len, y + h - o); ctx.lineTo(x + o, y + h - o); ctx.lineTo(x + o, y + h - o - len);
      ctx.stroke(); ctx.lineCap = 'butt';
      break;
    }
    case 'para': { const sk = Math.min(w * 0.28, h * 0.6); roundPoly(ctx, [[x + sk, y], [x + w, y], [x + w - sk, y + h], [x, y + h]], Math.min(r, 10)); solid(); break; }
    case 'trap': { const ins = w * 0.18; roundPoly(ctx, [[x + ins, y], [x + w - ins, y], [x + w, y + h], [x, y + h]], Math.min(r, 10)); solid(); break; }
    case 'arrow': { const tip = Math.min(h / 2, w * 0.4); roundPoly(ctx, [[x, y], [x + w - tip, y], [x + w, y + h / 2], [x + w - tip, y + h], [x, y + h], [x + tip, y + h / 2]], Math.min(r, 4)); solid(); break; }
    case 'cross': {
      const k = Math.min(w, h) * 0.34, cx = x + w / 2, cy = y + h / 2;
      roundPoly(ctx, [[cx - k / 2, y], [cx + k / 2, y], [cx + k / 2, cy - k / 2], [x + w, cy - k / 2], [x + w, cy + k / 2], [cx + k / 2, cy + k / 2], [cx + k / 2, y + h], [cx - k / 2, y + h], [cx - k / 2, cy + k / 2], [x, cy + k / 2], [x, cy - k / 2], [cx - k / 2, cy - k / 2]], Math.min(r, k / 3));
      solid(); break;
    }
    case 'heart': {
      const cx = x + w / 2;
      ctx.beginPath(); ctx.moveTo(cx, y + h * 0.3);
      ctx.bezierCurveTo(cx, y + h * 0.05, x + w * 0.05, y - h * 0.02, x + w * 0.02, y + h * 0.32);
      ctx.bezierCurveTo(x, y + h * 0.58, x + w * 0.28, y + h * 0.78, cx, y + h);
      ctx.bezierCurveTo(x + w * 0.72, y + h * 0.78, x + w, y + h * 0.58, x + w * 0.98, y + h * 0.32);
      ctx.bezierCurveTo(x + w * 0.95, y - h * 0.02, cx, y + h * 0.05, cx, y + h * 0.3);
      ctx.closePath(); solid(); break;
    }
    case 'bubble': {
      const bh = h * 0.8, rr = Math.min(r || 12, bh / 2);
      // um caminho só (balão e ponta juntos), para a borda não passar por dentro do balão
      ctx.beginPath(); ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + bh, rr); ctx.arcTo(x + w, y + bh, x, y + bh, rr);
      ctx.lineTo(x + w * 0.34, y + bh); ctx.lineTo(x + w * 0.12, y + h); ctx.lineTo(x + w * 0.17, y + bh);
      ctx.arcTo(x, y + bh, x, y, rr); ctx.arcTo(x, y, x + w, y, rr); ctx.closePath();
      solid(); break;
    }
    case 'ribbon': { const n = Math.min(h * 0.35, w * 0.15); polyline(ctx, [[x, y], [x + w, y], [x + w - n, y + h / 2], [x + w, y + h], [x, y + h], [x + n, y + h / 2]], true); solid(); break; }
    case 'tab': {
      const th = Math.min(h * 0.18, 22), tw = w * 0.42, rr = Math.min(r || 10, (h - th) / 2);
      ctx.beginPath(); ctx.moveTo(x, y + th + rr); ctx.arcTo(x, y, x + tw, y, Math.min(rr, th)); ctx.lineTo(x + tw - th * 0.4, y);
      ctx.lineTo(x + tw + th * 0.6, y + th); ctx.arcTo(x + w, y + th, x + w, y + h, rr); ctx.arcTo(x + w, y + h, x, y + h, rr); ctx.arcTo(x, y + h, x, y, rr); ctx.closePath();
      solid(); break;
    }
    case 'shield': {
      const cx = x + w / 2, rr = Math.min(r || 10, w * 0.2);
      ctx.beginPath(); ctx.moveTo(cx, y); ctx.arcTo(x + w, y, x + w, y + h * 0.5, rr); ctx.lineTo(x + w, y + h * 0.45);
      ctx.quadraticCurveTo(x + w, y + h * 0.82, cx, y + h); ctx.quadraticCurveTo(x, y + h * 0.82, x, y + h * 0.45);
      ctx.arcTo(x, y, cx, y, rr); ctx.closePath(); solid(); break;
    }
    case 'wave': {
      const amp = h * 0.16, base = y + h * 0.36;
      ctx.beginPath(); ctx.moveTo(x, y + h);
      for (let xx = 0; xx <= w + 1; xx += 2) ctx.lineTo(x + xx, base + Math.sin((xx / w) * TAU * 1.5 + t * 2) * amp + Math.sin((xx / w) * TAU * 3.2 - t * 1.3) * amp * 0.3);
      ctx.lineTo(x + w, y + h); ctx.closePath(); solid(); break;
    }
    case 'blob': {
      const n = 9, P: Pt[] = [], cx = x + w / 2, cy = y + h / 2;
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU, k = 0.8 + 0.2 * noise(i + 1, t * 0.7); P.push([cx + Math.cos(a) * (w / 2) * k, cy + Math.sin(a) * (h / 2) * k]); }
      closedSmooth(ctx, P); solid(); break;
    }
    case 'dots': {
      const s = Math.max(6, Math.min(w, h) / 7), cols = Math.max(1, Math.floor(w / s)), rows = Math.max(1, Math.floor(h / s));
      const ox = x + (w - cols * s) / 2 + s / 2, oy = y + (h - rows * s) / 2 + s / 2;
      ctx.fillStyle = fill;
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const k = 0.55 + 0.45 * Math.sin(t * 2.6 - (i + j) * 0.45);
        ctx.beginPath(); ctx.arc(ox + i * s, oy + j * s, s * 0.2 * k + s * 0.06, 0, TAU); ctx.fill();
      }
      if (e.stroke && e.strokeW > 0) { rounded(ctx, x, y, w, h, r); stroke(); }
      break;
    }
    case 'hatch': {
      const s = Math.max(4, Math.min(w, h) / 9), off = (t * s * 0.8) % (s * 2);
      ctx.save(); rounded(ctx, x, y, w, h, r); ctx.clip();
      ctx.fillStyle = fill;
      for (let xx = -h - s * 2 + off; xx < w + h; xx += s * 2) { ctx.beginPath(); ctx.moveTo(x + xx, y + h); ctx.lineTo(x + xx + h, y); ctx.lineTo(x + xx + h + s, y); ctx.lineTo(x + xx + s, y + h); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      if (e.stroke && e.strokeW > 0) { rounded(ctx, x, y, w, h, r); stroke(); }
      break;
    }
    case 'sparkle': {
      const cx = x + w / 2, cy = y + h / 2, k = 0.78 + 0.22 * Math.sin(t * 3.2), rot = Math.sin(t * 0.8) * 0.25;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(k, k);
      const rx = w / 2, ry = h / 2, q = 0.16;
      ctx.beginPath(); ctx.moveTo(0, -ry);
      ctx.quadraticCurveTo(rx * q, -ry * q, rx, 0); ctx.quadraticCurveTo(rx * q, ry * q, 0, ry);
      ctx.quadraticCurveTo(-rx * q, ry * q, -rx, 0); ctx.quadraticCurveTo(-rx * q, -ry * q, 0, -ry); ctx.closePath();
      ctx.translate(-cx, -cy);
      ctx.fillStyle = grad(ctx, x, y, w, h, e.fill, e.fill2, e.angle); ctx.fill();
      ctx.restore();
      break;
    }
  }
  return true;
}
