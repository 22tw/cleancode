// Cores e degradês da tela da bomba.
// Todo campo de cor guarda um texto: uma cor sólida ("#ff0000", "rgba(0,0,0,0.5)") ou um degradê no formato do CSS,
// linear ou radial, com 2 a 6 cores:
//   linear-gradient(90deg, #ff0000 0%, #0000ff 100%)
//   radial-gradient(circle, #ff0000 0%, #0000ff 100%)
// Assim, o mesmo texto serve para desenhar no canvas (fillOf) e para mostrar a prévia no editor (CSS direto).

export interface Stop { pos: number; color: string }
export interface Grad { type: 'linear' | 'radial'; angle: number; stops: Stop[] }

/** Separa por vírgulas de primeiro nível (as vírgulas dentro de rgba(...) não contam). */
function splitTop(s: string): string[] {
  const out: string[] = []; let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const cache = new Map<string, Grad | null>();
/** Lê um degradê. Devolve null quando o texto é uma cor sólida. */
export function parseGrad(v: string | undefined | null): Grad | null {
  if (!v || !/gradient\(/i.test(v)) return null;
  if (cache.has(v)) return cache.get(v)!;
  const m = /^\s*(linear|radial)-gradient\((.*)\)\s*$/i.exec(v);
  let g: Grad | null = null;
  if (m) {
    const parts = splitTop(m[2]);
    let angle = 90;
    if (parts.length && /deg$/i.test(parts[0])) angle = parseFloat(parts.shift()!) || 0;
    else if (parts.length && /^(circle|ellipse)/i.test(parts[0])) parts.shift();
    const stops = parts.map((p, i) => {
      const mm = /^(.*?)\s+(-?[\d.]+)%$/.exec(p);
      return mm ? { color: mm[1].trim(), pos: Math.max(0, Math.min(100, parseFloat(mm[2]))) } : { color: p.trim(), pos: parts.length > 1 ? (i / (parts.length - 1)) * 100 : 0 };
    }).filter((s) => s.color);
    if (stops.length >= 2) g = { type: m[1].toLowerCase() as Grad['type'], angle, stops: stops.sort((a, b) => a.pos - b.pos) };
  }
  cache.set(v, g);
  return g;
}

/** Escreve o degradê no formato de texto. */
export function gradToString(g: Grad): string {
  const stops = [...g.stops].sort((a, b) => a.pos - b.pos).map((s) => `${s.color} ${Math.round(s.pos * 10) / 10}%`).join(', ');
  return g.type === 'radial' ? `radial-gradient(circle, ${stops})` : `linear-gradient(${Math.round(g.angle)}deg, ${stops})`;
}

/** A primeira cor (para lugares que aceitam uma cor só, como a mistura de blocos). */
export function firstColor(v: string): string {
  const g = parseGrad(v); return g ? g.stops[0].color : v;
}
export function lastColor(v: string): string {
  const g = parseGrad(v); return g ? g.stops[g.stops.length - 1].color : v;
}

/**
 * Cor ou degradê pronto para o canvas, dentro da caixa (x, y, w, h). O ângulo segue o CSS: 90 graus vai da esquerda
 * para a direita, 180 graus de cima para baixo.
 */
export function fillOf(ctx: CanvasRenderingContext2D, v: string, x: number, y: number, w: number, h: number): string | CanvasGradient {
  const g = parseGrad(v);
  if (!g) return v;
  let cg: CanvasGradient;
  if (g.type === 'radial') {
    cg = ctx.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, Math.max(1, Math.hypot(w, h) / 2));
  } else {
    const rad = ((g.angle - 90) * Math.PI) / 180;
    const cx = x + w / 2, cy = y + h / 2, len = (Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad))) / 2;
    cg = ctx.createLinearGradient(cx - Math.cos(rad) * len, cy - Math.sin(rad) * len, cx + Math.cos(rad) * len, cy + Math.sin(rad) * len);
  }
  for (const s of g.stops) { try { cg.addColorStop(s.pos / 100, s.color); } catch { /* cor inválida */ } }
  return cg;
}

/** Degradês prontos para começar. */
export const GRADIENT_PRESETS: string[] = [
  'linear-gradient(90deg, #7c3aed 0%, #ec4899 100%)',
  'linear-gradient(90deg, #06b6d4 0%, #3b82f6 50%, #8b5cf6 100%)',
  'linear-gradient(90deg, #22c55e 0%, #eab308 50%, #ef4444 100%)',
  'linear-gradient(90deg, #f97316 0%, #facc15 100%)',
  'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #4c1d95 100%)',
  'linear-gradient(90deg, #ff0080 0%, #ff8c00 25%, #40e0d0 50%, #7b68ee 75%, #ff0080 100%)',
  'linear-gradient(180deg, #ffffff 0%, #94a3b8 100%)',
  'radial-gradient(circle, #22d3ee 0%, #0e7490 60%, #082f49 100%)',
  'radial-gradient(circle, #fde047 0%, #f97316 50%, #7f1d1d 100%)',
  'linear-gradient(90deg, #00f5d4 0%, #00bbf9 33%, #9b5de5 66%, #f15bb5 100%)',
  'linear-gradient(90deg, #000000 0%, #434343 100%)',
  'linear-gradient(90deg, #ff5f6d 0%, #ffc371 100%)',
];
