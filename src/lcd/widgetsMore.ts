// Mais modelos da biblioteca da tela da bomba: os medidores, as barras, os gráficos e as formas novas, em várias cores e
// sensores, os textos animados (no estilo dos textos prontos dos editores de vídeo) e cartões montados por peça.
import { El, makeEl, RingEl, BarEl, GraphEl, SensorEl, TextEl, RectEl, ClockEl, IconEl } from './model';
import { t as tr } from '../lib/i18n';
import type { Widget } from './widgets';

const R = (cx: number, cy: number, o: Partial<RingEl>) => makeEl('ring', cx, cy, o as Partial<El>);
const B = (cx: number, cy: number, o: Partial<BarEl>) => makeEl('bar', cx, cy, o as Partial<El>);
const G = (cx: number, cy: number, o: Partial<GraphEl>) => makeEl('graph', cx, cy, o as Partial<El>);
const V = (cx: number, cy: number, o: Partial<SensorEl>) => makeEl('sensor', cx, cy, o as Partial<El>);
const T = (cx: number, cy: number, o: Partial<TextEl>) => makeEl('text', cx, cy, o as Partial<El>);
const S = (cx: number, cy: number, o: Partial<RectEl>) => makeEl('rect', cx, cy, o as Partial<El>);
const C = (cx: number, cy: number, o: Partial<ClockEl>) => makeEl('clock', cx, cy, o as Partial<El>);
const I = (cx: number, cy: number, o: Partial<IconEl>) => makeEl('icon', cx, cy, o as Partial<El>);
const lin = (a: string, b: string, ang = 90) => `linear-gradient(${ang}deg, ${a} 0%, ${b} 100%)`;
const HEAT = 'linear-gradient(90deg, #22c55e 0%, #eab308 55%, #ef4444 100%)';
const hot = { warnAt: 75, warnColor: '#f59e0b', critAt: 88, critColor: '#ef4444' };

interface Pal { name: string; c1: string; c2: string }
const PL: Record<string, Pal> = {
  purple: { name: tr("roxo e rosa"), c1: '#a855f7', c2: '#ec4899' },
  cyan: { name: tr("ciano"), c1: '#22d3ee', c2: '#3b82f6' },
  lime: { name: tr("verde-limão"), c1: '#22c55e', c2: '#a3e635' },
  fire: { name: tr("fogo"), c1: '#f97316', c2: '#ef4444' },
  gold: { name: tr("dourado"), c1: '#facc15', c2: '#f59e0b' },
  ice: { name: tr("gelo"), c1: '#e0f2fe', c2: '#38bdf8' },
  teal: { name: tr("turquesa"), c1: '#2dd4bf', c2: '#22d3ee' },
  violet: { name: tr("violeta"), c1: '#8b5cf6', c2: '#c084fc' },
  sunset: { name: tr("pôr do sol"), c1: '#fb923c', c2: '#c026d3' },
};
type SensorPick = { key: string; label: string; min?: number; max: number; decimals?: number };
const SN: Record<string, SensorPick> = {
  cpuTemp: { key: 'sys:cpuTemp', label: 'CPU', max: 100 },
  cpuLoad: { key: 'sys:cpuLoad', label: 'CPU', max: 100 },
  cpuMHz: { key: 'sys:cpuMHz', label: 'MHz', max: 6000 },
  cpuPower: { key: 'sys:cpuPower', label: 'CPU', max: 250 },
  gpuTemp: { key: 'sys:gpuTemp', label: 'GPU', max: 100 },
  gpuLoad: { key: 'sys:gpuLoad', label: 'GPU', max: 100 },
  gpuPower: { key: 'sys:gpuPower', label: 'GPU', max: 450 },
  gpuMHz: { key: 'sys:gpuMHz', label: 'MHz', max: 3500 },
  ramPct: { key: 'sys:ramPct', label: 'RAM', max: 100 },
  vramPct: { key: 'sys:vramPct', label: 'VRAM', max: 100 },
  liquid: { key: 'sys:liquid', label: tr("Líquido"), min: 20, max: 50, decimals: 1 },
  pumpRpm: { key: 'sys:pumpRpm', label: 'RPM', max: 4000 },
  fanRpm: { key: 'sys:fanRpm', label: 'RPM', max: 3000 },
  diskAct: { key: 'sys:diskActivity', label: tr("Disco"), max: 100 },
  diskUsed: { key: 'sys:diskUsed', label: tr("Disco"), max: 100 },
  sysPower: { key: 'sys:sysPower', label: tr("Total"), max: 800 },
};
const sens = (s: SensorPick) => ({ sensor: s.key, min: s.min ?? 0, max: s.max, ...(s.decimals !== undefined ? { decimals: s.decimals } : {}) });

