// Desenho do layout da tela da bomba num canvas. O editor e a janela que envia os quadros usam esta mesma função,
// então a prévia do editor é igual ao que aparece na bomba.
import type { El, Project, Scene, TextStyle, RingEl, BarEl, GraphEl, ImageEl, ClockEl, RectEl, SensorEl, TextEl, Transition } from './model';
import { poseAt, sceneDuration, sceneTransition } from './model';
import { sensors, fmtValue } from './sensors';
import { mediaNow, frameAt } from './media';
import { LOCALE } from '../lib/i18n';
import { fillOf, parseGrad, firstColor, lastColor } from './paint';
import { drawBackground, bgById } from './backgrounds';
import { drawIcon, iconById } from './icons';
import { drawModel3D } from './models3d';
import { drawTransition } from './transitions';
import { drawMore } from './transitionsMore';
import type { IconEl, Model3DEl } from './model';

const fontOf = (s: Pick<TextStyle, 'font' | 'size' | 'weight' | 'italic'>, size = s.size) => `${s.italic ? 'italic ' : ''}${s.weight} ${size}px "${s.font}", "Inter Variable", "Segoe UI", sans-serif`;

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath(); ctx.roundRect(x, y, w, h, rr);
}
/** Degradê linear no ângulo dado (graus; 90 = de cima para baixo). Sem a segunda cor, devolve a cor sólida. */
function grad(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, a: string, b: string, angle = 90): string | CanvasGradient {
  if (parseGrad(a)) return fillOf(ctx, a, x, y, w, h);
  if (!b) return a;
  const rad = ((angle - 90) * Math.PI) / 180;
  const cx = x + w / 2, cy = y + h / 2, len = (Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad))) / 2;
  const g = ctx.createLinearGradient(cx - Math.cos(rad) * len, cy - Math.sin(rad) * len, cx + Math.cos(rad) * len, cy + Math.sin(rad) * len);
  g.addColorStop(0, a); g.addColorStop(1, b);
  return g;
}
function drawImageFit(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number, fit: 'cover' | 'contain' | 'fill') {
  if (fit === 'fill') { ctx.drawImage(img, x, y, w, h); return; }
  const s = fit === 'cover' ? Math.max(w / img.width, h / img.height) : Math.min(w / img.width, h / img.height);
  const dw = img.width * s, dh = img.height * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}
/** Aplica a caixa das letras escolhida. O versalete é feito pela fonte (fontVariantCaps), então o texto fica igual. */
/** Estilo da legenda do valor do sensor. Ela tem fonte, peso, cor e alinhamento próprios. */
export function labelStyle(e: SensorEl): TextStyle {
  return { ...e, font: e.labelFont || e.font, size: e.labelSize, weight: e.labelWeight ?? 500, color: e.labelColor, align: e.labelAlign || e.align, shadow: false, case: '', upper: false, underline: false, strike: false, outline: '', outlineW: 0 };
}
/** Largura do texto escrito com o estilo dado. */
function measure(ctx: CanvasRenderingContext2D, s: TextStyle, str: string) {
  ctx.font = fontOf(s, s.size); (ctx as any).letterSpacing = `${s.spacing || 0}px`; (ctx as any).fontVariantCaps = s.case === 'small' ? 'small-caps' : 'normal';
  const w = ctx.measureText(caseText(s, str)).width + (s.outlineW || 0) * 2;
  (ctx as any).letterSpacing = '0px'; (ctx as any).fontVariantCaps = 'normal';
  return w;
}
export function caseText(s: Pick<TextStyle, 'case' | 'upper'>, str: string) {
  const c = s.case || (s.upper ? 'upper' : '');
  if (c === 'upper') return str.toLocaleUpperCase();
  if (c === 'lower') return str.toLocaleLowerCase();
  if (c === 'title') return str.toLocaleLowerCase().replace(/(^|[\s\-(])(\p{L})/gu, (_m, a: string, b: string) => a + b.toLocaleUpperCase());
  return str;
}
function text(ctx: CanvasRenderingContext2D, s: TextStyle, str: string, x: number, y: number, w: number, h: number, size = s.size) {
  ctx.font = fontOf(s, size);
  (ctx as any).fontVariantCaps = s.case === 'small' ? 'small-caps' : 'normal';
  ctx.fillStyle = fillOf(ctx, s.color, x, y, w, h);
  ctx.textBaseline = 'middle';
  ctx.textAlign = s.align;
  (ctx as any).letterSpacing = `${s.spacing || 0}px`;
  str = caseText(s, str);
  if (s.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = Math.max(2, size / 6); ctx.shadowOffsetY = Math.max(1, size / 18); }
  const tx = s.align === 'left' ? x : s.align === 'right' ? x + w : x + w / 2;
  // contorno por baixo do preenchimento (fica do lado de fora das letras)
  if (s.outline && (s.outlineW || 0) > 0) {
    ctx.lineJoin = 'round'; ctx.lineWidth = (s.outlineW || 0) * 2; ctx.strokeStyle = fillOf(ctx, s.outline, x, y, w, h);
    ctx.strokeText(str, tx, y + h / 2);
  }
  ctx.fillText(str, tx, y + h / 2);
  // sublinhado e tachado: linhas da largura do texto, na cor do texto
  if (s.underline || s.strike) {
    const tw = ctx.measureText(str).width, x0 = s.align === 'left' ? tx : s.align === 'right' ? tx - tw : tx - tw / 2;
    const th = Math.max(1, Math.round(size / 14)), mid = y + h / 2;
    if (s.underline) ctx.fillRect(x0, mid + size * 0.36, tw, th);
    if (s.strike) ctx.fillRect(x0, mid - th / 2 + size * 0.02, tw, th);
  }
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  (ctx as any).letterSpacing = '0px';
  (ctx as any).fontVariantCaps = 'normal';
}
/** A cor com transparência (a = 0 a 1), para qualquer formato de cor do CSS. */
const alpha = (c: string, a: number) => `color-mix(in srgb, ${firstColor(c)} ${Math.round(a * 100)}%, transparent)`;
const pct = (v: number | null, min: number, max: number) => (v === null || max <= min ? 0 : Math.max(0, Math.min(1, (v - min) / (max - min))));

export function clockText(format: ClockEl['format'], now: Date) {
  const hh = String(now.getHours()).padStart(2, '0'), mm = String(now.getMinutes()).padStart(2, '0'), ss = String(now.getSeconds()).padStart(2, '0');
  switch (format) {
    case 'HH:mm': return `${hh}:${mm}`;
    case 'HH:mm:ss': return `${hh}:${mm}:${ss}`;
    case 'date': return now.toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric' });
    case 'weekday': return now.toLocaleDateString(LOCALE, { weekday: 'long' });
    default: return now.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
  }
}

/** Cor do valor conforme as faixas do elemento: a partir de critAt, critColor; a partir de warnAt, warnColor. */
function zone(el: El, v: number | null, base: string) {
  if (v === null) return base;
  if (el.critAt && el.critColor && v >= el.critAt) return el.critColor;
  if (el.warnAt && el.warnColor && v >= el.warnAt) return el.warnColor;
  return base;
}
/** Mistura duas cores em hexadecimal (#rrggbb) no ponto k (0 a 1). Outras cores ficam como estão. */
function mixHex(a: string, b: string, k: number) {
  a = firstColor(a); b = lastColor(b);
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return k < 0.5 ? a : b || a;
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)), pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + pa.map((c, i) => Math.round(c + (pb[i] - c) * k).toString(16).padStart(2, '0')).join('');
}
const unitOf = (u: string) => (u === '%' || u === '°C' ? u : u ? ' ' + u : '');

