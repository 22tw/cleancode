// Peças em 3D para a tela da bomba: a bomba do water cooler, a ventoinha com LED, a placa de vídeo e as outras peças do
// Monitor de hardware. Elas usam os mesmos modelos do app (PumpArt, FanArt e hw3d), sem foto e sem marca.
// - As ventoinhas giram na rotação do sensor escolhido (RPM real), com borrão de movimento.
// - color: cor do corpo ('' mantém a cor original do modelo). color2: cor do LED.
// - view: de frente, em diagonal ou girando devagar.
// Um único desenhista 3D (WebGL) atende todas as peças da janela: cada peça é desenhada nele e copiada para a tela.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildPump } from '../components/PumpArt';
import { drawFan } from '../components/FanArt';
import { spinner, loadCatalog, loadImage, matchGpu, type GpuCard } from '../components/GpuArt';
import { loadFanProfiles, cachedFan3DScene, drawFan3D, type Fan3DScene } from '../components/GpuFan3D';
import { sensors } from './sensors';
import { gpuModel, cpuModel, ramModel, boardModel, ssdModel, powerModel, pcModel } from '../hw3d/models';
import type { Live } from '../hw3d/core';
import { t as tr } from '../lib/i18n';

export type ModelView = 'front' | 'angle' | 'turn';
export interface Model3DDef { id: string; name: string; rpmSensor: string; loadSensor?: string; flat?: boolean }
export const MODELS_3D: Model3DDef[] = [
  { id: 'gpucard', name: tr("Placa de vídeo do seu PC"), rpmSensor: 'sys:gpuFanRpm', flat: true },
  { id: 'pump', name: tr("Bomba do water cooler em 3D"), rpmSensor: 'sys:pumpRpm' },
  { id: 'fan', name: tr("Ventoinha com LED"), rpmSensor: 'sys:fanRpm', flat: true },
  { id: 'gpu', name: tr("Placa de vídeo em 3D"), rpmSensor: 'sys:gpuFanRpm', loadSensor: 'sys:gpuLoad' },
  { id: 'cpu', name: tr("Processador em 3D"), rpmSensor: '', loadSensor: 'sys:cpuLoad' },
  { id: 'ram', name: tr("Memória RAM em 3D"), rpmSensor: '', loadSensor: 'sys:ramPct' },
  { id: 'board', name: tr("Placa-mãe em 3D"), rpmSensor: '', loadSensor: 'sys:cpuLoad' },
  { id: 'ssd', name: tr("SSD em 3D"), rpmSensor: '' },
  { id: 'power', name: tr("Fonte em 3D"), rpmSensor: '', loadSensor: 'sys:cpuPower' },
  { id: 'pc', name: tr("PC montado em 3D"), rpmSensor: 'sys:fanRpm', loadSensor: 'sys:cpuLoad' },
];
export const model3dById = (id: string) => MODELS_3D.find((m) => m.id === id);

/** Converte qualquer cor do CSS em #rrggbb (o degradê vira a primeira cor). */
let probe: CanvasRenderingContext2D | null = null;
export function cssHex(c: string, fallback = '#ffffff') {
  if (!c) return fallback;
  if (!probe) probe = document.createElement('canvas').getContext('2d');
  const m = /#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)/i.exec(c);
  probe!.fillStyle = fallback; probe!.fillStyle = m ? m[0] : c;
  const v = String(probe!.fillStyle);
  if (v.startsWith('#')) return v.slice(0, 7);
  const n = v.match(/\d+(\.\d+)?/g); if (!n) return fallback;
  return '#' + n.slice(0, 3).map((x) => Math.round(+x).toString(16).padStart(2, '0')).join('');
}
const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');

// ---------- desenhista 3D compartilhado ----------
let renderer: THREE.WebGLRenderer | null | undefined;
let envTex: THREE.Texture | null = null;
function gl() {
  if (renderer !== undefined) return renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setClearColor(0x000000, 0);
    const pm = new THREE.PMREMGenerator(renderer); envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  } catch { renderer = null; }
  return renderer;
}