function gauges(): Widget[] {
  const out: Widget[] = [];
  // [estilo, nome, tamanho, opções, variações: paleta e sensor]
  const list: [RingEl['variant'], string, [number, number], Partial<RingEl>, [string, string][]][] = [
    ['poly', tr("Hexágono"), [130, 130], { sides: 6, thickness: 10 }, [['purple', 'cpuTemp'], ['cyan', 'gpuLoad']]],
    ['poly', tr("Octógono"), [130, 130], { sides: 8, thickness: 10 }, [['lime', 'cpuLoad'], ['gold', 'gpuTemp']]],
    ['poly', tr("Triângulo"), [140, 128], { sides: 3, thickness: 9 }, [['fire', 'cpuTemp']]],
    ['poly', tr("Pentágono"), [130, 130], { sides: 5, thickness: 10 }, [['ice', 'liquid']]],
    ['rsquare', tr("Quadrado arredondado"), [130, 130], { thickness: 10 }, [['lime', 'cpuLoad'], ['violet', 'ramPct']]],
    ['stadium', tr("Pista de corrida"), [220, 96], { thickness: 9 }, [['cyan', 'ramPct'], ['purple', 'gpuLoad']]],
    ['arch', tr("Arco romano"), [130, 150], { thickness: 11 }, [['fire', 'cpuTemp'], ['ice', 'liquid']]],
    ['trap', tr("Arco de lados retos"), [210, 110], { thickness: 10 }, [['fire', 'gpuPower'], ['cyan', 'cpuLoad']]],
    ['jtach', tr("Tacômetro em J"), [260, 124], { thickness: 12 }, [['fire', 'cpuMHz'], ['purple', 'gpuMHz']]],
    ['chamfer', tr("Moldura tecnológica"), [150, 120], { thickness: 8 }, [['lime', 'cpuTemp'], ['cyan', 'vramPct']]],
    ['radial', tr("Raios"), [130, 130], { thickness: 10, ticks: 40 }, [['cyan', 'cpuLoad'], ['fire', 'gpuTemp']]],
    ['radar', tr("Radar"), [130, 130], { thickness: 8 }, [['lime', 'gpuLoad'], ['gold', 'diskAct']]],
    ['liquid', tr("Esfera de líquido"), [124, 124], { thickness: 8 }, [['cyan', 'liquid'], ['purple', 'ramPct'], ['fire', 'cpuTemp']]],
    ['spiral', tr("Espiral"), [130, 130], { thickness: 12 }, [['violet', 'ramPct'], ['cyan', 'cpuLoad']]],
    ['wave', tr("Anel ondulado"), [130, 130], { thickness: 10 }, [['teal', 'liquid'], ['purple', 'gpuLoad']]],
    ['tilt', tr("Anel em 3D"), [170, 124], { thickness: 12 }, [['purple', 'gpuLoad'], ['cyan', 'cpuLoad']]],
    ['dual', tr("Arcos espelhados"), [130, 130], { thickness: 10, sweep: 300 }, [['fire', 'cpuTemp'], ['cyan', 'gpuTemp']]],
    ['marker', tr("Escala com marcador"), [140, 140], { thickness: 10, ticks: 10 }, [['gold', 'cpuMHz'], ['ice', 'pumpRpm']]],
    ['orbit', tr("Órbita com cometa"), [130, 130], { thickness: 10 }, [['purple', 'gpuTemp'], ['cyan', 'fanRpm']]],
    ['hud', tr("Mira tecnológica"), [140, 140], { thickness: 10 }, [['cyan', 'cpuLoad'], ['lime', 'gpuLoad']]],
    ['steps', tr("Degraus crescentes"), [130, 130], { thickness: 12, ticks: 16 }, [['fire', 'cpuPower'], ['purple', 'gpuPower']]],
  ];
  list.forEach(([variant, name, [w, h], o, vars], li) => vars.forEach(([pk, sk], vi) => {
    const pl = PL[pk], sn = SN[sk];
    out.push({ id: `mg-${variant}-${li}-${vi}`, cat: 'gauge', name: `${name} ${pl.name}`, make: (cx, cy) => [R(cx, cy, { w, h, variant, ...sens(sn), label: sn.label, color: lin(pl.c1, pl.c2), color2: '', track: 'rgba(255,255,255,0.10)', ...o, ...(sk.endsWith('Temp') ? hot : {}) })] });
  }));
  // medidores montados com mais de uma peça
  out.push({ id: 'mg-fan-rays', cat: 'gauge', name: tr("Ventoinha com raios"), make: (cx, cy) => [
    R(cx, cy, { w: 140, h: 140, variant: 'radial', ticks: 44, sensor: 'sys:fanRpm', min: 0, max: 3000, thickness: 10, value: false, label: '', color: lin('#22d3ee', '#a855f7'), color2: '' }),
    I(cx, cy, { w: 72, h: 72, icon: 'fan', color: '#e0f2fe', color2: '#22d3ee', sensor: 'sys:fanRpm', min: 0, max: 3000 }),
  ] });
  out.push({ id: 'mg-hex-icon', cat: 'gauge', name: tr("Hexágono com ícone do processador"), make: (cx, cy) => [
    R(cx, cy, { w: 130, h: 130, variant: 'poly', sides: 6, sensor: 'sys:cpuLoad', max: 100, thickness: 9, value: false, label: '', color: lin('#22d3ee', '#3b82f6'), color2: '' }),
    I(cx, cy - 10, { w: 44, h: 44, icon: 'cpu', color: '#22d3ee', color2: '#a5f3fc' }),
    V(cx, cy + 26, { w: 90, h: 22, sensor: 'sys:cpuLoad', size: 17, weight: 800, align: 'center' }),
  ] });
  out.push({ id: 'mg-activity', cat: 'gauge', name: tr("Anéis de atividade"), make: (cx, cy) => [
    R(cx, cy, { w: 140, h: 140, variant: 'arc', sweep: 360, sensor: 'sys:cpuLoad', thickness: 12, value: false, label: '', color: lin('#f43f5e', '#fb923c'), color2: '', track: 'rgba(244,63,94,0.18)', name: 'CPU' }),
    R(cx, cy, { w: 110, h: 110, variant: 'arc', sweep: 360, sensor: 'sys:gpuLoad', thickness: 12, value: false, label: '', color: lin('#84cc16', '#22c55e'), color2: '', track: 'rgba(132,204,22,0.18)', name: 'GPU' }),
    R(cx, cy, { w: 80, h: 80, variant: 'arc', sweep: 360, sensor: 'sys:ramPct', thickness: 12, value: false, label: '', color: lin('#22d3ee', '#3b82f6'), color2: '', track: 'rgba(34,211,238,0.18)', name: 'RAM' }),
  ] });
  out.push({ id: 'mg-pump-wave', cat: 'gauge', name: tr("Bomba com anel ondulado"), make: (cx, cy) => [
    R(cx, cy, { w: 140, h: 140, variant: 'wave', sensor: 'sys:liquid', min: 20, max: 50, thickness: 10, value: false, label: '', color: lin('#22d3ee', '#2dd4bf'), color2: '' }),
    I(cx, cy - 8, { w: 56, h: 56, icon: 'pump', color: '#e0f2fe', color2: '#22d3ee', sensor: 'sys:pumpRpm', min: 0, max: 4000 }),
    V(cx, cy + 32, { w: 90, h: 20, sensor: 'sys:liquid', size: 15, weight: 800, align: 'center', decimals: 1 }),
  ] });
  return out;
}