/**
 * Valor dos elementos gráficos (arco, barra e ícone de nível): quando chega uma leitura nova, ele desliza até ela em vez de
 * saltar. Os números continuam mostrando a leitura direta.
 * O valor anda uns 63% da distância a cada 0,25 segundo (curva exponencial), separado por tela e por elemento.
 */
const shown = new WeakMap<object, Map<string, { v: number; last: number }>>();
function glide(ctx: CanvasRenderingContext2D, id: string, raw: number | null): number | null {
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
const glided = (ctx: CanvasRenderingContext2D, id: string, v: { value: number | null; unit: string }) => ({ ...v, value: glide(ctx, id, v.value) });

/** Quanto cada ícone já girou (em voltas), separado por tela e por elemento: a velocidade muda sem o ícone pular. */
const iconSpin = new WeakMap<object, Map<string, { spin: number; last: number }>>();
const norm = (v: number | null, min: number, max: number) => (v === null || max <= min ? null : Math.max(0, Math.min(1, (v - min) / (max - min))));
function drawEl(ctx: CanvasRenderingContext2D, el: El, t: number) {
  const { x, y, w, h } = el;
  switch (el.type) {
    case 'icon': {
      const e = el as IconEl;
      const now = performance.now();
      let m = iconSpin.get(ctx.canvas); if (!m) { m = new Map(); iconSpin.set(ctx.canvas, m); }
      let st = m.get(e.id); if (!st) { st = { spin: Math.random(), last: now }; m.set(e.id, st); }
      const dt = Math.min(0.2, (now - st.last) / 1000); st.last = now;
      const v = e.sensor ? norm(glide(ctx, e.id, sensors.value(e.sensor).value), e.min, e.max) : null;
      // com sensor, o ícone gira mais rápido quanto maior o valor (por exemplo, a rotação de uma ventoinha)
      const rate = (e.speed || 1) * (v === null ? (e.sensor ? 0.15 : 1) : 0.15 + 2.6 * v);
      st.spin += dt * rate;
      const kind = iconById(e.icon)?.kind;
      const level = v ?? (kind === 'level' ? 0.55 + 0.35 * Math.sin(t / 1600) : 0.5);
      drawIcon(ctx, e.icon, x, y, w, h, { c1: firstColor(e.color) || '#ffffff', c2: firstColor(e.color2) || '#22d3ee', spin: st.spin, v: level, t: t / 1000 * (e.speed || 1) });
      break;
    }
    case 'model3d': {
      const e = el as Model3DEl;
      const rpm = e.sensor ? sensors.value(e.sensor).value ?? 0 : 0;
      const lk = e.model === 'gpu' ? 'sys:gpuLoad' : e.model === 'ram' ? 'sys:ramPct' : 'sys:cpuLoad';
      const load = (sensors.value(lk).value ?? 30) / 100;
      drawModel3D(ctx, e.id, x, y, w, h, { model: e.model, color: e.color, color2: e.color2, rpm, load, view: e.view, speed: e.speed || 1 });
      break;
    }
    case 'rect': {
      const e = el as RectEl;
      const fill = grad(ctx, x, y, w, h, e.fill, e.fill2, e.angle);
      if (e.shape === 'ellipse') { ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
      else if (e.shape === 'line') { rounded(ctx, x, y + h / 2 - Math.max(1, e.strokeW || 2) / 2, w, Math.max(1, e.strokeW || 2), 99); ctx.fillStyle = fill; ctx.fill(); break; }
      else if (e.shape === 'ring') { ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, Math.max(1, w / 2 - (e.strokeW || 4) / 2), Math.max(1, h / 2 - (e.strokeW || 4) / 2), 0, 0, Math.PI * 2); ctx.lineWidth = e.strokeW || 4; ctx.strokeStyle = fill; ctx.stroke(); break; }
      else { rounded(ctx, x, y, w, h, e.radius); ctx.fillStyle = fill; ctx.fill(); }
      if (e.stroke && e.strokeW > 0) { ctx.shadowColor = 'transparent'; ctx.setLineDash(e.dashed ? [e.strokeW * 3, e.strokeW * 2] : []); ctx.lineWidth = e.strokeW; ctx.strokeStyle = fillOf(ctx, e.stroke, x, y, w, h); ctx.stroke(); }
      break;
    }
    case 'text': { const e = el as TextEl; text(ctx, e, e.text, x, y, w, h); break; }
    case 'clock': { const e = el as ClockEl; text(ctx, e, clockText(e.format, new Date()), x, y, w, h); break; }
    case 'sensor': {
      const e = el as SensorEl;
      const v = sensors.value(e.sensor); // números mudam direto; só os elementos gráficos deslizam
      const main = fmtValue(v.value, e.decimals) + (e.unit ? unitOf(v.unit) : '');
      const style = { ...e, color: zone(e, v.value, e.color) };
      if (e.label) {
        const ls = labelStyle(e), pos = e.labelPos || 'top';
        if (pos === 'top' || pos === 'bottom') {
          const lh = e.labelSize * 1.25 + (e.labelGap || 0);
          const ly = pos === 'top' ? y : y + h - lh, vy = pos === 'top' ? y + lh : y;
          text(ctx, ls, e.label, x, pos === 'top' ? ly : ly + (e.labelGap || 0), w, e.labelSize * 1.25, e.labelSize);
          text(ctx, style, main, x, vy, w, h - lh);
        } else {
          // legenda antes ou depois do valor, na mesma linha: o conjunto segue o alinhamento do valor
          const gap = e.labelGap ?? 6, lw = measure(ctx, ls, e.label), vw = measure(ctx, style, main);
          const gw = lw + gap + vw, x0 = e.align === 'left' ? x : e.align === 'right' ? x + w - gw : x + (w - gw) / 2;
          const lx = pos === 'left' ? x0 : x0 + vw + gap, vx = pos === 'left' ? x0 + lw + gap : x0;
          text(ctx, { ...ls, align: 'left' }, e.label, lx, y, lw, h, e.labelSize);
          text(ctx, { ...style, align: 'left' }, main, vx, y, vw, h);
        }
      } else text(ctx, style, main, x, y, w, h);
      break;
    }
    case 'ring': {
      const e = el as RingEl;
      const raw = sensors.value(e.sensor);
      const v = glided(ctx, e.id, raw); // o arco desliza até a leitura nova
      const p = pct(v.value, e.min, e.max);
      const c1 = zone(e, v.value, e.color), c2 = zone(e, v.value, e.color2 || e.color);
      const r = Math.min(w, h) / 2 - e.thickness / 2, cx = x + w / 2, cy = y + h / 2;
      const sweep = (Math.max(30, Math.min(360, e.sweep)) * Math.PI) / 180;
      const start = Math.PI / 2 + (Math.PI * 2 - sweep) / 2;
      // o degradê começa um pouco antes do arco, na medida da ponta arredondada (metade da espessura). Sem isso, a ponta do
      // início caía no fim do degradê e aparecia com a cor final.
      const conic = (lw: number, rr = r): string | CanvasGradient => {
        const pad = Math.min(Math.PI / 4, lw / 2 / Math.max(1, rr) + 0.02), full = Math.PI * 2;
        const g = ctx.createConicGradient(start - pad, cx, cy);
        const pg = parseGrad(c1);
        if (pg) {
          // cada cor do degradê fica no ponto correspondente do arco
          g.addColorStop(0, pg.stops[0].color);
          for (const st of pg.stops) g.addColorStop(Math.min(1, (pad + (sweep * st.pos) / 100) / full), st.color);
          g.addColorStop(1, pg.stops[pg.stops.length - 1].color);
          return g;
        }
        g.addColorStop(0, c1); g.addColorStop(pad / full, c1);
        g.addColorStop(Math.min(1, (pad + sweep) / full), c2); g.addColorStop(1, c2);
        return g;
      };
      ctx.lineCap = 'round';
      if (e.variant === 'segments') {
        // anel de blocos: cada bloco acende conforme o valor, com a cor indo da inicial à final
        const n = Math.max(6, e.ticks || 24), gap = Math.min(0.5, (sweep / n) * 0.35), on = Math.round(p * n);
        ctx.lineCap = 'butt'; ctx.lineWidth = e.thickness;
        for (let i = 0; i < n; i++) {
          const a0 = start + (i * sweep) / n + gap / 2, a1 = start + ((i + 1) * sweep) / n - gap / 2;
          ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1);
          ctx.strokeStyle = i < on ? mixHex(c1, c2, n > 1 ? i / (n - 1) : 0) : fillOf(ctx, e.track, x, y, w, h); ctx.stroke();
        }
      } else if (e.variant === 'needle') {
        // velocímetro: trilho fino, marcas, arco do valor e ponteiro
        const thin = Math.max(2, e.thickness * 0.35), rr = Math.min(w, h) / 2 - thin;
        ctx.lineWidth = thin; ctx.beginPath(); ctx.arc(cx, cy, rr, start, start + sweep); ctx.strokeStyle = fillOf(ctx, e.track, x, y, w, h); ctx.stroke();
        if (p > 0) { ctx.beginPath(); ctx.arc(cx, cy, rr, start, start + sweep * p); ctx.strokeStyle = conic(thin, rr); ctx.stroke(); }
        const n = Math.max(2, e.ticks || 10);
        ctx.lineCap = 'butt';
        for (let i = 0; i <= n; i++) {
          const a = start + (i * sweep) / n, major = i % 2 === 0;
          const r0 = rr - thin - (major ? rr * 0.14 : rr * 0.08), r1 = rr - thin;
          ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
          ctx.lineWidth = major ? 2 : 1; ctx.strokeStyle = alpha(e.valueColor, major ? 0.7 : 0.35); ctx.stroke();
        }
        const a = start + sweep * p, len = rr * 0.78;
        ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2, rr * 0.05); ctx.strokeStyle = lastColor(c2);
        ctx.beginPath(); ctx.moveTo(cx - Math.cos(a) * rr * 0.12, cy - Math.sin(a) * rr * 0.12); ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, Math.max(3, rr * 0.08), 0, Math.PI * 2); ctx.fillStyle = fillOf(ctx, e.valueColor, x, y, w, h); ctx.fill();
        if (e.value) {
          const size = Math.max(8, rr * 0.34);
          const st: TextStyle = { font: e.font, size, weight: 700, color: e.valueColor, align: 'center', shadow: false };
          text(ctx, st, fmtValue(raw.value, e.decimals) + unitOf(raw.unit === '%' || raw.unit === '°C' ? raw.unit : ''), x, cy + rr * 0.3, w, size * 1.2, size);
          if (e.label) text(ctx, { ...st, size: size * 0.5, weight: 600, color: alpha(e.valueColor, 0.7) }, e.label, x, cy + rr * 0.3 + size * 1.05, w, size * 0.8, size * 0.5);
        }
        break;
      } else {
        // arco (e arco fino com ponto na ponta)
        const lw = e.variant === 'dot' ? Math.max(2, e.thickness * 0.4) : e.thickness;
        ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cx, cy, r, start, start + sweep); ctx.strokeStyle = fillOf(ctx, e.track, x, y, w, h); ctx.stroke();
        if (p > 0) { ctx.beginPath(); ctx.arc(cx, cy, r, start, start + sweep * p); ctx.strokeStyle = conic(lw); ctx.stroke(); }
        if (e.variant === 'dot') {
          const a = start + sweep * p;
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, e.thickness * 0.55, 0, Math.PI * 2);
          ctx.fillStyle = lastColor(c2); ctx.shadowColor = lastColor(c2); ctx.shadowBlur = e.thickness; ctx.fill(); ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
        }
      }
      if (e.value) {
        const size = Math.max(8, r * 0.62);
        const st: TextStyle = { font: e.font, size, weight: 700, color: e.valueColor, align: 'center', shadow: false };
        text(ctx, st, fmtValue(raw.value, e.decimals) + (raw.unit === '%' || raw.unit === '°C' ? raw.unit : ''), x, y - (e.label ? size * 0.18 : 0), w, h, size);
        if (e.label) text(ctx, { ...st, size: size * 0.38, weight: 600, color: alpha(e.valueColor, 0.7) }, e.label, x, y + size * 0.62, w, h, size * 0.38);
      }
      break;
    }
    case 'bar': {
      const e = el as BarEl;
      const v = glide(ctx, e.id, sensors.value(e.sensor).value);
      const p = pct(v, e.min, e.max);
      const c1 = zone(e, v, e.color), c2 = zone(e, v, e.color2 || e.color);
      if (e.variant === 'thermo') {
        // termômetro: bulbo numa ponta e tubo que enche
        const vert = e.vertical, bulb = (vert ? w : h) / 2, tube = bulb * 0.55;
        const bx = vert ? x + w / 2 : x + bulb, by = vert ? y + h - bulb : y + h / 2;
        ctx.fillStyle = fillOf(ctx, e.track, x, y, w, h);
        if (vert) rounded(ctx, bx - tube, y, tube * 2, h - bulb, tube); else rounded(ctx, x + bulb, by - tube, w - bulb, tube * 2, tube);
        ctx.fill(); ctx.beginPath(); ctx.arc(bx, by, bulb, 0, Math.PI * 2); ctx.fill();
        const inner = tube * 0.6, len = (vert ? h : w) - bulb * 2;
        ctx.fillStyle = grad(ctx, x, y, w, h, c1, c2, vert ? 0 : 90);
        if (vert) rounded(ctx, bx - inner, by - bulb - len * p, inner * 2, len * p + bulb, inner); else rounded(ctx, bx, by - inner, len * p + bulb, inner * 2, inner);
        ctx.fill(); ctx.beginPath(); ctx.arc(bx, by, bulb * 0.7, 0, Math.PI * 2); ctx.fillStyle = fillOf(ctx, c1, x, y, w, h); ctx.fill();
        break;
      }
      if (e.variant === 'battery') {
        // bateria: contorno, ponta e blocos internos
        const vert = e.vertical, nub = Math.max(3, (vert ? h : w) * 0.06), lw = Math.max(1.5, Math.min(w, h) * 0.06);
        const bw = vert ? w : w - nub, bh = vert ? h - nub : h, bx = x, by = vert ? y + nub : y;
        ctx.lineWidth = lw; ctx.strokeStyle = fillOf(ctx, e.track, x, y, w, h); rounded(ctx, bx + lw / 2, by + lw / 2, bw - lw, bh - lw, e.radius); ctx.stroke();
        ctx.fillStyle = fillOf(ctx, e.track, x, y, w, h);
        if (vert) rounded(ctx, x + w * 0.3, y, w * 0.4, nub + 1, 2); else rounded(ctx, x + bw - 1, y + h * 0.3, nub + 1, h * 0.4, 2);
        ctx.fill();
        const pad = lw * 2, iw = bw - pad * 2, ih = bh - pad * 2, n = Math.max(1, e.segments || 5), on = Math.ceil(p * n - 0.0001), gap = 2;
        for (let i = 0; i < on; i++) {
          const sx = vert ? bx + pad : bx + pad + (i * (iw + gap)) / n, sy = vert ? by + pad + ih - ((i + 1) * (ih + gap)) / n + gap : by + pad;
          rounded(ctx, sx, sy, vert ? iw : iw / n - gap, vert ? ih / n - gap : ih, Math.max(0, e.radius - pad));
          ctx.fillStyle = mixHex(c1, c2, n > 1 ? i / (n - 1) : 0); ctx.fill();
        }
        break;
      }
      rounded(ctx, x, y, w, h, e.radius); ctx.fillStyle = fillOf(ctx, e.track, x, y, w, h); ctx.fill();
      if (e.segments > 1) {
        const n = e.segments, gap = 2, on = Math.round(p * n);
        for (let i = 0; i < n; i++) {
          if (i >= on) continue;
          const sx = e.vertical ? x : x + (i * (w + gap)) / n, sy = e.vertical ? y + h - ((i + 1) * (h + gap)) / n + gap : y;
          const sw = e.vertical ? w : w / n - gap, sh = e.vertical ? h / n - gap : h;
          rounded(ctx, sx, sy, sw, sh, Math.min(e.radius, 3));
          ctx.fillStyle = mixHex(c1, c2, n > 1 ? i / (n - 1) : 0); ctx.fill();
        }
      } else if (p > 0) {
        const fw = e.vertical ? w : Math.max(Math.min(h, w), w * p), fh = e.vertical ? Math.max(Math.min(w, h), h * p) : h;
        rounded(ctx, x, e.vertical ? y + h - fh : y, fw, fh, e.radius);
        ctx.fillStyle = grad(ctx, x, y, w, h, c1, c2, e.vertical ? 0 : 180); ctx.fill();
      }
      break;
    }
    case 'graph': {
      const e = el as GraphEl;
      const pts = sensors.series(e.sensor, e.seconds);
      if (e.grid) {
        ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1;
        for (let i = 1; i < 4; i++) { const gy = Math.round(y + (h * i) / 4) + 0.5; ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke(); }
      }
      if (pts.length < 2) break;
      let lo = e.min, hi = e.max;
      if (e.auto) { lo = Math.min(...pts.map((p) => p.v)); hi = Math.max(...pts.map((p) => p.v)); const pad = (hi - lo) * 0.15 || 1; lo -= pad; hi += pad; }
      const t1 = Date.now(), t0 = t1 - e.seconds * 1000;
      const px = (p: { t: number }) => x + ((p.t - t0) / (t1 - t0)) * w;
      const py = (p: { v: number }) => y + h - pct(p.v, lo, hi) * h;
      const variant = e.variant || (e.fill ? 'area' : 'line');
      if (variant === 'bars') {
        // colunas: a série é dividida em faixas de tempo, e cada coluna mostra a média da faixa
        const n = Math.max(8, Math.min(60, Math.round(w / 7))), bw = w / n;
        for (let i = 0; i < n; i++) {
          const a = t0 + ((t1 - t0) * i) / n, b = t0 + ((t1 - t0) * (i + 1)) / n;
          const inb = pts.filter((p) => p.t >= a && p.t < b); if (!inb.length) continue;
          const v = inb.reduce((s, p) => s + p.v, 0) / inb.length, bh = pct(v, lo, hi) * h;
          rounded(ctx, x + i * bw + 1, y + h - bh, Math.max(1, bw - 2), bh, Math.min(2, bw / 3));
          const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, firstColor(e.color)); g.addColorStop(1, alpha(e.color, 0.25));
          ctx.fillStyle = g; ctx.fill();
        }
        break;
      }
      if (variant === 'dots') {
        ctx.fillStyle = fillOf(ctx, e.color, x, y, w, h);
        for (const p of pts) { ctx.beginPath(); ctx.arc(px(p), py(p), Math.max(1.2, e.line), 0, Math.PI * 2); ctx.fill(); }
        break;
      }
      ctx.beginPath();
      pts.forEach((p, i) => {
        if (!i) { ctx.moveTo(px(p), py(p)); return; }
        if (variant === 'step') ctx.lineTo(px(p), py(pts[i - 1]));
        ctx.lineTo(px(p), py(p));
      });
      ctx.lineWidth = e.line; ctx.lineJoin = 'round'; ctx.strokeStyle = fillOf(ctx, e.color, x, y, w, h); ctx.stroke();
      if (variant === 'area' || variant === 'step') {
        ctx.lineTo(px(pts[pts.length - 1]), y + h); ctx.lineTo(px(pts[0]), y + h); ctx.closePath();
        const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, alpha(e.color, 0.4)); g.addColorStop(1, alpha(e.color, 0));
        ctx.shadowColor = 'transparent'; ctx.fillStyle = g; ctx.fill();
      }
      break;
    }
    case 'image': {
      const e = el as ImageEl;
      const m = mediaNow(e.media);
      if (!m) {
        rounded(ctx, x, y, w, h, e.radius); ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fill();
        break;
      }
      ctx.save();
      rounded(ctx, x, y, w, h, e.radius); ctx.clip();
      drawImageFit(ctx, frameAt(m, t, e.speed), x, y, w, h, e.fit);
      ctx.restore();
      break;
    }
  }
}

