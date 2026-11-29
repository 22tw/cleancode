// Biblioteca de modelos da tela da bomba: medidores, barras, gráficos, valores, formas e cartões prontos.
// Cada modelo cria um ou mais elementos já estilizados, em volta do ponto (cx, cy). Os grupos (por exemplo, um cartão com
// legenda, valor e barra) entram como elementos separados, que você pode mexer um por um depois.
import { El, makeEl, RingEl, BarEl, GraphEl, SensorEl, TextEl, RectEl, ClockEl, ElType } from './model';
import { t as tr } from '../lib/i18n';

export type WidgetCat = 'basic' | 'gauge' | 'bar' | 'graph' | 'value' | 'shape' | 'card';
export const CAT_LABEL: Record<WidgetCat, string> = {
  basic: tr("Básicos"), gauge: tr("Medidores"), bar: tr("Barras"), graph: tr("Gráficos"), value: tr("Valores"), shape: tr("Formas"), card: tr("Cartões"),
};
export interface Widget { id: string; cat: WidgetCat; name: string; make: (cx: number, cy: number) => El[] }

const R = (cx: number, cy: number, o: Partial<RingEl>) => makeEl('ring', cx, cy, o as Partial<El>);
const B = (cx: number, cy: number, o: Partial<BarEl>) => makeEl('bar', cx, cy, o as Partial<El>);
const G = (cx: number, cy: number, o: Partial<GraphEl>) => makeEl('graph', cx, cy, o as Partial<El>);
const V = (cx: number, cy: number, o: Partial<SensorEl>) => makeEl('sensor', cx, cy, o as Partial<El>);
const T = (cx: number, cy: number, o: Partial<TextEl>) => makeEl('text', cx, cy, o as Partial<El>);
const S = (cx: number, cy: number, o: Partial<RectEl>) => makeEl('rect', cx, cy, o as Partial<El>);
const C = (cx: number, cy: number, o: Partial<ClockEl>) => makeEl('clock', cx, cy, o as Partial<El>);
const hot = { warnAt: 70, warnColor: '#f59e0b', critAt: 85, critColor: '#ef4444' };

