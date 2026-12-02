// Texto da tela da bomba, com ou sem efeito animado. Os efeitos lembram os textos prontos de editores de vídeo (como o
// CapCut): letras em onda, letras que saltam, máquina de escrever, neon piscando, brilho que passa, números que rolam,
// placas que viram e número que enche de líquido. Eles valem para o texto, o relógio e o valor do sensor.
// - fx: o efeito escolhido; fxSpeed: a velocidade (1 é o normal); fxColor: a cor de apoio (cursor, brilho, sombra, placas).
// - O efeito usa o relógio da tela (ms). No segundo 0, todo efeito mostra o texto inteiro, então as miniaturas ficam legíveis.
import type { TextStyle } from './model';
import { fillOf, firstColor, lastColor } from './paint';
import { t as tr } from '../lib/i18n';
import { fontOf, caseText, clamp01, hash, noise, shade, mixHex, layer, paste, stateOf } from './draw';

export type TextFx = 'wave' | 'bounce' | 'typewriter' | 'glitch' | 'neon' | 'shine' | 'rainbow' | 'flow' | 'pulse' | 'shake' | 'extrude' | 'liquid' | 'pop'
  | 'focus' | 'swing' | 'roll' | 'flip' | 'breathe' | 'scramble' | 'offset' | 'dash' | 'spotlight' | 'elastic';
export type FxGroup = 'number' | 'letters' | 'light' | 'style';
export const FX_GROUP_LABEL: Record<FxGroup, string> = { number: tr("Números"), letters: tr("Letras"), light: tr("Luz e cor"), style: tr("Estilo") };
export const TEXT_FX: { id: TextFx; name: string; group: FxGroup }[] = [
  { id: 'roll', name: tr("Números rolando"), group: 'number' },
  { id: 'flip', name: tr("Placas que viram"), group: 'number' },
  { id: 'liquid', name: tr("Líquido enchendo"), group: 'number' },
  { id: 'scramble', name: tr("Decodificar"), group: 'number' },
  { id: 'typewriter', name: tr("Máquina de escrever"), group: 'letters' },
  { id: 'wave', name: tr("Onda nas letras"), group: 'letters' },
  { id: 'bounce', name: tr("Letras saltando"), group: 'letters' },
  { id: 'pop', name: tr("Letras surgindo"), group: 'letters' },
  { id: 'swing', name: tr("Balanço"), group: 'letters' },
  { id: 'elastic', name: tr("Letras elásticas"), group: 'letters' },
  { id: 'shake', name: tr("Tremer"), group: 'letters' },
  { id: 'focus', name: tr("Foco e desfoque"), group: 'letters' },
  { id: 'pulse', name: tr("Batida do coração"), group: 'letters' },
  { id: 'neon', name: tr("Neon piscando"), group: 'light' },
  { id: 'breathe', name: tr("Brilho respirando"), group: 'light' },
  { id: 'shine', name: tr("Reflexo que passa"), group: 'light' },
  { id: 'spotlight', name: tr("Holofote"), group: 'light' },
  { id: 'flow', name: tr("Degradê em movimento"), group: 'light' },
  { id: 'rainbow', name: tr("Arco-íris"), group: 'light' },
  { id: 'glitch', name: tr("Falha digital"), group: 'light' },
  { id: 'extrude', name: tr("Letras em 3D"), group: 'style' },
  { id: 'offset', name: tr("Sombra dupla retrô"), group: 'style' },
  { id: 'dash', name: tr("Contorno tracejado"), group: 'style' },
];
export const isTextFx = (v: string | undefined): v is TextFx => !!v && TEXT_FX.some((f) => f.id === v);

export interface TextOpts { ms?: number; key?: string; level?: number }

function setFont(ctx: CanvasRenderingContext2D, s: TextStyle, size: number) {
  ctx.font = fontOf(s, size);
  (ctx as any).fontVariantCaps = s.case === 'small' ? 'small-caps' : 'normal';
  ctx.textBaseline = 'middle';
}
function resetFont(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.shadowOffsetX = 0;
  (ctx as any).letterSpacing = '0px'; (ctx as any).fontVariantCaps = 'normal'; ctx.filter = 'none';
}

