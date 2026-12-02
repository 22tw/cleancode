// Biblioteca de modelos da tela da bomba: medidores, barras, gráficos, valores, formas e cartões prontos.
// Cada modelo cria um ou mais elementos já estilizados, em volta do ponto (cx, cy). Os grupos (por exemplo, um cartão com
// legenda, valor e barra) entram como elementos separados, que você pode mexer um por um depois.
import { El, makeEl, RingEl, BarEl, GraphEl, SensorEl, TextEl, RectEl, ClockEl, ElType } from './model';
import { t as tr } from '../lib/i18n';
import { BACKGROUNDS } from './backgrounds';
import { ICONS } from './icons';
import { MODELS_3D } from './models3d';
import type { IconEl, Model3DEl } from './model';
import { widgetsMore } from './widgetsMore';

export type WidgetCat = 'basic' | 'text' | 'fxtext' | 'gauge' | 'bar' | 'graph' | 'value' | 'shape' | 'card' | 'icon' | 'model3d' | 'bg';
export const CAT_LABEL: Record<WidgetCat, string> = {
  basic: tr("Básicos"), text: tr("Textos"), fxtext: tr("Textos animados"), bg: tr("Fundos animados"), icon: tr("Ícones animados"), model3d: tr("Peças em 3D"), gauge: tr("Medidores"), bar: tr("Barras"), graph: tr("Gráficos"), value: tr("Valores"), shape: tr("Formas"), card: tr("Cartões"),
};
/** bg: em vez de criar elementos, o modelo aplica um fundo animado na tela (ver backgrounds.ts) */
export interface Widget { id: string; cat: WidgetCat; name: string; make: (cx: number, cy: number) => El[]; bg?: string }

const R = (cx: number, cy: number, o: Partial<RingEl>) => makeEl('ring', cx, cy, o as Partial<El>);
const B = (cx: number, cy: number, o: Partial<BarEl>) => makeEl('bar', cx, cy, o as Partial<El>);
const G = (cx: number, cy: number, o: Partial<GraphEl>) => makeEl('graph', cx, cy, o as Partial<El>);
const V = (cx: number, cy: number, o: Partial<SensorEl>) => makeEl('sensor', cx, cy, o as Partial<El>);
const T = (cx: number, cy: number, o: Partial<TextEl>) => makeEl('text', cx, cy, o as Partial<El>);
const S = (cx: number, cy: number, o: Partial<RectEl>) => makeEl('rect', cx, cy, o as Partial<El>);
const C = (cx: number, cy: number, o: Partial<ClockEl>) => makeEl('clock', cx, cy, o as Partial<El>);
const hot = { warnAt: 70, warnColor: '#f59e0b', critAt: 85, critColor: '#ef4444' };

const PALETTES: { name: string; c1: string; c2: string }[] = [
  { name: tr("roxo e rosa"), c1: '#a855f7', c2: '#ec4899' },
  { name: tr("ciano"), c1: '#22d3ee', c2: '#3b82f6' },
  { name: tr("verde-limão"), c1: '#22c55e', c2: '#a3e635' },
  { name: tr("fogo"), c1: '#f97316', c2: '#ef4444' },
  { name: tr("dourado"), c1: '#facc15', c2: '#f59e0b' },
  { name: tr("gelo"), c1: '#e0f2fe', c2: '#7dd3fc' },
];
const SENSORS: { key: string; label: string; max: number }[] = [
  { key: 'sys:cpuTemp', label: 'CPU', max: 100 },
  { key: 'sys:gpuTemp', label: 'GPU', max: 100 },
  { key: 'sys:cpuLoad', label: tr("CARGA"), max: 100 },
  { key: 'sys:ramPct', label: 'RAM', max: 100 },
  { key: 'sys:gpuLoad', label: 'GPU %', max: 100 },
];
const grad3 = (a: string, b: string, c: string, ang = 90) => `linear-gradient(${ang}deg, ${a} 0%, ${b} 50%, ${c} 100%)`;

