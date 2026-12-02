// Modelos prontos por peça do computador: processador, placa de vídeo, memória, refrigeração, discos e energia.
// Cada peça tem seis telas desenhadas à mão. Cada tela mostra várias medidas da mesma peça, organizadas em volta de uma
// peça central (um medidor, um número grande ou um gráfico), com uma paleta e uma fonte que combinam entre si.
// Com essas telas, o acervo monta, para cada peça, seis modelos de uma tela, dois de duas telas e um de três telas.
// Há também três modelos que passam por todas as peças.
import { El, Scene, Project, makeEl, makeScene, applyPreset, emptyProject, TransType, RingEl, BarEl, GraphEl, SensorEl, TextEl, RectEl, ClockEl, IconEl, Model3DEl } from './model';
import { t as tr } from '../lib/i18n';
import type { GalleryStyle } from './gallery';

export type HwKind = 'cpu' | 'gpu' | 'ram' | 'cooling' | 'storage' | 'power' | 'system';
export const HW_LABEL: Record<HwKind, string> = {
  cpu: tr("Processador"), gpu: tr("Placa de vídeo"), ram: tr("Memória"), cooling: tr("Refrigeração"), storage: tr("Discos"), power: tr("Energia"), system: tr("Sistema completo"),
};

interface Pal { c1: string; c2: string; c3: string; bg1: string; bg2: string; text: string; muted: string; track: string; style: GalleryStyle; font: string; bg: string }
type K = { p: Pal; f: string };

// três paletas por peça (cada tela de um modelo usa uma delas)
const PALS: Record<Exclude<HwKind, 'system'>, Pal[]> = {
  cpu: [
    { c1: '#22d3ee', c2: '#3b82f6', c3: '#a5f3fc', bg1: '#020814', bg2: '#06213a', text: '#ecfeff', muted: '#7dd3fc', track: 'rgba(34,211,238,0.15)', style: 'tech', font: 'Bahnschrift', bg: 'circuit' },
    { c1: '#f97316', c2: '#ef4444', c3: '#fde047', bg1: '#100402', bg2: '#2a0d05', text: '#fff7ed', muted: '#fdba74', track: 'rgba(249,115,22,0.16)', style: 'gamer', font: 'Bahnschrift', bg: 'heat' },
    { c1: '#a3e635', c2: '#22c55e', c3: '#ecfccb', bg1: '#030a02', bg2: '#0f2108', text: '#f7fee7', muted: '#bef264', track: 'rgba(163,230,53,0.15)', style: 'tech', font: 'Consolas', bg: 'grain' },
  ],
  gpu: [
    { c1: '#a855f7', c2: '#ec4899', c3: '#f0abfc', bg1: '#08020f', bg2: '#1e0b36', text: '#faf5ff', muted: '#d8b4fe', track: 'rgba(168,85,247,0.17)', style: 'neon', font: 'Bahnschrift', bg: 'nebula' },
    { c1: '#84cc16', c2: '#10b981', c3: '#d9f99d', bg1: '#020803', bg2: '#0b1f0e', text: '#f0fdf4', muted: '#a3e635', track: 'rgba(132,204,22,0.16)', style: 'gamer', font: 'Bahnschrift', bg: 'stars' },
    { c1: '#ef4444', c2: '#f97316', c3: '#fecaca', bg1: '#0c0203', bg2: '#260709', text: '#fef2f2', muted: '#fca5a5', track: 'rgba(239,68,68,0.17)', style: 'gamer', font: 'Arial Black', bg: 'bokeh' },
  ],
  ram: [
    { c1: '#8b5cf6', c2: '#c084fc', c3: '#ede9fe', bg1: '#06030f', bg2: '#1a1038', text: '#f5f3ff', muted: '#c4b5fd', track: 'rgba(139,92,246,0.17)', style: 'elegant', font: 'Segoe UI', bg: 'bokeh' },
    { c1: '#f472b6', c2: '#fb7185', c3: '#fce7f3', bg1: '#12040b', bg2: '#2b0b1d', text: '#fdf2f8', muted: '#f9a8d4', track: 'rgba(244,114,182,0.16)', style: 'vibrant', font: 'Inter Variable', bg: 'flow' },
    { c1: '#2dd4bf', c2: '#22d3ee', c3: '#ccfbf1', bg1: '#02100e', bg2: '#062a27', text: '#f0fdfa', muted: '#5eead4', track: 'rgba(45,212,191,0.15)', style: 'minimal', font: 'Segoe UI', bg: 'aurora' },
  ],
  cooling: [
    { c1: '#38bdf8', c2: '#22d3ee', c3: '#e0f2fe', bg1: '#020a14', bg2: '#082f49', text: '#f0f9ff', muted: '#7dd3fc', track: 'rgba(56,189,248,0.16)', style: 'nature', font: 'Segoe UI', bg: 'waves' },
    { c1: '#14b8a6', c2: '#06b6d4', c3: '#99f6e4', bg1: '#01100e', bg2: '#04302c', text: '#f0fdfa', muted: '#5eead4', track: 'rgba(20,184,166,0.16)', style: 'nature', font: 'Inter Variable', bg: 'ripples' },
    { c1: '#60a5fa', c2: '#818cf8', c3: '#dbeafe', bg1: '#03061a', bg2: '#101a44', text: '#eff6ff', muted: '#93c5fd', track: 'rgba(96,165,250,0.16)', style: 'minimal', font: 'Bahnschrift', bg: 'snow' },
  ],
  storage: [
    { c1: '#f59e0b', c2: '#facc15', c3: '#fef3c7', bg1: '#0c0802', bg2: '#271a05', text: '#fffbeb', muted: '#fcd34d', track: 'rgba(245,158,11,0.16)', style: 'retro', font: 'Bahnschrift', bg: 'grain' },
    { c1: '#6366f1', c2: '#22d3ee', c3: '#e0e7ff', bg1: '#04051a', bg2: '#151a44', text: '#eef2ff', muted: '#a5b4fc', track: 'rgba(99,102,241,0.18)', style: 'tech', font: 'Consolas', bg: 'network' },
    { c1: '#10b981', c2: '#84cc16', c3: '#d1fae5', bg1: '#020c07', bg2: '#062618', text: '#ecfdf5', muted: '#6ee7b7', track: 'rgba(16,185,129,0.16)', style: 'minimal', font: 'Segoe UI', bg: 'stars' },
  ],
  power: [
    { c1: '#facc15', c2: '#f97316', c3: '#fef9c3', bg1: '#0b0802', bg2: '#271b04', text: '#fefce8', muted: '#fde047', track: 'rgba(250,204,21,0.15)', style: 'vibrant', font: 'Bahnschrift', bg: 'bokeh' },
    { c1: '#f43f5e', c2: '#a855f7', c3: '#ffe4e6', bg1: '#0f030a', bg2: '#2a0a22', text: '#fff1f2', muted: '#fda4af', track: 'rgba(244,63,94,0.16)', style: 'neon', font: 'Bahnschrift', bg: 'nebula' },
    { c1: '#38bdf8', c2: '#a78bfa', c3: '#e0f2fe', bg1: '#020617', bg2: '#0f1a3a', text: '#f0f9ff', muted: '#93c5fd', track: 'rgba(56,189,248,0.15)', style: 'elegant', font: 'Segoe UI', bg: 'aurora' },
  ],
};

