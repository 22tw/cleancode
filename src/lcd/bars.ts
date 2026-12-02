// Barras novas da tela da bomba. Todas são desenhadas deitadas, numa caixa local de comprimento L e espessura T. Na barra
// vertical, a caixa é girada 90 graus, então a mesma conta serve para as duas direções (o líquido sobe, as listras andam
// para cima e assim por diante).
import type { BarEl } from './model';
import { fillOf, parseGrad, lastColor } from './paint';
import { TAU, alpha, colorAt, mixHex, shade, hash, noise, rounded } from './draw';
import { t as tr } from '../lib/i18n';

export type BarMore = 'stripes' | 'liquid' | 'shimmer' | 'chevrons' | 'slant' | 'dots' | 'marker' | 'glowtip' | 'steps' | 'eq' | 'outline' | 'ticks' | 'cubes';
export const BAR_MORE: BarMore[] = ['stripes', 'liquid', 'shimmer', 'chevrons', 'slant', 'dots', 'marker', 'glowtip', 'steps', 'eq', 'outline', 'ticks', 'cubes'];
export const BAR_MORE_LABEL: Record<BarMore, string> = {
  stripes: tr("Listras em movimento"), liquid: tr("Líquido com ondas"), shimmer: tr("Reflexo que passa"), chevrons: tr("Setas"), slant: tr("Blocos inclinados"),
  dots: tr("Pontos"), marker: tr("Régua com marcador"), glowtip: tr("Ponta brilhante"), steps: tr("Degraus de sinal"), eq: tr("Equalizador"),
  outline: tr("Cápsula com borda"), ticks: tr("Régua de traços"), cubes: tr("Blocos em 3D"),
};

/** Degradê ao longo do comprimento da barra (do começo ao fim), com as cores do elemento. */
function lenPaint(ctx: CanvasRenderingContext2D, L: number, c1: string, c2: string): string | CanvasGradient {
  if (!parseGrad(c1) && (!c2 || c2 === c1)) return c1;
  const g = ctx.createLinearGradient(0, 0, Math.max(1, L), 0);
  try { for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, colorAt(c1, i / 6, c2)); } catch { return c1; }
  return g;
}
const noShadow = (ctx: CanvasRenderingContext2D) => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; };

