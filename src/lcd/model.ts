// Modelo do projeto da tela da bomba.
// - Um projeto tem várias telas, que se revezam na bomba. Cada tela dura o tempo padrão do projeto ou um tempo próprio,
//   e entra com a transição padrão do projeto ou com uma transição própria.
// - Cada tela tem um fundo e uma lista de elementos, desenhados de trás para a frente.
// - Um elemento pode ter quadros-chave: em cada quadro-chave ficam a posição, a escala, a rotação e a opacidade naquele
//   segundo da tela. Entre dois quadros-chave, o valor muda aos poucos, com a suavização escolhida.
// O mesmo modelo serve o editor (src/pages/PumpScreen.tsx) e a janela escondida que envia os quadros (RenderHost.tsx).
import { t as tr } from '../lib/i18n';
import { MORE_TRANS, MORE_GROUP_LABEL, TRANS_GROUP_ORDER, type MoreTrans, type TransGroup } from './transCatalog';
import type { RingMore } from './gauges';
import type { BarMore } from './bars';
import type { GraphMore } from './graphs';
import type { ShapeMore } from './shapes';
export { TRANS_GROUP_ORDER, type TransGroup };

export type ElType = 'text' | 'sensor' | 'ring' | 'bar' | 'graph' | 'image' | 'clock' | 'rect' | 'icon' | 'model3d';
export type Align = 'left' | 'center' | 'right';
export type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'back' | 'hold';
export type LoopMode = 'none' | 'loop' | 'pingpong';

export interface Key { id: string; t: number; x: number; y: number; scale: number; rot: number; opacity: number; ease: Ease }
export interface Anim { keys: Key[]; loop: LoopMode; preset?: string }

export interface ElBase {
  id: string; type: ElType; name: string;
  x: number; y: number; w: number; h: number; rot: number; opacity: number;
  hidden?: boolean; locked?: boolean; anim?: Anim;
  /** brilho em volta do elemento (efeito neon): cor e intensidade em pixels. Sem cor, não há brilho. */
  glow?: string; glowBlur?: number;
  /** grupo (Ctrl + G): elementos com o mesmo valor são selecionados e movidos juntos */
  group?: string;
  /** cores por faixa de valor (medidor, barra e valor do sensor): a partir de warnAt usa warnColor; a partir de critAt, critColor.
   *  0 desliga a faixa. */
  warnAt?: number; warnColor?: string; critAt?: number; critColor?: string;
}
export interface TextStyle {
  font: string; size: number; weight: number; color: string; align: Align; shadow: boolean; italic?: boolean;
  /** espaçamento entre letras (px), tudo em maiúsculas e contorno (cor ou degradê, espessura em px) */
  spacing?: number; upper?: boolean; outline?: string; outlineW?: number;
  /** caixa das letras (maiúsculas, minúsculas, primeira letra de cada palavra, versalete), sublinhado e tachado */
  case?: '' | 'upper' | 'lower' | 'title' | 'small'; underline?: boolean; strike?: boolean;
  /** efeito animado do texto (ver textfx.ts), a velocidade dele e a cor de apoio (cursor, brilho, sombra e placas) */
  fx?: string; fxSpeed?: number; fxColor?: string;
}
export interface TextEl extends ElBase, TextStyle { type: 'text'; text: string }
export interface SensorEl extends ElBase, TextStyle {
  type: 'sensor'; sensor: string; decimals: number; unit: boolean; label: string; labelColor: string; labelSize: number;
  /** lugar da legenda (em cima, embaixo, antes ou depois do valor), alinhamento, fonte, peso e distância até o valor (px) */
  labelPos?: 'top' | 'bottom' | 'left' | 'right'; labelAlign?: Align; labelFont?: string; labelWeight?: number; labelGap?: number;
}
export type RingVariant = 'arc' | 'segments' | 'needle' | 'dot' | RingMore;
export type BarVariant = 'solid' | 'thermo' | 'battery' | BarMore;
export type GraphVariant = 'area' | 'line' | 'bars' | 'step' | 'dots' | GraphMore;
export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'ring' | ShapeMore;
export interface RingEl extends ElBase { type: 'ring'; variant: RingVariant; ticks: number; sensor: string; min: number; max: number; thickness: number; color: string; color2: string; track: string; sweep: number; value: boolean; valueColor: string; font: string; decimals: number; label: string;
  /** lados do medidor em polígono (3 a 12) */
  sides?: number }