/** Largura do texto escrito com o estilo dado. */
export function measureText(ctx: CanvasRenderingContext2D, s: TextStyle, str: string, size = s.size) {
  ctx.font = fontOf(s, size); (ctx as any).letterSpacing = `${s.spacing || 0}px`; (ctx as any).fontVariantCaps = s.case === 'small' ? 'small-caps' : 'normal';
  const w = ctx.measureText(caseText(s, str)).width + (s.outlineW || 0) * 2;
  (ctx as any).letterSpacing = '0px'; (ctx as any).fontVariantCaps = 'normal';
  return w;
}

/** Texto sem efeito (o desenho de sempre): cor ou degradê, contorno, sombra, sublinhado e tachado. */
function plain(ctx: CanvasRenderingContext2D, s: TextStyle, str: string, x: number, y: number, w: number, h: number, size: number, fill?: string | CanvasGradient) {
  setFont(ctx, s, size);
  ctx.fillStyle = fill ?? fillOf(ctx, s.color, x, y, w, h);
  ctx.textAlign = s.align;
  (ctx as any).letterSpacing = `${s.spacing || 0}px`;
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
  resetFont(ctx);
}

interface Glyph { c: string; x: number; w: number; i: number }
/** Posição de cada letra (o centro), seguindo o alinhamento e o espaçamento. */
function glyphs(ctx: CanvasRenderingContext2D, s: TextStyle, str: string, x: number, w: number, extra = 0) {
  const chars = [...str], sp = (s.spacing || 0) + extra;
  const ws = chars.map((c) => ctx.measureText(c).width);
  const total = ws.reduce((a, b) => a + b, 0) + sp * Math.max(0, chars.length - 1);
  const left = s.align === 'left' ? x : s.align === 'right' ? x + w - total : x + (w - total) / 2;
  let cx = left;
  const list: Glyph[] = chars.map((c, i) => { const g = { c, x: cx + ws[i] / 2, w: ws[i], i }; cx += ws[i] + sp; return g; });
  return { list, total, left };
}
/** Desenha uma letra centrada em (gx, gy), com escala, giro e transparência. */
function glyph(ctx: CanvasRenderingContext2D, s: TextStyle, g: Glyph, gx: number, gy: number, box: [number, number, number, number], o: { sx?: number; sy?: number; rot?: number; a?: number; fill?: string | CanvasGradient; px?: number; py?: number } = {}) {
  ctx.save();
  const px = o.px ?? gx, py = o.py ?? gy;
  ctx.translate(px, py);
  if (o.rot) ctx.rotate(o.rot);
  if ((o.sx ?? 1) !== 1 || (o.sy ?? 1) !== 1) ctx.scale(o.sx ?? 1, o.sy ?? 1);
  ctx.translate(gx - px, gy - py);
  if (o.a !== undefined) ctx.globalAlpha *= clamp01(o.a);
  ctx.textAlign = 'center';
  const [bx, by, bw, bh] = box;
  if (s.outline && (s.outlineW || 0) > 0) {
    ctx.lineJoin = 'round'; ctx.lineWidth = (s.outlineW || 0) * 2; ctx.strokeStyle = fillOf(ctx, s.outline, bx - gx, by - gy, bw, bh);
    ctx.strokeText(g.c, 0, 0);
  }
  ctx.fillStyle = o.fill ?? fillOf(ctx, s.color, bx - gx, by - gy, bw, bh);
  ctx.fillText(g.c, 0, 0);
  ctx.restore();
}
const backOut = (x: number) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const SCRAMBLE = '0123456789ABCDEF#%&@$*+<>/';

/**
 * Escreve o texto na caixa (x, y, w, h). Sem efeito, é o texto de sempre. Com efeito (s.fx), as letras se mexem conforme
 * o relógio da tela (o.ms). o.key separa o estado de cada elemento (números que rolam e placas que viram) e o.level é o
 * nível do líquido (0 a 1); sem ele, o líquido sobe e desce sozinho.
 */