function bars(): Widget[] {
  const out: Widget[] = [];
  const list: [BarEl['variant'], string, [number, number], Partial<BarEl>, [string, string][]][] = [
    ['stripes', tr("Listras em movimento"), [220, 18], { radius: 9 }, [['lime', 'cpuLoad'], ['purple', 'gpuLoad']]],
    ['liquid', tr("Líquido com ondas"), [220, 26], { radius: 13 }, [['cyan', 'ramPct'], ['fire', 'cpuTemp']]],
    ['shimmer', tr("Reflexo que passa"), [220, 14], { radius: 7 }, [['gold', 'gpuLoad'], ['cyan', 'cpuLoad']]],
    ['chevrons', tr("Setas"), [220, 18], {}, [['fire', 'cpuLoad'], ['teal', 'fanRpm']]],
    ['slant', tr("Blocos inclinados"), [220, 18], { segments: 12 }, [['purple', 'gpuTemp'], ['lime', 'ramPct']]],
    ['dots', tr("Pontos"), [220, 16], { segments: 12 }, [['cyan', 'cpuLoad'], ['sunset', 'vramPct']]],
    ['glowtip', tr("Ponta brilhante"), [220, 12], {}, [['cyan', 'gpuLoad'], ['purple', 'cpuLoad']]],
    ['steps', tr("Degraus de sinal"), [120, 60], { segments: 8, radius: 3 }, [['lime', 'cpuLoad'], ['violet', 'gpuLoad']]],
    ['eq', tr("Equalizador"), [200, 50], { radius: 2 }, [['fire', 'cpuLoad'], ['cyan', 'gpuLoad']]],
    ['outline', tr("Cápsula com borda"), [220, 22], { radius: 11 }, [['violet', 'ramPct'], ['gold', 'diskUsed']]],
    ['ticks', tr("Régua de traços"), [220, 24], {}, [['cyan', 'cpuLoad'], ['fire', 'gpuPower']]],
    ['cubes', tr("Blocos em 3D"), [220, 34], { segments: 10 }, [['violet', 'ramPct'], ['lime', 'cpuLoad']]],
  ];
  list.forEach(([variant, name, [w, h], o, vars], li) => vars.forEach(([pk, sk], vi) => {
    const pl = PL[pk], sn = SN[sk];
    out.push({ id: `mb-${variant}-${li}-${vi}`, cat: 'bar', name: `${name} ${pl.name}`, make: (cx, cy) => [B(cx, cy, { w, h, variant, ...sens(sn), color: lin(pl.c1, pl.c2), color2: '', track: 'rgba(255,255,255,0.10)', radius: 4, ...o })] });
  }));
  out.push({ id: 'mb-marker-heat', cat: 'bar', name: tr("Régua de calor com marcador"), make: (cx, cy) => [B(cx, cy, { w: 230, h: 28, variant: 'marker', sensor: 'sys:cpuTemp', min: 20, max: 100, color: HEAT, color2: '' })] });
  out.push({ id: 'mb-marker-ice', cat: 'bar', name: tr("Régua do líquido com marcador"), make: (cx, cy) => [B(cx, cy, { w: 230, h: 28, variant: 'marker', sensor: 'sys:liquid', min: 20, max: 50, color: lin('#e0f2fe', '#38bdf8'), color2: '' })] });
  out.push({ id: 'mb-tube', cat: 'bar', name: tr("Tubo de líquido vertical"), make: (cx, cy) => [B(cx, cy, { w: 42, h: 140, variant: 'liquid', vertical: true, radius: 14, sensor: 'sys:liquid', min: 20, max: 50, color: lin('#38bdf8', '#22d3ee'), color2: '' })] });
  out.push({ id: 'mb-tube-fire', cat: 'bar', name: tr("Tubo de lava vertical"), make: (cx, cy) => [B(cx, cy, { w: 42, h: 140, variant: 'liquid', vertical: true, radius: 14, sensor: 'sys:cpuTemp', min: 20, max: 100, color: lin('#f97316', '#facc15'), color2: '' })] });
  out.push({ id: 'mb-stripes-v', cat: 'bar', name: tr("Listras na vertical"), make: (cx, cy) => [B(cx, cy, { w: 26, h: 130, variant: 'stripes', vertical: true, radius: 8, sensor: 'sys:gpuLoad', color: lin('#a855f7', '#ec4899'), color2: '' })] });
  out.push({ id: 'mb-flow', cat: 'bar', name: tr("Fluxo da bomba com legenda"), make: (cx, cy) => [
    I(cx - 100, cy, { w: 26, h: 26, icon: 'pump', color: '#e0f2fe', color2: '#22d3ee', sensor: 'sys:pumpRpm', min: 0, max: 4000 }),
    B(cx + 6, cy + 9, { w: 180, h: 12, variant: 'chevrons', sensor: 'sys:pumpRpm', max: 4000, color: lin('#22d3ee', '#2dd4bf'), color2: '', track: 'rgba(255,255,255,0.08)' }),
    V(cx + 6, cy - 9, { w: 180, h: 18, sensor: 'sys:pumpRpm', size: 13, weight: 700, align: 'left', label: tr("Bomba"), labelPos: 'left', labelSize: 11, labelColor: '#94a3b8', labelGap: 8 }),
  ] });
  out.push({ id: 'mb-rows', cat: 'bar', name: tr("Três barras inclinadas com rótulos"), make: (cx, cy) => {
    const r = (dy: number, label: string, sensor: string, c: Pal) => [
      T(cx - 84, cy + dy - 9, { w: 60, h: 14, text: label, size: 10, weight: 700, color: '#94a3b8', align: 'left' }),
      V(cx + 84, cy + dy - 9, { w: 60, h: 14, sensor, size: 11, weight: 800, align: 'right' }),
      B(cx, cy + dy + 6, { w: 228, h: 10, variant: 'slant', segments: 16, sensor, color: lin(c.c1, c.c2), color2: '', track: 'rgba(255,255,255,0.08)' }),
    ];
    return [...r(-34, 'CPU', 'sys:cpuLoad', PL.cyan), ...r(0, 'GPU', 'sys:gpuLoad', PL.purple), ...r(34, 'RAM', 'sys:ramPct', PL.lime)];
  } });
  return out;
}