// ---------- atalhos para criar elementos ----------
const R = (cx: number, cy: number, o: Partial<RingEl>) => makeEl('ring', cx, cy, o as Partial<El>);
const B = (cx: number, cy: number, o: Partial<BarEl>) => makeEl('bar', cx, cy, o as Partial<El>);
const G = (cx: number, cy: number, o: Partial<GraphEl>) => makeEl('graph', cx, cy, o as Partial<El>);
const V = (cx: number, cy: number, o: Partial<SensorEl>) => makeEl('sensor', cx, cy, o as Partial<El>);
const T = (cx: number, cy: number, o: Partial<TextEl>) => makeEl('text', cx, cy, o as Partial<El>);
const S = (cx: number, cy: number, o: Partial<RectEl>) => makeEl('rect', cx, cy, o as Partial<El>);
const C = (cx: number, cy: number, o: Partial<ClockEl>) => makeEl('clock', cx, cy, o as Partial<El>);
const I = (cx: number, cy: number, o: Partial<IconEl>) => makeEl('icon', cx, cy, o as Partial<El>);
const M = (cx: number, cy: number, o: Partial<Model3DEl>) => makeEl('model3d', cx, cy, o as Partial<El>);
const anim = (el: El, id: string) => applyPreset(el, id, 320, 240);
const lin = (a: string, b: string, ang = 90) => `linear-gradient(${ang}deg, ${a} 0%, ${b} 100%)`;
const HEAT = 'linear-gradient(90deg, #22c55e 0%, #eab308 55%, #ef4444 100%)';
const hot = { warnAt: 75, warnColor: '#f59e0b', critAt: 88, critColor: '#ef4444' };
/** Título pequeno, em maiúsculas e com as letras afastadas. */
const head = (k: K, cx: number, cy: number, text: string, o: Partial<TextEl> = {}) => T(cx, cy, { w: 200, h: 16, text, size: 11, weight: 700, color: k.p.muted, align: 'center', font: k.f, spacing: 2, case: 'upper', ...o });
/** Valor com a legenda em cima. */
const metric = (k: K, cx: number, cy: number, sensor: string, size: number, label: string, o: Partial<SensorEl> = {}) =>
  V(cx, cy, { w: 130, h: Math.ceil(12.5 + 2 + size * 1.22), sensor, size, weight: 800, align: 'center', color: k.p.text, font: k.f, label, labelSize: 10, labelColor: k.p.muted, labelWeight: 600, labelGap: 2, labelFont: k.f, ...o });
/** Valor sozinho. */
const val = (k: K, cx: number, cy: number, sensor: string, size: number, o: Partial<SensorEl> = {}) =>
  V(cx, cy, { w: 130, h: Math.ceil(size * 1.25), sensor, size, weight: 800, align: 'center', color: k.p.text, font: k.f, ...o });
const ring = (k: K, o: Partial<RingEl>): Partial<RingEl> => ({ color: lin(k.p.c1, k.p.c2), color2: '', track: k.p.track, valueColor: k.p.text, font: k.f, ...o });
const bar = (k: K, o: Partial<BarEl>): Partial<BarEl> => ({ color: lin(k.p.c1, k.p.c2), color2: '', track: k.p.track, radius: 4, ...o });
const frame = (k: K, cx: number, cy: number, w: number, h: number, o: Partial<RectEl> = {}) => S(cx, cy, { w, h, shape: 'chamfer', radius: 10, fill: 'rgba(255,255,255,0.04)', fill2: '', stroke: k.p.track.replace(/0\.\d+\)$/, '0.6)'), strokeW: 1, ...o });

interface Layout { id: string; name: string; make: (k: K) => El[] }

// ---------- processador ----------
const CPU: Layout[] = [
  { id: 'cpu-hex', name: tr("Hexágono do processador"), make: (k) => {
    const row = (cy: number, sensor: string, label: string, max: number, o: Partial<SensorEl> = {}) => [
      metric(k, 252, cy, sensor, 21, label, { align: 'left', labelAlign: 'left', w: 116, ...o }),
      B(252, cy + 25, bar(k, { w: 116, h: 9, variant: 'slant', segments: 10, sensor, max })),
    ];
    return [
      I(22, 22, { w: 24, h: 24, icon: 'cpu', color: k.p.c1, color2: k.p.c2 }),
      T(102, 22, { w: 140, h: 18, text: tr("Processador"), size: 13, weight: 800, color: k.p.text, font: k.f, spacing: 2, case: 'upper', fx: 'shine' }),
      C(272, 22, { w: 90, h: 18, size: 13, weight: 600, align: 'right', color: k.p.muted, font: k.f }),
      anim(R(98, 132, ring(k, { w: 156, h: 156, variant: 'poly', sides: 6, sensor: 'sys:cpuTemp', max: 100, thickness: 12, label: tr("Temperatura"), ...hot })), 'zoom'),
      ...row(66, 'sys:cpuLoad', tr("Carga"), 100),
      ...row(124, 'sys:cpuMHz', tr("Frequência"), 6000),
      ...row(182, 'sys:cpuPower', tr("Consumo"), 250),
    ];
  } },
  { id: 'cpu-cores', name: tr("Mapa dos núcleos"), make: (k) => [
    head(k, 160, 18, tr("Núcleos do processador")),
    anim(metric(k, 90, 66, 'sys:cpuLoad', 44, tr("Carga total"), { w: 150, color: lin(k.p.c1, k.p.c3), fx: 'roll' }), 'fade'),
    metric(k, 236, 72, 'sys:cpuCoreMax', 28, tr("Núcleo mais ocupado"), { w: 150, color: k.p.c2, fx: 'roll' }),
    anim(G(160, 158, { w: 296, h: 78, variant: 'cores', sensor: 'sys:cpuLoad', color: k.p.c1, min: 0, max: 100, grid: false }), 'slideU'),
    I(30, 220, { w: 16, h: 16, icon: 'thermo', color: k.p.c1, color2: k.p.c2, sensor: 'sys:cpuTemp', min: 20, max: 100 }),
    val(k, 78, 220, 'sys:cpuTemp', 15, { w: 80, align: 'left', ...hot }),
    I(130, 220, { w: 16, h: 16, icon: 'rpm', color: k.p.c1, color2: k.p.c2, sensor: 'sys:cpuLoad', min: 0, max: 100 }),
    val(k, 188, 220, 'sys:cpuMHz', 15, { w: 100, align: 'left' }),
    I(244, 220, { w: 16, h: 16, icon: 'bolt', color: k.p.c1, color2: k.p.c2 }),
    val(k, 288, 220, 'sys:cpuPower', 15, { w: 76, align: 'left' }),
  ] },
  { id: 'cpu-tach', name: tr("Tacômetro do processador"), make: (k) => [
    head(k, 238, 14, tr("Processador"), { w: 150, align: 'right' }),
    anim(R(160, 104, ring(k, { w: 300, h: 150, variant: 'jtach', sensor: 'sys:cpuMHz', min: 0, max: 6000, thickness: 13, label: 'MHz', critColor: '#ef4444' })), 'fade'),
    S(160, 186, { w: 296, h: 1, fill: k.p.track.replace(/0\.\d+\)$/, '0.5)'), radius: 0 }),
    metric(k, 62, 212, 'sys:cpuTemp', 20, tr("Temperatura"), { w: 100, ...hot }),
    metric(k, 160, 212, 'sys:cpuLoad', 20, tr("Carga"), { w: 100 }),
    metric(k, 258, 212, 'sys:cpuPower', 20, tr("Consumo"), { w: 100 }),
  ] },
  { id: 'cpu-hud', name: tr("Painel de mira do processador"), make: (k) => [
    anim(R(84, 96, ring(k, { w: 152, h: 152, variant: 'hud', sensor: 'sys:cpuLoad', max: 100, thickness: 11, label: tr("Carga") })), 'zoom'),
    frame(k, 240, 50, 140, 62),
    metric(k, 240, 50, 'sys:cpuTemp', 24, tr("Temperatura"), { w: 130, ...hot }),
    frame(k, 240, 122, 140, 62),
    metric(k, 240, 122, 'sys:cpuPower', 24, tr("Consumo"), { w: 130, color: k.p.c1 }),
    S(160, 204, { w: 304, h: 54, shape: 'hud', fill: k.p.c1, fill2: '', strokeW: 2, stroke: '', radius: 0 }),
    G(160, 204, { w: 290, h: 46, variant: 'scan', sensor: 'sys:cpuTemp', color: k.p.c1, auto: true, seconds: 30, line: 2 }),
  ] },
  { id: 'cpu-arch', name: tr("Calor e energia do processador"), make: (k) => [
    anim(R(82, 90, ring(k, { w: 124, h: 132, variant: 'arch', sensor: 'sys:cpuTemp', max: 100, thickness: 11, label: tr("Temperatura"), ...hot })), 'slideU'),
    anim(R(238, 90, ring(k, { w: 124, h: 132, variant: 'arch', sensor: 'sys:cpuPower', max: 250, thickness: 11, label: tr("Consumo"), color: lin(k.p.c2, k.p.c3) })), 'slideU'),
    T(48, 172, { w: 80, h: 16, text: tr("Carga"), size: 11, weight: 700, color: k.p.muted, font: k.f, align: 'left', spacing: 1.5, case: 'upper' }),
    val(k, 262, 172, 'sys:cpuLoad', 14, { w: 90, align: 'right', color: k.p.c1 }),
    G(160, 206, { w: 296, h: 44, variant: 'smooth', sensor: 'sys:cpuLoad', color: k.p.c1, grid: false, seconds: 60, line: 2 }),
  ] },
  { id: 'cpu-liquid', name: tr("Temperatura que enche"), make: (k) => [
    head(k, 160, 24, tr("Temperatura do processador"), { w: 280 }),
    anim(val(k, 160, 88, 'sys:cpuTemp', 82, { w: 290, weight: 900, color: lin(k.p.c1, k.p.c2), fx: 'liquid' }), 'pop'),
    G(160, 150, { w: 280, h: 18, variant: 'heat', sensor: 'sys:cpuTemp', min: 20, max: 100, color: HEAT, seconds: 120 }),
    metric(k, 62, 202, 'sys:cpuLoad', 20, tr("Carga"), { w: 100, color: k.p.c1 }),
    metric(k, 160, 202, 'sys:cpuMHz', 20, tr("Frequência"), { w: 100 }),
    metric(k, 258, 202, 'sys:cpuVolt', 20, tr("Tensão"), { w: 100, decimals: 2, color: k.p.c3 }),
  ] },
];