export function drawText(ctx: CanvasRenderingContext2D, s: TextStyle, raw: string, x: number, y: number, w: number, h: number, size = s.size, o: TextOpts = {}) {
  const str = caseText(s, raw);
  const fx = s.fx;
  if (!fx || o.ms === undefined || !str) { plain(ctx, s, str, x, y, w, h, size); return; }
  const sp = Math.max(0.1, s.fxSpeed || 1);
  const ms = o.ms, T = (ms / 1000) * sp, cy = y + h / 2;
  const c1 = firstColor(s.color), c2 = s.fxColor || lastColor(s.color);
  const box: [number, number, number, number] = [x, y, w, h];
  const pad = size * 0.6, L: [number, number, number, number] = [x - pad, y - pad, w + pad * 2, h + pad * 2];
  ctx.save();
  setFont(ctx, s, size);
  (ctx as any).letterSpacing = '0px';
  const G = () => glyphs(ctx, s, str, x, w);
  const each = (fn: (g: Glyph, n: number) => void) => { const { list } = G(); list.forEach((g) => fn(g, list.length)); };
  if (s.shadow && !['neon', 'breathe', 'extrude', 'offset'].includes(fx)) { ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = Math.max(2, size / 6); ctx.shadowOffsetY = Math.max(1, size / 18); }
  switch (fx as TextFx) {
    case 'wave': each((g) => glyph(ctx, s, g, g.x, cy + Math.sin(T * 4 - g.i * 0.55) * size * 0.12, box)); break;
    case 'bounce': {
      const { list } = G(), cyc = 1.2 + list.length * 0.07, ph = (T * 1.1) % cyc;
      for (const g of list) {
        const k = (ph - g.i * 0.07) / 0.42;
        const up = k > 0 && k < 1 ? Math.sin(k * Math.PI) : 0, land = k >= 1 && k < 1.25 ? Math.sin(((k - 1) / 0.25) * Math.PI) : 0;
        glyph(ctx, s, g, g.x, cy - up * size * 0.3, box, { sy: 1 + up * 0.08 - land * 0.12, sx: 1 + land * 0.08, py: cy + size * 0.4 });
      }
      break;
    }
    case 'typewriter': {
      const { list } = G(), n = list.length, per = 0.085, Lc = n * per + 2.6;
      const k = ((ms / 1000) * sp + n * per + 1.2) % Lc, shown = Math.min(n, Math.floor(k / per));
      list.slice(0, shown).forEach((g) => glyph(ctx, s, g, g.x, cy, box));
      const last = list[shown - 1], cx0 = last ? last.x + last.w / 2 + size * 0.06 : (list[0]?.x ?? x) - (list[0]?.w ?? 0) / 2;
      if (shown < n || Math.floor(ms / 420) % 2 === 0) { ctx.shadowColor = 'transparent'; ctx.fillStyle = c2; ctx.fillRect(cx0, cy - size * 0.42, Math.max(1.5, size * 0.07), size * 0.84); }
      break;
    }
    case 'scramble': {
      const { list } = G(), n = list.length, Lc = 4.2, ph = ((ms / 1000) * sp + 2.2) % Lc, dur = 1.1;
      const resolved = ph < dur ? Math.floor((ph / dur) * (n + 1)) : n;
      for (const g of list) {
        if (g.i < resolved || g.c === ' ') { glyph(ctx, s, g, g.x, cy, box); continue; }
        const r = SCRAMBLE[Math.floor(hash(Math.floor(ms / 50) + g.i * 7.1) * SCRAMBLE.length)];
        glyph(ctx, s, { ...g, c: r }, g.x, cy, box, { fill: c2, a: 0.9 });
      }
      break;
    }
    case 'pop': {
      const { list } = G(), n = list.length, inT = n * 0.06 + 0.4, Lc = 4.6, ph = ((ms / 1000) * sp + inT) % Lc;
      for (const g of list) {
        const k = (ph - g.i * 0.06) / 0.4, out = ph > Lc - 0.3 ? 1 - (ph - (Lc - 0.3)) / 0.3 : 1;
        const sc = k <= 0 ? 0 : k >= 1 ? 1 : backOut(k);
        if (sc <= 0.01) continue;
        glyph(ctx, s, g, g.x, cy, box, { sx: sc * (0.6 + 0.4 * out), sy: sc * (0.6 + 0.4 * out), a: clamp01(k * 2) * out });
      }
      break;
    }
    case 'swing': each((g) => glyph(ctx, s, g, g.x, cy, box, { rot: Math.sin(T * 2.4 - g.i * 0.5) * 0.2, px: g.x, py: cy - size * 0.45 })); break;
    case 'elastic': each((g) => { const k = Math.max(0, Math.sin(T * 3 - g.i * 0.6)); glyph(ctx, s, g, g.x, cy, box, { sy: 1 + k * 0.32, sx: 1 - k * 0.1, py: cy + size * 0.36 }); }); break;
    case 'shake': each((g) => glyph(ctx, s, g, g.x + (noise(g.i * 3 + 1, T * 14) - 0.5) * size * 0.09, cy + (noise(g.i * 3 + 2, T * 14) - 0.5) * size * 0.09, box, { rot: (noise(g.i * 3 + 3, T * 10) - 0.5) * 0.12 })); break;
    case 'focus': each((g) => {
      const b = Math.pow(Math.abs(Math.sin(T * 1.4 - g.i * 0.35)), 4);
      ctx.filter = b > 0.04 ? `blur(${(b * size * 0.1).toFixed(2)}px)` : 'none';
      glyph(ctx, s, g, g.x, cy, box, { a: 1 - b * 0.45, sx: 1 + b * 0.06, sy: 1 + b * 0.06 });
      ctx.filter = 'none';
    }); break;
    case 'pulse': {
      const ph = (T * 0.85) % 1.25, beat = Math.exp(-(((ph - 0.12) / 0.06) ** 2)) + 0.6 * Math.exp(-(((ph - 0.34) / 0.07) ** 2));
      const { left, total } = G(), k = 1 + beat * 0.1, mx = left + total / 2;
      ctx.translate(mx, cy); ctx.scale(k, k); ctx.translate(-mx, -cy);
      plainInto(ctx, s, str, x, y, w, h, size);
      break;
    }
    case 'neon': {
      const slot = Math.floor(T * 12), r = hash(slot), off = r < 0.05 || (r < 0.09 && hash(slot + 0.5) < 0.5);
      const b = off ? 0.3 : 0.92 + 0.08 * Math.sin(T * 30);
      ctx.globalAlpha *= b;
      ctx.shadowColor = s.fxColor || c1; ctx.shadowBlur = size * 0.55 * b;
      plainInto(ctx, s, str, x, y, w, h, size);
      ctx.shadowBlur = size * 0.18 * b; plainInto(ctx, s, str, x, y, w, h, size);
      break;
    }
    case 'breathe': {
      const k = 0.5 + 0.5 * Math.sin(T * 2.2);
      ctx.shadowColor = s.fxColor || c1; ctx.shadowBlur = size * (0.08 + 0.55 * k);
      ctx.globalAlpha *= 0.82 + 0.18 * k;
      plainInto(ctx, s, str, x, y, w, h, size);
      break;
    }
    case 'rainbow': each((g) => glyph(ctx, s, g, g.x, cy, box, { fill: `hsl(${((T * 90 + g.i * 28) % 360).toFixed(0)} 92% 64%)` })); break;
    case 'flow': {
      const P = Math.max(40, w), sh = ((T * 0.45) % 1) * P, a = c1, b = c2 === c1 ? mixHex(c1, '#ffffff', 0.65) : c2;
      const g = ctx.createLinearGradient(x - P + sh, 0, x + P + sh, 0);
      [0, 0.25, 0.5, 0.75, 1].forEach((p, i) => g.addColorStop(p, i % 2 ? b : a));
      plainInto(ctx, s, str, x, y, w, h, size, g);
      break;
    }
    case 'glitch': {
      const slot = Math.floor(T * 9), on = hash(slot) < 0.32;
      if (!on) { plainInto(ctx, s, str, x, y, w, h, size); break; }
      const d = size * (0.04 + hash(slot + 0.3) * 0.06);
      layer(ctx, L[0], L[1], L[2], L[3], (g) => {
        setFont(g, s, size);
        g.globalCompositeOperation = 'source-over';
        plainInto(g, { ...s, outline: '', shadow: false }, str, x - d, y, w, h, size, '#ff2a6d');
        g.globalCompositeOperation = 'screen';
        plainInto(g, { ...s, outline: '', shadow: false }, str, x + d, y, w, h, size, '#05d9e8');
        g.globalCompositeOperation = 'source-over';
        plainInto(g, s, str, x, y, w, h, size);
      }, (src, bx, by, bw, bh) => {
        // a imagem é colada em faixas; algumas faixas saem deslocadas para o lado
        const n = 7;
        for (let i = 0; i < n; i++) {
          const sy0 = (i * src.height) / n, sh0 = src.height / n, off = hash(slot * 13 + i) < 0.35 ? (hash(slot * 7 + i) - 0.5) * size * 0.5 : 0;
          ctx.drawImage(src, 0, sy0, src.width, sh0, bx + off, by + (i * bh) / n, bw, bh / n);
        }
      });
      break;
    }
    case 'shine': {
      const per = 2.8, k = (((ms / 1000) * sp) % per) / per, bx = x - w * 0.35 + k * w * 1.9, bw = Math.max(size * 0.5, w * 0.16);
      layer(ctx, L[0], L[1], L[2], L[3], (g) => {
        plainInto(g, s, str, x, y, w, h, size);
        g.globalCompositeOperation = 'source-atop';
        const gr = g.createLinearGradient(bx - bw, y, bx + bw, y + h * 0.6);
        gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(L[0], L[1], L[2], L[3]);
      });
      break;
    }
    case 'spotlight': {
      const { left, total } = G(), sx = left + total * (0.5 + 0.5 * Math.sin(T * 1.3)), rr = Math.max(size * 1.2, total * 0.32);
      layer(ctx, L[0], L[1], L[2], L[3], (g, take) => {
        g.globalAlpha = 0.28; plainInto(g, s, str, x, y, w, h, size); g.globalAlpha = 1;
        const t2 = take(); plainInto(t2, s, str, x, y, w, h, size);
        t2.globalCompositeOperation = 'destination-in';
        const gr = t2.createRadialGradient(sx, cy, 0, sx, cy, rr); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        t2.fillStyle = gr; t2.fillRect(L[0], L[1], L[2], L[3]);
        paste(g, t2, L[0], L[1], L[2], L[3]);
      });
      break;
    }
    case 'liquid': {
      const lv = o.level ?? 0.55 + 0.3 * Math.sin(T * 0.9), top = cy - size * 0.38, bot = cy + size * 0.38;
      const surf = bot - (bot - top) * clamp01(lv), amp = size * 0.045;
      layer(ctx, L[0], L[1], L[2], L[3], (g, take) => {
        // a parte vazia: letras apagadas com um contorno fino
        g.globalAlpha = 0.2; plainInto(g, { ...s, outline: '' }, str, x, y, w, h, size); g.globalAlpha = 1;
        setFont(g, s, size); g.textAlign = s.align; g.lineWidth = Math.max(1, size * 0.025); g.strokeStyle = shade(c1, 0.1);
        g.globalAlpha = 0.55; g.strokeText(str, s.align === 'left' ? x : s.align === 'right' ? x + w : x + w / 2, cy); g.globalAlpha = 1;
        // a parte cheia: as letras inteiras, recortadas abaixo da superfície que ondula
        const t2 = take(); plainInto(t2, s, str, x, y, w, h, size);
        t2.globalCompositeOperation = 'destination-in'; t2.beginPath(); t2.moveTo(L[0], L[1] + L[3]);
        for (let xx = L[0]; xx <= L[0] + L[2] + 2; xx += 2) t2.lineTo(xx, surf + Math.sin(xx * 0.09 + T * 3.2) * amp + Math.sin(xx * 0.21 - T * 2.1) * amp * 0.5);
        t2.lineTo(L[0] + L[2], L[1] + L[3]); t2.closePath(); t2.fillStyle = '#000'; t2.fill();
        paste(g, t2, L[0], L[1], L[2], L[3]);
      });
      break;
    }
    case 'extrude': {
      const d = Math.max(3, Math.round(size * 0.12)), a = 0.8 + Math.sin(T * 0.9) * 0.35, base = s.fxColor || shade(c1, -0.55);
      for (let i = d; i >= 1; i--) plainInto(ctx, { ...s, outline: '', shadow: false }, str, x + Math.cos(a) * i * 0.85, y + Math.sin(a) * i * 0.85, w, h, size, i === d ? shade(base, -0.4) : base);
      plainInto(ctx, s, str, x, y, w, h, size);
      break;
    }
    case 'offset': {
      const r = size * 0.075, a = T * 1.6;
      plainInto(ctx, { ...s, outline: '', shadow: false }, str, x + Math.cos(a) * r, y + Math.sin(a) * r, w, h, size, s.fxColor || '#22d3ee');
      plainInto(ctx, { ...s, outline: '', shadow: false }, str, x - Math.cos(a) * r, y - Math.sin(a) * r, w, h, size, '#f43f5e');
      plainInto(ctx, s, str, x, y, w, h, size);
      break;
    }
    case 'dash': {
      ctx.globalAlpha *= 0.14; plainInto(ctx, { ...s, outline: '' }, str, x, y, w, h, size); ctx.globalAlpha /= 0.14;
      ctx.textAlign = s.align; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1, size * 0.045);
      ctx.setLineDash([size * 0.14, size * 0.09]); ctx.lineDashOffset = -T * size * 0.9;
      ctx.strokeStyle = fillOf(ctx, s.color, x, y, w, h);
      ctx.strokeText(str, s.align === 'left' ? x : s.align === 'right' ? x + w : x + w / 2, cy);
      ctx.setLineDash([]);
      break;
    }
    case 'roll': case 'flip': drawChange(ctx, s, str, x, y, w, h, size, fx as 'roll' | 'flip', sp, o.key || 'x', box); break;
    default: plainInto(ctx, s, str, x, y, w, h, size);
  }
  ctx.restore();
  resetFont(ctx);
}