function graphs(): Widget[] {
  const out: Widget[] = [];
  const list: [GraphEl['variant'], string, [number, number], Partial<GraphEl>, [string, string][]][] = [
    ['smooth', tr("Curva suave"), [240, 80], { grid: false }, [['cyan', 'cpuLoad'], ['purple', 'gpuTemp']]],
    ['neon', tr("Linha neon"), [240, 80], { grid: false }, [['purple', 'gpuLoad'], ['cyan', 'cpuTemp']]],
    ['mirror', tr("Onda espelhada"), [240, 70], {}, [['lime', 'cpuLoad'], ['gold', 'diskAct']]],
    ['scan', tr("Osciloscópio"), [240, 90], { auto: true, seconds: 30 }, [['lime', 'cpuTemp'], ['cyan', 'liquid']]],
    ['radial', tr("Gráfico circular"), [130, 130], {}, [['cyan', 'cpuLoad'], ['purple', 'gpuLoad']]],
    ['blocks', tr("Matriz de LEDs"), [240, 80], { seconds: 120 }, [['lime', 'cpuLoad'], ['cyan', 'gpuLoad']]],
    ['peaks', tr("Colunas com picos"), [240, 80], {}, [['purple', 'gpuLoad'], ['fire', 'cpuLoad']]],
    ['stems', tr("Pirulitos"), [240, 80], { grid: false }, [['cyan', 'ramPct'], ['gold', 'cpuPower']]],
    ['layers', tr("Camadas em 3D"), [240, 90], { grid: false }, [['cyan', 'cpuLoad'], ['purple', 'gpuLoad']]],
    ['pulse', tr("Linha com pulso"), [240, 70], { auto: true, grid: false }, [['fire', 'cpuTemp'], ['teal', 'fanRpm']]],
    ['candles', tr("Velas"), [240, 80], { auto: true, seconds: 300 }, [['lime', 'cpuTemp'], ['purple', 'gpuTemp']]],
  ];
  list.forEach(([variant, name, [w, h], o, vars], li) => vars.forEach(([pk, sk], vi) => {
    const pl = PL[pk], sn = SN[sk];
    const color = variant === 'blocks' ? lin(pl.c1, pl.c2, 180) : pl.c1;
    out.push({ id: `mr-${variant}-${li}-${vi}`, cat: 'graph', name: `${name} ${pl.name}`, make: (cx, cy) => [G(cx, cy, { w, h, variant, sensor: sn.key, min: sn.min ?? 0, max: sn.max, color, line: 2, seconds: 60, ...o })] });
  }));
  out.push({ id: 'mr-heat-cpu', cat: 'graph', name: tr("Mapa de calor do processador"), make: (cx, cy) => [G(cx, cy, { w: 240, h: 30, variant: 'heat', sensor: 'sys:cpuTemp', min: 20, max: 100, seconds: 120, color: HEAT, line: 1.5 })] });
  out.push({ id: 'mr-heat-gpu', cat: 'graph', name: tr("Mapa de calor da placa de vídeo"), make: (cx, cy) => [G(cx, cy, { w: 240, h: 30, variant: 'heat', sensor: 'sys:gpuTemp', min: 20, max: 100, seconds: 120, color: 'linear-gradient(90deg, #1e3a8a 0%, #06b6d4 28%, #22c55e 52%, #eab308 76%, #ef4444 100%)', line: 1.5 })] });
  out.push({ id: 'mr-cores', cat: 'graph', name: tr("Núcleos do processador ciano"), make: (cx, cy) => [G(cx, cy, { w: 240, h: 90, variant: 'cores', sensor: 'sys:cpuLoad', min: 0, max: 100, color: '#22d3ee' })] });
  out.push({ id: 'mr-cores-fire', cat: 'graph', name: tr("Núcleos do processador em degradê"), make: (cx, cy) => [G(cx, cy, { w: 240, h: 90, variant: 'cores', sensor: 'sys:cpuLoad', min: 0, max: 100, color: 'linear-gradient(90deg, #22c55e 0%, #eab308 60%, #ef4444 100%)' })] });
  out.push({ id: 'mr-scope-card', cat: 'graph', name: tr("Osciloscópio com cantoneiras"), make: (cx, cy) => [
    S(cx, cy, { w: 260, h: 110, shape: 'hud', fill: '#22c55e', fill2: '', strokeW: 2, stroke: '', radius: 0 }),
    T(cx - 70, cy - 40, { w: 110, h: 14, text: tr("Temperatura"), size: 10, weight: 700, color: '#86efac', align: 'left', font: 'Consolas', case: 'upper', spacing: 1 }),
    V(cx + 80, cy - 40, { w: 80, h: 16, sensor: 'sys:cpuTemp', size: 13, weight: 800, align: 'right', font: 'Consolas', color: '#dcfce7' }),
    G(cx, cy + 10, { w: 240, h: 70, variant: 'scan', sensor: 'sys:cpuTemp', auto: true, seconds: 30, color: '#22c55e', line: 2 }),
  ] });
  out.push({ id: 'mr-radial-label', cat: 'graph', name: tr("Gráfico circular com título"), make: (cx, cy) => [
    G(cx, cy, { w: 140, h: 140, variant: 'radial', sensor: 'sys:gpuTemp', min: 20, max: 100, color: '#f472b6', line: 2 }),
    T(cx, cy + 82, { w: 140, h: 16, text: tr("Placa de vídeo"), size: 11, weight: 700, align: 'center', color: '#f9a8d4', case: 'upper', spacing: 1.5 }),
  ] });
  return out;
}