// ---------- placa de vídeo ----------
const GPU: Layout[] = [
  { id: 'gpu-tilt', name: tr("Placa de vídeo em anel 3D"), make: (k) => [
    I(22, 20, { w: 24, h: 24, icon: 'gpu', color: k.p.c1, color2: k.p.c2 }),
    T(104, 20, { w: 150, h: 18, text: tr("Placa de vídeo"), size: 13, weight: 800, color: k.p.text, font: k.f, spacing: 2, case: 'upper' }),
    anim(R(100, 124, ring(k, { w: 184, h: 150, variant: 'tilt', sensor: 'sys:gpuLoad', max: 100, thickness: 13, label: tr("Uso") })), 'fade'),
    metric(k, 250, 54, 'sys:gpuTemp', 24, tr("Temperatura"), { w: 120, fx: 'roll', ...hot }),
    metric(k, 250, 110, 'sys:gpuHotspot', 20, tr("Ponto mais quente"), { w: 120, color: k.p.c2, ...hot }),
    metric(k, 250, 162, 'sys:gpuPower', 20, tr("Consumo"), { w: 120, color: k.p.c1 }),
    B(132, 218, bar(k, { w: 236, h: 22, variant: 'cubes', segments: 12, sensor: 'sys:vramPct' })),
    val(k, 284, 220, 'sys:vramPct', 14, { w: 60, color: k.p.muted }),
  ] },
  { id: 'gpu-fan', name: tr("Ventoinha e calor da placa"), make: (k) => [
    anim(R(96, 108, ring(k, { w: 176, h: 176, variant: 'radial', ticks: 46, sensor: 'sys:gpuTemp', max: 100, thickness: 10, value: false, label: '', ...hot })), 'fade'),
    I(96, 108, { w: 92, h: 92, icon: 'fan', color: k.p.c3, color2: k.p.c1, sensor: 'sys:gpuFanRpm', min: 0, max: 3500 }),
    anim(metric(k, 248, 50, 'sys:gpuTemp', 38, tr("Temperatura"), { w: 130, fx: 'breathe', fxColor: k.p.c1, ...hot }), 'slideL'),
    metric(k, 248, 114, 'sys:gpuFanRpm', 20, tr("Ventoinhas"), { w: 130, color: k.p.c1 }),
    metric(k, 248, 166, 'sys:gpuHotspot', 20, tr("Ponto mais quente"), { w: 130, color: k.p.c2, ...hot }),
    B(160, 222, bar(k, { w: 296, h: 22, variant: 'eq', sensor: 'sys:gpuLoad', radius: 2 })),
  ] },
  { id: 'gpu-clocks', name: tr("Frequências da placa"), make: (k) => [
    anim(R(82, 92, ring(k, { w: 140, h: 140, variant: 'marker', ticks: 7, sensor: 'sys:gpuMHz', max: 3500, thickness: 10, label: tr("Núcleo em MHz") })), 'zoom'),
    anim(R(238, 92, ring(k, { w: 140, h: 140, variant: 'marker', ticks: 6, sensor: 'sys:gpuMemMHz', max: 3000, thickness: 10, label: tr("Memória em MHz"), color: lin(k.p.c2, k.p.c3) })), 'zoom'),
    T(52, 176, { w: 100, h: 16, text: tr("Uso"), size: 11, weight: 700, color: k.p.muted, font: k.f, align: 'left', spacing: 1.5, case: 'upper' }),
    val(k, 262, 176, 'sys:gpuLoad', 14, { w: 90, align: 'right', color: k.p.c1 }),
    G(160, 210, { w: 296, h: 40, variant: 'pulse', sensor: 'sys:gpuLoad', color: k.p.c1, grid: false, seconds: 60, line: 2 }),
  ] },
  { id: 'gpu-vram', name: tr("Memória de vídeo"), make: (k) => [
    anim(R(86, 116, ring(k, { w: 150, h: 150, variant: 'liquid', sensor: 'sys:vramPct', max: 100, thickness: 9, label: 'VRAM' })), 'zoom'),
    head(k, 86, 20, tr("Memória de vídeo"), { w: 160 }),
    anim(metric(k, 246, 60, 'sys:vramUsed', 30, tr("Em uso"), { w: 130, decimals: 1, fx: 'roll', color: lin(k.p.c1, k.p.c2) }), 'slideL'),
    metric(k, 246, 128, 'sys:gpuMemMHz', 20, tr("Frequência"), { w: 130 }),
    metric(k, 246, 184, 'sys:gpuLoad', 20, tr("Uso da placa"), { w: 130, color: k.p.c1 }),
    B(246, 212, bar(k, { w: 116, h: 6, variant: 'glowtip', sensor: 'sys:gpuLoad' })),
  ] },
  { id: 'gpu-power', name: tr("Consumo da placa"), make: (k) => [
    anim(R(160, 82, ring(k, { w: 256, h: 120, variant: 'trap', sensor: 'sys:gpuPower', max: 450, thickness: 10, label: tr("Consumo") })), 'slideD'),
    I(40, 162, { w: 20, h: 20, icon: 'thermo', color: k.p.c1, color2: k.p.c2, sensor: 'sys:gpuTemp', min: 20, max: 100 }),
    val(k, 92, 162, 'sys:gpuTemp', 17, { w: 76, align: 'left', ...hot }),
    I(142, 162, { w: 20, h: 20, icon: 'gpu', color: k.p.c1, color2: k.p.c2 }),
    val(k, 188, 162, 'sys:gpuLoad', 17, { w: 64, align: 'left' }),
    I(232, 162, { w: 20, h: 20, icon: 'rpm', color: k.p.c1, color2: k.p.c2, sensor: 'sys:gpuLoad', min: 0, max: 100 }),
    val(k, 284, 162, 'sys:gpuMHz', 15, { w: 84, align: 'left' }),
    G(160, 208, { w: 296, h: 44, variant: 'neon', sensor: 'sys:gpuPower', color: k.p.c1, auto: true, grid: false, seconds: 60, line: 2 }),
  ] },
  { id: 'gpu-track', name: tr("Pista da placa de vídeo"), make: (k) => [
    R(160, 120, ring(k, { w: 304, h: 224, variant: 'stadium', sensor: 'sys:gpuLoad', max: 100, thickness: 9, value: false, sweep: 330 })),
    head(k, 160, 40, tr("Placa de vídeo")),
    anim(val(k, 160, 88, 'sys:gpuTemp', 62, { w: 220, weight: 900, fx: 'glitch', color: k.p.text, ...hot }), 'pop'),
    T(80, 140, { w: 70, h: 14, text: tr("Uso"), size: 10, weight: 700, color: k.p.muted, font: k.f, align: 'left', spacing: 1.5, case: 'upper' }),
    B(160, 156, bar(k, { w: 160, h: 12, variant: 'slant', segments: 14, sensor: 'sys:gpuLoad' })),
    val(k, 262, 156, 'sys:gpuLoad', 14, { w: 50, align: 'right' }),
    T(80, 176, { w: 70, h: 14, text: 'VRAM', size: 10, weight: 700, color: k.p.muted, font: k.f, align: 'left', spacing: 1.5 }),
    B(160, 192, bar(k, { w: 160, h: 12, variant: 'slant', segments: 14, sensor: 'sys:vramPct', color: lin(k.p.c2, k.p.c3) })),
    val(k, 262, 192, 'sys:vramPct', 14, { w: 50, align: 'right' }),
  ] },
];