interface Entry {
  model: string; scene: THREE.Scene; camera: THREE.PerspectiveCamera; radius: number; center: THREE.Vector3;
  body: { m: THREE.MeshStandardMaterial; orig: THREE.Color }[]; leds: THREE.MeshStandardMaterial[];
  tick: (rpm: number, load: number, dt: number, t: number, led: THREE.Color) => void;
  spin: ReturnType<typeof spinner>; last: number; t0: number;
}
const entries = new WeakMap<object, Map<string, Entry>>();
const fanSpin = new WeakMap<object, Map<string, { spin: ReturnType<typeof spinner>; last: number; on: number }>>();

function build(model: string): Entry | null {
  const scene = new THREE.Scene(); scene.environment = envTex;
  (scene as any).environmentIntensity = 0.6;
  const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(-3, 5, 7); scene.add(key);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x20242c, 0.5));
  let group: THREE.Object3D, tick: Entry['tick'] = () => {};
  const leds: THREE.MeshStandardMaterial[] = [];
  if (model === 'pump') {
    const p = buildPump(); group = p.group; leds.push(p.led, p.rimLed);
    let on = 0;
    tick = (rpm, _l, dt, _t, led) => {
      const { angle, spread } = entry.spin(rpm, dt);
      p.drawBlades(-angle, -spread);
      on += ((rpm > 50 ? 1 : 0.85) - on) * Math.min(1, dt * 3);
      p.led.emissive.copy(led); p.rimLed.emissive.copy(led);
      p.led.emissiveIntensity = on * 2.4; p.rimLed.emissiveIntensity = on * 3.2;
      const base = 0.89 - on * 0.84; p.rimLed.color.setRGB(base, base, base, THREE.SRGBColorSpace);
    };
  } else {
    const make: Record<string, () => { group: THREE.Group; update?: (l: Live, t: number, dt: number) => void }> = {
      gpu: () => gpuModel(), cpu: () => cpuModel(), ram: () => ramModel(), board: () => boardModel(), ssd: () => ssdModel(), power: () => powerModel(), pc: () => pcModel(),
    };
    if (!make[model]) return null;
    const m = make[model](); group = m.group;
    const live: Live = { accent: new THREE.Color('#22d3ee') };
    tick = (rpm, load, dt, t, led) => {
      live.accent.copy(led); live.fanRpm = rpm || undefined; live.load = load; live.gpu = load; live.mem = load; live.disk = 0.3 + 0.3 * Math.sin(t * 2);
      m.update?.(live, t, dt);
    };
  }
  // centraliza e mede a peça
  const box = new THREE.Box3().setFromObject(group); const center = box.getCenter(new THREE.Vector3());
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  // bomba: enquadra só o bloco (as mangueiras descem bem mais e deixavam a bomba pequena)
  if (model === 'pump') { center.set(0, 0.15, -1.8); sphere.radius = 5.4; }
  scene.add(group);
  // cores do corpo: as partes escuras (ou o branco da bomba) mudam para a cor escolhida
  const body: Entry['body'] = [];
  group.traverse((o: any) => {
    const list = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const mt of list) {
      if (!(mt instanceof THREE.MeshStandardMaterial) || leds.includes(mt) || body.some((b) => b.m === mt)) continue;
      if (mt.emissiveIntensity > 0 && mt.emissive.getHex() !== 0) continue;
      const hsl = mt.color.getHSL({ h: 0, s: 0, l: 0 });
      const isBody = model === 'pump' ? hsl.l > 0.85 : hsl.l < 0.12 && !mt.transparent;
      if (isBody) body.push({ m: mt, orig: mt.color.clone() });
    }
  });
  const camera = new THREE.PerspectiveCamera(28, 1, 0.001, 1000);
  const entry: Entry = { model, scene, camera, radius: sphere.radius, center, body, leds, tick, spin: spinner(0, model === 'pump' ? 0.26 : Infinity, model === 'pump' ? 2.3 : 1, model === 'pump' ? 0.6 : Math.PI * 2), last: performance.now(), t0: performance.now() };
  return entry;
}

export interface Model3DOpts { model: string; color: string; color2: string; rpm: number; load: number; view: ModelView; speed: number }