/**
 * Tempo acumulado do fundo animado, separado por tela (canvas) e por cena: a prévia do editor, as miniaturas e a bomba
 * andam cada uma no seu ritmo. dt é o tempo desde o último quadro, em segundos (no máximo meio segundo, para uma pausa
 * longa não fazer o fundo pular).
 */
const bgPhases = new WeakMap<object, Map<string, { last: number; phase: number; react: number; dt: number }>>();
function bgPhase(ctx: CanvasRenderingContext2D, id: string, clock: number) {
  let m = bgPhases.get(ctx.canvas); if (!m) { m = new Map(); bgPhases.set(ctx.canvas, m); }
  let st = m.get(id);
  if (!st) { st = { last: clock, phase: clock / 1000, react: 0.3, dt: 0 }; m.set(id, st); }
  st.dt = clock >= st.last ? Math.min(0.5, (clock - st.last) / 1000) : 0;
  st.last = clock;
  return st;
}
/** Desenha uma tela no tamanho lógico do projeto. t: segundo da tela (anima os quadros-chave); clock: relógio dos GIFs, em ms. */
export function drawScene(ctx: CanvasRenderingContext2D, p: Project, sc: Scene, t: number, clock: number) {
  ctx.save();
  drawSceneBg(ctx, p, sc, clock);
  for (const el of sc.elements) {
    if (el.hidden) continue;
    const pose = poseAt(el, t);
    if (pose.opacity <= 0.001) continue;
    drawPosed(ctx, el, pose, clock);
  }
  ctx.restore();
}
type PoseT = ReturnType<typeof poseAt>;
/** Desenha um elemento numa pose. Com box, ele é esticado da própria caixa para a caixa dada (usado na metamorfose). */
function drawPosed(ctx: CanvasRenderingContext2D, el: El, pose: PoseT, clock: number, alphaK = 1, box?: { x: number; y: number; w: number; h: number }) {
  const posed = { ...el, x: pose.x, y: pose.y, rot: pose.rot } as El;
  ctx.save();
  ctx.globalAlpha *= Math.max(0, Math.min(1, pose.opacity)) * alphaK;
  if (box) { ctx.translate(box.x, box.y); ctx.scale(box.w / Math.max(1, el.w), box.h / Math.max(1, el.h)); ctx.translate(-pose.x, -pose.y); }
  const cx = pose.x + el.w / 2, cy = pose.y + el.h / 2;
  if (pose.rot || pose.scale !== 1) { ctx.translate(cx, cy); ctx.rotate((pose.rot * Math.PI) / 180); ctx.scale(pose.scale, pose.scale); ctx.translate(-cx, -cy); }
  if (el.glow) { ctx.shadowColor = firstColor(el.glow); ctx.shadowBlur = el.glowBlur ?? 12; }
  try { drawEl(ctx, posed, clock); } catch { /* um elemento com erro não pode apagar o resto da tela */ }
  ctx.restore();
}
/** Fundo da tela: a cor ou o degradê, o fundo animado e a imagem de fundo. */
function drawSceneBg(ctx: CanvasRenderingContext2D, p: Project, sc: Scene, clock: number) {
  const W = p.width, H = p.height;
  ctx.fillStyle = grad(ctx, 0, 0, W, H, sc.bg.color, sc.bg.color2, 135);
  ctx.fillRect(0, 0, W, H);
  // fundo animado: por cima da cor e por baixo da imagem de fundo e dos elementos
  if (sc.bg.anim) {
    const load = Math.max(0, Math.min(1, (sensors.value('sys:cpuLoad').value ?? 30) / 100));
    const reactive = bgById(sc.bg.anim)?.kind === 'reactive';
    // A carga chega aos saltos (uma leitura nova a cada atualização dos sensores). Por isso, ela é suavizada aos poucos,
    // e a velocidade muda só o quanto a animação avança dali em diante. Antes, a posição era o tempo total vezes a
    // velocidade, e cada leitura nova fazia o fundo pular para outro ponto, com um corte seco.
    const st = bgPhase(ctx, sc.id, clock);
    st.react += (load - st.react) * Math.min(1, st.dt * 2.5);
    const speed = (sc.bg.animSpeed ?? 1) * (reactive ? 0.5 + st.react * 1.5 : sc.bg.animReact ? 0.4 + st.react * 1.6 : 1);
    st.phase += st.dt * speed;
    drawBackground(ctx, sc.bg.anim, W, H, st.phase, { c1: firstColor(sc.bg.animC1 || '#22d3ee'), c2: firstColor(sc.bg.animC2 || '#a855f7'), speed: 1, react: st.react });
  }
  const bgm = mediaNow(sc.bg.media);
  if (bgm) {
    drawImageFit(ctx, frameAt(bgm, clock), 0, 0, W, H, sc.bg.fit);
    if (sc.bg.dim > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(0.9, sc.bg.dim)})`; ctx.fillRect(0, 0, W, H); }
  }
}

/** Variações da metamorfose: o jeito do voo de cada elemento. */
export type MorphOpt = { ease?: (x: number) => number; arc?: number; spin?: number; stagger?: 'list' | 'x'; trail?: boolean; pop?: number; camera?: number; glow?: boolean; blur?: boolean };
const backOutM = (x: number) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const elasticOutM = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * ((Math.PI * 2) / 3)) + 1);
export const MORPH: Record<string, MorphOpt> = {
  morph: {}, morphDirect: { ease: (x) => x * x * (3 - 2 * x), arc: 0 }, morphElastic: { ease: elasticOutM }, morphBack: { ease: backOutM },
  morphCascade: { stagger: 'list' }, morphSpin: { spin: 1 }, morphArc: { arc: 4 }, morphTrail: { trail: true }, morphPop: { pop: 0.35 },
  morphWave: { stagger: 'x' }, morphCamera: { camera: 0.12 }, morphGlow: { glow: true }, morphBlur: { blur: true },
};
export const isMorph = (t: string) => Object.prototype.hasOwnProperty.call(MORPH, t);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/**
 * Metamorfose: cada elemento da tela que sai procura um parecido na tela que entra (mesmo tipo e, se der, o mesmo sensor) e
 * voa até o lugar e o tamanho dele, trocando de aparência no caminho. Os que não têm par somem encolhendo, e os novos
 * surgem crescendo. O fundo de uma tela se mistura com o da outra. As variações (MORPH) mudam a curva do movimento, a
 * altura do arco, o giro, a ordem de saída, o rastro, o pulo, o movimento da câmera, o brilho e o desfoque.
 */
function drawMorph(ctx: CanvasRenderingContext2D, p: Project, sa: Scene, sb: Scene, ta: number, tb: number, clock: number, prog: number, opt: MorphOpt = {}) {
  const W = p.width, H = p.height, e = easeIO(prog), ease = opt.ease || easeIO, arcK = opt.arc ?? 1, wave = Math.sin(prog * Math.PI);
  const A = buffer('ma', W, H), B = buffer('mb', W, H);
  const ac = A.getContext('2d') as unknown as CanvasRenderingContext2D, bc = B.getContext('2d') as unknown as CanvasRenderingContext2D;
  ac.clearRect(0, 0, W, H); bc.clearRect(0, 0, W, H);
  drawSceneBg(ac, p, sa, clock); drawSceneBg(bc, p, sb, clock);
  ctx.drawImage(A, 0, 0); ctx.globalAlpha = e; ctx.drawImage(B, 0, 0); ctx.globalAlpha = 1;
  ctx.save();
  if (opt.camera) { const k = 1 + opt.camera * wave; ctx.translate(W / 2, H / 2); ctx.scale(k, k); ctx.translate(-W / 2, -H / 2); }
  if (opt.blur) ctx.filter = `blur(${(wave * Math.max(W, H) * 0.012).toFixed(1)}px)`;
  if (opt.glow) ctx.filter = `drop-shadow(0 0 ${(wave * Math.max(W, H) * 0.025).toFixed(1)}px rgba(255,255,255,0.85))`;
  type It = { el: El; pose: PoseT };
  const list = (sc: Scene, t: number): It[] => sc.elements.filter((x) => !x.hidden).map((el) => ({ el, pose: poseAt(el, t) })).filter((x) => x.pose.opacity > 0.001);
  const la = list(sa, ta), lb = list(sb, tb);
  const keyOf = (x: El) => (x as any).sensor || (x as any).icon || (x as any).model || (x as any).format || '';
  const fam = (x: El) => (x.type === 'ring' || x.type === 'bar' ? 'gauge' : x.type === 'sensor' || x.type === 'clock' || x.type === 'text' ? 'text' : x.type);
  const used = new Set<number>(), pairs = new Map<number, number>();
  // primeiro os pares mais parecidos (mesmo tipo e sensor), depois o mesmo tipo, depois a mesma família; o mais perto ganha
  for (const level of [3, 2, 1]) {
    lb.forEach((b, j) => {
      if (pairs.has(j)) return;
      let best = -1, bestD = Infinity;
      la.forEach((a, i) => {
        if (used.has(i)) return;
        const ok = level === 3 ? a.el.type === b.el.type && keyOf(a.el) === keyOf(b.el) : level === 2 ? a.el.type === b.el.type : fam(a.el) === fam(b.el);
        if (!ok) return;
        const d = Math.hypot(a.pose.x - b.pose.x, a.pose.y - b.pose.y);
        if (d < bestD) { bestD = d; best = i; }
      });
      if (best >= 0) { used.add(best); pairs.set(j, best); }
    });
  }
  // em cascata (pela ordem da lista) ou em onda (da esquerda para a direita), cada elemento sai um pouco depois do outro
  const localP = (j: number, x: number) => {
    if (!opt.stagger) return prog;
    const d = opt.stagger === 'list' ? (lb.length > 1 ? j / (lb.length - 1) : 0) : clamp01(x / W);
    return clamp01((prog - d * 0.4) / 0.6);
  };
  const L = (x: number, y: number, k: number) => x + (y - x) * k;
  // os que saem sem par: encolhem e somem
  la.forEach((a, i) => {
    if (used.has(i)) return;
    const k = 1 - 0.5 * e, w = a.el.w * k, h = a.el.h * k;
    drawPosed(ctx, a.el, a.pose, clock, 1 - e, { x: a.pose.x + (a.el.w - w) / 2, y: a.pose.y + (a.el.h - h) / 2, w, h });
  });
  // pares: voam juntos da caixa de a para a caixa de b, com a aparência de a sumindo e a de b aparecendo
  lb.forEach((b, j) => {
    const i = pairs.get(j);
    if (i === undefined) {
      const lp = clamp01(ease(localP(j, b.pose.x))), k = 0.5 + 0.5 * lp, w = b.el.w * k, h = b.el.h * k;
      drawPosed(ctx, b.el, b.pose, clock, lp, { x: b.pose.x + (b.el.w - w) / 2, y: b.pose.y + (b.el.h - h) / 2, w, h });
      return;
    }
    const a = la[i], dist = Math.hypot(a.pose.x - b.pose.x, a.pose.y - b.pose.y), lp = localP(j, a.pose.x);
    const fly = (t: number, ghost: number) => {
      const k = ease(t), ka = clamp01(k);
      const box = { x: L(a.pose.x, b.pose.x, k), y: L(a.pose.y, b.pose.y, k), w: Math.max(1, L(a.el.w, b.el.w, k)), h: Math.max(1, L(a.el.h, b.el.h, k)) };
      // um arco leve no caminho: o elemento sobe um pouco no meio da viagem
      box.y -= Math.sin(t * Math.PI) * Math.min(18 * arcK, dist * 0.15 * arcK);
      const s = 1 + (opt.pop || 0) * Math.sin(t * Math.PI);
      if (s !== 1) { box.x -= (box.w * (s - 1)) / 2; box.y -= (box.h * (s - 1)) / 2; box.w *= s; box.h *= s; }
      ctx.save();
      if (opt.spin) { const cx = box.x + box.w / 2, cy = box.y + box.h / 2; ctx.translate(cx, cy); ctx.rotate(t * Math.PI * 2 * opt.spin); ctx.translate(-cx, -cy); }
      drawPosed(ctx, a.el, a.pose, clock, (1 - ka) * ghost, box);
      drawPosed(ctx, b.el, b.pose, clock, ka * ghost, box);
      ctx.restore();
    };
    if (opt.trail && lp > 0 && lp < 1) { fly(clamp01(lp - 0.16), 0.18); fly(clamp01(lp - 0.08), 0.35); }
    fly(lp, 1);
  });
  ctx.restore();
}

/** Onde a rotação está no instante dado (em segundos desde o começo): qual tela, o segundo dentro dela e a transição. */
export function timelineAt(p: Project, sec: number) {
  const n = p.scenes.length;
  const total = p.scenes.reduce((a, s) => a + sceneDuration(p, s), 0);
  let T = n > 1 ? ((sec % total) + total) % total : sec;
  let i = 0;
  if (n > 1) while (i < n - 1 && T >= sceneDuration(p, p.scenes[i])) { T -= sceneDuration(p, p.scenes[i]); i++; }
  const tr = sceneTransition(p, p.scenes[i]);
  const dur = tr.type === 'none' ? 0 : tr.ms / 1000;
  const prev = n > 1 && T < dur ? (i - 1 + n) % n : -1;
  return { index: i, t: T, total, prev, prevT: prev >= 0 ? sceneDuration(p, p.scenes[prev]) + T : 0, progress: dur ? Math.min(1, T / dur) : 1, transition: tr };
}

const buffers: Record<string, OffscreenCanvas> = {};
function buffer(name: string, w: number, h: number) {
  let c = buffers[name];
  if (!c || c.width !== w || c.height !== h) { c = new OffscreenCanvas(w, h); buffers[name] = c; }
  return c;
}
const easeIO = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** Junta a tela que sai (a) com a que entra (b), no ponto p da transição (0 a 1). */
function composite(ctx: CanvasRenderingContext2D, a: OffscreenCanvas, b: OffscreenCanvas, tr: Transition, p: number, W: number, H: number) {
  const e = easeIO(p);
  ctx.save();
  switch (isMorph(tr.type) ? 'morph' : tr.type) {
    case 'fade': ctx.drawImage(a, 0, 0); ctx.globalAlpha = e; ctx.drawImage(b, 0, 0); break;
    case 'slideLeft': ctx.drawImage(a, 0, 0); ctx.drawImage(b, W * (1 - e), 0); break;
    case 'slideRight': ctx.drawImage(a, 0, 0); ctx.drawImage(b, -W * (1 - e), 0); break;
    case 'slideUp': ctx.drawImage(a, 0, 0); ctx.drawImage(b, 0, H * (1 - e)); break;
    case 'slideDown': ctx.drawImage(a, 0, 0); ctx.drawImage(b, 0, -H * (1 - e)); break;
    case 'push': ctx.drawImage(a, -W * e, 0); ctx.drawImage(b, W * (1 - e), 0); break;
    case 'zoom': {
      ctx.drawImage(a, 0, 0);
      const s = 0.7 + 0.3 * e;
      ctx.globalAlpha = e; ctx.translate(W / 2, H / 2); ctx.scale(s, s); ctx.drawImage(b, -W / 2, -H / 2); break;
    }
    case 'wipe': {
      ctx.drawImage(a, 0, 0);
      ctx.beginPath(); ctx.rect(0, 0, W * e, H); ctx.clip(); ctx.drawImage(b, 0, 0);
      ctx.restore(); ctx.save();
      // brilho na borda da cortina
      const g = ctx.createLinearGradient(W * e - 18, 0, W * e, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0.35)');
      if (e > 0 && e < 1) { ctx.fillStyle = g; ctx.fillRect(W * e - 18, 0, 18, H); }
      break;
    }
    case 'circle': {
      ctx.drawImage(a, 0, 0);
      ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.hypot(W, H) / 2 * e, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(b, 0, 0); break;
    }
    case 'blur': {
      const r = Math.sin(p * Math.PI) * 10;
      ctx.filter = `blur(${r.toFixed(1)}px)`;
      ctx.drawImage(a, 0, 0); ctx.globalAlpha = e; ctx.drawImage(b, 0, 0); break;
    }
    case 'morph': {
      // prévia no seletor (sem os elementos das telas): a tela que sai encolhe e a nova cresce do centro
      ctx.drawImage(a, 0, 0);
      const k = 0.3 + 0.7 * e; ctx.globalAlpha = e; ctx.translate(W / 2, H / 2); ctx.scale(k, k); ctx.drawImage(b, -W / 2, -H / 2); break;
    }
    default: if (!drawTransition(ctx, a, b, tr.type, p, W, H) && !drawMore(ctx, a, b, tr.type, p, W, H)) ctx.drawImage(p < 1 && tr.type === 'none' && p === 0 ? a : b, 0, 0);
  }
  ctx.restore();
}

/** Desenha o projeto inteiro no instante dado (ms desde o começo), com a troca de telas e as transições. */
export function drawProject(ctx: CanvasRenderingContext2D, p: Project, ms: number) {
  const W = p.width, H = p.height;
  const at = timelineAt(p, ms / 1000);
  const cur = p.scenes[at.index];
  if (at.prev < 0) { drawScene(ctx, p, cur, at.t, ms); return at; }
  if (isMorph(at.transition.type)) { ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); drawMorph(ctx, p, p.scenes[at.prev], cur, at.prevT, at.t, ms, at.progress, MORPH[at.transition.type]); ctx.restore(); return at; }
  const a = buffer('a', W, H), b = buffer('b', W, H);
  const actx = a.getContext('2d') as unknown as CanvasRenderingContext2D, bctx = b.getContext('2d') as unknown as CanvasRenderingContext2D;
  actx.clearRect(0, 0, W, H); bctx.clearRect(0, 0, W, H);
  drawScene(actx, p, p.scenes[at.prev], at.prevT, ms);
  drawScene(bctx, p, cur, at.t, ms);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  composite(ctx, a, b, at.transition, at.progress, W, H);
  return at;
}

/** Tamanho que a bomba recebe: o projeto girado 90 ou 270 graus troca a largura com a altura. */
export function deviceSize(p: Project) { return p.rotate % 180 ? { w: p.height, h: p.width } : { w: p.width, h: p.height }; }

/** Copia o canvas lógico para o canvas da bomba, aplicando a rotação escolhida. */
export function blitRotated(dst: CanvasRenderingContext2D, src: HTMLCanvasElement | OffscreenCanvas, p: Project) {
  const { w, h } = deviceSize(p);
  dst.save();
  dst.clearRect(0, 0, w, h);
  dst.translate(w / 2, h / 2);
  dst.rotate((p.rotate * Math.PI) / 180);
  dst.drawImage(src as CanvasImageSource, -p.width / 2, -p.height / 2);
  dst.restore();
}

/** Demonstração de uma transição para o seletor do editor: a tela A (roxa) dá lugar à tela B (azul). */
export function compositeDemo(ctx: CanvasRenderingContext2D, type: Transition['type'], p: number, W: number, H: number) {
  const paint = (name: string, c1: string, c2: string, label: string) => {
    const c = buffer(name, W, H); const x = c.getContext('2d') as unknown as CanvasRenderingContext2D;
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, c1); g.addColorStop(1, c2);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,0.9)'; x.font = `700 ${Math.round(H * 0.42)}px "Inter Variable", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(label, W / 2, H / 2 + 1);
    return c;
  };
  const a = paint('demoA', '#7c3aed', '#c026d3', 'A'), b = paint('demoB', '#0891b2', '#22c55e', 'B');
  ctx.clearRect(0, 0, W, H);
  composite(ctx, a, b, { type, ms: 1 }, type === 'none' ? (p < 0.5 ? 0 : 1) : p, W, H);
}
