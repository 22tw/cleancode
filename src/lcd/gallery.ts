// Acervo de modelos prontos da tela da bomba (o popup Modelos). São 60 modelos: 15 com uma tela, 15 com duas, 15 com três
// e 15 com quatro. Eles são montados a partir de três peças:
// - 22 composições de tela (LAYOUTS): cada uma mostra os sensores principais de um jeito próprio (dois medidores, número
//   gigante, cartões, gráficos, velocímetros, barras, líquido e bomba, consumo, peças em 3D, ícones, frequências etc.).
// - 16 paletas (PALS) em 8 estilos (duas por estilo), cada estilo com uma fonte própria.
// - Fundos animados, animações de entrada e transições que mudam de uma tela para outra.
// Dentro de um modelo, cada tela usa uma composição, uma paleta, um fundo e uma transição diferentes. As escolhas seguem
// contas fixas (sem sorteio), então o mesmo modelo sai sempre igual.
import { El, Scene, Project, makeEl, makeScene, applyPreset, emptyProject, TransType, RingEl, BarEl, GraphEl, SensorEl, TextEl, RectEl, ClockEl, IconEl, Model3DEl } from './model';
import { t as tr } from '../lib/i18n';

export type GalleryStyle = 'neon' | 'minimal' | 'tech' | 'gamer' | 'elegant' | 'nature' | 'vibrant' | 'retro';
export const STYLE_LABEL: Record<GalleryStyle, string> = {
  neon: tr("Neon"), minimal: tr("Minimalista"), tech: tr("Tecnológico"), gamer: tr("Gamer"), elegant: tr("Elegante"), nature: tr("Natureza"), vibrant: tr("Vibrante"), retro: tr("Retrô"),
};
const FONT: Record<GalleryStyle, string> = { neon: 'Bahnschrift', minimal: 'Segoe UI', tech: 'Consolas', gamer: 'Bahnschrift', elegant: 'Georgia', nature: 'Inter Variable', vibrant: 'Inter Variable', retro: 'Arial Black' };

interface Pal { c1: string; c2: string; c3: string; bg1: string; bg2: string; text: string; muted: string; track: string; style: GalleryStyle }
const PALS: Pal[] = [
  { c1: '#a855f7', c2: '#ec4899', c3: '#22d3ee', bg1: '#07010f', bg2: '#1a0b3d', text: '#faf5ff', muted: '#c4b5fd', track: 'rgba(168,85,247,0.15)', style: 'neon' },
  { c1: '#38bdf8', c2: '#818cf8', c3: '#e0f2fe', bg1: '#020617', bg2: '#0b1a33', text: '#f0f9ff', muted: '#93c5fd', track: 'rgba(56,189,248,0.14)', style: 'minimal' },
  { c1: '#22c55e', c2: '#a3e635', c3: '#4ade80', bg1: '#010a04', bg2: '#03200d', text: '#ecfdf5', muted: '#86efac', track: 'rgba(34,197,94,0.15)', style: 'tech' },
  { c1: '#f97316', c2: '#ef4444', c3: '#facc15', bg1: '#120402', bg2: '#2a0a05', text: '#fff7ed', muted: '#fdba74', track: 'rgba(249,115,22,0.16)', style: 'gamer' },
  { c1: '#facc15', c2: '#f59e0b', c3: '#fde68a', bg1: '#0c0a05', bg2: '#1f1607', text: '#fefce8', muted: '#fcd34d', track: 'rgba(250,204,21,0.14)', style: 'elegant' },
  { c1: '#06b6d4', c2: '#3b82f6', c3: '#a5f3fc', bg1: '#021018', bg2: '#062a3a', text: '#ecfeff', muted: '#67e8f9', track: 'rgba(6,182,212,0.15)', style: 'nature' },
  { c1: '#f472b6', c2: '#fb7185', c3: '#fbcfe8', bg1: '#14050c', bg2: '#2b0b1c', text: '#fdf2f8', muted: '#f9a8d4', track: 'rgba(244,114,182,0.15)', style: 'vibrant' },
  { c1: '#2dd4bf', c2: '#a78bfa', c3: '#f0abfc', bg1: '#030712', bg2: '#0f172a', text: '#f0fdfa', muted: '#99f6e4', track: 'rgba(45,212,191,0.14)', style: 'neon' },
  { c1: '#e5e7eb', c2: '#9ca3af', c3: '#ffffff', bg1: '#0a0a0a', bg2: '#1c1c1c', text: '#fafafa', muted: '#a1a1aa', track: 'rgba(255,255,255,0.10)', style: 'minimal' },
  { c1: '#ef4444', c2: '#dc2626', c3: '#fca5a5', bg1: '#0a0000', bg2: '#200404', text: '#fef2f2', muted: '#fca5a5', track: 'rgba(239,68,68,0.15)', style: 'gamer' },
  { c1: '#fb923c', c2: '#c026d3', c3: '#fde047', bg1: '#120414', bg2: '#2e0a2a', text: '#fff7ed', muted: '#f0abfc', track: 'rgba(251,146,60,0.15)', style: 'retro' },
  { c1: '#34d399', c2: '#10b981', c3: '#d1fae5', bg1: '#02110b', bg2: '#06261a', text: '#ecfdf5', muted: '#6ee7b7', track: 'rgba(52,211,153,0.15)', style: 'nature' },
  { c1: '#facc15', c2: '#22d3ee', c3: '#f43f5e', bg1: '#0b0b0f', bg2: '#1a1a24', text: '#fefce8', muted: '#67e8f9', track: 'rgba(250,204,21,0.13)', style: 'tech' },
  { c1: '#c4b5fd', c2: '#93c5fd', c3: '#f5f3ff', bg1: '#0d0b1a', bg2: '#1e1b3a', text: '#f5f3ff', muted: '#c4b5fd', track: 'rgba(196,181,253,0.14)', style: 'elegant' },
  { c1: '#22d3ee', c2: '#f472b6', c3: '#fde047', bg1: '#0b0420', bg2: '#24104a', text: '#fdf4ff', muted: '#f0abfc', track: 'rgba(34,211,238,0.15)', style: 'retro' },
  { c1: '#f43f5e', c2: '#8b5cf6', c3: '#facc15', bg1: '#13061a', bg2: '#2a0c3a', text: '#fff1f2', muted: '#fda4af', track: 'rgba(244,63,94,0.15)', style: 'vibrant' },
];