export function widgets(): Widget[] {
  const basic: Widget[] = (['sensor', 'ring', 'bar', 'graph', 'text', 'clock', 'rect'] as ElType[]).map((type) => ({
    id: 'basic-' + type, cat: 'basic' as WidgetCat, name: '', make: (cx: number, cy: number) => [makeEl(type, cx, cy)],
  }));
  return [
    ...basic,
    // ---------- medidores ----------
    { id: 'g-neon', cat: 'gauge', name: tr("Arco neon"), make: (cx, cy) => [R(cx, cy, { w: 120, h: 120, sensor: 'sys:cpuTemp', max: 100, label: 'CPU', thickness: 11, color: '#a855f7', color2: '#ec4899', glow: '#d946ef', glowBlur: 14, ...hot })] },
    { id: 'g-dot', cat: 'gauge', name: tr("Arco fino com ponto"), make: (cx, cy) => [R(cx, cy, { w: 120, h: 120, variant: 'dot', sensor: 'sys:gpuTemp', max: 100, label: 'GPU', thickness: 10, color: '#22d3ee', color2: '#38bdf8', track: 'rgba(255,255,255,0.10)' })] },
    { id: 'g-seg', cat: 'gauge', name: tr("Anel de blocos"), make: (cx, cy) => [R(cx, cy, { w: 120, h: 120, variant: 'segments', ticks: 28, sensor: 'sys:cpuLoad', label: 'CPU', thickness: 12, color: '#22c55e', color2: '#ef4444', track: 'rgba(255,255,255,0.08)' })] },
    { id: 'g-needle', cat: 'gauge', name: tr("Velocímetro com ponteiro"), make: (cx, cy) => [R(cx, cy, { w: 130, h: 130, variant: 'needle', ticks: 10, sensor: 'sys:cpuMHz', min: 0, max: 6000, label: 'MHz', thickness: 10, sweep: 240, color: '#f97316', color2: '#facc15' })] },
    { id: 'g-full', cat: 'gauge', name: tr("Anel completo"), make: (cx, cy) => [R(cx, cy, { w: 110, h: 110, sensor: 'sys:ramPct', label: 'RAM', sweep: 360, thickness: 9, color: '#34d399', color2: '#059669' })] },
    { id: 'g-half', cat: 'gauge', name: tr("Meia-lua"), make: (cx, cy) => [R(cx, cy + 14, { w: 150, h: 150, sensor: 'sys:gpuLoad', label: 'GPU', sweep: 180, thickness: 14, color: '#6366f1', color2: '#a855f7' })] },
    {
      id: 'g-dual', cat: 'gauge', name: tr("Anéis duplos"), make: (cx, cy) => [
        R(cx, cy, { w: 130, h: 130, sensor: 'sys:cpuTemp', max: 100, sweep: 300, thickness: 9, value: false, label: '', color: '#f43f5e', color2: '#fb923c', name: tr("Anel de fora") }),
        R(cx, cy, { w: 100, h: 100, sensor: 'sys:gpuTemp', max: 100, sweep: 300, thickness: 9, label: 'CPU · GPU', color: '#38bdf8', color2: '#818cf8', name: tr("Anel de dentro") }),
      ],
    },
    // ---------- barras ----------
    {
      id: 'b-labeled', cat: 'bar', name: tr("Barra com legenda"), make: (cx, cy) => [
        T(cx - 50, cy - 14, { w: 100, h: 20, text: 'CPU', size: 14, weight: 700, color: '#e5e7eb' }),
        V(cx + 50, cy - 14, { w: 100, h: 20, sensor: 'sys:cpuLoad', size: 14, weight: 700, align: 'right', ...hot }),
        B(cx, cy + 8, { w: 200, h: 10, sensor: 'sys:cpuLoad', radius: 5, color: '#38bdf8', color2: '#6366f1', ...hot }),
      ],
    },
    { id: 'b-vert', cat: 'bar', name: tr("Barra vertical"), make: (cx, cy) => [B(cx, cy, { w: 22, h: 120, vertical: true, radius: 11, sensor: 'sys:gpuLoad', color: '#a855f7', color2: '#ec4899' })] },
    { id: 'b-led', cat: 'bar', name: tr("Barra de LEDs"), make: (cx, cy) => [B(cx, cy, { w: 200, h: 16, segments: 16, radius: 2, sensor: 'sys:cpuTemp', max: 100, color: '#22c55e', color2: '#ef4444', track: 'rgba(255,255,255,0.06)' })] },
    { id: 'b-thermo', cat: 'bar', name: tr("Termômetro"), make: (cx, cy) => [B(cx, cy, { w: 34, h: 130, vertical: true, variant: 'thermo', sensor: 'sys:cpuTemp', min: 20, max: 100, color: '#f97316', color2: '#ef4444' })] },
    { id: 'b-battery', cat: 'bar', name: tr("Bateria"), make: (cx, cy) => [B(cx, cy, { w: 120, h: 50, variant: 'battery', segments: 5, radius: 6, sensor: 'sys:ramPct', color: '#22c55e', color2: '#84cc16', track: 'rgba(255,255,255,0.55)' })] },
    { id: 'b-neon', cat: 'bar', name: tr("Linha neon"), make: (cx, cy) => [B(cx, cy, { w: 220, h: 4, radius: 2, sensor: 'sys:gpuLoad', color: '#22d3ee', color2: '#a855f7', glow: '#22d3ee', glowBlur: 10, track: 'rgba(255,255,255,0.08)' })] },
    {
      id: 'b-trio', cat: 'bar', name: tr("Três colunas"), make: (cx, cy) => [
        B(cx - 40, cy - 8, { w: 22, h: 110, vertical: true, radius: 6, sensor: 'sys:cpuLoad', color: '#38bdf8', color2: '#0ea5e9', name: 'CPU' }),
        B(cx, cy - 8, { w: 22, h: 110, vertical: true, radius: 6, sensor: 'sys:gpuLoad', color: '#a855f7', color2: '#7c3aed', name: 'GPU' }),
        B(cx + 40, cy - 8, { w: 22, h: 110, vertical: true, radius: 6, sensor: 'sys:ramPct', color: '#22c55e', color2: '#16a34a', name: 'RAM' }),
        T(cx - 40, cy + 58, { w: 40, h: 16, text: 'CPU', size: 11, weight: 700, align: 'center', color: '#94a3b8' }),
        T(cx, cy + 58, { w: 40, h: 16, text: 'GPU', size: 11, weight: 700, align: 'center', color: '#94a3b8' }),
        T(cx + 40, cy + 58, { w: 40, h: 16, text: 'RAM', size: 11, weight: 700, align: 'center', color: '#94a3b8' }),
      ],
    },
    // ---------- gráficos ----------
    { id: 'gr-area', cat: 'graph', name: tr("Área com degradê"), make: (cx, cy) => [G(cx, cy, { w: 240, h: 80, variant: 'area', sensor: 'sys:cpuLoad', color: '#38bdf8' })] },
    { id: 'gr-line', cat: 'graph', name: tr("Linha"), make: (cx, cy) => [G(cx, cy, { w: 240, h: 80, variant: 'line', line: 2.5, sensor: 'sys:gpuLoad', color: '#f472b6', grid: false })] },
    { id: 'gr-bars', cat: 'graph', name: tr("Colunas"), make: (cx, cy) => [G(cx, cy, { w: 240, h: 80, variant: 'bars', sensor: 'sys:cpuLoad', color: '#a3e635' })] },
    { id: 'gr-step', cat: 'graph', name: tr("Degraus"), make: (cx, cy) => [G(cx, cy, { w: 240, h: 80, variant: 'step', sensor: 'sys:cpuTemp', auto: true, color: '#fb923c' })] },
    { id: 'gr-dots', cat: 'graph', name: tr("Pontos"), make: (cx, cy) => [G(cx, cy, { w: 240, h: 80, variant: 'dots', line: 1.6, sensor: 'sys:gpuTemp', auto: true, color: '#22d3ee', grid: false })] },
    {
      id: 'gr-titled', cat: 'graph', name: tr("Gráfico com título e valor"), make: (cx, cy) => [
        T(cx - 60, cy - 42, { w: 120, h: 18, text: tr("Processador"), size: 12, weight: 700, color: '#94a3b8' }),
        V(cx + 70, cy - 42, { w: 100, h: 18, sensor: 'sys:cpuLoad', size: 14, weight: 700, align: 'right', color: '#38bdf8' }),
        G(cx, cy + 8, { w: 240, h: 70, variant: 'area', sensor: 'sys:cpuLoad', color: '#38bdf8' }),
      ],
    },
    // ---------- valores ----------
    { id: 'v-big', cat: 'value', name: tr("Número grande"), make: (cx, cy) => [V(cx, cy, { w: 200, h: 80, size: 68, weight: 800, align: 'center', sensor: 'sys:cpuTemp', ...hot })] },
    { id: 'v-caption', cat: 'value', name: tr("Com legenda acima"), make: (cx, cy) => [V(cx, cy, { w: 150, h: 62, size: 36, weight: 800, align: 'center', label: tr("Placa de vídeo"), labelSize: 12, labelColor: '#a1a1aa', sensor: 'sys:gpuTemp' })] },
    {
      id: 'v-row', cat: 'value', name: tr("Rótulo e valor na mesma linha"), make: (cx, cy) => [
        T(cx - 55, cy, { w: 110, h: 26, text: 'CPU', size: 18, weight: 600, color: '#94a3b8' }),
        V(cx + 55, cy, { w: 110, h: 26, sensor: 'sys:cpuTemp', size: 20, weight: 800, align: 'right' }),
      ],
    },
    {
      id: 'v-stack', cat: 'value', name: tr("Valores empilhados"), make: (cx, cy) => [
        V(cx, cy - 30, { w: 160, h: 26, sensor: 'sys:cpuTemp', size: 20, weight: 800, align: 'center', label: '', color: '#f472b6' }),
        V(cx, cy, { w: 160, h: 26, sensor: 'sys:gpuTemp', size: 20, weight: 800, align: 'center', color: '#38bdf8' }),
        V(cx, cy + 30, { w: 160, h: 26, sensor: 'sys:ramPct', size: 20, weight: 800, align: 'center', color: '#a3e635' }),
      ],
    },
    { id: 'v-neon', cat: 'value', name: tr("Número neon"), make: (cx, cy) => [V(cx, cy, { w: 200, h: 70, size: 56, weight: 800, align: 'center', sensor: 'sys:gpuTemp', color: '#f0abfc', glow: '#d946ef', glowBlur: 16 })] },
    { id: 'v-clock', cat: 'value', name: tr("Relógio neon"), make: (cx, cy) => [C(cx, cy, { w: 220, h: 70, size: 58, weight: 800, color: '#a5f3fc', glow: '#22d3ee', glowBlur: 14 })] },
    // ---------- formas ----------
    { id: 's-glass', cat: 'shape', name: tr("Cartão de vidro"), make: (cx, cy) => [S(cx, cy, { w: 150, h: 90, radius: 16, fill: 'rgba(255,255,255,0.10)', fill2: 'rgba(255,255,255,0.03)', angle: 135, stroke: 'rgba(255,255,255,0.18)', strokeW: 1 })] },
    { id: 's-circle', cat: 'shape', name: tr("Círculo"), make: (cx, cy) => [S(cx, cy, { w: 90, h: 90, shape: 'ellipse', fill: '#6366f1', fill2: '#a855f7', angle: 135 })] },
    { id: 's-ring', cat: 'shape', name: tr("Anel"), make: (cx, cy) => [S(cx, cy, { w: 100, h: 100, shape: 'ring', strokeW: 4, fill: '#22d3ee', fill2: '#a855f7', angle: 135 })] },
    { id: 's-line', cat: 'shape', name: tr("Linha divisória"), make: (cx, cy) => [S(cx, cy, { w: 240, h: 10, shape: 'line', strokeW: 2, fill: 'rgba(255,255,255,0.0)', fill2: 'rgba(255,255,255,0.5)', angle: 90 })] },
    { id: 's-pill', cat: 'shape', name: tr("Pílula com degradê"), make: (cx, cy) => [S(cx, cy, { w: 160, h: 40, radius: 20, fill: '#f97316', fill2: '#ec4899', angle: 90 })] },
    { id: 's-frame', cat: 'shape', name: tr("Moldura neon"), make: (cx, cy) => [S(cx, cy, { w: 280, h: 200, radius: 18, fill: 'rgba(0,0,0,0)', stroke: '#22d3ee', strokeW: 2, glow: '#22d3ee', glowBlur: 12 })] },
    { id: 's-band', cat: 'shape', name: tr("Faixa"), make: (cx, cy) => [S(cx, cy, { w: 320, h: 44, radius: 0, fill: 'rgba(0,0,0,0.55)', fill2: 'rgba(0,0,0,0.15)', angle: 90 })] },
    // ---------- cartões ----------
    {
      id: 'c-cpu', cat: 'card', name: tr("Cartão do processador"), make: (cx, cy) => [
        S(cx, cy, { w: 150, h: 96, radius: 14, fill: 'rgba(255,255,255,0.09)', fill2: 'rgba(255,255,255,0.02)', angle: 135, stroke: 'rgba(255,255,255,0.14)', strokeW: 1, name: tr("Fundo do cartão") }),
        T(cx, cy - 30, { w: 130, h: 16, text: tr("Processador"), size: 11, weight: 700, color: '#94a3b8' }),
        V(cx, cy - 2, { w: 130, h: 34, sensor: 'sys:cpuTemp', size: 30, weight: 800, ...hot }),
        B(cx, cy + 30, { w: 130, h: 6, radius: 3, sensor: 'sys:cpuLoad', color: '#38bdf8', color2: '#6366f1' }),
      ],
    },
    {
      id: 'c-gpu', cat: 'card', name: tr("Cartão da placa de vídeo"), make: (cx, cy) => [
        S(cx, cy, { w: 150, h: 96, radius: 14, fill: '#4c1d95', fill2: '#1e1b4b', angle: 135, name: tr("Fundo do cartão") }),
        T(cx, cy - 30, { w: 130, h: 16, text: tr("Placa de vídeo"), size: 11, weight: 700, color: '#c4b5fd' }),
        V(cx, cy - 2, { w: 130, h: 34, sensor: 'sys:gpuTemp', size: 30, weight: 800, ...hot }),
        B(cx, cy + 30, { w: 130, h: 6, radius: 3, sensor: 'sys:gpuLoad', color: '#e879f9', color2: '#a855f7' }),
      ],
    },
    {
      id: 'c-ring', cat: 'card', name: tr("Medidor com cartão"), make: (cx, cy) => [
        S(cx, cy, { w: 140, h: 150, radius: 18, fill: 'rgba(255,255,255,0.08)', fill2: 'rgba(255,255,255,0.02)', angle: 160, stroke: 'rgba(255,255,255,0.12)', strokeW: 1, name: tr("Fundo do cartão") }),
        R(cx, cy - 10, { w: 104, h: 104, sensor: 'sys:cpuTemp', max: 100, label: '', thickness: 9, color: '#22d3ee', color2: '#a855f7', ...hot }),
        T(cx, cy + 56, { w: 120, h: 18, text: 'CPU', size: 13, weight: 800, align: 'center', color: '#e2e8f0' }),
      ],
    },
    {
      id: 'c-status', cat: 'card', name: tr("Painel de status"), make: (cx, cy) => [
        S(cx, cy, { w: 280, h: 70, radius: 12, fill: 'rgba(0,0,0,0.5)', stroke: 'rgba(255,255,255,0.12)', strokeW: 1, name: tr("Fundo do painel") }),
        V(cx - 90, cy, { w: 80, h: 44, sensor: 'sys:cpuTemp', size: 20, weight: 800, align: 'center', label: 'CPU', labelSize: 10, labelColor: '#94a3b8' }),
        V(cx, cy, { w: 80, h: 44, sensor: 'sys:gpuTemp', size: 20, weight: 800, align: 'center', label: 'GPU', labelSize: 10, labelColor: '#94a3b8' }),
        V(cx + 90, cy, { w: 80, h: 44, sensor: 'sys:ramPct', size: 20, weight: 800, align: 'center', label: 'RAM', labelSize: 10, labelColor: '#94a3b8' }),
      ],
    },
  ];
}

/** Caixa que envolve os elementos (para centralizar a miniatura). */
export function bounds(els: El[]) {
  const x0 = Math.min(...els.map((e) => e.x)), y0 = Math.min(...els.map((e) => e.y));
  const x1 = Math.max(...els.map((e) => e.x + e.w)), y1 = Math.max(...els.map((e) => e.y + e.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