export interface BarEl extends ElBase { type: 'bar'; variant: BarVariant; sensor: string; min: number; max: number; color: string; color2: string; track: string; radius: number; vertical: boolean; segments: number }
export interface GraphEl extends ElBase { type: 'graph'; variant: GraphVariant; sensor: string; min: number; max: number; auto: boolean; color: string; fill: boolean; line: number; seconds: number; grid: boolean }
export interface ImageEl extends ElBase { type: 'image'; media: string; fit: 'cover' | 'contain' | 'fill'; radius: number; speed: number }
export interface ClockEl extends ElBase, TextStyle { type: 'clock'; format: 'HH:mm' | 'HH:mm:ss' | 'date' | 'weekday' | 'full' }
export interface RectEl extends ElBase { type: 'rect'; shape: ShapeKind; fill: string; fill2: string; radius: number; stroke: string; strokeW: number; angle: number; dashed?: boolean;
  /** lados do polígono ou pontas da estrela (3 a 12) */
  sides?: number }
/** Ícone animado (ver icons.ts): duas cores, velocidade e, se quiser, um sensor que controla o giro ou o nível. */
export interface IconEl extends ElBase { type: 'icon'; icon: string; color: string; color2: string; speed: number; sensor: string; min: number; max: number }
/** Peça em 3D (ver models3d.ts): cor do corpo ('' = original), cor do LED, sensor de rotação e ângulo da câmera. */
export interface Model3DEl extends ElBase { type: 'model3d'; model: string; color: string; color2: string; sensor: string; view: 'front' | 'angle' | 'turn'; speed: number }
export type El = TextEl | SensorEl | RingEl | BarEl | GraphEl | ImageEl | ClockEl | RectEl | IconEl | Model3DEl;

export type TransType = 'none' | 'fade' | 'slideLeft' | 'slideRight' | 'slideUp' | 'slideDown' | 'push' | 'zoom' | 'wipe' | 'circle' | 'blur'
  | 'cubeLeft' | 'cubeUp' | 'flipX' | 'flipY' | 'doors3d' | 'carousel' | 'fold' | 'tiltZoom' | 'pageTurn' | 'tilesFlip' | 'tunnel' | 'rotateZoom' | 'dissolve' | 'burn' | 'pixelate' | 'lumaWipe' | 'ink' | 'glitch' | 'rgbSplit' | 'ripple' | 'swirl' | 'lightLeak' | 'dipBlack' | 'zoomBlur' | 'crossZoom' | 'heart' | 'star' | 'diamond' | 'hexagons' | 'clockWipe' | 'blinds' | 'checker' | 'stripes' | 'split' | 'curtain' | 'shatter' | 'bars' | 'spiral' | 'morph' | MoreTrans;
export interface Transition { type: TransType; ms: number }
export interface Background {
  color: string; color2: string; media: string; fit: 'cover' | 'contain' | 'fill'; dim: number;
  /** fundo animado (ver backgrounds.ts): id, duas cores, velocidade e se acelera com a carga do processador */
  anim?: string; animC1?: string; animC2?: string; animSpeed?: number; animReact?: boolean;
}

export interface Scene {
  id: string; name: string;
  /** null: usa a duração padrão do projeto */
  duration: number | null;
  /** null: usa a transição padrão do projeto (é a transição com que esta tela entra) */
  transition: Transition | null;
  bg: Background;
  elements: El[];
}
export interface Project {
  version: 2; name: string; width: number; height: number;
  /** gira a imagem enviada: algumas bombas ficam montadas de lado ou de cabeça para baixo */
  rotate: 0 | 90 | 180 | 270;
  defaultDuration: number;
  defaultTransition: Transition;
  /** de quanto em quanto tempo os valores dos sensores mudam na tela (ms). As animações não dependem disso. */
  sensorRate?: number;
  scenes: Scene[];
  /** fontes importadas: o arquivo fica nas mídias, e a família registrada é "ccf-" mais o id do arquivo */
  fonts?: { id: string; family: string; name: string }[];
}