// fundos animados que combinam com cada estilo
const BGS: Record<GalleryStyle, string[]> = {
  neon: ['synthwave', 'nebula', 'beams', 'rings', 'plasma'], minimal: ['dots', 'grain', 'waves', 'stars', 'flow'], tech: ['matrix', 'circuit', 'binary', 'network', 'radar'],
  gamer: ['fire', 'heat', 'eq', 'spectrum', 'polys'], elegant: ['bokeh', 'aurora', 'orbit', 'stars', 'flow'], nature: ['waves', 'rain', 'ripples', 'dna', 'aurora'],
  vibrant: ['confetti', 'lava', 'plasma', 'bokeh', 'polys'], retro: ['synthwave', 'crt', 'tunnel', 'hex', 'spectrum'],
};
// transições profissionais que os modelos usam (uma diferente em cada troca de tela)
const TRANS: TransType[] = ['cubeLeft', 'morph', 'doors3d', 'dissolve', 'flipX', 'hexagons', 'lightLeak', 'carousel', 'ink', 'pageTurn', 'glitch', 'tilesFlip', 'clockWipe', 'swirl',
  'cubeUp', 'burn', 'curtain', 'rgbSplit', 'tunnel', 'shatter', 'blinds', 'crossZoom', 'heart', 'split', 'fold', 'ripple', 'stripes', 'tiltZoom', 'spiral', 'lumaWipe', 'flipY', 'bars', 'zoomBlur',
  'star', 'checker', 'rotateZoom', 'pixelate', 'diamond', 'dipBlack'];

// ---------- atalhos para criar elementos ----------
type Ctx = { p: Pal; f: string };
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
const grad = (c1: string, c2: string, a = 90) => `linear-gradient(${a}deg, ${c1} 0%, ${c2} 100%)`;
const hot = { warnAt: 75, warnColor: '#f59e0b', critAt: 88, critColor: '#ef4444' };
const lbl = (k: Ctx, cx: number, cy: number, text: string, size = 11, extra: Partial<TextEl> = {}) => T(cx, cy, { w: 140, h: size + 6, text, size, weight: 700, color: k.p.muted, align: 'center', font: k.f, spacing: 1.5, upper: true, ...extra });
const card = (k: Ctx, cx: number, cy: number, w: number, h: number) => S(cx, cy, { w, h, radius: 14, fill: 'rgba(255,255,255,0.06)', stroke: k.p.track.replace(/0\.\d+\)$/, '0.45)'), strokeW: 1 });