function generated(): Widget[] {
  const out: Widget[] = [];
  // medidores: 4 estilos em 5 paletas
  const gv: { v: RingEl['variant']; name: string; o: Partial<RingEl> }[] = [
    { v: 'arc', name: tr("Arco"), o: { thickness: 12 } },
    { v: 'dot', name: tr("Arco fino com ponto"), o: { thickness: 10, track: 'rgba(255,255,255,0.10)' } },
    { v: 'segments', name: tr("Anel de blocos"), o: { thickness: 12, ticks: 30, track: 'rgba(255,255,255,0.07)' } },
    { v: 'needle', name: tr("Velocímetro"), o: { thickness: 10, ticks: 10, sweep: 240 } },
  ];
  gv.forEach((g, gi) => PALETTES.slice(0, 5).forEach((pl, pi) => {
    const sn = SENSORS[(gi + pi) % SENSORS.length];
    out.push({ id: `gg-${g.v}-${pi}`, cat: 'gauge', name: `${g.name} ${pl.name}`, make: (cx, cy) => [R(cx, cy, { w: 120, h: 120, variant: g.v, sensor: sn.key, max: sn.max, label: sn.label, color: pl.c1, color2: pl.c2, ...g.o, ...hot })] });
  }));
  out.push({ id: 'gg-rainbow', cat: 'gauge', name: tr("Arco arco-íris"), make: (cx, cy) => [R(cx, cy, { w: 130, h: 130, sensor: 'sys:cpuLoad', label: 'CPU', thickness: 14, color: 'linear-gradient(90deg, #22c55e 0%, #eab308 33%, #f97316 66%, #ef4444 100%)', color2: '' })] });
  out.push({ id: 'gg-glow360', cat: 'gauge', name: tr("Anel brilhante"), make: (cx, cy) => [R(cx, cy, { w: 120, h: 120, sweep: 360, sensor: 'sys:gpuTemp', max: 100, label: 'GPU', thickness: 8, color: '#38bdf8', color2: '#a855f7', glow: '#38bdf8', glowBlur: 18 })] });

  // barras
  const bv: { id: string; name: string; o: Partial<BarEl>; w: number; h: number }[] = [
    { id: 'h', name: tr("Barra horizontal"), o: { radius: 6 }, w: 200, h: 12 },
    { id: 'v', name: tr("Barra vertical"), o: { vertical: true, radius: 8 }, w: 22, h: 120 },
    { id: 'led', name: tr("Barra de LEDs"), o: { segments: 14, radius: 2, track: 'rgba(255,255,255,0.06)' }, w: 200, h: 16 },
    { id: 'pill', name: tr("Barra grossa"), o: { radius: 14 }, w: 200, h: 28 },
  ];
  bv.forEach((b, bi) => PALETTES.slice(0, 5).forEach((pl, pi) => {
    const sn = SENSORS[(bi + pi) % SENSORS.length];
    out.push({ id: `bb-${b.id}-${pi}`, cat: 'bar', name: `${b.name} ${pl.name}`, make: (cx, cy) => [B(cx, cy, { w: b.w, h: b.h, sensor: sn.key, max: sn.max, color: pl.c1, color2: pl.c2, ...b.o })] });
  }));
  out.push({ id: 'bb-rainbow', cat: 'bar', name: tr("Barra arco-íris"), make: (cx, cy) => [B(cx, cy, { w: 220, h: 14, radius: 7, sensor: 'sys:cpuTemp', max: 100, color: grad3('#22c55e', '#eab308', '#ef4444'), color2: '' })] });

  // gráficos: 5 estilos em 4 paletas
  const grv: GraphEl['variant'][] = ['area', 'line', 'bars', 'step', 'dots'];
  const grn: Record<string, string> = { area: tr("Área"), line: tr("Linha"), bars: tr("Colunas"), step: tr("Degraus"), dots: tr("Pontos") };
  grv.forEach((v, vi) => PALETTES.slice(0, 4).forEach((pl, pi) => {
    const sn = SENSORS[(vi + pi) % SENSORS.length];
    out.push({ id: `gr-${v}-${pi}`, cat: 'graph', name: `${grn[v]} ${pl.name}`, make: (cx, cy) => [G(cx, cy, { w: 240, h: 80, variant: v, sensor: sn.key, color: pl.c1, line: v === 'dots' ? 1.6 : 2, auto: v === 'step' || v === 'dots' })] });
  }));

  // valores: 4 estilos em 5 sensores
  const vv: { id: string; name: string; o: (sn: typeof SENSORS[number], pl: typeof PALETTES[number]) => Partial<SensorEl> }[] = [
    { id: 'big', name: tr("Número grande"), o: (sn) => ({ size: 60, weight: 800, align: 'center', sensor: sn.key }) },
    { id: 'cap', name: tr("Com legenda"), o: (sn, pl) => ({ size: 34, weight: 800, align: 'center', sensor: sn.key, label: sn.label, labelSize: 12, labelColor: pl.c1 }) },
    { id: 'neon', name: tr("Número neon"), o: (sn, pl) => ({ size: 48, weight: 800, align: 'center', sensor: sn.key, color: pl.c2, glow: pl.c1, glowBlur: 16 }) },
    { id: 'grad', name: tr("Número em degradê"), o: (sn, pl) => ({ size: 52, weight: 900, align: 'center', sensor: sn.key, color: `linear-gradient(90deg, ${pl.c1} 0%, ${pl.c2} 100%)` }) },
  ];
  vv.forEach((v) => SENSORS.forEach((sn, si) => {
    const pl = PALETTES[si % PALETTES.length];
    out.push({ id: `vv-${v.id}-${si}`, cat: 'value', name: `${v.name} ${sn.label}`, make: (cx, cy) => [V(cx, cy, { w: 160, h: 60, ...v.o(sn, pl) })] });
  }));

  // formas
  const gp = ['linear-gradient(135deg, #7c3aed 0%, #ec4899 100%)', 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)', 'linear-gradient(135deg, #22c55e 0%, #a3e635 100%)', 'linear-gradient(135deg, #f97316 0%, #facc15 100%)', 'linear-gradient(135deg, #0f172a 0%, #4c1d95 100%)', 'radial-gradient(circle, #22d3ee 0%, #0e7490 60%, #082f49 100%)'];
  gp.forEach((g, i) => {
    out.push({ id: `ss-card-${i}`, cat: 'shape', name: tr("Cartão em degradê {0}", i + 1), make: (cx, cy) => [S(cx, cy, { w: 150, h: 90, radius: 16, fill: g, fill2: '' })] });
    out.push({ id: `ss-circle-${i}`, cat: 'shape', name: tr("Círculo em degradê {0}", i + 1), make: (cx, cy) => [S(cx, cy, { w: 90, h: 90, shape: 'ellipse', fill: g, fill2: '' })] });
  });
  ['#22d3ee', '#a855f7', '#f43f5e', '#facc15'].forEach((c, i) => {
    out.push({ id: `ss-frame-${i}`, cat: 'shape', name: tr("Moldura neon {0}", i + 1), make: (cx, cy) => [S(cx, cy, { w: 260, h: 180, radius: 18, fill: 'rgba(0,0,0,0)', stroke: c, strokeW: 2, glow: c, glowBlur: 14 })] });
  });

  // cartões: 4 tipos em 5 paletas
  PALETTES.slice(0, 5).forEach((pl, pi) => {
    out.push({ id: `cc-temp-${pi}`, cat: 'card', name: tr("Cartão de temperatura {0}", pl.name), make: (cx, cy) => [
      S(cx, cy, { w: 150, h: 96, radius: 14, fill: 'rgba(255,255,255,0.08)', fill2: 'rgba(255,255,255,0.02)', angle: 135, stroke: 'rgba(255,255,255,0.14)', strokeW: 1, name: tr("Fundo do cartão") }),
      T(cx - 4, cy - 30, { w: 130, h: 16, text: tr("Processador"), size: 11, weight: 700, color: pl.c1 }),
      V(cx - 4, cy - 2, { w: 130, h: 34, sensor: 'sys:cpuTemp', size: 30, weight: 800, ...hot }),
      B(cx, cy + 30, { w: 130, h: 6, radius: 3, sensor: 'sys:cpuLoad', color: pl.c1, color2: pl.c2 }),
    ] });
    out.push({ id: `cc-ring-${pi}`, cat: 'card', name: tr("Medidor com cartão {0}", pl.name), make: (cx, cy) => [
      S(cx, cy, { w: 140, h: 150, radius: 18, fill: 'rgba(255,255,255,0.08)', fill2: 'rgba(255,255,255,0.02)', angle: 160, stroke: 'rgba(255,255,255,0.12)', strokeW: 1, name: tr("Fundo do cartão") }),
      R(cx, cy - 10, { w: 104, h: 104, sensor: 'sys:gpuTemp', max: 100, label: '', thickness: 9, color: pl.c1, color2: pl.c2, ...hot }),
      T(cx, cy + 56, { w: 120, h: 18, text: 'GPU', size: 13, weight: 800, align: 'center', color: '#e2e8f0' }),
    ] });
    out.push({ id: `cc-graph-${pi}`, cat: 'card', name: tr("Cartão com gráfico {0}", pl.name), make: (cx, cy) => [
      S(cx, cy, { w: 260, h: 110, radius: 14, fill: 'rgba(0,0,0,0.45)', stroke: pl.c1, strokeW: 1, name: tr("Fundo do cartão") }),
      T(cx - 60, cy - 38, { w: 120, h: 16, text: tr("Carga do processador"), size: 11, weight: 700, color: pl.c1 }),
      V(cx + 80, cy - 38, { w: 80, h: 18, sensor: 'sys:cpuLoad', size: 15, weight: 800, align: 'right' }),
      G(cx, cy + 12, { w: 236, h: 60, variant: 'area', sensor: 'sys:cpuLoad', color: pl.c1, grid: false }),
    ] });
    out.push({ id: `cc-duo-${pi}`, cat: 'card', name: tr("Dupla CPU e GPU {0}", pl.name), make: (cx, cy) => [
      S(cx, cy, { w: 280, h: 80, radius: 14, fill: `linear-gradient(90deg, ${pl.c1}33 0%, ${pl.c2}33 100%)`, fill2: '', name: tr("Fundo do cartão") }),
      V(cx - 70, cy, { w: 110, h: 54, sensor: 'sys:cpuTemp', size: 26, weight: 800, align: 'center', label: 'CPU', labelSize: 11, labelColor: pl.c1 }),
      V(cx + 70, cy, { w: 110, h: 54, sensor: 'sys:gpuTemp', size: 26, weight: 800, align: 'center', label: 'GPU', labelSize: 11, labelColor: pl.c2 }),
    ] });
  });

  // textos
  const tx: { id: string; name: string; o: Partial<TextEl> }[] = [
    { id: 'h1', name: tr("Título grande"), o: { text: tr("Título"), size: 40, weight: 900 } },
    { id: 'h2', name: tr("Subtítulo"), o: { text: tr("Subtítulo"), size: 24, weight: 700, color: '#cbd5e1' } },
    { id: 'cap', name: tr("Legenda pequena"), o: { text: tr("LEGENDA"), size: 11, weight: 700, color: '#94a3b8' } },
    { id: 'neon', name: tr("Título neon"), o: { text: 'NEON', size: 44, weight: 900, color: '#f0abfc', glow: '#d946ef', glowBlur: 18 } },
    { id: 'grad', name: tr("Título em degradê"), o: { text: tr("Degradê"), size: 40, weight: 900, color: 'linear-gradient(90deg, #22d3ee 0%, #a855f7 50%, #f43f5e 100%)' } },
    { id: 'gold', name: tr("Título dourado"), o: { text: 'GOLD', size: 40, weight: 900, color: 'linear-gradient(180deg, #fde68a 0%, #f59e0b 60%, #92400e 100%)' } },
    { id: 'ice', name: tr("Título gelo"), o: { text: 'ICE', size: 40, weight: 900, color: 'linear-gradient(180deg, #ffffff 0%, #7dd3fc 100%)', glow: '#38bdf8', glowBlur: 10 } },
    { id: 'shadow', name: tr("Título com sombra"), o: { text: tr("Sombra"), size: 36, weight: 800, shadow: true } },
    { id: 'mono', name: tr("Texto técnico"), o: { text: 'SYSTEM ONLINE', size: 16, weight: 600, font: 'Consolas', color: '#22c55e' } },
    { id: 'impact', name: tr("Título impacto"), o: { text: 'GAME ON', size: 42, weight: 400, font: 'Impact', color: '#ffffff' } },
    { id: 'italic', name: tr("Título inclinado"), o: { text: 'TURBO', size: 40, weight: 900, italic: true, color: '#f97316' } },
    { id: 'serif', name: tr("Título elegante"), o: { text: tr("Elegante"), size: 34, weight: 700, font: 'Georgia', color: '#fef3c7' } },
  ];
  tx.forEach((x) => out.push({ id: `tx-${x.id}`, cat: 'text', name: x.name, make: (cx, cy) => [T(cx, cy, { w: 200, h: 50, align: 'center', ...x.o })] }));
  const ck: { id: string; name: string; o: Partial<ClockEl> }[] = [
    { id: 'hm', name: tr("Relógio"), o: { format: 'HH:mm', size: 48, weight: 800 } },
    { id: 'hms', name: tr("Relógio com segundos"), o: { format: 'HH:mm:ss', size: 40, weight: 800, font: 'Consolas' } },
    { id: 'date', name: tr("Data"), o: { format: 'date', size: 22, weight: 600, color: '#cbd5e1' } },
    { id: 'wd', name: tr("Dia da semana"), o: { format: 'weekday', size: 22, weight: 700, color: '#a5b4fc' } },
    { id: 'full', name: tr("Dia da semana e data"), o: { format: 'full', size: 16, weight: 600, color: '#94a3b8' } },
    { id: 'neon', name: tr("Relógio neon"), o: { format: 'HH:mm', size: 52, weight: 800, color: '#a5f3fc', glow: '#22d3ee', glowBlur: 14 } },
    { id: 'grad', name: tr("Relógio em degradê"), o: { format: 'HH:mm', size: 56, weight: 900, color: 'linear-gradient(90deg, #f97316 0%, #ec4899 100%)' } },
    { id: 'thin', name: tr("Relógio fino"), o: { format: 'HH:mm', size: 56, weight: 300 } },
  ];
  ck.forEach((x) => out.push({ id: `ck-${x.id}`, cat: 'text', name: x.name, make: (cx, cy) => [C(cx, cy, { w: 220, h: 60, align: 'center', ...x.o })] }));
  return out;
}

export function widgets(): Widget[] {
  // ícones animados: cada um com uma das paletas de duas cores (as cores mudam no painel da direita)
  const icons: Widget[] = ICONS.map((ic, i) => {
    const pal = PALETTES[i % PALETTES.length];
    const sensor = ic.id === 'thermo' ? 'sys:cpuTemp' : ic.id === 'rpm' ? 'sys:cpuLoad' : ic.id === 'battery' ? 'sys:ramPct' : '';
    const [min, max] = ic.id === 'thermo' ? [20, 100] : [0, 100];
    return { id: 'icon-' + ic.id, cat: 'icon' as WidgetCat, name: ic.name, make: (cx: number, cy: number) => [makeEl('icon', cx, cy, { icon: ic.id, name: ic.name, color: pal.c1, color2: pal.c2, sensor, min, max } as Partial<IconEl> as Partial<El>)] };
  });
  const LED: Record<string, string> = { gpucard: '#ec4899', pump: '#22d3ee', fan: '#a855f7', gpu: '#ec4899', cpu: '#f97316', ram: '#22c55e', board: '#38bdf8', ssd: '#facc15', power: '#ef4444', pc: '#8b5cf6' };
  const SIZE: Record<string, [number, number]> = { gpucard: [260, 120], pump: [150, 150], fan: [130, 130], gpu: [230, 130], ram: [200, 110], board: [170, 170], pc: [160, 180] };
  const models: Widget[] = MODELS_3D.map((m) => ({
    id: 'model3d-' + m.id, cat: 'model3d' as WidgetCat, name: m.name,
    make: (cx: number, cy: number) => { const [w, h] = SIZE[m.id] || [140, 140]; return [makeEl('model3d', cx, cy, { model: m.id, name: m.name, color2: LED[m.id] || '#22d3ee', sensor: m.rpmSensor, w, h } as Partial<Model3DEl> as Partial<El>)]; },
  }));
  const basic: Widget[] = (['sensor', 'ring', 'bar', 'graph', 'text', 'clock', 'rect', 'icon', 'model3d'] as ElType[]).map((type) => ({
    id: 'basic-' + type, cat: 'basic' as WidgetCat, name: '', make: (cx: number, cy: number) => [makeEl(type, cx, cy)],
  }));
  return [
    ...basic,
    ...generated(),
    ...widgetsMore(),
    ...icons,
    ...models,
    ...BACKGROUNDS.map((b) => ({ id: 'bg-' + b.id, cat: 'bg' as WidgetCat, name: b.name, make: () => [] as El[], bg: b.id })),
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