function shapes(): Widget[] {
  const out: Widget[] = [];
  const add = (id: string, name: string, o: Partial<RectEl>) => out.push({ id: 'ms-' + id, cat: 'shape', name, make: (cx, cy) => [S(cx, cy, { fill2: '', angle: 135, ...o })] });
  add('hex', tr("Hexágono em degradê"), { w: 100, h: 100, shape: 'poly', sides: 6, radius: 8, fill: lin('#7c3aed', '#ec4899', 135) });
  add('hex-frame', tr("Hexágono neon"), { w: 100, h: 100, shape: 'poly', sides: 6, radius: 4, fill: 'rgba(0,0,0,0)', stroke: '#22d3ee', strokeW: 2, glow: '#22d3ee', glowBlur: 12 });
  add('tri', tr("Triângulo"), { w: 100, h: 88, shape: 'poly', sides: 3, radius: 8, fill: lin('#f97316', '#facc15', 135) });
  add('oct', tr("Octógono de vidro"), { w: 110, h: 110, shape: 'poly', sides: 8, radius: 4, fill: 'rgba(255,255,255,0.08)', stroke: 'rgba(255,255,255,0.2)', strokeW: 1 });
  add('star', tr("Estrela dourada"), { w: 100, h: 96, shape: 'star', sides: 5, radius: 3, fill: lin('#fde68a', '#f59e0b', 180) });
  add('star8', tr("Estrela de oito pontas"), { w: 100, h: 100, shape: 'star', sides: 8, radius: 2, fill: lin('#22d3ee', '#a855f7', 135) });
  add('chamfer', tr("Painel chanfrado"), { w: 170, h: 100, shape: 'chamfer', radius: 16, fill: 'rgba(34,211,238,0.08)', stroke: '#22d3ee', strokeW: 1.5 });
  add('chamfer-solid', tr("Placa chanfrada em degradê"), { w: 170, h: 100, shape: 'chamfer', radius: 14, fill: lin('#1e1b4b', '#4c1d95', 135) });
  add('hud', tr("Cantoneiras de mira"), { w: 220, h: 150, shape: 'hud', radius: 0, fill: '#22d3ee', strokeW: 3, glow: '#22d3ee', glowBlur: 10 });
  add('hud-frame', tr("Cantoneiras com moldura tracejada"), { w: 220, h: 150, shape: 'hud', radius: 6, fill: '#f472b6', strokeW: 3, stroke: 'rgba(244,114,182,0.45)', dashed: true });
  add('para', tr("Paralelogramo em degradê"), { w: 170, h: 44, shape: 'para', radius: 4, fill: lin('#f97316', '#ec4899') });
  add('para-glass', tr("Etiqueta inclinada de vidro"), { w: 170, h: 40, shape: 'para', radius: 3, fill: 'rgba(255,255,255,0.10)', stroke: 'rgba(255,255,255,0.2)', strokeW: 1 });
  add('trap', tr("Cabeçalho em trapézio"), { w: 200, h: 40, shape: 'trap', radius: 6, fill: lin('#6366f1', '#a855f7') });
  add('arrow', tr("Seta de etiqueta"), { w: 170, h: 40, shape: 'arrow', radius: 3, fill: lin('#22c55e', '#a3e635') });
  add('arrow-cyan', tr("Seta de etiqueta ciano"), { w: 170, h: 40, shape: 'arrow', radius: 3, fill: lin('#0891b2', '#22d3ee') });
  add('cross', tr("Cruz"), { w: 80, h: 80, shape: 'cross', radius: 4, fill: lin('#ef4444', '#f97316', 135) });
  add('heart', tr("Coração"), { w: 90, h: 80, shape: 'heart', radius: 0, fill: lin('#f43f5e', '#ec4899', 135), glow: '#f43f5e', glowBlur: 10 });
  add('bubble', tr("Balão de fala"), { w: 170, h: 80, shape: 'bubble', radius: 14, fill: 'rgba(255,255,255,0.10)', stroke: 'rgba(255,255,255,0.2)', strokeW: 1 });
  add('ribbon', tr("Faixa com pontas"), { w: 220, h: 40, shape: 'ribbon', radius: 0, fill: lin('#facc15', '#f59e0b') });
  add('ribbon-red', tr("Faixa vermelha com pontas"), { w: 220, h: 40, shape: 'ribbon', radius: 0, fill: lin('#be123c', '#f43f5e') });
  add('tab', tr("Aba de pasta"), { w: 180, h: 110, shape: 'tab', radius: 12, fill: 'rgba(255,255,255,0.08)', stroke: 'rgba(255,255,255,0.16)', strokeW: 1 });
  add('shield', tr("Escudo"), { w: 90, h: 106, shape: 'shield', radius: 12, fill: lin('#2563eb', '#22d3ee', 160), stroke: 'rgba(255,255,255,0.35)', strokeW: 1.5 });
  add('wave', tr("Onda no rodapé"), { w: 320, h: 70, shape: 'wave', radius: 0, fill: lin('#0891b2', '#1e3a8a', 180) });
  add('wave-purple', tr("Onda roxa"), { w: 320, h: 70, shape: 'wave', radius: 0, fill: lin('rgba(168,85,247,0.7)', 'rgba(236,72,153,0.2)', 180) });
  add('blob', tr("Bolha que se mexe"), { w: 120, h: 110, shape: 'blob', radius: 0, fill: lin('#a855f7', '#22d3ee', 135) });
  add('blob-soft', tr("Bolha suave ao fundo"), { w: 160, h: 140, shape: 'blob', radius: 0, fill: 'radial-gradient(circle, rgba(34,211,238,0.45) 0%, rgba(34,211,238,0) 100%)' });
  add('dots', tr("Grade de pontos pulsando"), { w: 160, h: 100, shape: 'dots', radius: 0, fill: lin('#22d3ee', '#a855f7') });
  add('hatch', tr("Listras de alerta"), { w: 200, h: 30, shape: 'hatch', radius: 6, fill: '#facc15', stroke: '#facc15', strokeW: 1 });
  add('hatch-soft', tr("Listras suaves"), { w: 200, h: 100, shape: 'hatch', radius: 12, fill: 'rgba(255,255,255,0.06)' });
  add('sparkle', tr("Brilho piscando"), { w: 50, h: 50, shape: 'sparkle', radius: 0, fill: '#ffffff', glow: '#ffffff', glowBlur: 12 });
  add('sparkle-gold', tr("Brilho dourado"), { w: 60, h: 60, shape: 'sparkle', radius: 0, fill: lin('#fde68a', '#f59e0b', 180), glow: '#f59e0b', glowBlur: 10 });
  return out;
}