interface Layout { id: string; name: string; make: (k: Ctx) => El[] }
const LAYOUTS: Layout[] = [
  { id: 'duo', name: tr("Processador e placa de vídeo"), make: (k) => [
    anim(R(82, 100, { w: 124, h: 124, sensor: 'sys:cpuTemp', max: 100, label: 'CPU', color: grad(k.p.c1, k.p.c2), thickness: 12, track: k.p.track, valueColor: k.p.text, font: k.f, ...hot }), 'zoom'),
    anim(R(238, 100, { w: 124, h: 124, sensor: 'sys:gpuTemp', max: 100, label: 'GPU', color: grad(k.p.c2, k.p.c3), thickness: 12, track: k.p.track, valueColor: k.p.text, font: k.f, ...hot }), 'zoom'),
    V(82, 190, { w: 130, h: 26, sensor: 'sys:cpuLoad', size: 18, weight: 700, align: 'center', color: k.p.muted, font: k.f }),
    V(238, 190, { w: 130, h: 26, sensor: 'sys:gpuLoad', size: 18, weight: 700, align: 'center', color: k.p.muted, font: k.f }),
    C(160, 222, { w: 120, h: 20, size: 13, weight: 500, color: k.p.muted, font: k.f, align: 'center' }),
  ] },
  { id: 'heroCpu', name: tr("Processador em destaque"), make: (k) => [
    anim(I(40, 36, { w: 44, h: 44, icon: 'cpu', color: k.p.c1, color2: k.p.c2 }), 'pulse'),
    lbl(k, 160, 50, tr("Processador"), 13),
    anim(V(160, 112, { w: 260, h: 90, sensor: 'sys:cpuTemp', size: 82, weight: 800, align: 'center', color: grad(k.p.c1, k.p.c2), font: k.f, ...hot }), 'pop'),
    B(160, 178, { w: 230, h: 10, sensor: 'sys:cpuLoad', color: grad(k.p.c1, k.p.c2), track: k.p.track, radius: 5 }),
    V(160, 204, { w: 200, h: 22, sensor: 'sys:cpuLoad', size: 15, weight: 600, align: 'center', color: k.p.muted, font: k.f, label: '' }),
  ] },
  { id: 'heroGpu', name: tr("Placa de vídeo em destaque"), make: (k) => [
    anim(R(160, 116, { w: 196, h: 196, variant: 'segments', ticks: 34, sensor: 'sys:gpuLoad', max: 100, thickness: 14, color: grad(k.p.c2, k.p.c1), track: k.p.track, value: false, label: '' }), 'fade'),
    lbl(k, 160, 82, 'GPU', 14),
    anim(V(160, 118, { w: 160, h: 56, sensor: 'sys:gpuTemp', size: 48, weight: 800, align: 'center', color: k.p.text, font: k.f, ...hot }), 'zoom'),
    V(160, 154, { w: 160, h: 22, sensor: 'sys:gpuLoad', size: 15, weight: 600, align: 'center', color: k.p.muted, font: k.f }),
    V(160, 226, { w: 220, h: 20, sensor: 'sys:gpuPower', size: 13, weight: 600, align: 'center', color: k.p.c3, font: k.f, decimals: 0 }),
  ] },
  { id: 'quad', name: tr("Quatro cartões"), make: (k) => {
    const cards: [number, number, string, string, string][] = [[84, 64, tr("Processador"), 'sys:cpuTemp', 'cpu'], [236, 64, tr("Placa de vídeo"), 'sys:gpuTemp', 'gpu'], [84, 176, tr("Memória"), 'sys:ramPct', 'ram'], [236, 176, tr("Líquido"), 'sys:liquid', 'drop']];
    return cards.flatMap(([cx, cy, name, sensor, icon], i) => [
      card(k, cx, cy, 144, 100),
      I(cx - 50, cy - 26, { w: 26, h: 26, icon, color: i % 2 ? k.p.c2 : k.p.c1, color2: k.p.c3 }),
      lbl(k, cx + 10, cy - 26, name, 9, { w: 100, align: 'left' }),
      anim(V(cx, cy + 14, { w: 130, h: 44, sensor, size: 34, weight: 800, align: 'center', color: i % 2 ? k.p.c2 : k.p.c1, font: k.f, ...hot }), i % 2 ? 'slideL' : 'slideR'),
    ]);
  } },
  { id: 'graphs', name: tr("Gráficos ao vivo"), make: (k) => [
    lbl(k, 60, 22, 'CPU', 13, { w: 100, align: 'left', color: k.p.c1 }),
    V(262, 22, { w: 100, h: 22, sensor: 'sys:cpuTemp', size: 16, align: 'right', color: k.p.text, font: k.f }),
    G(160, 70, { w: 300, h: 70, sensor: 'sys:cpuLoad', color: k.p.c1, variant: 'area', seconds: 60 }),
    lbl(k, 60, 132, 'GPU', 13, { w: 100, align: 'left', color: k.p.c2 }),
    V(262, 132, { w: 100, h: 22, sensor: 'sys:gpuTemp', size: 16, align: 'right', color: k.p.text, font: k.f }),
    G(160, 182, { w: 300, h: 70, sensor: 'sys:gpuLoad', color: k.p.c2, variant: 'line', seconds: 60 }),
  ] },
  { id: 'clock', name: tr("Relógio grande"), make: (k) => [
    anim(C(160, 96, { w: 300, h: 92, size: 80, weight: 800, align: 'center', color: grad(k.p.c1, k.p.c3), font: k.f }), 'fade'),
    anim(C(160, 152, { w: 300, h: 26, size: 17, weight: 500, align: 'center', color: k.p.muted, format: 'full', font: k.f }), 'slideU'),
    B(160, 194, { w: 200, h: 6, sensor: 'sys:cpuLoad', color: grad(k.p.c1, k.p.c2), track: k.p.track, radius: 3 }),
    V(160, 216, { w: 200, h: 18, sensor: 'sys:cpuTemp', size: 12, weight: 600, align: 'center', color: k.p.muted, font: k.f, label: '' }),
  ] },
  { id: 'speedo', name: tr("Velocímetros"), make: (k) => [
    anim(R(84, 106, { w: 140, h: 140, variant: 'needle', ticks: 10, sensor: 'sys:cpuLoad', max: 100, thickness: 10, color: grad(k.p.c1, k.p.c2), track: k.p.track, valueColor: k.p.text, label: 'CPU', font: k.f }), 'zoom'),
    anim(R(236, 106, { w: 140, h: 140, variant: 'needle', ticks: 10, sensor: 'sys:gpuLoad', max: 100, thickness: 10, color: grad(k.p.c2, k.p.c3), track: k.p.track, valueColor: k.p.text, label: 'GPU', font: k.f }), 'zoom'),
    V(84, 200, { w: 130, h: 24, sensor: 'sys:cpuTemp', size: 17, weight: 700, align: 'center', color: k.p.c1, font: k.f, ...hot }),
    V(236, 200, { w: 130, h: 24, sensor: 'sys:gpuTemp', size: 17, weight: 700, align: 'center', color: k.p.c2, font: k.f, ...hot }),
  ] },
  { id: 'vbars', name: tr("Barras verticais"), make: (k) => {
    const cols: [string, string][] = [['CPU', 'sys:cpuLoad'], ['GPU', 'sys:gpuLoad'], ['RAM', 'sys:ramPct'], ['VRAM', 'sys:vramPct']];
    return cols.flatMap(([name, sensor], i) => {
      const cx = 52 + i * 72, c = [k.p.c1, k.p.c2, k.p.c3, k.p.c1][i];
      return [anim(B(cx, 112, { w: 26, h: 140, sensor, vertical: true, color: grad(c, k.p.c2, 0), track: k.p.track, radius: 8, segments: i % 2 ? 12 : 0 }), 'slideU'),
        V(cx, 200, { w: 70, h: 22, sensor, size: 15, weight: 700, align: 'center', color: c, font: k.f }),
        lbl(k, cx, 222, name, 10, { w: 70 })];
    });
  } },
  { id: 'liquid', name: tr("Líquido e bomba"), make: (k) => [
    anim(I(70, 110, { w: 110, h: 110, icon: 'pump', color: k.p.c1, color2: k.p.c2, sensor: 'sys:pumpRpm', min: 0, max: 3500 }), 'zoom'),
    lbl(k, 220, 52, tr("Líquido"), 13),
    anim(V(220, 98, { w: 170, h: 64, sensor: 'sys:liquid', size: 56, weight: 800, align: 'center', color: grad(k.p.c1, k.p.c3), font: k.f, decimals: 1 }), 'pop'),
    I(168, 160, { w: 26, h: 26, icon: 'drop', color: k.p.c1, color2: k.p.c3 }),
    V(232, 160, { w: 120, h: 22, sensor: 'sys:pumpRpm', size: 16, weight: 700, align: 'left', color: k.p.muted, font: k.f }),
    B(160, 214, { w: 260, h: 8, sensor: 'sys:liquid', min: 20, max: 50, color: grad(k.p.c1, k.p.c2), track: k.p.track, radius: 4 }),
  ] },
  { id: 'power', name: tr("Consumo de energia"), make: (k) => [
    anim(I(160, 52, { w: 70, h: 70, icon: 'bolt', color: k.p.c1, color2: k.p.c3 }), 'pulse'),
    lbl(k, 86, 118, 'CPU', 12), lbl(k, 234, 118, 'GPU', 12),
    anim(V(86, 150, { w: 140, h: 44, sensor: 'sys:cpuPower', size: 34, weight: 800, align: 'center', color: k.p.c1, font: k.f, decimals: 0 }), 'slideR'),
    anim(V(234, 150, { w: 140, h: 44, sensor: 'sys:gpuPower', size: 34, weight: 800, align: 'center', color: k.p.c2, font: k.f, decimals: 0 }), 'slideL'),
    B(86, 192, { w: 120, h: 8, sensor: 'sys:cpuPower', max: 250, color: grad(k.p.c1, k.p.c3), track: k.p.track, radius: 4 }),
    B(234, 192, { w: 120, h: 8, sensor: 'sys:gpuPower', max: 400, color: grad(k.p.c2, k.p.c3), track: k.p.track, radius: 4 }),
  ] },
  { id: 'gpu3d', name: tr("Placa de vídeo em 3D"), make: (k) => [
    anim(M(160, 82, { w: 280, h: 130, model: 'gpucard', color2: k.p.c1, sensor: 'sys:gpuFanRpm', view: 'front' }), 'fade'),
    V(64, 182, { w: 110, h: 30, sensor: 'sys:gpuTemp', size: 24, weight: 800, align: 'center', color: k.p.c1, font: k.f, ...hot }),
    V(160, 182, { w: 100, h: 30, sensor: 'sys:gpuLoad', size: 24, weight: 800, align: 'center', color: k.p.text, font: k.f }),
    V(258, 182, { w: 120, h: 30, sensor: 'sys:gpuMHz', size: 20, weight: 700, align: 'center', color: k.p.c2, font: k.f }),
    lbl(k, 64, 210, tr("Temperatura"), 9, { w: 110 }), lbl(k, 160, 210, tr("Uso"), 9, { w: 100 }), lbl(k, 258, 210, tr("Frequência"), 9, { w: 120 }),
  ] },
  { id: 'pump3d', name: tr("Bomba em 3D"), make: (k) => [
    anim(M(96, 120, { w: 170, h: 170, model: 'pump', color2: k.p.c1, sensor: 'sys:pumpRpm', view: 'angle' }), 'zoom'),
    lbl(k, 240, 66, tr("Líquido"), 12, { w: 130 }),
    V(240, 100, { w: 140, h: 48, sensor: 'sys:liquid', size: 40, weight: 800, align: 'center', color: k.p.c1, font: k.f, decimals: 1 }),
    lbl(k, 240, 146, tr("Bomba"), 12, { w: 130 }),
    V(240, 176, { w: 140, h: 30, sensor: 'sys:pumpRpm', size: 22, weight: 700, align: 'center', color: k.p.c2, font: k.f }),
  ] },
  { id: 'icons', name: tr("Ícones animados"), make: (k) => {
    const it: [string, string, string][] = [['cpu', 'sys:cpuTemp', 'CPU'], ['gpu', 'sys:gpuTemp', 'GPU'], ['ram', 'sys:ramPct', 'RAM'], ['fan', 'sys:fanRpm', 'FAN']];
    return it.flatMap(([icon, sensor, name], i) => {
      const cx = 44 + i * 77, c = i % 2 ? k.p.c2 : k.p.c1;
      return [anim(I(cx, 92, { w: 60, h: 60, icon, color: c, color2: k.p.c3, sensor: icon === 'fan' ? 'sys:fanRpm' : '', min: 0, max: 2500 }), i % 2 ? 'float' : 'pulse'),
        V(cx, 150, { w: 76, h: 26, sensor, size: 17, weight: 800, align: 'center', color: k.p.text, font: k.f, ...hot }),
        lbl(k, cx, 176, name, 10, { w: 76 })];
    }).concat([C(160, 220, { w: 140, h: 20, size: 13, weight: 500, align: 'center', color: k.p.muted, font: k.f })]);
  } },
  { id: 'trio', name: tr("Três medidores"), make: (k) => {
    const it: [string, string][] = [['CPU', 'sys:cpuLoad'], ['GPU', 'sys:gpuLoad'], ['RAM', 'sys:ramPct']];
    return [lbl(k, 160, 30, tr("Uso do sistema"), 13, { w: 220 }), ...it.flatMap(([name, sensor], i) => [
      anim(R(60 + i * 100, 120, { w: 88, h: 88, variant: i === 1 ? 'dot' : 'arc', sensor, max: 100, thickness: 9, color: grad([k.p.c1, k.p.c2, k.p.c3][i], k.p.c2), track: k.p.track, valueColor: k.p.text, label: name, font: k.f }), 'pop'),
    ]), B(160, 200, { w: 260, h: 6, sensor: 'sys:cpuTemp', max: 100, color: grad(k.p.c1, k.p.c3), track: k.p.track, radius: 3 })];
  } },
  { id: 'minimal', name: tr("Texto limpo"), make: (k) => {
    const rows: [string, string][] = [[tr("Processador"), 'sys:cpuTemp'], [tr("Placa de vídeo"), 'sys:gpuTemp'], [tr("Memória"), 'sys:ramPct'], [tr("Líquido"), 'sys:liquid']];
    return rows.flatMap(([name, sensor], i) => {
      const cy = 42 + i * 52;
      return [T(96, cy, { w: 170, h: 24, text: name, size: 16, weight: 400, color: k.p.muted, font: k.f }),
        anim(V(250, cy, { w: 120, h: 30, sensor, size: 24, weight: 300, align: 'right', color: k.p.text, font: k.f }), 'fade'),
        S(160, cy + 22, { w: 290, h: 1, fill: k.p.track.replace(/0\.\d+\)$/, '0.4)'), radius: 0 })];
    });
  } },
  { id: 'freqs', name: tr("Frequências"), make: (k) => {
    const it: [string, string, number][] = [[tr("Processador"), 'sys:cpuMHz', 6000], [tr("Placa de vídeo"), 'sys:gpuMHz', 3000], [tr("Memória"), 'sys:ramMHz', 4000]];
    return [anim(I(36, 36, { w: 40, h: 40, icon: 'rpm', color: k.p.c1, color2: k.p.c2, sensor: 'sys:cpuLoad', min: 0, max: 100 }), 'fade'), lbl(k, 150, 36, tr("Frequências"), 13, { w: 160, align: 'left' }),
      ...it.flatMap(([name, sensor, max], i) => {
        const cy = 86 + i * 54, c = [k.p.c1, k.p.c2, k.p.c3][i];
        return [T(70, cy - 10, { w: 120, h: 18, text: name, size: 12, weight: 600, color: k.p.muted, font: k.f }),
          V(250, cy - 10, { w: 120, h: 22, sensor, size: 16, weight: 800, align: 'right', color: c, font: k.f }),
          anim(B(160, cy + 10, { w: 280, h: 8, sensor, max, color: grad(c, k.p.c2), track: k.p.track, radius: 4 }), 'slideR')];
      })];
  } },
  { id: 'fans', name: tr("Ventoinhas"), make: (k) => [
    anim(M(86, 112, { w: 136, h: 136, model: 'fan', color2: k.p.c1, sensor: 'sys:fanRpm', view: 'front' }), 'zoom'),
    lbl(k, 236, 52, tr("Gabinete"), 10, { w: 130 }), V(236, 74, { w: 140, h: 28, sensor: 'sys:fanRpm', size: 21, weight: 800, align: 'center', color: k.p.c1, font: k.f }),
    lbl(k, 236, 112, 'GPU', 10, { w: 130 }), V(236, 134, { w: 140, h: 28, sensor: 'sys:gpuFanRpm', size: 21, weight: 800, align: 'center', color: k.p.c2, font: k.f }),
    lbl(k, 236, 172, tr("Bomba"), 10, { w: 130 }), V(236, 194, { w: 140, h: 28, sensor: 'sys:pumpRpm', size: 21, weight: 800, align: 'center', color: k.p.c3, font: k.f }),
  ] },
  { id: 'battery', name: tr("Memórias"), make: (k) => [
    lbl(k, 160, 34, tr("Memória"), 13, { w: 200 }),
    anim(B(160, 74, { w: 240, h: 42, variant: 'battery', sensor: 'sys:ramPct', color: grad(k.p.c1, k.p.c2), track: k.p.track, radius: 8 }), 'slideR'),
    V(160, 112, { w: 220, h: 24, sensor: 'sys:ramUsed', size: 16, weight: 700, align: 'center', color: k.p.text, font: k.f, decimals: 1 }),
    lbl(k, 160, 144, tr("Memória de vídeo"), 13, { w: 200 }),
    anim(B(160, 184, { w: 240, h: 42, variant: 'battery', sensor: 'sys:vramPct', color: grad(k.p.c2, k.p.c3), track: k.p.track, radius: 8 }), 'slideL'),
    V(160, 222, { w: 220, h: 22, sensor: 'sys:vramPct', size: 15, weight: 700, align: 'center', color: k.p.muted, font: k.f }),
  ] },
  { id: 'heartbeat', name: tr("Carga ao vivo"), make: (k) => [
    lbl(k, 160, 40, tr("Carga do processador"), 13, { w: 260 }),
    anim(V(160, 104, { w: 260, h: 90, sensor: 'sys:cpuLoad', size: 84, weight: 900, align: 'center', color: k.p.text, font: k.f }), 'pop'),
    G(160, 178, { w: 280, h: 40, sensor: 'sys:cpuLoad', color: k.p.c1, variant: 'line', seconds: 30, grid: false }),
    V(90, 218, { w: 120, h: 20, sensor: 'sys:cpuTemp', size: 14, weight: 600, align: 'center', color: k.p.c1, font: k.f }),
    V(230, 218, { w: 120, h: 20, sensor: 'sys:cpuMHz', size: 14, weight: 600, align: 'center', color: k.p.c2, font: k.f }),
  ] },
  { id: 'thermo', name: tr("Termômetros"), make: (k) => [
    anim(B(70, 112, { w: 44, h: 170, variant: 'thermo', vertical: true, sensor: 'sys:cpuTemp', max: 100, color: grad(k.p.c1, k.p.c2, 0), track: k.p.track, radius: 10 }), 'slideU'),
    anim(B(250, 112, { w: 44, h: 170, variant: 'thermo', vertical: true, sensor: 'sys:gpuTemp', max: 100, color: grad(k.p.c2, k.p.c3, 0), track: k.p.track, radius: 10 }), 'slideU'),
    lbl(k, 160, 60, 'CPU', 12, { w: 100, color: k.p.c1 }),
    V(160, 90, { w: 120, h: 36, sensor: 'sys:cpuTemp', size: 28, weight: 800, align: 'center', color: k.p.text, font: k.f, ...hot }),
    lbl(k, 160, 140, 'GPU', 12, { w: 100, color: k.p.c2 }),
    V(160, 170, { w: 120, h: 36, sensor: 'sys:gpuTemp', size: 28, weight: 800, align: 'center', color: k.p.text, font: k.f, ...hot }),
  ] },
  { id: 'dash', name: tr("Painel compacto"), make: (k) => [
    R(56, 60, { w: 84, h: 84, sensor: 'sys:cpuTemp', max: 100, thickness: 8, color: grad(k.p.c1, k.p.c2), track: k.p.track, valueColor: k.p.text, label: 'CPU', font: k.f, ...hot }),
    R(56, 160, { w: 84, h: 84, sensor: 'sys:gpuTemp', max: 100, thickness: 8, color: grad(k.p.c2, k.p.c3), track: k.p.track, valueColor: k.p.text, label: 'GPU', font: k.f, ...hot }),
    card(k, 210, 64, 196, 96), G(210, 76, { w: 180, h: 54, sensor: 'sys:cpuLoad', color: k.p.c1, variant: 'bars', seconds: 30, grid: false }),
    lbl(k, 150, 28, tr("Uso"), 9, { w: 60, align: 'left' }),
    B(210, 136, { w: 190, h: 8, sensor: 'sys:ramPct', color: grad(k.p.c2, k.p.c3), track: k.p.track, radius: 4 }),
    V(210, 158, { w: 190, h: 20, sensor: 'sys:ramPct', size: 13, weight: 700, align: 'center', color: k.p.muted, font: k.f, label: '' }),
    anim(C(210, 206, { w: 190, h: 40, size: 34, weight: 800, align: 'center', color: k.p.text, font: k.f }), 'fade'),
  ] },
  { id: 'arc', name: tr("Arco em destaque"), make: (k) => [
    anim(R(160, 116, { w: 210, h: 210, variant: 'dot', sensor: 'sys:cpuTemp', max: 100, thickness: 12, sweep: 260, color: grad(k.p.c1, k.p.c3), track: k.p.track, valueColor: k.p.text, label: tr("Processador"), font: k.f, ...hot }), 'zoom'),
    V(60, 222, { w: 110, h: 22, sensor: 'sys:gpuTemp', size: 15, weight: 700, align: 'center', color: k.p.c2, font: k.f, label: '' }),
    V(260, 222, { w: 110, h: 22, sensor: 'sys:liquid', size: 15, weight: 700, align: 'center', color: k.p.c3, font: k.f, label: '', decimals: 1 }),
  ] },
];