/** Texto inteiro de uma vez (mantém o ajuste entre as letras), com uma cor de preenchimento opcional. */
function plainInto(ctx: CanvasRenderingContext2D, s: TextStyle, str: string, x: number, y: number, w: number, h: number, size: number, fill?: string | CanvasGradient) {
  const sh = { c: ctx.shadowColor, b: ctx.shadowBlur, y: ctx.shadowOffsetY };
  setFont(ctx, s, size);
  ctx.fillStyle = fill ?? fillOf(ctx, s.color, x, y, w, h);
  ctx.textAlign = s.align;
  (ctx as any).letterSpacing = `${s.spacing || 0}px`;
  const tx = s.align === 'left' ? x : s.align === 'right' ? x + w : x + w / 2;
  if (s.outline && (s.outlineW || 0) > 0) {
    ctx.lineJoin = 'round'; ctx.lineWidth = (s.outlineW || 0) * 2; ctx.strokeStyle = fillOf(ctx, s.outline, x, y, w, h);
    ctx.strokeText(str, tx, y + h / 2);
  }
  ctx.fillText(str, tx, y + h / 2);
  (ctx as any).letterSpacing = '0px';
  ctx.shadowColor = sh.c; ctx.shadowBlur = sh.b; ctx.shadowOffsetY = sh.y;
}