// ---------- memória ----------
const RAM: Layout[] = [
  { id: 'ram-chip', name: tr("Chip de memória"), make: (k) => [
    anim(R(86, 104, ring(k, { w: 144, h: 144, variant: 'rsquare', sensor: 'sys:ramPct', max: 100, thickness: 11, label: tr("Em uso") })), 'zoom'),
    anim(metric(k, 246, 46, 'sys:ramUsed', 28, tr("Em uso"), { w: 130, decimals: 1, fx: 'roll' }), 'slideL'),
    metric(k, 246, 104, 'sys:ramFree', 20, tr("Livre"), { w: 130, decimals: 1, color: k.p.c1 }),
    metric(k, 246, 156, 'sys:ramMTs', 20, tr("Velocidade"), { w: 130, color: k.p.c3 }),
    G(160, 212, { w: 296, h: 32, variant: 'blocks', sensor: 'sys:ramPct', color: lin(k.p.c1, k.p.c2), seconds: 120 }),
  ] },
  { id: 'ram-cubes', name: tr("Blocos de memória"), make: (k) => [
    T(160, 22, { w: 240, h: 22, text: tr("Memória"), size: 16, weight: 800, align: 'center', color: lin(k.p.c1, k.p.c3), font: k.f, spacing: 4, case: 'upper', fx: 'flow' }),
    anim(B(160, 64, bar(k, { w: 284, h: 40, variant: 'cubes', segments: 12, sensor: 'sys:ramPct' })), 'slideR'),
    metric(k, 90, 118, 'sys:ramUsed', 26, tr("Em uso"), { w: 140, decimals: 1 }),
    metric(k, 230, 118, 'sys:ramTotal', 26, tr("Total"), { w: 140, decimals: 0, color: k.p.muted }),
    G(160, 186, { w: 296, h: 50, variant: 'mirror', sensor: 'sys:ramPct', color: k.p.c1, seconds: 120 }),
    val(k, 160, 226, 'sys:ramMTs', 12, { w: 200, weight: 600, color: k.p.muted, fx: 'scramble' }),
  ] },
  { id: 'ram-spiral', name: tr("Espiral da memória"), make: (k) => [
    anim(R(92, 118, ring(k, { w: 168, h: 168, variant: 'spiral', sensor: 'sys:ramPct', max: 100, thickness: 13, label: '' })), 'zoom'),
    head(k, 92, 18, tr("Memória"), { w: 160 }),
    metric(k, 250, 62, 'sys:ramUsed', 30, tr("Em uso"), { w: 130, decimals: 1, color: lin(k.p.c1, k.p.c2) }),
    metric(k, 250, 128, 'sys:ramFree', 20, tr("Livre"), { w: 130, decimals: 1 }),
    metric(k, 250, 184, 'sys:ramMHz', 20, tr("Frequência"), { w: 130, color: k.p.c3 }),
  ] },
  { id: 'ram-tubes', name: tr("Tubos de memória"), make: (k) => [
    anim(B(52, 112, bar(k, { w: 46, h: 156, variant: 'liquid', vertical: true, radius: 14, sensor: 'sys:ramPct' })), 'slideU'),
    anim(B(268, 112, bar(k, { w: 46, h: 156, variant: 'liquid', vertical: true, radius: 14, sensor: 'sys:vramPct', color: lin(k.p.c2, k.p.c3) })), 'slideU'),
    val(k, 52, 210, 'sys:ramPct', 14, { w: 70, color: k.p.c1 }),
    val(k, 268, 210, 'sys:vramPct', 14, { w: 70, color: k.p.c2 }),
    head(k, 160, 38, tr("Memória"), { w: 150 }),
    val(k, 160, 70, 'sys:ramUsed', 30, { w: 150, decimals: 1 }),
    head(k, 160, 116, tr("Memória de vídeo"), { w: 150, spacing: 1 }),
    val(k, 160, 148, 'sys:vramUsed', 30, { w: 150, decimals: 1 }),
    val(k, 160, 206, 'sys:ramMTs', 13, { w: 150, weight: 600, color: k.p.muted }),
  ] },
  { id: 'ram-flip', name: tr("Placas da memória"), make: (k) => [
    head(k, 160, 30, tr("Memória em uso"), { w: 220 }),
    anim(val(k, 160, 82, 'sys:ramUsed', 48, { w: 300, decimals: 1, fx: 'flip', fxColor: k.p.track.replace(/0\.\d+\)$/, '0.35)') }), 'fade'),
    anim(B(160, 142, bar(k, { w: 270, h: 16, variant: 'dots', segments: 18, sensor: 'sys:ramPct' })), 'slideR'),
    metric(k, 58, 196, 'sys:ramPct', 17, tr("Ocupada"), { w: 100, color: k.p.c1 }),
    metric(k, 158, 196, 'sys:ramFree', 17, tr("Livre"), { w: 100, decimals: 1 }),
    metric(k, 262, 196, 'sys:ramMTs', 17, tr("Velocidade"), { w: 110, color: k.p.c3 }),
  ] },
  { id: 'ram-3d', name: tr("Pentes de memória em 3D"), make: (k) => [
    anim(M(160, 74, { w: 240, h: 116, model: 'ram', color2: k.p.c1, sensor: '', view: 'angle' }), 'fade'),
    metric(k, 58, 164, 'sys:ramPct', 19, tr("Ocupada"), { w: 100, fx: 'breathe', fxColor: k.p.c1 }),
    metric(k, 158, 164, 'sys:ramUsed', 19, tr("Em uso"), { w: 100, decimals: 1 }),
    metric(k, 262, 164, 'sys:ramMHz', 19, tr("Frequência"), { w: 110, color: k.p.c3 }),
    B(160, 214, bar(k, { w: 290, h: 12, variant: 'shimmer', radius: 6, sensor: 'sys:ramPct' })),
  ] },
];