// nomes dos 60 modelos (15 por quantidade de telas)
const NAMES: string[][] = [
  [tr("Painel Neon"), tr("Gelo Ártico"), tr("Código Verde"), tr("Brasa"), tr("Ouro Real"), tr("Maré Alta"), tr("Flor de Cerejeira"), tr("Aurora Boreal"), tr("Grafite"), tr("Modo Ataque"), tr("Pôr do Sol"), tr("Hortelã"), tr("Cidade Cyber"), tr("Lavanda"), tr("Núcleo Quente")],
  [tr("Dupla Neon"), tr("Noite Polar"), tr("Terminal"), tr("Vulcão"), tr("Coroa"), tr("Profundezas"), tr("Primavera"), tr("Céu Estrelado"), tr("Preto e Branco"), tr("Arena"), tr("Anos 80"), tr("Floresta"), tr("Circuito Amarelo"), tr("Seda"), tr("Turbo")],
  [tr("Trilogia Neon"), tr("Cristal"), tr("Matriz"), tr("Inferno"), tr("Tesouro"), tr("Oceano Aberto"), tr("Jardim Rosa"), tr("Galáxia"), tr("Estúdio"), tr("Campeonato"), tr("Fita Cassete"), tr("Selva"), tr("Hacker"), tr("Nuvem Lilás"), tr("Laboratório")],
  [tr("Quarteto Neon"), tr("Iceberg"), tr("Servidor"), tr("Forja"), tr("Palácio"), tr("Recife"), tr("Festival"), tr("Nebulosa"), tr("Galeria"), tr("Torneio"), tr("Fliperama"), tr("Natureza Viva"), tr("Rede Neural"), tr("Sonho"), tr("Estação Espacial")],
];