export const FONTS = ['Inter Variable', 'Segoe UI', 'Bahnschrift', 'Consolas', 'Impact', 'Georgia', 'Arial Black'];
export const uid = () => Math.random().toString(36).slice(2, 10);
const text: TextStyle = { font: 'Inter Variable', size: 22, weight: 600, color: '#ffffff', align: 'left', shadow: false };

export const TYPE_LABEL: Record<ElType, string> = {
  text: tr("Texto"), sensor: tr("Valor do sensor"), ring: tr("Medidor circular"), bar: tr("Barra"),
  graph: tr("Gráfico"), image: tr("Imagem ou GIF"), clock: tr("Relógio"), rect: tr("Forma"),
  icon: tr("Ícone animado"), model3d: tr("Peça em 3D"),
};
export const TRANS_LABEL: Record<TransType, string> = {
  none: tr("Corte seco"), fade: tr("Esmaecer"), slideLeft: tr("Deslizar para a esquerda"), slideRight: tr("Deslizar para a direita"),
  slideUp: tr("Deslizar para cima"), slideDown: tr("Deslizar para baixo"), push: tr("Empurrar"), zoom: tr("Zoom"),
  wipe: tr("Cortina"), circle: tr("Círculo"), blur: tr("Desfoque"),
  cubeLeft: tr("Cubo 3D para a esquerda"), cubeUp: tr("Cubo 3D para cima"), flipX: tr("Virar a carta"), flipY: tr("Virar a carta na vertical"), doors3d: tr("Portas que se abrem"), carousel: tr("Carrossel 3D"), fold: tr("Dobrar ao meio"), tiltZoom: tr("Inclinar para o fundo"), pageTurn: tr("Virar a página"), tilesFlip: tr("Mosaico que vira"), tunnel: tr("Túnel"), rotateZoom: tr("Giro com zoom"), dissolve: tr("Dissolver em grãos"), burn: tr("Queimar"), pixelate: tr("Pixelar"), lumaWipe: tr("Revelar pelo brilho"), ink: tr("Tinta se espalhando"), glitch: tr("Falha digital"), rgbSplit: tr("Separação de cores"), ripple: tr("Ondulação líquida"), swirl: tr("Redemoinho"), lightLeak: tr("Clarão de luz"), dipBlack: tr("Mergulho no preto"), zoomBlur: tr("Zoom com rastro"), crossZoom: tr("Zoom cruzado"), heart: tr("Coração"), star: tr("Estrela"), diamond: tr("Losango"), hexagons: tr("Colmeia"), clockWipe: tr("Ponteiro de relógio"), blinds: tr("Persianas"), checker: tr("Xadrez"), stripes: tr("Faixas diagonais"), split: tr("Abrir ao meio"), curtain: tr("Cortina de teatro"), shatter: tr("Vidro quebrando"), bars: tr("Barras alternadas"), spiral: tr("Espiral"), morph: tr("Metamorfose"),
  ...(Object.fromEntries(Object.entries(MORE_TRANS).map(([k, v]) => [k, v[1]])) as Record<MoreTrans, string>),
};
/** Grupos do seletor de transições (a ordem fica em transCatalog.ts). A metamorfose liga elemento com elemento. */
export const TRANS_GROUP_LABEL: Record<TransGroup, string> = { basic: tr("Básicas"), '3d': tr("Em 3D"), blend: tr("Mescla"), shape: tr("Formas"), morph: tr("Metamorfose"), ...MORE_GROUP_LABEL };
export const TRANS_GROUP: Record<TransType, TransGroup> = {
  none: 'basic', fade: 'basic', slideLeft: 'basic', slideRight: 'basic', slideUp: 'basic', slideDown: 'basic', push: 'basic', zoom: 'basic', wipe: 'basic', circle: 'basic', blur: 'basic',
  cubeLeft: '3d', cubeUp: '3d', flipX: '3d', flipY: '3d', doors3d: '3d', carousel: '3d', fold: '3d', tiltZoom: '3d', pageTurn: '3d', tilesFlip: 'mosaic', tunnel: '3d', rotateZoom: '3d', dissolve: 'blend', burn: 'elements', pixelate: 'mosaic', lumaWipe: 'blend', ink: 'elements', glitch: 'glitch', rgbSplit: 'glitch', ripple: 'distort', swirl: 'distort', lightLeak: 'light', dipBlack: 'light', zoomBlur: 'blurs', crossZoom: 'blend', heart: 'shape', star: 'shape', diamond: 'shape', hexagons: 'shape', clockWipe: 'shape', blinds: 'shape', checker: 'shape', stripes: 'shape', split: 'shape', curtain: 'shape', shatter: 'shape', bars: 'shape', spiral: 'shape', morph: 'morph',
  ...(Object.fromEntries(Object.entries(MORE_TRANS).map(([k, v]) => [k, v[0]])) as Record<MoreTrans, TransGroup>),
};
export const TRANS_ALL: TransType[] = Object.keys(TRANS_LABEL) as TransType[];
export const EASE_LABEL: Record<Ease, string> = {
  linear: tr("Constante"), easeIn: tr("Acelerando"), easeOut: tr("Freando"), easeInOut: tr("Suave"), back: tr("Com impulso"), hold: tr("Salto"),
};