// ---------- refrigeração ----------
const COOL: Layout[] = [
  { id: 'cool-sphere', name: tr("Esfera do líquido"), make: (k) => {
    const row = (cy: number, icon: string, sensor: string, label: string, max: number, o: Partial<SensorEl> = {}) => [
      I(204, cy, { w: 28, h: 28, icon, color: k.p.c1, color2: k.p.c3, sensor: icon === 'thermo' ? 'sys:cpuTemp' : sensor, min: icon === 'thermo' ? 20 : 0, max }),
      metric(k, 266, cy, sensor, 16, label, { w: 104, align: 'left', labelAlign: 'left', ...o }),
    ];
    return [
      anim(R(92, 108, ring(k, { w: 168, h: 168, variant: 'liquid', sensor: 'sys:liquid', min: 20, max: 50, decimals: 1, thickness: 9, label: tr("Líquido") })), 'zoom'),
      ...row(48, 'pump', 'sys:pumpRpm', tr("Bomba"), 4000, { color: k.p.c1 }),
      ...row(108, 'fan', 'sys:fanRpm', tr("Ventoinha"), 3000),
      ...row(168, 'thermo', 'sys:cpuTemp', tr("Processador"), 100, hot),
      G(160, 218, { w: 296, h: 28, variant: 'smooth', sensor: 'sys:liquid', color: k.p.c1, auto: true, grid: false, seconds: 120, line: 1.5 }),
    ];
  } },
  { id: 'cool-pump3d', name: tr("Bomba em 3D com anel"), make: (k) => [
    anim(R(160, 106, ring(k, { w: 176, h: 176, variant: 'wave', sensor: 'sys:liquid', min: 20, max: 50, thickness: 10, value: false, label: '' })), 'zoom'),
    M(160, 106, { w: 118, h: 118, model: 'pump', color2: k.p.c1, sensor: 'sys:pumpRpm', view: 'angle' }),
    metric(k, 40, 70, 'sys:liquid', 15, tr("Líquido"), { w: 76, decimals: 1, color: k.p.c1 }),
    metric(k, 40, 142, 'sys:cpuTemp', 15, 'CPU', { w: 76, ...hot }),
    metric(k, 280, 70, 'sys:pumpRpm', 14, tr("Bomba"), { w: 80 }),
    metric(k, 280, 142, 'sys:fanRpm', 14, tr("Ventoinha"), { w: 80, color: k.p.c3 }),
    head(k, 160, 222, tr("Water cooler"), { w: 200 }),
  ] },
  { id: 'cool-fans', name: tr("Ventoinhas e bomba"), make: (k) => {
    const col = (cx: number, icon: string, sensor: string, label: string, max: number, c: string) => [
      anim(R(cx, 98, ring(k, { w: 96, h: 96, variant: 'orbit', sensor, max, thickness: 9, value: false, label: '', color: lin(c, k.p.c3) })), 'zoom'),
      I(cx, 98, { w: 50, h: 50, icon, color: k.p.c3, color2: c, sensor, min: 0, max }),
      val(k, cx, 164, sensor, 17, { w: 100, color: c }),
      T(cx, 186, { w: 100, h: 14, text: label, size: 10, weight: 600, align: 'center', color: k.p.muted, font: k.f }),
    ];
    return [
      head(k, 160, 22, tr("Ventoinhas e bomba"), { w: 240 }),
      ...col(56, 'fan', 'sys:fanRpm', tr("Gabinete"), 3000, k.p.c1),
      ...col(160, 'gpu', 'sys:gpuFanRpm', tr("Placa de vídeo"), 3500, k.p.c2),
      ...col(264, 'pump', 'sys:pumpRpm', tr("Bomba"), 4000, k.p.c1),
      V(160, 222, { w: 220, h: 18, sensor: 'sys:liquid', size: 14, weight: 700, align: 'center', color: k.p.text, font: k.f, decimals: 1, label: tr("Líquido"), labelPos: 'left', labelSize: 11, labelColor: k.p.muted, labelGap: 8 }),
    ];
  } },
  { id: 'cool-arch', name: tr("Arco do líquido"), make: (k) => [
    anim(R(90, 104, ring(k, { w: 140, h: 164, variant: 'arch', sensor: 'sys:liquid', min: 20, max: 50, decimals: 1, thickness: 12, label: tr("Líquido") })), 'slideU'),
    metric(k, 240, 46, 'sys:pumpRpm', 21, tr("Bomba"), { w: 140 }),
    B(240, 74, bar(k, { w: 140, h: 13, variant: 'chevrons', sensor: 'sys:pumpRpm', max: 4000 })),
    metric(k, 240, 118, 'sys:fanRpm', 21, tr("Ventoinha"), { w: 140 }),
    B(240, 146, bar(k, { w: 140, h: 13, variant: 'chevrons', sensor: 'sys:fanRpm', max: 3000, color: lin(k.p.c2, k.p.c3) })),
    metric(k, 240, 192, 'sys:cpuTemp', 19, tr("Processador"), { w: 140, color: k.p.c3, ...hot }),
    head(k, 90, 214, tr("Refrigeração"), { w: 150 }),
  ] },
  { id: 'cool-scope', name: tr("Osciloscópio do líquido"), make: (k) => [
    head(k, 160, 18, tr("Temperatura do líquido"), { w: 260 }),
    anim(val(k, 160, 58, 'sys:liquid', 46, { w: 220, decimals: 1, fx: 'breathe', fxColor: k.p.c1, color: lin(k.p.c3, k.p.c1, 180) }), 'pop'),
    G(160, 134, { w: 296, h: 76, variant: 'scan', sensor: 'sys:liquid', color: k.p.c1, auto: true, seconds: 60, line: 2 }),
    metric(k, 62, 204, 'sys:pumpRpm', 16, tr("Bomba"), { w: 100, color: k.p.c1 }),
    metric(k, 160, 204, 'sys:fanRpm', 16, tr("Ventoinha"), { w: 100 }),
    metric(k, 258, 204, 'sys:cpuTemp', 16, tr("Processador"), { w: 100, ...hot }),
  ] },
  { id: 'cool-hud', name: tr("Painel frio"), make: (k) => [
    anim(R(86, 108, ring(k, { w: 156, h: 156, variant: 'hud', sensor: 'sys:pumpRpm', max: 4000, thickness: 11, label: tr("Bomba") })), 'zoom'),
    anim(I(246, 34, { w: 34, h: 34, icon: 'snow', color: k.p.c3, color2: k.p.c1 }), 'pulse'),
    metric(k, 246, 88, 'sys:liquid', 30, tr("Líquido"), { w: 130, decimals: 1, color: lin(k.p.c3, k.p.c1, 180) }),
    metric(k, 246, 150, 'sys:fanRpm', 19, tr("Ventoinha"), { w: 130 }),
    B(246, 180, bar(k, { w: 120, h: 8, variant: 'glowtip', sensor: 'sys:fanRpm', max: 3000 })),
    G(160, 220, { w: 296, h: 14, variant: 'heat', sensor: 'sys:liquid', min: 20, max: 50, seconds: 120, color: lin(k.p.c2, '#f43f5e') }),
  ] },
];