export function drawBarMore(ctx: CanvasRenderingContext2D, e: BarEl, p: number, c1: string, c2: string, ms: number): boolean {
  const v = e.variant as string;
  if (!BAR_MORE.includes(v as BarMore)) return false;
  const vert = !!e.vertical, L = vert ? e.h : e.w, T = vert ? e.w : e.h, t = ms / 1000;
  ctx.save();
  if (vert) { ctx.translate(e.x, e.y + e.h); ctx.rotate(-Math.PI / 2); } else ctx.translate(e.x, e.y);
  const track = fillOf(ctx, e.track, 0, 0, L, T);
  const paint = lenPaint(ctx, L, c1, c2);
  const rad = Math.min(e.radius, T / 2);
  const glow = { c: ctx.shadowColor, b: ctx.shadowBlur };
  const lit = () => { ctx.shadowColor = glow.c; ctx.shadowBlur = glow.b; };
  const head = colorAt(c1, p, c2);
  const fl = L * p;
  noShadow(ctx);
  switch (v as BarMore) {
    case 'stripes': {
      rounded(ctx, 0, 0, L, T, rad); ctx.fillStyle = track; ctx.fill();
      if (fl > 0.5) {
        lit(); rounded(ctx, 0, 0, Math.max(fl, Math.min(T, L)), T, rad); ctx.fillStyle = paint; ctx.fill(); noShadow(ctx);
        ctx.save(); rounded(ctx, 0, 0, Math.max(fl, Math.min(T, L)), T, rad); ctx.clip();
        const bw = Math.max(4, T * 0.7), off = (t * T * 1.4) % (bw * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        for (let xx = -T - bw * 2 + off; xx < fl + T; xx += bw * 2) { ctx.beginPath(); ctx.moveTo(xx + T, 0); ctx.lineTo(xx + T + bw, 0); ctx.lineTo(xx + bw, T); ctx.lineTo(xx, T); ctx.closePath(); ctx.fill(); }
        const gl = ctx.createLinearGradient(0, 0, 0, T); gl.addColorStop(0, 'rgba(255,255,255,0.25)'); gl.addColorStop(0.5, 'rgba(255,255,255,0)');
        ctx.fillStyle = gl; ctx.fillRect(0, 0, fl, T);
        ctx.restore();
      }
      break;
    }
    case 'liquid': {
      ctx.save(); rounded(ctx, 0, 0, L, T, rad); ctx.fillStyle = track; ctx.fill(); ctx.clip();
      if (p > 0.002) {
        const amp = Math.max(1, Math.min(T * 0.1, 4));
        const front = (ph: number, k: number, fill: string | CanvasGradient) => {
          ctx.beginPath(); ctx.moveTo(0, 0);
          for (let yy = 0; yy <= T + 1; yy += 1.5) ctx.lineTo(fl + Math.sin((yy / T) * Math.PI * 2 * k + ph) * amp, yy);
          ctx.lineTo(0, T); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
        };
        front(t * 3 + 1.4, 0.8, alpha(lastColor(c2 || c1), 0.45));
        lit(); front(-t * 3.6, 1, paint); noShadow(ctx);
        for (let i = 0; i < 6; i++) {
          const sp = 0.18 + hash(i) * 0.3, ph = (t * sp + hash(i + 4)) % 1, bx = ph * fl, by = T * (0.2 + hash(i + 7) * 0.6) + Math.sin(t * 3 + i) * T * 0.06;
          if (bx > fl - amp * 2) continue;
          ctx.beginPath(); ctx.arc(bx, by, Math.max(0.8, T * (0.04 + hash(i + 2) * 0.05)), 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fill();
        }
      }
      const gl = ctx.createLinearGradient(0, 0, 0, T); gl.addColorStop(0, 'rgba(255,255,255,0.16)'); gl.addColorStop(0.35, 'rgba(255,255,255,0)');
      ctx.fillStyle = gl; ctx.fillRect(0, 0, L, T);
      ctx.restore();
      break;
    }
    case 'shimmer': {
      rounded(ctx, 0, 0, L, T, rad); ctx.fillStyle = track; ctx.fill();
      if (fl > 0.5) {
        const fw = Math.max(fl, Math.min(T, L));
        lit(); rounded(ctx, 0, 0, fw, T, rad); ctx.fillStyle = paint; ctx.fill(); noShadow(ctx);
        ctx.save(); rounded(ctx, 0, 0, fw, T, rad); ctx.clip();
        const k = (t % 2.4) / 2.4, bx = -L * 0.3 + k * L * 1.6, bw = Math.max(T * 1.5, L * 0.12);
        const g = ctx.createLinearGradient(bx - bw, 0, bx + bw, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, fw, T);
        ctx.restore();
      }
      break;
    }
    case 'chevrons': {
      const n = Math.max(3, e.segments || Math.max(6, Math.round(L / Math.max(6, T * 0.8)))), cw = L / n, on = p * n;
      const run = Math.floor(t * 11) % (Math.ceil(on) + 4);
      for (let i = 0; i < n; i++) {
        const x0 = i * cw, k = n > 1 ? i / (n - 1) : 0, a = cw * 0.42;
        ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0 + a, 0); ctx.lineTo(x0 + cw * 0.96, T / 2); ctx.lineTo(x0 + a, T); ctx.lineTo(x0, T); ctx.lineTo(x0 + cw * 0.54, T / 2); ctx.closePath();
        if (i < on) { lit(); const c = colorAt(c1, k, c2); ctx.fillStyle = Math.abs(i - run) < 1 ? mixHex(c, '#ffffff', 0.55) : c; } else { noShadow(ctx); ctx.fillStyle = track; }
        ctx.fill();
      }
      break;
    }
    case 'slant': {
      const n = Math.max(3, e.segments || 12), sk = T * 0.5, gap = Math.max(1.5, T * 0.12), sw = (L - sk - gap * (n - 1)) / n, on = Math.round(p * n);
      for (let i = 0; i < n; i++) {
        const x0 = i * (sw + gap), k = n > 1 ? i / (n - 1) : 0;
        ctx.beginPath(); ctx.moveTo(x0 + sk, 0); ctx.lineTo(x0 + sk + sw, 0); ctx.lineTo(x0 + sw, T); ctx.lineTo(x0, T); ctx.closePath();
        if (i < on) { lit(); ctx.globalAlpha = i === on - 1 ? 0.75 + 0.25 * Math.sin(t * 6) : 1; ctx.fillStyle = colorAt(c1, k, c2); } else { noShadow(ctx); ctx.globalAlpha = 1; ctx.fillStyle = track; }
        ctx.fill(); ctx.globalAlpha = 1;
      }
      break;
    }
    case 'dots': {
      const n = Math.max(3, e.segments || Math.max(5, Math.floor(L / (T * 1.35)))), step = L / n, r = Math.min(T / 2, step * 0.42), on = Math.round(p * n);
      for (let i = 0; i < n; i++) {
        const k = n > 1 ? i / (n - 1) : 0, last = i === on - 1, rr = last ? r * (1 + 0.15 * Math.sin(t * 5)) : r;
        ctx.beginPath(); ctx.arc(step * (i + 0.5), T / 2, rr, 0, TAU);
        if (i < on) { lit(); ctx.fillStyle = colorAt(c1, k, c2); } else { noShadow(ctx); ctx.fillStyle = track; }
        ctx.fill();
      }
      break;
    }
    case 'marker': {
      const th = Math.max(2, T * 0.2), ly = T * 0.62, pad = T * 0.3;
      const g = lenPaint(ctx, L, c1, c2);
      ctx.globalAlpha = 0.3; rounded(ctx, pad, ly - th / 2, L - pad * 2, th, th / 2); ctx.fillStyle = g; ctx.fill(); ctx.globalAlpha = 1;
      const fx = pad + (L - pad * 2) * p;
      if (p > 0.001) { lit(); rounded(ctx, pad, ly - th / 2, fx - pad, th, th / 2); ctx.fillStyle = g; ctx.fill(); noShadow(ctx); }
      for (let i = 0; i <= 10; i++) {
        const xx = pad + ((L - pad * 2) * i) / 10, big = i % 5 === 0;
        ctx.fillStyle = 'rgba(255,255,255,' + (big ? 0.55 : 0.28) + ')'; ctx.fillRect(xx - 0.5, ly + th, 1, big ? T * 0.3 : T * 0.18);
      }
      const s = Math.max(3, T * 0.3);
      ctx.beginPath(); ctx.moveTo(fx, ly - th / 2 - 1); ctx.lineTo(fx - s, ly - th / 2 - 1 - s * 1.3); ctx.lineTo(fx + s, ly - th / 2 - 1 - s * 1.3); ctx.closePath();
      ctx.fillStyle = head; ctx.shadowColor = head; ctx.shadowBlur = s * 1.5; ctx.fill(); noShadow(ctx);
      break;
    }
    case 'glowtip': {
      const th = Math.max(2, T * 0.32);
      rounded(ctx, 0, (T - th * 0.6) / 2, L, th * 0.6, th); ctx.fillStyle = track; ctx.fill();
      if (fl > 0.5) {
        lit(); rounded(ctx, 0, (T - th) / 2, fl, th, th); ctx.fillStyle = paint; ctx.fill();
        const pr = T * 0.42 * (1 + 0.18 * Math.sin(t * 5));
        ctx.beginPath(); ctx.arc(Math.max(pr, fl - pr * 0.3), T / 2, pr, 0, TAU);
        ctx.shadowColor = head; ctx.shadowBlur = T * 1.2; ctx.fillStyle = mixHex(head, '#ffffff', 0.35); ctx.fill(); noShadow(ctx);
      }
      break;
    }
    case 'steps': {
      const n = Math.max(3, e.segments || 8), gap = Math.max(1.5, L * 0.012), cw = (L - gap * (n - 1)) / n, on = Math.round(p * n);
      for (let i = 0; i < n; i++) {
        const k = n > 1 ? i / (n - 1) : 0, hh = T * (0.22 + 0.78 * ((i + 1) / n));
        rounded(ctx, i * (cw + gap), T - hh, cw, hh, Math.min(rad, cw / 3));
        if (i < on) { lit(); ctx.fillStyle = colorAt(c1, k, c2); } else { noShadow(ctx); ctx.fillStyle = track; }
        ctx.fill();
      }
      break;
    }
    case 'eq': {
      const n = Math.max(4, e.segments || Math.max(10, Math.round(L / Math.max(5, T * 0.45)))), gap = Math.max(1, (L / n) * 0.22), cw = L / n - gap, on = p * n;
      for (let i = 0; i < n; i++) {
        const k = n > 1 ? i / (n - 1) : 0, active = i < on;
        const hh = active ? T * (0.35 + 0.65 * noise(i + 1, t * 3.2)) : T * 0.14;
        rounded(ctx, i * (cw + gap) + gap / 2, T - hh, cw, hh, Math.min(rad, cw / 2));
        if (active) { lit(); ctx.fillStyle = colorAt(c1, k, c2); } else { noShadow(ctx); ctx.fillStyle = track; }
        ctx.fill();
      }
      break;
    }
    case 'outline': {
      const bw = Math.max(1.2, T * 0.09), pad = Math.max(2, T * 0.2);
      rounded(ctx, bw / 2, bw / 2, L - bw, T - bw, rad); ctx.lineWidth = bw; ctx.strokeStyle = alpha(colorAt(c1, 0.5, c2), 0.55); ctx.stroke();
      rounded(ctx, pad, pad, L - pad * 2, T - pad * 2, Math.max(0, rad - pad)); ctx.fillStyle = track; ctx.fill();
      if (p > 0.001) {
        const fw = Math.max(Math.min(T - pad * 2, L - pad * 2), (L - pad * 2) * p);
        lit(); ctx.globalAlpha = 0.88 + 0.12 * Math.sin(t * 2.5);
        rounded(ctx, pad, pad, fw, T - pad * 2, Math.max(0, rad - pad)); ctx.fillStyle = paint; ctx.fill(); ctx.globalAlpha = 1; noShadow(ctx);
        const gl = ctx.createLinearGradient(0, pad, 0, T - pad); gl.addColorStop(0, 'rgba(255,255,255,0.3)'); gl.addColorStop(0.5, 'rgba(255,255,255,0)');
        rounded(ctx, pad, pad, fw, (T - pad * 2) / 2, Math.max(0, rad - pad)); ctx.fillStyle = gl; ctx.fill();
      }
      break;
    }
    case 'ticks': {
      const step = Math.max(3, Math.min(T * 0.3, 7)), n = Math.max(4, Math.floor(L / step)), lwid = Math.max(1, step * 0.42);
      for (let i = 0; i < n; i++) {
        const xx = (i + 0.5) * (L / n), k = xx / L, active = k <= p;
        const hh = active ? T * (0.82 + 0.18 * Math.sin(t * 6 - i * 0.35)) : T * 0.38;
        ctx.fillStyle = active ? colorAt(c1, k, c2) : track;
        if (active) lit(); else noShadow(ctx);
        ctx.fillRect(xx - lwid / 2, (T - hh) / 2, lwid, hh);
      }
      break;
    }
    case 'cubes': {
      const n = Math.max(3, e.segments || 10), d = T * 0.3, dx = d * 0.85, gap = Math.max(1.5, T * 0.08), cw = (L - dx - gap * (n - 1)) / n, on = Math.round(p * n);
      for (let i = 0; i < n; i++) {
        const x0 = i * (cw + gap), k = n > 1 ? i / (n - 1) : 0, active = i < on, c = active ? colorAt(c1, k, c2) : '';
        const face = () => { ctx.beginPath(); ctx.rect(x0, d, cw, T - d); };
        const top = () => { ctx.beginPath(); ctx.moveTo(x0, d); ctx.lineTo(x0 + dx, 0); ctx.lineTo(x0 + dx + cw, 0); ctx.lineTo(x0 + cw, d); ctx.closePath(); };
        const side = () => { ctx.beginPath(); ctx.moveTo(x0 + cw, d); ctx.lineTo(x0 + cw + dx, 0); ctx.lineTo(x0 + cw + dx, T - d); ctx.lineTo(x0 + cw, T); ctx.closePath(); };
        if (active) {
          lit(); face(); ctx.fillStyle = c; ctx.fill(); noShadow(ctx);
          top(); ctx.fillStyle = shade(c, 0.35); ctx.fill(); side(); ctx.fillStyle = shade(c, -0.35); ctx.fill();
        } else {
          ctx.lineWidth = 1; ctx.strokeStyle = track; face(); ctx.stroke(); top(); ctx.stroke(); side(); ctx.stroke();
        }
      }
      break;
    }
  }
  ctx.restore();
  return true;
}