/** Elemento novo com valores padrão, centralizado no ponto (cx, cy). */
export function makeEl(type: ElType, cx: number, cy: number, extra: Partial<El> = {}): El {
  const base = (w: number, h: number): ElBase => ({ id: uid(), type, name: TYPE_LABEL[type], x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h, rot: 0, opacity: 1 });
  let el: El;
  switch (type) {
    case 'text': el = { ...base(140, 34), ...text, type, text: tr("Texto") }; break;
    case 'sensor': el = { ...base(120, 44), ...text, size: 30, weight: 700, type, sensor: 'sys:cpuTemp', decimals: 0, unit: true, label: '', labelColor: '#a1a1aa', labelSize: 12 }; break;
    case 'ring': el = { ...base(110, 110), type, variant: 'arc', ticks: 0, sensor: 'sys:cpuLoad', min: 0, max: 100, thickness: 10, color: '#7c3aed', color2: '#22d3ee', track: 'rgba(255,255,255,0.12)', sweep: 270, value: true, valueColor: '#ffffff', font: 'Inter Variable', decimals: 0, label: 'CPU' }; break;
    case 'bar': el = { ...base(160, 14), type, variant: 'solid', sensor: 'sys:ramPct', min: 0, max: 100, color: '#22c55e', color2: '#a3e635', track: 'rgba(255,255,255,0.12)', radius: 7, vertical: false, segments: 0 }; break;
    case 'graph': el = { ...base(180, 60), type, variant: 'area', sensor: 'sys:cpuLoad', min: 0, max: 100, auto: false, color: '#38bdf8', fill: true, line: 2, seconds: 60, grid: true }; break;
    case 'image': el = { ...base(120, 120), type, media: '', fit: 'cover', radius: 0, speed: 1 }; break;
    case 'clock': el = { ...base(150, 44), ...text, size: 34, weight: 700, align: 'center', type, format: 'HH:mm' }; break;
    case 'rect': el = { ...base(120, 70), type, shape: 'rect', fill: 'rgba(255,255,255,0.08)', fill2: '', radius: 14, stroke: '', strokeW: 0, angle: 90 }; break;
    case 'icon': el = { ...base(80, 80), type, icon: 'fan', color: '#e5e7eb', color2: '#22d3ee', speed: 1, sensor: '', min: 0, max: 100 }; break;
    case 'model3d': el = { ...base(140, 140), type, model: 'pump', color: '', color2: '#22d3ee', sensor: 'sys:pumpRpm', view: 'angle', speed: 1 }; break;
  }
  const out = { ...el, ...extra } as El;
  // o tamanho pedido muda a largura ou a altura: centraliza de novo no ponto (cx, cy). Antes, o elemento ficava centrado
  // pelo tamanho padrão, e os modelos com várias peças saíam desalinhados.
  if (extra.x === undefined) out.x = Math.round(cx - out.w / 2);
  if (extra.y === undefined) out.y = Math.round(cy - out.h / 2);
  return out;
}