// ---------- discos ----------
const DISK: Layout[] = [
  { id: 'disk-radar', name: tr("Radar do disco"), make: (k) => [
    anim(R(90, 104, ring(k, { w: 164, h: 164, variant: 'radar', sensor: 'sys:diskActivity', max: 100, thickness: 8, label: tr("Atividade") })), 'zoom'),
    metric(k, 250, 46, 'sys:diskRead', 20, tr("Leitura"), { w: 130, decimals: 0, color: k.p.c1 }),
    metric(k, 250, 104, 'sys:diskWrite', 20, tr("Gravação"), { w: 130, decimals: 0, color: k.p.c2 }),
    metric(k, 250, 162, 'sys:diskTemp', 20, tr("Temperatura"), { w: 130, warnAt: 55, warnColor: '#f59e0b', critAt: 65, critColor: '#ef4444' }),
    T(54, 214, { w: 100, h: 14, text: tr("Espaço usado"), size: 10, weight: 600, color: k.p.muted, font: k.f, align: 'left' }),
    B(186, 214, bar(k, { w: 150, h: 12, variant: 'outline', radius: 6, sensor: 'sys:diskUsed' })),
    val(k, 290, 214, 'sys:diskUsed', 13, { w: 50, align: 'right' }),
  ] },
  { id: 'disk-io', name: tr("Leitura e gravação"), make: (k) => [
    T(48, 22, { w: 90, h: 16, text: tr("Leitura"), size: 11, weight: 700, color: k.p.c1, font: k.f, align: 'left', spacing: 1.5, case: 'upper' }),
    val(k, 248, 22, 'sys:diskRead', 15, { w: 130, align: 'right', decimals: 0 }),
    G(160, 66, { w: 296, h: 62, variant: 'peaks', sensor: 'sys:diskRead', color: k.p.c1, auto: true, seconds: 60 }),
    T(48, 118, { w: 90, h: 16, text: tr("Gravação"), size: 11, weight: 700, color: k.p.c2, font: k.f, align: 'left', spacing: 1.5, case: 'upper' }),
    val(k, 248, 118, 'sys:diskWrite', 15, { w: 130, align: 'right', decimals: 0 }),
    G(160, 162, { w: 296, h: 62, variant: 'peaks', sensor: 'sys:diskWrite', color: k.p.c2, auto: true, seconds: 60 }),
    V(84, 220, { w: 150, h: 18, sensor: 'sys:diskTemp', size: 13, weight: 700, align: 'left', color: k.p.text, font: k.f, label: tr("Temperatura"), labelPos: 'left', labelSize: 10, labelColor: k.p.muted, labelGap: 6 }),
    V(236, 220, { w: 150, h: 18, sensor: 'sys:diskActivity', size: 13, weight: 700, align: 'right', color: k.p.text, font: k.f, label: tr("Atividade"), labelPos: 'left', labelSize: 10, labelColor: k.p.muted, labelGap: 6 }),
  ] },
  { id: 'disk-space', name: tr("Espaço e atividade do disco"), make: (k) => [
    anim(R(86, 104, ring(k, { w: 152, h: 152, variant: 'steps', ticks: 18, sensor: 'sys:diskUsed', max: 100, thickness: 14, label: tr("Usado") })), 'zoom'),
    metric(k, 246, 44, 'sys:diskActivity', 21, tr("Atividade"), { w: 130, color: k.p.c1 }),
    B(246, 74, bar(k, { w: 124, h: 20, variant: 'eq', sensor: 'sys:diskActivity', radius: 2 })),
    metric(k, 246, 120, 'sys:diskTemp', 21, tr("Temperatura"), { w: 130 }),
    B(246, 148, bar(k, { w: 124, h: 14, variant: 'ticks', sensor: 'sys:diskTemp', min: 20, max: 80, color: HEAT })),
    G(160, 210, { w: 296, h: 36, variant: 'stems', sensor: 'sys:diskActivity', color: k.p.c1, min: 0, max: 100, grid: false, seconds: 60 }),
  ] },
  { id: 'disk-temp', name: tr("Termômetro do disco"), make: (k) => [
    head(k, 160, 22, tr("Temperatura do disco"), { w: 240 }),
    anim(val(k, 160, 76, 'sys:diskTemp', 70, { w: 260, weight: 900, fx: 'liquid', color: lin(k.p.c1, k.p.c2) }), 'pop'),
    B(160, 134, bar(k, { w: 270, h: 26, variant: 'marker', sensor: 'sys:diskTemp', min: 20, max: 80, color: HEAT })),
    I(28, 198, { w: 22, h: 22, icon: 'ssd', color: k.p.c1, color2: k.p.c2 }),
    metric(k, 94, 198, 'sys:diskRead', 15, tr("Leitura"), { w: 92, decimals: 0 }),
    metric(k, 186, 198, 'sys:diskWrite', 15, tr("Gravação"), { w: 92, decimals: 0 }),
    metric(k, 272, 198, 'sys:diskActivity', 15, tr("Atividade"), { w: 80, color: k.p.c1 }),
  ] },
  { id: 'disk-ssd', name: tr("SSD em 3D"), make: (k) => [
    anim(M(96, 82, { w: 170, h: 112, model: 'ssd', color2: k.p.c1, sensor: '', view: 'angle' }), 'fade'),
    metric(k, 250, 44, 'sys:diskTemp', 24, tr("Temperatura"), { w: 120, fx: 'roll' }),
    metric(k, 250, 106, 'sys:diskUsed', 20, tr("Espaço usado"), { w: 120, color: k.p.c1 }),
    T(48, 164, { w: 90, h: 14, text: tr("Atividade"), size: 10, weight: 700, color: k.p.muted, font: k.f, align: 'left', spacing: 1.5, case: 'upper' }),
    val(k, 262, 164, 'sys:diskActivity', 13, { w: 90, align: 'right', color: k.p.c1 }),
    G(160, 204, { w: 296, h: 50, variant: 'mirror', sensor: 'sys:diskActivity', color: k.p.c1, min: 0, max: 100, seconds: 60 }),
  ] },
  { id: 'disk-heat', name: tr("Mapa de atividade do disco"), make: (k) => [
    head(k, 160, 18, tr("Atividade do disco"), { w: 240 }),
    G(160, 60, { w: 296, h: 54, variant: 'blocks', sensor: 'sys:diskActivity', min: 0, max: 100, color: lin(k.p.c1, k.p.c2, 180), seconds: 60 }),
    head(k, 160, 104, tr("Temperatura"), { w: 240 }),
    G(160, 140, { w: 296, h: 50, variant: 'candles', sensor: 'sys:diskTemp', color: k.p.c1, auto: true, seconds: 300 }),
    metric(k, 62, 204, 'sys:diskRead', 15, tr("Leitura"), { w: 100, decimals: 0 }),
    metric(k, 160, 204, 'sys:diskWrite', 15, tr("Gravação"), { w: 100, decimals: 0 }),
    metric(k, 258, 204, 'sys:diskTemp', 15, tr("Temperatura"), { w: 100, color: k.p.c1 }),
  ] },
];