export interface GalleryTemplate { id: string; name: string; screens: number; style: GalleryStyle; make: () => Project }

/** Os 60 modelos do acervo. */
export function galleryTemplates(): GalleryTemplate[] {
  const out: GalleryTemplate[] = [];
  const L = LAYOUTS.length, P = PALS.length;
  for (let n = 1; n <= 4; n++) for (let k = 0; k < 15; k++) {
    const idx = (n - 1) * 15 + k;
    const pal0 = (k + n * 2) % P;
    // composições diferentes em cada tela: passo 5 numa lista de 22 nunca repete dentro do modelo
    const layouts = Array.from({ length: n }, (_, i) => LAYOUTS[(idx * 7 + i * 5 + n) % L]);
    const name = NAMES[n - 1][k];
    const style = PALS[pal0].style;
    out.push({
      id: `g${n}-${k}`, name, screens: n, style,
      make: () => {
        const scenes: Scene[] = layouts.map((lay, i) => {
          const pal = PALS[(pal0 + i * 4) % P], f = FONT[pal.style], bgs = BGS[pal.style];
          const sc = makeScene(lay.name, lay.make({ p: pal, f }), {
            color: pal.bg1, color2: pal.bg2, anim: bgs[(idx + i * 2) % bgs.length], animC1: pal.c1, animC2: pal.c2, animSpeed: 0.8 + ((idx + i) % 3) * 0.2,
          });
          if (i > 0) sc.transition = { type: TRANS[(idx * 3 + i * 7) % TRANS.length], ms: 900 };
          return sc;
        });
        const p: Project = { ...emptyProject(), name, scenes, defaultDuration: 8, defaultTransition: { type: TRANS[(idx * 5) % TRANS.length], ms: 900 } };
        // a primeira tela entra com a transição da última troca (quando o projeto volta ao começo)
        if (scenes.length > 1) scenes[0].transition = { type: TRANS[(idx * 3 + 4) % TRANS.length], ms: 900 };
        return p;
      },
    });
  }
  return out;
}
export const LAYOUT_COUNT = LAYOUTS.length;