// ---------- a placa de vídeo do PC, com foto ----------
// É a mesma placa do painel grande do Airflow Control: a foto do modelo exato (achado pelo nome da placa nos sensores)
// com as ventoinhas 3D por cima, girando na rotação real. Placas sem as medidas 3D giram o recorte da foto.
interface RealCard { card: GpuCard; img: HTMLImageElement; v3d: Fan3DScene | null; sprites: HTMLCanvasElement[] }
let realCard: Promise<RealCard | null> | null = null, realReady: RealCard | null | undefined;
function gpuName(): string {
  const s = sensors.list().find((x) => x.key.startsWith('s:gpu|'));
  return s ? s.key.split('|')[1] || '' : '';
}
function loadRealCard() {
  if (realCard) return realCard;
  const name = gpuName(); if (!name) return null; // os sensores ainda não chegaram: tenta de novo no próximo quadro
  realCard = (async () => {
    const card = matchGpu(name, await loadCatalog()); if (!card) return null;
    const img = await loadImage(card.file);
    const prof = (await loadFanProfiles())[card.file];
    let v3d: Fan3DScene | null = null;
    if (prof) { try { v3d = await cachedFan3DScene(card, prof, img, 'lcd'); } catch { v3d = null; } }
    const sprites = card.fans.map((f) => {
      const c = document.createElement('canvas'); c.width = c.height = Math.ceil(f.r * 2);
      const g = c.getContext('2d')!; g.drawImage(img, f.cx - f.r, f.cy - f.r, f.r * 2, f.r * 2, 0, 0, f.r * 2, f.r * 2);
      g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.arc(f.r, f.r, f.r, 0, Math.PI * 2); g.fill();
      return c;
    });
    return { card, img, v3d, sprites };
  })().catch(() => null);
  realCard.then((r) => { realReady = r; });
  return realCard;
}
const cardState = new WeakMap<object, Map<string, { last: number; spin: ReturnType<typeof spinner>; off: HTMLCanvasElement }>>();
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1e5);
/** Desenha a placa de vídeo do PC. Devolve false quando ela ainda não está pronta (ou não tem foto). */
function drawRealCard(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, w: number, h: number, rpm: number): boolean {
  if (realReady === undefined) { loadRealCard(); return false; }
  if (!realReady) return false;
  const { card, img, v3d, sprites } = realReady;
  const now = performance.now();
  let m = cardState.get(ctx.canvas); if (!m) { m = new Map(); cardState.set(ctx.canvas, m); }
  let st = m.get(id); if (!st) { st = { last: now, spin: spinner(rpm, Infinity, 1, Math.PI * 2), off: document.createElement('canvas') }; m.set(id, st); }
  const dt = Math.min(0.2, (now - st.last) / 1000); st.last = now;
  const tr2 = ctx.getTransform(), k = Math.min(2, Math.max(1, Math.hypot(tr2.a, tr2.b)));
  const W = Math.max(16, Math.round(w * k)), H = Math.max(16, Math.round(h * k));
  if (st.off.width !== W || st.off.height !== H) { st.off.width = W; st.off.height = H; }
  const g = st.off.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
  const b = card.box, bw = b.x1 - b.x0, bh = b.y1 - b.y0;
  const s = Math.min((H * 0.98) / bh, (W * 0.98) / bw), ox = W / 2 - (b.x0 + bw / 2) * s, oy = H / 2 - (b.y0 + bh / 2) * s;
  if (v3d) {
    ortho.left = -ox / s - card.w / 2; ortho.right = (W - ox) / s - card.w / 2;
    ortho.top = card.h / 2 + oy / s; ortho.bottom = card.h / 2 - (H - oy) / s;
    ortho.position.set(0, 0, card.w * 3); ortho.near = 1; ortho.far = card.w * 8; ortho.updateProjectionMatrix();
    drawFan3D(v3d, ortho, g, W, H, rpm, dt);
  } else {
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, ox, oy, card.w * s, card.h * s);
    const { angle, spread } = st.spin(rpm, dt);
    card.fans.forEach((f, i) => {
      g.save(); g.translate(ox + f.cx * s, oy + f.cy * s);
      for (let n = 1; n <= 24; n++) { g.globalAlpha = 1 / n; g.rotate(n === 1 ? angle : spread / 24); g.drawImage(sprites[i], -f.r * s, -f.r * s, f.r * 2 * s, f.r * 2 * s); }
      g.restore();
    });
  }
  ctx.drawImage(st.off, 0, 0, W, H, x, y, w, h);
  return true;
}