// ---------- energia ----------
const POWER: Layout[] = [
  { id: 'pwr-total', name: tr("Consumo do computador"), make: (k) => [
    anim(R(90, 104, ring(k, { w: 164, h: 164, variant: 'steps', ticks: 20, sensor: 'sys:sysPower', max: 800, thickness: 15, label: tr("Total") })), 'zoom'),
    anim(metric(k, 250, 46, 'sys:cpuPower', 22, tr("Processador"), { w: 130, fx: 'roll', color: k.p.c1 }), 'slideL'),
    anim(metric(k, 250, 104, 'sys:gpuPower', 22, tr("Placa de vídeo"), { w: 130, fx: 'roll', color: k.p.c2 }), 'slideL'),
    metric(k, 250, 162, 'sys:cpuVolt', 20, tr("Tensão"), { w: 130, decimals: 2 }),
    G(160, 216, { w: 296, h: 30, variant: 'smooth', sensor: 'sys:sysPower', color: k.p.c1, auto: true, grid: false, seconds: 120, line: 1.5 }),
  ] },
  { id: 'pwr-rays', name: tr("Raios de energia"), make: (k) => [
    anim(R(82, 92, ring(k, { w: 140, h: 140, variant: 'radial', ticks: 36, sensor: 'sys:cpuPower', max: 250, thickness: 10, label: 'CPU' })), 'zoom'),
    anim(R(238, 92, ring(k, { w: 140, h: 140, variant: 'radial', ticks: 36, sensor: 'sys:gpuPower', max: 450, thickness: 10, label: 'GPU', color: lin(k.p.c2, k.p.c3) })), 'zoom'),
    anim(I(160, 92, { w: 30, h: 30, icon: 'bolt', color: k.p.c1, color2: k.p.c3 }), 'pulse'),
    head(k, 160, 176, tr("Consumo total"), { w: 200 }),
    val(k, 160, 206, 'sys:sysPower', 34, { w: 220, fx: 'shine', color: lin(k.p.c1, k.p.c2) }),
  ] },
  { id: 'pwr-rows', name: tr("Barras de energia"), make: (k) => {
    const row = (cy: number, sensor: string, label: string, max: number, c: string) => [
      T(84, cy - 12, { w: 150, h: 16, text: label, size: 11, weight: 700, color: k.p.muted, font: k.f, align: 'left', spacing: 1, case: 'upper' }),
      val(k, 252, cy - 13, sensor, 18, { w: 110, align: 'right', color: c, fx: 'roll' }),
      anim(B(160, cy + 12, bar(k, { w: 300, h: 18, variant: 'ticks', sensor, max, color: lin(c, k.p.c3) })), 'slideR'),
    ];
    return [
      anim(I(24, 22, { w: 26, h: 26, icon: 'bolt', color: k.p.c1, color2: k.p.c3 }), 'pulse'),
      T(110, 22, { w: 150, h: 20, text: tr("Energia"), size: 15, weight: 800, color: k.p.text, font: k.f, align: 'left', spacing: 3, case: 'upper' }),
      C(272, 22, { w: 90, h: 18, size: 13, weight: 600, align: 'right', color: k.p.muted, font: k.f }),
      ...row(74, 'sys:sysPower', tr("Computador inteiro"), 800, k.p.c1),
      ...row(134, 'sys:cpuPower', tr("Processador"), 250, k.p.c2),
      ...row(194, 'sys:gpuPower', tr("Placa de vídeo"), 450, k.p.c1),
    ];
  } },
  { id: 'pwr-volt', name: tr("Tensão e consumo"), make: (k) => [
    anim(R(86, 104, ring(k, { w: 156, h: 156, variant: 'marker', ticks: 9, sensor: 'sys:cpuVolt', min: 0.6, max: 1.5, decimals: 2, thickness: 10, label: tr("Tensão") })), 'zoom'),
    metric(k, 246, 46, 'sys:cpuPower', 28, tr("Consumo"), { w: 130, fx: 'neon', fxColor: k.p.c1, color: k.p.c3 }),
    B(246, 78, bar(k, { w: 120, h: 8, variant: 'glowtip', sensor: 'sys:cpuPower', max: 250 })),
    metric(k, 246, 124, 'sys:cpuLoad', 20, tr("Carga"), { w: 130 }),
    metric(k, 246, 176, 'sys:cpuMHz', 20, tr("Frequência"), { w: 130, color: k.p.c1 }),
    G(160, 220, { w: 296, h: 26, variant: 'pulse', sensor: 'sys:cpuPower', color: k.p.c1, auto: true, grid: false, seconds: 60, line: 1.5 }),
  ] },
  { id: 'pwr-bolt', name: tr("Raio de energia"), make: (k) => [
    anim(I(160, 58, { w: 76, h: 76, icon: 'bolt', color: k.p.c1, color2: k.p.c3 }), 'pulse'),
    anim(val(k, 160, 128, 'sys:sysPower', 46, { w: 260, weight: 900, fx: 'pulse', color: lin(k.p.c1, k.p.c2) }), 'pop'),
    B(160, 168, bar(k, { w: 240, h: 22, variant: 'eq', sensor: 'sys:sysPower', max: 800, radius: 2 })),
    V(84, 210, { w: 140, h: 20, sensor: 'sys:cpuPower', size: 14, weight: 700, align: 'center', color: k.p.text, font: k.f, label: 'CPU', labelPos: 'left', labelSize: 11, labelColor: k.p.muted, labelGap: 6 }),
    V(236, 210, { w: 140, h: 20, sensor: 'sys:gpuPower', size: 14, weight: 700, align: 'center', color: k.p.text, font: k.f, label: 'GPU', labelPos: 'left', labelSize: 11, labelColor: k.p.muted, labelGap: 6 }),
  ] },
  { id: 'pwr-layers', name: tr("Histórico da energia"), make: (k) => [
    head(k, 160, 18, tr("Consumo do computador"), { w: 260 }),
    val(k, 160, 52, 'sys:sysPower', 34, { w: 220, fx: 'roll', color: k.p.text }),
    G(160, 132, { w: 290, h: 92, variant: 'layers', sensor: 'sys:sysPower', color: k.p.c1, auto: true, seconds: 60, line: 2 }),
    metric(k, 84, 206, 'sys:cpuPower', 18, tr("Processador"), { w: 120, color: k.p.c1 }),
    metric(k, 236, 206, 'sys:gpuPower', 18, tr("Placa de vídeo"), { w: 120, color: k.p.c2 }),
  ] },
];