export const defaultBg = (): Background => ({ color: '#09090b', color2: '#1e1b4b', media: '', fit: 'cover', dim: 0 });
export function makeScene(name: string, elements: El[] = [], bg: Partial<Background> = {}): Scene {
  return { id: uid(), name, duration: null, transition: null, bg: { ...defaultBg(), ...bg }, elements };
}
export function emptyProject(width = 320, height = 240): Project {
  return { version: 2, name: tr("Meu projeto"), width, height, rotate: 0, defaultDuration: 10, defaultTransition: { type: 'fade', ms: 600 }, scenes: [makeScene(tr("Tela 1"))] };
}
export const sceneDuration = (p: Project, s: Scene) => Math.max(1, s.duration ?? p.defaultDuration);
export const sceneTransition = (p: Project, s: Scene) => s.transition ?? p.defaultTransition;

// ---------- quadros-chave ----------
const EASE: Record<Ease, (x: number) => number> = {
  linear: (x) => x,
  easeIn: (x) => x * x * x,
  easeOut: (x) => 1 - Math.pow(1 - x, 3),
  easeInOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  back: (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  hold: () => 0,
};
export interface Pose { x: number; y: number; scale: number; rot: number; opacity: number }
export const poseOf = (el: El): Pose => ({ x: el.x, y: el.y, scale: 1, rot: el.rot, opacity: el.opacity });
/** Tempo de uma animação repetida: "loop" recomeça, "pingpong" vai e volta. */
function loopTime(a: Anim, t: number) {
  const end = a.keys[a.keys.length - 1].t;
  if (a.loop === 'none' || end <= 0) return t;
  if (a.loop === 'loop') return t % end;
  const k = t % (end * 2);
  return k <= end ? k : end * 2 - k;
}
/** Posição, escala, rotação e opacidade do elemento no segundo t da tela. */
export function poseAt(el: El, t: number): Pose {
  const a = el.anim;
  if (!a || !a.keys.length) return poseOf(el);
  const keys = a.keys;
  const tt = loopTime(a, t);
  if (tt <= keys[0].t) return { ...keys[0] };
  const last = keys[keys.length - 1];
  if (tt >= last.t) return { ...last };
  let i = 0; while (i < keys.length - 1 && keys[i + 1].t < tt) i++;
  const k0 = keys[i], k1 = keys[i + 1];
  const p = EASE[k1.ease]((tt - k0.t) / Math.max(0.0001, k1.t - k0.t));
  const mix = (a: number, b: number) => a + (b - a) * p;
  return { x: mix(k0.x, k1.x), y: mix(k0.y, k1.y), scale: mix(k0.scale, k1.scale), rot: mix(k0.rot, k1.rot), opacity: mix(k0.opacity, k1.opacity) };
}
export const sortKeys = (keys: Key[]) => [...keys].sort((a, b) => a.t - b.t);
/** Grava a pose no quadro-chave do segundo t (troca o que está a menos de 0,05 segundo; senão cria um novo). */
export function setKey(el: El, t: number, pose: Partial<Pose>, ease: Ease = 'easeInOut'): El {
  const a = el.anim || { keys: [], loop: 'none' as LoopMode };
  const cur = poseAt(el, t);
  const near = a.keys.find((k) => Math.abs(k.t - t) < 0.05);
  const keys = near
    ? a.keys.map((k) => (k === near ? { ...k, ...pose } : k))
    : sortKeys([...a.keys, { id: uid(), t: Math.round(t * 100) / 100, ...cur, ...pose, ease }]);
  return { ...el, anim: { ...a, keys, preset: undefined } } as El;
}

/**
 * Muda a posição de um elemento animado sem criar quadro-chave: a diferença entre a pose nova e a pose atual (no segundo t)
 * é somada aos quadros-chave. Com only, só esses quadros-chave mudam; sem only, a animação inteira vai junto.
 */
export function shiftKeys(el: El, t: number, pose: Partial<Pose>, only?: string[]): El {
  if (!el.anim) return { ...el, ...pose } as El;
  const cur = poseAt(el, t);
  const dx = pose.x !== undefined ? pose.x - cur.x : 0, dy = pose.y !== undefined ? pose.y - cur.y : 0;
  const dr = pose.rot !== undefined ? pose.rot - cur.rot : 0, dop = pose.opacity !== undefined ? pose.opacity - cur.opacity : 0;
  const ks = pose.scale !== undefined && cur.scale ? pose.scale / cur.scale : 1;
  const keys = el.anim.keys.map((k) => (!only || only.includes(k.id)
    ? { ...k, x: k.x + dx, y: k.y + dy, rot: k.rot + dr, opacity: Math.max(0, Math.min(1, k.opacity + dop)), scale: Math.max(0.01, k.scale * ks) } : k));
  const n = { ...el, anim: { ...el.anim, keys } } as El;
  if (!only) { n.x = Math.round(el.x + dx); n.y = Math.round(el.y + dy); }
  return n;
}

/** Animações prontas. Elas criam os quadros-chave a partir da posição atual do elemento. */
export const PRESETS: { id: string; label: string; group: 'in' | 'loop' }[] = [
  { id: 'slideL', label: tr("Entrar pela esquerda"), group: 'in' },
  { id: 'slideR', label: tr("Entrar pela direita"), group: 'in' },
  { id: 'slideU', label: tr("Entrar por baixo"), group: 'in' },
  { id: 'slideD', label: tr("Entrar por cima"), group: 'in' },
  { id: 'fade', label: tr("Aparecer"), group: 'in' },
  { id: 'zoom', label: tr("Crescer"), group: 'in' },
  { id: 'pop', label: tr("Saltar"), group: 'in' },
  { id: 'pan', label: tr("Deslize lateral contínuo"), group: 'loop' },
  { id: 'marquee', label: tr("Letreiro"), group: 'loop' },
  { id: 'float', label: tr("Flutuar"), group: 'loop' },
  { id: 'pulse', label: tr("Pulsar"), group: 'loop' },
  { id: 'spin', label: tr("Girar"), group: 'loop' },
  { id: 'blink', label: tr("Piscar"), group: 'loop' },
];
export function applyPreset(el: El, id: string, W: number, H: number): El {
  const p = poseOf(el);
  const k = (t: number, o: Partial<Pose> = {}, ease: Ease = 'easeOut'): Key => ({ id: uid(), t, ...p, ...o, ease });
  let keys: Key[] = [], loop: LoopMode = 'none';
  switch (id) {
    case 'slideL': keys = [k(0, { x: -el.w - 10 }), k(0.8)]; break;
    case 'slideR': keys = [k(0, { x: W + 10 }), k(0.8)]; break;
    case 'slideU': keys = [k(0, { y: H + 10 }), k(0.8)]; break;
    case 'slideD': keys = [k(0, { y: -el.h - 10 }), k(0.8)]; break;
    case 'fade': keys = [k(0, { opacity: 0 }), k(0.7)]; break;
    case 'zoom': keys = [k(0, { scale: 0.4, opacity: 0 }), k(0.7)]; break;
    case 'pop': keys = [k(0, { scale: 0.2, opacity: 0 }), k(0.6, {}, 'back')]; break;
    case 'pan': {
      // imagem mais larga que a tela: percorre a imagem inteira; senão, desliza 40 pixels para cada lado
      const range = el.w > W ? el.w - W : 40;
      const x0 = el.w > W ? 0 : p.x - range, x1 = el.w > W ? -range : p.x + range;
      keys = [k(0, { x: x0 }, 'easeInOut'), k(Math.max(3, range / 25), { x: x1 }, 'easeInOut')]; loop = 'pingpong'; break;
    }
    case 'marquee': { const dur = Math.max(2, (W + el.w) / 50); keys = [k(0, { x: W }, 'linear'), k(dur, { x: -el.w }, 'linear')]; loop = 'loop'; break; }
    case 'float': keys = [k(0, { y: p.y - 6 }, 'easeInOut'), k(1.6, { y: p.y + 6 }, 'easeInOut')]; loop = 'pingpong'; break;
    case 'pulse': keys = [k(0, { scale: 1 }, 'easeInOut'), k(0.9, { scale: 1.08 }, 'easeInOut')]; loop = 'pingpong'; break;
    case 'spin': keys = [k(0, { rot: 0 }, 'linear'), k(4, { rot: 360 }, 'linear')]; loop = 'loop'; break;
    case 'blink': keys = [k(0, { opacity: 1 }, 'easeInOut'), k(0.8, { opacity: 0.25 }, 'easeInOut')]; loop = 'pingpong'; break;
    default: { const n = { ...el } as El; delete n.anim; return n; }
  }
  return { ...el, anim: { keys, loop, preset: id } } as El;
}

// ---------- modelos prontos (desenhados para 320 x 240) ----------
export function templates(): { id: string; name: string; make: () => Project }[] {
  const P = (name: string, scenes: Scene[]): Project => ({ ...emptyProject(), name, scenes });
  const duo = () => makeScene(tr("Processador e placa de vídeo"), [
    makeEl('ring', 82, 104, { w: 128, h: 128, sensor: 'sys:cpuTemp', max: 100, label: 'CPU', color: '#a855f7', color2: '#ec4899', thickness: 12 } as Partial<RingEl>),
    makeEl('ring', 238, 104, { w: 128, h: 128, sensor: 'sys:gpuTemp', max: 100, label: 'GPU', color: '#06b6d4', color2: '#22c55e', thickness: 12 } as Partial<RingEl>),
    makeEl('sensor', 82, 196, { w: 140, h: 26, sensor: 'sys:cpuLoad', size: 16, weight: 600, align: 'center', color: '#e9d5ff' } as Partial<SensorEl>),
    makeEl('sensor', 238, 196, { w: 140, h: 26, sensor: 'sys:gpuLoad', size: 16, weight: 600, align: 'center', color: '#cffafe' } as Partial<SensorEl>),
    makeEl('clock', 160, 224, { w: 120, h: 22, size: 14, weight: 500, color: '#a1a1aa' } as Partial<ClockEl>),
  ], { color: '#05010f', color2: '#1a0b3d' });
  const clock = () => {
    const big = makeEl('clock', 160, 100, { w: 300, h: 90, size: 78, weight: 800 } as Partial<ClockEl>);
    const date = makeEl('clock', 160, 158, { w: 300, h: 28, size: 18, weight: 500, color: '#94a3b8', format: 'full' } as Partial<ClockEl>);
    return makeScene(tr("Relógio grande"), [applyPreset(big, 'fade', 320, 240), applyPreset(date, 'slideU', 320, 240),
      makeEl('bar', 160, 206, { w: 220, h: 8, sensor: 'sys:cpuLoad', color: '#38bdf8', color2: '#818cf8', radius: 4 } as Partial<BarEl>)], { color: '#020617', color2: '#0f172a' });
  };
  const graphs = () => makeScene(tr("Gráficos ao vivo"), [
    makeEl('text', 70, 22, { w: 120, h: 22, text: 'CPU', size: 14, weight: 700, color: '#38bdf8' } as Partial<TextEl>),
    makeEl('sensor', 262, 22, { w: 100, h: 22, sensor: 'sys:cpuTemp', size: 16, align: 'right' } as Partial<SensorEl>),
    makeEl('graph', 160, 70, { w: 300, h: 70, sensor: 'sys:cpuLoad', color: '#38bdf8' } as Partial<GraphEl>),
    makeEl('text', 70, 132, { w: 120, h: 22, text: 'GPU', size: 14, weight: 700, color: '#f472b6' } as Partial<TextEl>),
    makeEl('sensor', 262, 132, { w: 100, h: 22, sensor: 'sys:gpuTemp', size: 16, align: 'right' } as Partial<SensorEl>),
    makeEl('graph', 160, 182, { w: 300, h: 70, sensor: 'sys:gpuLoad', color: '#f472b6' } as Partial<GraphEl>),
  ], { color: '#0a0a0a', color2: '#111827' });
  return [
    { id: 'showcase', name: tr("Rotação com três telas"), make: () => P(tr("Rotação com três telas"), [duo(), clock(), graphs()]) },
    { id: 'duo', name: tr("Processador e placa de vídeo"), make: () => P(tr("Processador e placa de vídeo"), [duo()]) },
    { id: 'clock', name: tr("Relógio grande"), make: () => P(tr("Relógio grande"), [clock()]) },
    { id: 'graph', name: tr("Gráficos ao vivo"), make: () => P(tr("Gráficos ao vivo"), [graphs()]) },
    { id: 'blank', name: tr("Em branco"), make: () => emptyProject() },
  ];
}

/** Ajusta um projeto para o tamanho da tela conectada (por exemplo, de 320 x 240 para 480 x 480). */
export function fitProject(p: Project, width: number, height: number): Project {
  if (p.width === width && p.height === height) return p;
  const sx = width / p.width, sy = height / p.height, s = Math.min(sx, sy);
  const fitEl = (e: El): El => {
    const n: any = { ...e, x: Math.round(e.x * sx), y: Math.round(e.y * sy), w: Math.round(e.w * sx), h: Math.round(e.h * sy) };
    if ('size' in n) n.size = Math.round(n.size * s);
    if ('labelSize' in n) n.labelSize = Math.round(n.labelSize * s);
    if ('thickness' in n) n.thickness = Math.max(1, Math.round(n.thickness * s));
    if (e.anim) n.anim = { ...e.anim, keys: e.anim.keys.map((k) => ({ ...k, x: Math.round(k.x * sx), y: Math.round(k.y * sy) })) };
    return n as El;
  };
  return { ...p, width, height, scenes: p.scenes.map((sc) => ({ ...sc, elements: sc.elements.map(fitEl) })) };
}

const TYPES: ElType[] = ['text', 'sensor', 'ring', 'bar', 'graph', 'image', 'clock', 'rect', 'icon', 'model3d'];
const normTrans = (t: any): Transition | null => (t && Object.prototype.hasOwnProperty.call(TRANS_LABEL, t.type) ? { type: t.type, ms: Math.max(0, Math.min(5000, +t.ms || 0)) } : null);
function normEls(list: any[]): El[] {
  return (list || []).filter((e: any) => e && TYPES.includes(e.type)).map((e: any) => {
    const el = { ...makeEl(e.type, 0, 0), ...e, id: String(e.id || uid()) };
    if (el.anim) el.anim = Array.isArray(el.anim.keys) && el.anim.keys.length ? { loop: ['none', 'loop', 'pingpong'].includes(el.anim.loop) ? el.anim.loop : 'none', preset: el.anim.preset, keys: sortKeys(el.anim.keys.map((k: any) => ({ id: String(k.id || uid()), t: Math.max(0, +k.t || 0), x: +k.x || 0, y: +k.y || 0, scale: k.scale ?? 1, rot: +k.rot || 0, opacity: k.opacity ?? 1, ease: k.ease in EASE ? k.ease : 'easeInOut' }))) } : undefined;
    return el as El;
  });
}
/** Confere e completa um projeto lido do disco ou importado. Aceita também o layout antigo, de uma tela só. */
export function normalize(raw: any): Project | null {
  if (!raw || typeof raw !== 'object') return null;
  const base = emptyProject(+raw.width || 320, +raw.height || 240);
  const rotate = [0, 90, 180, 270].includes(raw.rotate) ? raw.rotate : 0;
  if (Array.isArray(raw.elements) && !Array.isArray(raw.scenes)) {
    return { ...base, name: String(raw.name || base.name), rotate, scenes: [{ ...makeScene(tr("Tela 1")), bg: { ...defaultBg(), ...(raw.bg || {}) }, elements: normEls(raw.elements) }] };
  }
  if (!Array.isArray(raw.scenes) || !raw.scenes.length) return null;
  const fonts = Array.isArray(raw.fonts) ? raw.fonts.filter((f: any) => f && typeof f.id === 'string' && typeof f.family === 'string').map((f: any) => ({ id: f.id, family: f.family, name: String(f.name || f.family) })) : [];
  return {
    ...base, name: String(raw.name || base.name), rotate, fonts,
    sensorRate: [500, 1000, 2000, 3000, 5000, 10000].includes(+raw.sensorRate) ? +raw.sensorRate : 1000,
    defaultDuration: Math.max(1, Math.min(3600, +raw.defaultDuration || 10)),
    defaultTransition: normTrans(raw.defaultTransition) || base.defaultTransition,
    scenes: raw.scenes.map((s: any, i: number) => ({
      id: String(s.id || uid()), name: String(s.name || tr("Tela {0}", i + 1)),
      duration: s.duration === null || s.duration === undefined ? null : Math.max(1, Math.min(3600, +s.duration || 10)),
      transition: normTrans(s.transition), bg: { ...defaultBg(), ...(s.bg || {}) }, elements: normEls(s.elements),
    })),
  };
}