/**
 * Números rolando e placas que viram: quando o texto muda, cada letra que trocou anima da antiga para a nova.
 * As letras são comparadas da direita para a esquerda, porque é assim que os números crescem.
 */
function drawChange(ctx: CanvasRenderingContext2D, s: TextStyle, str: string, x: number, y: number, w: number, h: number, size: number, fx: 'roll' | 'flip', sp: number, key: string, box: [number, number, number, number]) {
  const now = performance.now();
  const st = stateOf(ctx, 'fx:' + key, () => ({ cur: str, prev: str, at: -1e9 }));
  if (st.cur !== str) { st.prev = st.cur; st.cur = str; st.at = now; }
  const dur = (fx === 'flip' ? 620 : 480) / sp, k = clamp01((now - st.at) / dur);
  const cy = y + h / 2, up = (parseFloat(st.cur.replace(',', '.')) || 0) >= (parseFloat(st.prev.replace(',', '.')) || 0);
  const { list } = glyphs(ctx, s, str, x, w, fx === 'flip' ? size * 0.2 : 0);
  const prevChars = [...st.prev], n = list.length;
  for (const g of list) {
    const old = prevChars[prevChars.length - (n - g.i)] ?? ' ';
    if (fx === 'roll') {
      if (k >= 1 || old === g.c) { glyph(ctx, s, g, g.x, cy, box); continue; }
      const e = easeOut(k), dir = up ? 1 : -1, step = size * 1.05;
      ctx.save(); ctx.beginPath(); ctx.rect(g.x - g.w / 2 - size * 0.1, cy - size * 0.62, g.w + size * 0.2, size * 1.24); ctx.clip();
      glyph(ctx, s, { ...g, c: old }, g.x, cy - dir * e * step, box, { a: 1 - e });
      glyph(ctx, s, g, g.x, cy + dir * (1 - e) * step, box, { a: 0.3 + 0.7 * e });
      ctx.restore();
      continue;
    }
    // placas que viram: cada letra fica numa placa com uma dobra no meio. Espaços e pontuação ficam fora das placas.
    if (!/[\p{L}\p{N}%°]/u.test(g.c)) { if (g.c !== ' ') glyph(ctx, s, g, g.x, cy, box); continue; }
    const cw = Math.max(g.w, size * 0.5) + size * 0.16, ch = size * 1.18, x0 = g.x - cw / 2, y0 = cy - ch / 2, r = size * 0.1;
    const card = s.fxColor || 'rgba(255,255,255,0.10)';
    const plate = (sy: number, half: 'top' | 'bot', c: string, dark: number) => {
      ctx.save();
      ctx.beginPath(); half === 'top' ? ctx.rect(x0 - 1, y0 - 1, cw + 2, ch / 2 + 1) : ctx.rect(x0 - 1, cy, cw + 2, ch / 2 + 1); ctx.clip();
      ctx.translate(0, cy); ctx.scale(1, Math.max(0.001, sy)); ctx.translate(0, -cy);
      ctx.shadowColor = 'transparent'; ctx.beginPath(); ctx.roundRect(x0, y0, cw, ch, r); ctx.fillStyle = card; ctx.fill();
      if (c !== ' ') glyph(ctx, { ...s, shadow: false }, { ...g, c }, g.x, cy, box);
      if (dark > 0) { ctx.beginPath(); ctx.roundRect(x0, y0, cw, ch, r); ctx.fillStyle = `rgba(0,0,0,${(dark * 0.55).toFixed(3)})`; ctx.fill(); }
      ctx.restore();
    };
    if (k >= 1 || old === g.c) { plate(1, 'top', g.c, 0); plate(1, 'bot', g.c, 0.12); }
    else if (k < 0.5) { const f = 1 - k * 2; plate(1, 'top', g.c, 0); plate(f, 'top', old, 1 - f); plate(1, 'bot', old, 0.12); }
    else { const f = (k - 0.5) * 2; plate(1, 'top', g.c, 0); plate(1, 'bot', old, 0.12); plate(f, 'bot', g.c, (1 - f) * 0.8 + 0.12); }
    ctx.save(); ctx.shadowColor = 'transparent'; ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x0, cy - Math.max(0.6, size * 0.012), cw, Math.max(1.2, size * 0.024)); ctx.restore();
  }
}
