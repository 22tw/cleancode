// Caixa dos elementos de texto (texto, valor do sensor e relógio) do tamanho exato do que está escrito.
// A largura é a do texto medido na fonte escolhida, e a altura é a da linha. Nos valores de sensor e no relógio, os
// algarismos são medidos como "8" (o algarismo mais largo na maioria das fontes), para a caixa não mudar de tamanho a
// cada leitura nova.
import type { El, TextStyle, SensorEl, ClockEl, TextEl } from './model';
import { sensors, fmtValue } from './sensors';
import { clockText, caseText, labelStyle } from './render';

let ctx: CanvasRenderingContext2D | null = null;
const fontOf = (s: Pick<TextStyle, 'font' | 'size' | 'weight' | 'italic'>, size = s.size) => `${s.italic ? 'italic ' : ''}${s.weight} ${size}px "${s.font}", "Inter Variable", "Segoe UI", sans-serif`;
function width(s: Pick<TextStyle, 'font' | 'size' | 'weight' | 'italic' | 'spacing' | 'upper' | 'outlineW' | 'case'>, text: string, size = s.size) {
  if (!ctx) ctx = document.createElement('canvas').getContext('2d');
  ctx!.font = fontOf(s, size);
  (ctx as any).letterSpacing = `${s.spacing || 0}px`;
  (ctx as any).fontVariantCaps = s.case === 'small' ? 'small-caps' : 'normal';
  const w = ctx!.measureText(caseText(s, text)).width + (s.outlineW || 0) * 2;
  (ctx as any).letterSpacing = '0px';
  (ctx as any).fontVariantCaps = 'normal';
  return w;
}
const widest = (t: string) => t.replace(/\d/g, '8');

export const isTextLike = (el: El): el is TextEl | SensorEl | ClockEl => el.type === 'text' || el.type === 'sensor' || el.type === 'clock';

/** Texto de referência que o elemento mostra. */
function sample(el: TextEl | SensorEl | ClockEl): string {
  if (el.type === 'text') return el.text || ' ';
  if (el.type === 'clock') return widest(clockText(el.format, new Date()));
  const v = sensors.value(el.sensor);
  const unit = el.unit && v.unit ? (v.unit === '%' || v.unit === '°C' ? v.unit : ' ' + v.unit) : '';
  return widest(fmtValue(v.value ?? 88, el.decimals)) + unit;
}

/** Largura e altura que cabem exatamente o texto do elemento. */
export function fitSize(el: TextEl | SensorEl | ClockEl): { w: number; h: number } {
  const line = Math.ceil(el.size * 1.22);
  let w = width(el, sample(el)) + 2, h = line;
  if (el.type === 'sensor' && el.label) {
    const pos = el.labelPos || 'top', lw = width(labelStyle(el), el.label, el.labelSize) + 2;
    if (pos === 'top' || pos === 'bottom') { w = Math.max(w, lw); h = Math.ceil(el.labelSize * 1.25 + (el.labelGap || 0)) + line; }
    else { w = w + lw + (el.labelGap ?? 6); h = Math.max(line, Math.ceil(el.labelSize * 1.25)); }
  }
  return { w: Math.max(4, Math.ceil(w)), h: Math.max(4, h) };
}

/**
 * Ajusta a caixa ao texto. O ponto que fica parado depende do alinhamento: à esquerda, a borda esquerda; ao centro,
 * o centro; à direita, a borda direita. Na vertical, o centro fica parado.
 */
export function fitEl<T extends El>(el: T): T {
  if (!isTextLike(el)) return el;
  const { w, h } = fitSize(el);
  if (Math.abs(w - el.w) < 1 && Math.abs(h - el.h) < 1) return el;
  const x = el.align === 'left' ? el.x : el.align === 'right' ? el.x + el.w - w : el.x + (el.w - w) / 2;
  const y = el.y + (el.h - h) / 2;
  return { ...el, x: Math.round(x), y: Math.round(y), w, h };
}