/** Desenha a peça dentro da caixa (x, y, w, h) do contexto. */
export function drawModel3D(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, w: number, h: number, o: Model3DOpts) {
  const now = performance.now();
  const led = cssHex(o.color2, '#22d3ee');
  // placa de vídeo do PC: sem foto (placa sem cadastro ou sensores ainda chegando), usa a placa 3D do app
  if (o.model === 'gpucard') { if (drawRealCard(ctx, id, x, y, w, h, o.rpm)) return; o = { ...o, model: 'gpu' }; }
  // ventoinha: desenho 2D do Airflow Control (mais leve e com o mesmo visual)
  if (o.model === 'fan') {
    let m = fanSpin.get(ctx.canvas); if (!m) { m = new Map(); fanSpin.set(ctx.canvas, m); }
    let st = m.get(id); if (!st) { st = { spin: spinner(o.rpm, Infinity, 1, Math.PI * 2), last: now, on: 1 }; m.set(id, st); }
    const dt = Math.min(0.2, (now - st.last) / 1000); st.last = now;
    const { angle, spread } = st.spin(o.rpm || 600 * o.speed, dt);
    const S = Math.min(w, h), body = o.color ? cssHex(o.color, '#f1f3f5') : '';
    const frame: [string, string] = body ? [body, `color-mix(in srgb, ${body} 80%, #000)`] : ['#f1f3f5', '#d2d6db'];
    drawFan(ctx, x + (w - S) / 2, y + (h - S) / 2, S, angle, spread, 1, rgbOf(led), now / 1000, 'sides', frame);
    return;
  }
  const r = gl(); if (!r) return;
  let m = entries.get(ctx.canvas); if (!m) { m = new Map(); entries.set(ctx.canvas, m); }
  let e = m.get(id);
  if (!e || e.model !== o.model) { const b = build(o.model); if (!b) return; e = b; m.set(id, e); }
  const dt = Math.min(0.2, (now - e.last) / 1000); e.last = now;
  const t = (now - e.t0) / 1000;
  // cores
  const bodyHex = o.color ? cssHex(o.color, '#ffffff') : '';
  for (const b of e.body) { if (bodyHex) b.m.color.set(bodyHex); else b.m.color.copy(b.orig); }
  const ledColor = new THREE.Color(led);
  e.tick(o.rpm || (e.model === 'pump' ? 1800 : 0) * o.speed, o.load, dt, t, ledColor);
  // câmera
  const az = o.view === 'front' ? 0 : o.view === 'angle' ? -0.6 : t * 0.5 * o.speed;
  const el = o.view === 'front' ? 0.1 : 0.32;
  const fov = (e.camera.fov * Math.PI) / 180, dist = (e.radius / Math.sin(fov / 2)) * 0.92;
  e.camera.aspect = w / h;
  if (w < h) e.camera.zoom = w / h; else e.camera.zoom = 1;
  e.camera.position.set(e.center.x + Math.sin(az) * Math.cos(el) * dist, e.center.y + Math.sin(el) * dist, e.center.z + Math.cos(az) * Math.cos(el) * dist);
  e.camera.lookAt(e.center); e.camera.near = dist / 100; e.camera.far = dist * 10; e.camera.updateProjectionMatrix();
  // tamanho real na tela (o editor mostra a tela da bomba ampliada)
  const tr2 = ctx.getTransform(), k = Math.min(2, Math.max(1, Math.hypot(tr2.a, tr2.b)));
  const pw = Math.max(16, Math.round(w * k)), ph = Math.max(16, Math.round(h * k));
  const size = r.getSize(new THREE.Vector2()); if (size.x !== pw || size.y !== ph) r.setSize(pw, ph, false);
  r.render(e.scene, e.camera);
  ctx.drawImage(r.domElement, 0, 0, pw, ph, x, y, w, h);
}