const BY_HW: Record<Exclude<HwKind, 'system'>, Layout[]> = { cpu: CPU, gpu: GPU, ram: RAM, cooling: COOL, storage: DISK, power: POWER };
const ORDER: Exclude<HwKind, 'system'>[] = ['cpu', 'gpu', 'ram', 'cooling', 'storage', 'power'];

// nomes dos modelos: seis de uma tela (um por composição), dois de duas telas e um de três telas
const NAMES: Record<Exclude<HwKind, 'system'>, string[]> = {
  cpu: [tr("Núcleo Hexagonal"), tr("Mapa dos Núcleos"), tr("Tacômetro"), tr("Mira do Processador"), tr("Calor e Energia"), tr("Termômetro Líquido"), tr("Processador em Dupla"), tr("Processador Turbo"), tr("Processador Completo")],
  gpu: [tr("Anel em 3D"), tr("Turbina"), tr("Relógios da Placa"), tr("Memória de Vídeo"), tr("Consumo da Placa"), tr("Pista Gamer"), tr("Placa em Dupla"), tr("Modo Jogo"), tr("Placa de Vídeo Completa")],
  ram: [tr("Chip de Memória"), tr("Blocos de Memória"), tr("Espiral"), tr("Tubos de Memória"), tr("Placar da Memória"), tr("Pentes em 3D"), tr("Memória em Dupla"), tr("Memória Viva"), tr("Memória Completa")],
  cooling: [tr("Esfera de Água"), tr("Coração da Bomba"), tr("Três Ventoinhas"), tr("Arco do Líquido"), tr("Osciloscópio Frio"), tr("Painel Polar"), tr("Fluxo Duplo"), tr("Circuito de Água"), tr("Refrigeração Completa")],
  storage: [tr("Radar do Disco"), tr("Leitura e Gravação"), tr("Espaço em Disco"), tr("Disco Quente"), tr("SSD em 3D"), tr("Mapa do Disco"), tr("Disco em Dupla"), tr("Arquivo Vivo"), tr("Discos Completos")],
  power: [tr("Consumo Total"), tr("Raios de Energia"), tr("Barras de Energia"), tr("Tensão e Consumo"), tr("Raio"), tr("Histórico da Energia"), tr("Energia em Dupla"), tr("Alta Tensão"), tr("Energia Completa")],
};
// transições que combinam com cada peça
const TRANS: Record<Exclude<HwKind, 'system'>, TransType[]> = {
  cpu: ['glitch', 'tilesFlip', 'cubeLeft', 'pixelate'], gpu: ['rgbSplit', 'shatter', 'carousel', 'zoomBlur'], ram: ['morph', 'blinds', 'flipX', 'dissolve'],
  cooling: ['ripple', 'ink', 'lumaWipe', 'swirl'], storage: ['bars', 'checker', 'cubeUp', 'stripes'], power: ['lightLeak', 'burn', 'crossZoom', 'clockWipe'],
};

export interface HwTemplate { id: string; name: string; screens: number; style: GalleryStyle; hw: HwKind; make: () => Project }

function sceneOf(hw: Exclude<HwKind, 'system'>, lay: Layout, palIdx: number, bgSpeed = 0.7): Scene {
  const p = PALS[hw][palIdx % PALS[hw].length];
  return makeScene(lay.name, lay.make({ p, f: p.font }), { color: p.bg1, color2: p.bg2, anim: p.bg, animC1: p.c1, animC2: p.c2, animSpeed: bgSpeed });
}
function project(name: string, scenes: Scene[], trans: TransType[]): Project {
  scenes.forEach((s, i) => { if (scenes.length > 1) s.transition = { type: trans[i % trans.length], ms: 900 }; });
  return { ...emptyProject(), name, scenes, defaultDuration: 8, defaultTransition: { type: trans[0], ms: 900 } };
}

/** Os modelos por peça: nove para cada uma das seis peças e três que passam por todas. */
export function hwTemplates(): HwTemplate[] {
  const out: HwTemplate[] = [];
  for (const hw of ORDER) {
    const lays = BY_HW[hw], names = NAMES[hw], tr0 = TRANS[hw];
    lays.forEach((lay, i) => {
      const pal = i % 3;
      out.push({ id: `hw-${hw}-${i}`, name: names[i], screens: 1, style: PALS[hw][pal].style, hw, make: () => project(names[i], [sceneOf(hw, lay, pal)], tr0) });
    });
    // dois modelos de duas telas e um de três, com composições e paletas diferentes em cada tela
    const combos: number[][] = [[0, 3], [5, 1], [2, 4, 0]];
    combos.forEach((idx, j) => {
      const name = names[6 + j], pal0 = j + 1;
      out.push({ id: `hw-${hw}-m${j}`, name, screens: idx.length, style: PALS[hw][pal0 % 3].style, hw, make: () => project(name, idx.map((li, n) => sceneOf(hw, lays[li], pal0 + n)), tr0) });
    });
  }
  // modelos que passam por todas as peças
  const tours: { id: string; name: string; pick: [Exclude<HwKind, 'system'>, number][] }[] = [
    { id: 'hw-tour-0', name: tr("Ronda pelas Peças"), pick: [['cpu', 0], ['gpu', 0], ['ram', 0], ['cooling', 0]] },
    { id: 'hw-tour-1', name: tr("Centro de Controle"), pick: [['cpu', 3], ['gpu', 5], ['ram', 4], ['storage', 0], ['power', 0]] },
    { id: 'hw-tour-2', name: tr("Computador Inteiro"), pick: [['cpu', 1], ['gpu', 1], ['ram', 3], ['cooling', 2], ['storage', 1], ['power', 2]] },
  ];
  tours.forEach((t, j) => out.push({
    id: t.id, name: t.name, screens: t.pick.length, style: j === 1 ? 'tech' : 'neon', hw: 'system',
    make: () => project(t.name, t.pick.map(([hw, li], n) => sceneOf(hw, BY_HW[hw][li], n + j)), ['cubeLeft', 'morph', 'glitch', 'ripple', 'lightLeak', 'carousel']),
  }));
  return out;
}
export const HW_ORDER: HwKind[] = [...ORDER, 'system'];