/** Textos animados: valores dos sensores, relógios e títulos com os efeitos novos. */
function fxText(): Widget[] {
  const out: Widget[] = [];
  const v = (id: string, name: string, o: Partial<SensorEl>, w = 200, h = 70) => out.push({ id: 'fx-' + id, cat: 'fxtext', name, make: (cx, cy) => [V(cx, cy, { w, h, size: 52, weight: 800, align: 'center', ...o })] });
  const c = (id: string, name: string, o: Partial<ClockEl>, w = 240, h = 70) => out.push({ id: 'fx-' + id, cat: 'fxtext', name, make: (cx, cy) => [C(cx, cy, { w, h, size: 50, weight: 800, align: 'center', ...o })] });
  const t = (id: string, name: string, o: Partial<TextEl>, w = 240, h = 60) => out.push({ id: 'fx-' + id, cat: 'fxtext', name, make: (cx, cy) => [T(cx, cy, { w, h, size: 40, weight: 900, align: 'center', ...o })] });
  // números
  v('roll', tr("Temperatura com números rolando"), { sensor: 'sys:cpuTemp', fx: 'roll', color: lin('#22d3ee', '#a855f7') });
  v('roll-gpu', tr("Carga da placa com números rolando"), { sensor: 'sys:gpuLoad', fx: 'roll', font: 'Bahnschrift', color: '#ffffff', glow: '#a855f7', glowBlur: 10 });
  c('flip', tr("Relógio em placas que viram"), { format: 'HH:mm', fx: 'flip', font: 'Bahnschrift', size: 46, fxColor: 'rgba(255,255,255,0.12)' }, 260, 70);
  c('flip-s', tr("Relógio com segundos em placas"), { format: 'HH:mm:ss', fx: 'flip', font: 'Bahnschrift', size: 32, fxColor: 'rgba(56,189,248,0.22)', color: '#e0f2fe' }, 280, 56);
  v('flip-ram', tr("Memória em placas que viram"), { sensor: 'sys:ramUsed', decimals: 1, fx: 'flip', size: 40, font: 'Bahnschrift', fxColor: 'rgba(168,85,247,0.25)' }, 260, 60);
  v('liquid', tr("Carga que enche de líquido"), { sensor: 'sys:cpuLoad', fx: 'liquid', size: 66, weight: 900, color: lin('#22d3ee', '#3b82f6', 180) }, 220, 84);
  v('lava', tr("Temperatura que enche de lava"), { sensor: 'sys:gpuTemp', fx: 'liquid', size: 66, weight: 900, color: lin('#facc15', '#ef4444', 180) }, 220, 84);
  v('water', tr("Líquido que enche o número"), { sensor: 'sys:liquid', decimals: 1, fx: 'liquid', size: 56, weight: 900, color: lin('#e0f2fe', '#38bdf8', 180) }, 240, 76);
  v('scramble', tr("Valor que se decodifica"), { sensor: 'sys:ramPct', fx: 'scramble', font: 'Consolas', size: 44, color: '#4ade80', fxColor: '#166534' });
  v('type', tr("Frequência em máquina de escrever"), { sensor: 'sys:cpuMHz', fx: 'typewriter', font: 'Consolas', size: 34, color: '#a5f3fc', fxColor: '#22d3ee' }, 220, 50);
  // luz e cor
  v('neon', tr("Temperatura em neon piscando"), { sensor: 'sys:gpuTemp', fx: 'neon', color: '#fdf4ff', fxColor: '#d946ef', size: 54 });
  v('neon-cyan', tr("Carga em neon ciano"), { sensor: 'sys:cpuLoad', fx: 'neon', color: '#ecfeff', fxColor: '#06b6d4', size: 54, font: 'Bahnschrift' });
  v('breathe', tr("Líquido com brilho respirando"), { sensor: 'sys:liquid', decimals: 1, fx: 'breathe', color: '#e0f2fe', fxColor: '#38bdf8', size: 50 });
  v('shine', tr("Consumo com reflexo dourado"), { sensor: 'sys:cpuPower', fx: 'shine', color: lin('#fde68a', '#b45309', 180), size: 54, weight: 900 });
  v('shine-chrome', tr("Número cromado com reflexo"), { sensor: 'sys:gpuPower', fx: 'shine', color: lin('#ffffff', '#64748b', 180), size: 54, weight: 900, font: 'Arial Black' }, 220, 70);
  v('spot', tr("Carga com holofote"), { sensor: 'sys:gpuLoad', fx: 'spotlight', color: '#ffffff', size: 58, weight: 900 });
  v('flow', tr("Carga em degradê que corre"), { sensor: 'sys:cpuLoad', fx: 'flow', color: lin('#a855f7', '#22d3ee'), size: 58, weight: 900 });
  v('rainbow', tr("Rotação em arco-íris"), { sensor: 'sys:fanRpm', fx: 'rainbow', size: 42, weight: 900 }, 260, 60);
  v('glitch', tr("Temperatura com falha digital"), { sensor: 'sys:cpuTemp', fx: 'glitch', font: 'Bahnschrift', size: 58, weight: 800, color: '#ffffff' });
  // estilo
  v('extrude', tr("Número em 3D"), { sensor: 'sys:gpuTemp', fx: 'extrude', font: 'Arial Black', size: 50, weight: 900, color: '#fb923c', fxColor: '#7c2d12' });
  v('offset', tr("Número com sombra dupla retrô"), { sensor: 'sys:ramPct', fx: 'offset', font: 'Arial Black', size: 50, weight: 900, color: '#ffffff', fxColor: '#22d3ee' });
  v('dash', tr("Número com contorno tracejado"), { sensor: 'sys:cpuLoad', fx: 'dash', size: 60, weight: 900, color: '#22d3ee' });
  v('pulse', tr("Carga batendo como coração"), { sensor: 'sys:cpuLoad', fx: 'pulse', size: 58, weight: 900, color: lin('#f43f5e', '#fb7185') });
  v('shake', tr("Ponto quente tremendo"), { sensor: 'sys:gpuHotspot', fx: 'shake', size: 50, weight: 900, color: '#fecaca', ...hot });
  // títulos e relógios
  t('wave', tr("Título em onda"), { text: tr("PROCESSADOR"), fx: 'wave', size: 30, color: lin('#22d3ee', '#3b82f6'), spacing: 2 }, 260, 50);
  t('bounce', tr("Título com letras saltando"), { text: 'GAME ON', fx: 'bounce', font: 'Impact', weight: 400, size: 44, color: lin('#f97316', '#facc15') });
  t('pop', tr("Título com letras surgindo"), { text: tr("SISTEMA"), fx: 'pop', size: 38, color: '#ffffff', spacing: 3 });
  t('elastic', tr("Título elástico"), { text: 'TURBO', fx: 'elastic', italic: true, size: 44, color: lin('#a855f7', '#ec4899') });
  t('swing', tr("Título em balanço"), { text: tr("Placa de vídeo"), fx: 'swing', size: 30, weight: 800, color: '#f0abfc' }, 260, 50);
  t('focus', tr("Título entrando em foco"), { text: 'CLEAN', fx: 'focus', size: 44, color: '#e2e8f0', spacing: 4 });
  t('neon-title', tr("Letreiro neon"), { text: 'NEON', fx: 'neon', size: 46, color: '#fdf4ff', fxColor: '#d946ef' });
  t('extrude-title', tr("Título em 3D"), { text: 'POWER', fx: 'extrude', font: 'Arial Black', size: 42, color: '#facc15', fxColor: '#78350f' });
  t('offset-title', tr("Título retrô com sombra dupla"), { text: 'RETRO', fx: 'offset', font: 'Arial Black', size: 44, color: '#ffffff', fxColor: '#22d3ee' });
  t('dash-title', tr("Título com contorno tracejado"), { text: 'ONLINE', fx: 'dash', size: 44, color: '#a3e635' });
  t('type-title', tr("Terminal digitando"), { text: '> system online_', fx: 'typewriter', font: 'Consolas', weight: 600, size: 22, color: '#4ade80', fxColor: '#4ade80' }, 260, 40);
  c('swing-day', tr("Dia da semana em balanço"), { format: 'weekday', fx: 'swing', size: 26, weight: 700, color: '#c4b5fd' }, 240, 44);
  c('wave-date', tr("Data em onda"), { format: 'full', fx: 'wave', size: 18, weight: 600, color: '#94a3b8' }, 280, 36);
  c('neon-clock', tr("Relógio em neon piscando"), { format: 'HH:mm', fx: 'neon', size: 56, color: '#ecfeff', fxColor: '#22d3ee', font: 'Bahnschrift' }, 220, 70);
  c('shine-clock', tr("Relógio com reflexo"), { format: 'HH:mm', fx: 'shine', size: 60, weight: 900, color: lin('#ffffff', '#94a3b8', 180) }, 220, 76);
  // combinações com legenda
  out.push({ id: 'fx-card-roll', cat: 'fxtext', name: tr("Temperatura rolando com legenda"), make: (cx, cy) => [
    V(cx, cy, { w: 180, h: 80, sensor: 'sys:cpuTemp', size: 50, weight: 800, align: 'center', fx: 'roll', color: lin('#22d3ee', '#3b82f6'), label: tr("Processador"), labelSize: 12, labelColor: '#7dd3fc', labelWeight: 700, ...hot }),
  ] });
  out.push({ id: 'fx-airport', cat: 'fxtext', name: tr("Relógio de aeroporto com data"), make: (cx, cy) => [
    C(cx, cy - 12, { w: 260, h: 66, format: 'HH:mm', fx: 'flip', font: 'Bahnschrift', size: 48, weight: 800, align: 'center', fxColor: 'rgba(250,204,21,0.18)', color: '#fef9c3' }),
    C(cx, cy + 34, { w: 290, h: 22, format: 'full', size: 13, weight: 600, align: 'center', color: '#fcd34d', case: 'upper', spacing: 1.5 }),
  ] });
  out.push({ id: 'fx-terminal', cat: 'fxtext', name: tr("Terminal com valores"), make: (cx, cy) => [
    S(cx, cy, { w: 230, h: 96, radius: 8, fill: 'rgba(0,0,0,0.6)', stroke: 'rgba(74,222,128,0.4)', strokeW: 1 }),
    T(cx, cy - 32, { w: 210, h: 18, text: '> cleancode --status', fx: 'typewriter', font: 'Consolas', size: 13, weight: 600, align: 'left', color: '#4ade80', fxColor: '#4ade80' }),
    V(cx, cy - 6, { w: 210, h: 18, sensor: 'sys:cpuTemp', font: 'Consolas', size: 13, weight: 600, align: 'left', color: '#bbf7d0', fx: 'scramble', label: 'cpu.temp  ', labelPos: 'left', labelFont: 'Consolas', labelSize: 13, labelColor: '#22c55e', labelGap: 0 }),
    V(cx, cy + 14, { w: 210, h: 18, sensor: 'sys:gpuTemp', font: 'Consolas', size: 13, weight: 600, align: 'left', color: '#bbf7d0', fx: 'scramble', label: 'gpu.temp  ', labelPos: 'left', labelFont: 'Consolas', labelSize: 13, labelColor: '#22c55e', labelGap: 0 }),
    V(cx, cy + 34, { w: 210, h: 18, sensor: 'sys:ramPct', font: 'Consolas', size: 13, weight: 600, align: 'left', color: '#bbf7d0', fx: 'scramble', label: 'mem.used  ', labelPos: 'left', labelFont: 'Consolas', labelSize: 13, labelColor: '#22c55e', labelGap: 0 }),
  ] });
  out.push({ id: 'fx-neon-gpu', cat: 'fxtext', name: tr("Placa de vídeo em neon com legenda"), make: (cx, cy) => [
    T(cx, cy - 30, { w: 200, h: 20, text: 'GPU', size: 16, weight: 800, align: 'center', color: '#f5d0fe', spacing: 6, fx: 'breathe', fxColor: '#d946ef' }),
    V(cx, cy + 10, { w: 200, h: 62, sensor: 'sys:gpuTemp', size: 52, weight: 800, align: 'center', color: '#fdf4ff', fx: 'neon', fxColor: '#d946ef' }),
  ] });
  return out;
}

/** Cartões montados por peça, com os elementos novos. */
function cards(): Widget[] {
  const card = (cx: number, cy: number, w: number, h: number, o: Partial<RectEl> = {}) => S(cx, cy, { w, h, radius: 14, fill: 'rgba(255,255,255,0.07)', fill2: 'rgba(255,255,255,0.02)', angle: 135, stroke: 'rgba(255,255,255,0.13)', strokeW: 1, name: tr("Fundo do cartão"), ...o });
  const label = (cx: number, cy: number, text: string, color: string, w = 120) => T(cx, cy, { w, h: 14, text, size: 10, weight: 700, color, align: 'left', case: 'upper', spacing: 1.2 });
  return [
    { id: 'mc-cpu-hex', cat: 'card', name: tr("Cartão do processador com hexágono"), make: (cx, cy) => [
      S(cx, cy, { w: 250, h: 120, shape: 'chamfer', radius: 14, fill: 'rgba(34,211,238,0.06)', stroke: 'rgba(34,211,238,0.5)', strokeW: 1, name: tr("Fundo do cartão") }),
      R(cx - 66, cy, { w: 96, h: 96, variant: 'poly', sides: 6, sensor: 'sys:cpuTemp', max: 100, thickness: 8, label: '', color: lin('#22d3ee', '#3b82f6'), color2: '', track: 'rgba(34,211,238,0.14)', ...hot }),
      label(cx + 50, cy - 38, tr("Processador"), '#7dd3fc'),
      V(cx + 50, cy - 10, { w: 110, h: 28, sensor: 'sys:cpuLoad', size: 24, weight: 800, align: 'left', fx: 'roll' }),
      V(cx + 50, cy + 18, { w: 110, h: 18, sensor: 'sys:cpuMHz', size: 13, weight: 600, align: 'left', color: '#7dd3fc' }),
      B(cx + 50, cy + 40, { w: 110, h: 8, variant: 'slant', segments: 10, sensor: 'sys:cpuLoad', color: lin('#22d3ee', '#3b82f6'), color2: '', track: 'rgba(34,211,238,0.14)' }),
    ] },
    { id: 'mc-gpu-tilt', cat: 'card', name: tr("Cartão da placa de vídeo com anel em 3D"), make: (cx, cy) => [
      card(cx, cy, 250, 130),
      R(cx - 54, cy + 6, { w: 130, h: 104, variant: 'tilt', sensor: 'sys:gpuLoad', max: 100, thickness: 10, label: tr("Uso"), color: lin('#a855f7', '#ec4899'), color2: '', track: 'rgba(168,85,247,0.16)' }),
      label(cx + 60, cy - 42, tr("Placa de vídeo"), '#d8b4fe', 110),
      V(cx + 60, cy - 12, { w: 110, h: 34, sensor: 'sys:gpuTemp', size: 28, weight: 800, align: 'left', ...hot }),
      V(cx + 60, cy + 20, { w: 110, h: 18, sensor: 'sys:gpuPower', size: 13, weight: 700, align: 'left', color: '#f0abfc' }),
      V(cx + 60, cy + 40, { w: 110, h: 18, sensor: 'sys:gpuFanRpm', size: 13, weight: 700, align: 'left', color: '#c4b5fd' }),
    ] },
    { id: 'mc-ram-cubes', cat: 'card', name: tr("Cartão da memória em blocos"), make: (cx, cy) => [
      card(cx, cy, 250, 96),
      label(cx - 50, cy - 32, tr("Memória"), '#c4b5fd'),
      V(cx + 64, cy - 32, { w: 110, h: 16, sensor: 'sys:ramUsed', decimals: 1, size: 13, weight: 800, align: 'right' }),
      B(cx, cy + 2, { w: 226, h: 30, variant: 'cubes', segments: 12, sensor: 'sys:ramPct', color: lin('#8b5cf6', '#c084fc'), color2: '', track: 'rgba(139,92,246,0.3)' }),
      V(cx - 50, cy + 32, { w: 120, h: 16, sensor: 'sys:ramPct', size: 12, weight: 700, align: 'left', color: '#c4b5fd' }),
      V(cx + 64, cy + 32, { w: 110, h: 16, sensor: 'sys:ramMTs', size: 12, weight: 600, align: 'right', color: '#a1a1aa' }),
    ] },
    { id: 'mc-cool', cat: 'card', name: tr("Cartão do water cooler"), make: (cx, cy) => [
      card(cx, cy, 250, 120),
      R(cx - 66, cy, { w: 96, h: 96, variant: 'liquid', sensor: 'sys:liquid', min: 20, max: 50, decimals: 1, thickness: 7, label: '', color: lin('#38bdf8', '#22d3ee'), color2: '', track: 'rgba(56,189,248,0.2)' }),
      label(cx + 50, cy - 40, tr("Water cooler"), '#7dd3fc'),
      I(cx + 6, cy - 12, { w: 22, h: 22, icon: 'pump', color: '#e0f2fe', color2: '#22d3ee', sensor: 'sys:pumpRpm', min: 0, max: 4000 }),
      V(cx + 74, cy - 12, { w: 92, h: 20, sensor: 'sys:pumpRpm', size: 15, weight: 800, align: 'left' }),
      I(cx + 6, cy + 20, { w: 22, h: 22, icon: 'fan', color: '#e0f2fe', color2: '#22d3ee', sensor: 'sys:fanRpm', min: 0, max: 3000 }),
      V(cx + 74, cy + 20, { w: 92, h: 20, sensor: 'sys:fanRpm', size: 15, weight: 800, align: 'left' }),
    ] },
    { id: 'mc-disk', cat: 'card', name: tr("Cartão do disco com radar"), make: (cx, cy) => [
      card(cx, cy, 250, 120),
      R(cx - 66, cy, { w: 100, h: 100, variant: 'radar', sensor: 'sys:diskActivity', max: 100, thickness: 7, label: '', color: lin('#f59e0b', '#facc15'), color2: '', track: 'rgba(245,158,11,0.2)' }),
      label(cx + 50, cy - 40, tr("Disco"), '#fcd34d'),
      V(cx + 50, cy - 12, { w: 110, h: 34, sensor: 'sys:diskRead', size: 14, weight: 800, align: 'left', label: tr("Leitura"), labelSize: 9, labelColor: '#a1a1aa', labelAlign: 'left' }),
      V(cx + 50, cy + 26, { w: 110, h: 34, sensor: 'sys:diskWrite', size: 14, weight: 800, align: 'left', label: tr("Gravação"), labelSize: 9, labelColor: '#a1a1aa', labelAlign: 'left' }),
    ] },
    { id: 'mc-power', cat: 'card', name: tr("Cartão de energia com degraus"), make: (cx, cy) => [
      card(cx, cy, 250, 120),
      R(cx - 66, cy, { w: 100, h: 100, variant: 'steps', ticks: 14, sensor: 'sys:sysPower', max: 800, thickness: 11, label: '', color: lin('#facc15', '#f97316'), color2: '', track: 'rgba(250,204,21,0.14)' }),
      label(cx + 50, cy - 40, tr("Energia"), '#fde047'),
      V(cx + 50, cy - 12, { w: 110, h: 34, sensor: 'sys:cpuPower', size: 14, weight: 800, align: 'left', label: tr("Processador"), labelSize: 9, labelColor: '#a1a1aa', labelAlign: 'left' }),
      V(cx + 50, cy + 26, { w: 110, h: 34, sensor: 'sys:gpuPower', size: 14, weight: 800, align: 'left', label: tr("Placa de vídeo"), labelSize: 9, labelColor: '#a1a1aa', labelAlign: 'left' }),
    ] },
    { id: 'mc-status-ribbon', cat: 'card', name: tr("Faixa de status com setas"), make: (cx, cy) => [
      S(cx, cy, { w: 300, h: 44, shape: 'ribbon', radius: 0, fill: 'rgba(0,0,0,0.55)', stroke: 'rgba(250,204,21,0.5)', strokeW: 1, name: tr("Fundo da faixa") }),
      T(cx - 96, cy, { w: 60, h: 16, text: 'CPU', size: 12, weight: 800, align: 'center', color: '#fde047', spacing: 2 }),
      B(cx + 10, cy, { w: 140, h: 12, variant: 'chevrons', sensor: 'sys:cpuLoad', color: lin('#facc15', '#f97316'), color2: '', track: 'rgba(255,255,255,0.08)' }),
      V(cx + 112, cy, { w: 50, h: 18, sensor: 'sys:cpuLoad', size: 14, weight: 800, align: 'center' }),
    ] },
    { id: 'mc-clock-flip', cat: 'card', name: tr("Cartão de relógio com placas"), make: (cx, cy) => [
      card(cx, cy, 250, 110, { fill: 'rgba(0,0,0,0.45)', fill2: '' }),
      C(cx, cy - 10, { w: 230, h: 60, format: 'HH:mm', fx: 'flip', size: 44, weight: 800, align: 'center', font: 'Bahnschrift', fxColor: 'rgba(255,255,255,0.12)' }),
      C(cx, cy + 36, { w: 230, h: 18, format: 'full', size: 12, weight: 600, align: 'center', color: '#94a3b8' }),
    ] },
  ];
}

export function widgetsMore(): Widget[] {
  return [...fxText(), ...gauges(), ...bars(), ...graphs(), ...shapes(), ...cards()];
}
