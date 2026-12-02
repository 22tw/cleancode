// Tela da bomba (Windows): editor do que aparece na tela do water cooler, no estilo de um editor de vídeo leve.
//
// - Centro: a tela da bomba em tamanho grande, com alças para mover, redimensionar e girar, e guias de alinhamento.
//   Quando o elemento tem animação, arrastar grava o quadro-chave no segundo em que a agulha está (gravação automática).
// - Embaixo: a linha do tempo. A faixa de cima mostra as telas que se revezam na bomba, com a duração e a transição de cada
//   uma. A parte de baixo mostra uma trilha por camada, com os quadros-chave (losangos) que você pode arrastar no tempo.
// - Direita: as propriedades da tela e do projeto (durações e transições padrão), ou do elemento escolhido.
// O projeto é salvo sozinho e vai para a bomba pela janela escondida #lcd-render (ver src/lcd/RenderHost.tsx e electron/lcd.ts).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Type, Gauge, CircleGauge, BarChart3, LineChart, Image as ImageIcon, Clock, Square, Eye, EyeOff, Lock, Unlock, Trash2,
  Copy, Undo2, Redo2, LayoutTemplate, Download, Upload, Power, Search, ChevronDown, Layers, Plus, MonitorSmartphone,
  AlignHorizontalJustifyCenter, AlignVerticalJustifyCenter, ArrowUpToLine, ArrowDownToLine, RotateCw, Info, Loader2,
  Play, Pause, SkipBack, Diamond, Sparkles, Star, Repeat, Film, Timer, Wand2, X, Palette, FileType2,
  AlignHorizontalJustifyStart, AlignHorizontalJustifyEnd, AlignVerticalJustifyStart, AlignVerticalJustifyEnd,
  AlignHorizontalDistributeCenter, AlignVerticalDistributeCenter, ArrowUp, ArrowDown, BringToFront, SendToBack, Keyboard,
  Bold, Italic, Underline, Strikethrough, CaseUpper, CaseLower, CaseSensitive, AlignLeft, AlignCenter, AlignRight, GripVertical, TypeOutline, Pencil, Box, PanelTop, PanelBottom, PanelLeft, PanelRight,
  Cpu, Gpu, MemoryStick, Droplet, Fan, CircuitBoard, HardDrive, Battery, Plug, Microchip, Thermometer, Activity, Zap, PlugZap, Cable, Database, ArrowDownUp, BatteryCharging,
} from 'lucide-react';
import { cc, LcdStatus } from '../lib/api';
import { useApp } from '../lib/store';
import { Button, Modal, Toggle, cx, openContextMenu, MenuItem } from '../components/ui';
import { t as tr, LOCALE } from '../lib/i18n';
import {
  El, ElType, Project, Scene, TYPE_LABEL, TRANS_LABEL, TRANS_ALL, TRANS_GROUP, TRANS_GROUP_LABEL, TRANS_GROUP_ORDER, type TransGroup, EASE_LABEL, FONTS, PRESETS, makeEl, makeScene, normalize, templates,
  fitProject, uid, Align, Ease, LoopMode, TransType, Transition, Key, poseAt, setKey, shiftKeys, applyPreset, sortKeys, sceneDuration, sceneTransition, defaultBg,
} from '../lcd/model';
import type { Pose } from '../lcd/model';

// Quadros-chave escolhidos na linha do tempo (atualizado pelo editor a cada desenho). Ao mover um elemento animado:
// com quadros-chave escolhidos, só eles mudam; sem nenhum escolhido, a animação inteira vai junto e nenhum quadro-chave é
// criado. Para criar um quadro-chave novo, use a tecla K ou o botão Quadro-chave aqui.
let keySel: string[] = [];
function poseEdit(el: El, t: number, pose: Partial<Pose>): El {
  const mine = (el.anim?.keys || []).filter((k) => keySel.includes(k.id)).map((k) => k.id);
  return shiftKeys(el, t, pose, mine.length ? mine : undefined);
}
import { drawScene, drawProject, timelineAt, compositeDemo } from '../lcd/render';
import { sensors, fmtValue, SensorInfo } from '../lcd/sensors';
import { loadMedia } from '../lcd/media';
import { systemFonts, loadProjectFonts, loadFont, familyFor, fontLabel } from '../lcd/fonts';
import { widgets, bounds, CAT_LABEL, WidgetCat, Widget } from '../lcd/widgets';
import { PaintField } from '../lcd/ColorPicker';
import { fitEl, isTextLike, fitSize } from '../lcd/fit';
import { drawBackground, bgById, BACKGROUNDS } from '../lcd/backgrounds';
import { galleryTemplates, STYLE_LABEL, type GalleryStyle } from '../lcd/gallery';
import { ICONS, drawIcon } from '../lcd/icons';
import { MODELS_3D } from '../lcd/models3d';
import { parseGrad, gradToString } from '../lcd/paint';
import { TEXT_FX, FX_GROUP_LABEL, drawText, type FxGroup } from '../lcd/textfx';
import { RING_MORE, RING_MORE_LABEL } from '../lcd/gauges';
import { BAR_MORE, BAR_MORE_LABEL } from '../lcd/bars';
import { GRAPH_MORE, GRAPH_MORE_LABEL } from '../lcd/graphs';
import { SHAPE_MORE, SHAPE_MORE_LABEL } from '../lcd/shapes';
import { HW_LABEL, HW_ORDER, hwTemplates, type HwKind } from '../lcd/hwTemplates';

const ICON: Record<ElType, React.ReactNode> = {
  text: <Type size={16} />, sensor: <Gauge size={16} />, ring: <CircleGauge size={16} />, bar: <BarChart3 size={16} />,
  graph: <LineChart size={16} />, image: <ImageIcon size={16} />, clock: <Clock size={16} />, rect: <Square size={16} />,
  icon: <Fan size={16} />, model3d: <Box size={16} />,
};
const PALETTE: ElType[] = ['sensor', 'ring', 'bar', 'graph', 'text', 'clock', 'image', 'rect'];
const TRANS_TYPES: TransType[] = TRANS_ALL;
const DND_TYPE = 'application/x-cc-lcd';
const DND_WIDGET = 'application/x-cc-lcd-widget';
const HANDLES: [number, number][] = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const fmtSec = (s: number, d = 1) => s.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtClock = (s: number) => { const m = Math.floor(s / 60); return `${String(m).padStart(2, '0')}:${fmtSec(s - m * 60, 1).padStart(4, '0')}`; };

// ---------- histórico (desfazer e refazer) ----------
type SetP = (next: Project | ((p: Project) => Project), commit?: boolean, base?: Project) => void;
function useHistory(initial: Project) {
  const [state, setState] = useState({ past: [] as Project[], now: initial, future: [] as Project[] });
  /** commit = true guarda o estado anterior no histórico; false só troca o estado atual (durante um arraste) */
  // mudanças seguidas (digitar um nome, arrastar um controle deslizante) viram um passo só de desfazer
  const lastCommit = useRef(0);
  const set: SetP = useCallback((next, commit = true, base) => {
    setState((s) => {
      const n = typeof next === 'function' ? next(s.now) : next;
      if (n === s.now && !base) return s;
      if (!commit) return { ...s, now: n };
      const now = Date.now(), merge = !base && now - lastCommit.current < 500;
      lastCommit.current = base ? 0 : now;
      if (merge) return { ...s, now: n, future: [] };
      return { past: [...s.past.slice(-99), base || s.now], now: n, future: [] };
    });
  }, []);
  const undo = useCallback(() => setState((s) => (s.past.length ? { past: s.past.slice(0, -1), now: s.past[s.past.length - 1], future: [s.now, ...s.future] } : s)), []);
  const redo = useCallback(() => setState((s) => (s.future.length ? { past: [...s.past, s.now], now: s.future[0], future: s.future.slice(1) } : s)), []);
  const reset = useCallback((p: Project) => setState({ past: [], now: p, future: [] }), []);
  return { project: state.now, set, undo, redo, reset, canUndo: state.past.length > 0, canRedo: state.future.length > 0 };
}

// ---------- geometria ----------
const rad = (d: number) => (d * Math.PI) / 180;
const rotP = (x: number, y: number, deg: number) => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return { x: x * c - y * s, y: x * s + y * c }; };
type Box = { x: number; y: number; w: number; h: number; rot: number; scale: number };
const boxAt = (el: El, t: number): Box => { const p = poseAt(el, t); return { x: p.x, y: p.y, w: el.w, h: el.h, rot: p.rot, scale: p.scale }; };
function hit(b: Box, px: number, py: number) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const p = rotP(px - cx, py - cy, -b.rot);
  return Math.abs(p.x) <= (b.w * b.scale) / 2 + 2 && Math.abs(p.y) <= (b.h * b.scale) / 2 + 2;
}
const animated = (el: El | null | undefined) => !!el?.anim?.keys.length;

type Drag =
  | { kind: 'move'; id: string; sx: number; sy: number; b0: Box; el0: El; base: Project; group: { el: El; b: Box }[] }
  | { kind: 'resize'; id: string; hx: number; hy: number; sx: number; sy: number; b0: Box; el0: El; base: Project }
  | { kind: 'rotate'; id: string; b0: Box; el0: El; base: Project }
  | { kind: 'marquee'; sx: number; sy: number; x: number; y: number; additive: boolean; start: string[] }
  | { kind: 'gresize'; hx: number; hy: number; sx: number; sy: number; gb0: Rect; group: { el: El; b: Box }[]; base: Project };
/** line: guia de alinhamento (axis x = linha vertical em pos, de from até to). gap: seta de duas pontas mostrando um espaço
 *  igual a outro (axis x = seta horizontal de a até b, na altura at). */
type Guide = { kind: 'line'; axis: 'x' | 'y'; pos: number; from: number; to: number } | { kind: 'gap'; axis: 'x' | 'y'; a: number; b: number; at: number; size: number };
type Rect = { x: number; y: number; w: number; h: number };
const groupBox = (bs: Rect[]): Rect => { const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y)); return { x: x0, y: y0, w: Math.max(...bs.map((b) => b.x + b.w)) - x0, h: Math.max(...bs.map((b) => b.y + b.h)) - y0 }; };

/**
 * Ímãs de alinhamento e de espaçamento. Para cada eixo, procura a posição mais próxima (até tol) entre:
 * - bordas e centros: o elemento encosta a borda, o topo, a base ou o centro na borda ou no centro de outro (ou da tela);
 * - espaço igual: o elemento fica no meio de dois vizinhos, ou a distância até o vizinho fica igual a outra distância já
 *   existente entre dois elementos da mesma linha (ou coluna).
 * Depois, monta as guias da posição final: linhas entre os elementos alinhados e setas nos espaços iguais.
 */
function smartSnap(m: Rect, others: Rect[], W: number, H: number, tol: number, lock: { x: boolean; y: boolean }) {
  const axisSnap = (ax: 'x' | 'y') => {
    const pos = ax === 'x' ? m.x : m.y, size = ax === 'x' ? m.w : m.h, full = ax === 'x' ? W : H;
    let best = pos, dist = tol + 0.001;
    const take = (cand: number) => { const d = Math.abs(cand - pos); if (d < dist) { dist = d; best = cand; } };
    // bordas e centros
    const targets = [0, full / 2, full, ...others.flatMap((o) => (ax === 'x' ? [o.x, o.x + o.w / 2, o.x + o.w] : [o.y, o.y + o.h / 2, o.y + o.h]))];
    for (const off of [0, size / 2, size]) for (const t of targets) take(t - off);
    // espaço igual (só com os elementos da mesma linha, no eixo x, ou da mesma coluna, no eixo y)
    const lane = others.filter((o) => (ax === 'x' ? o.y < m.y + m.h && o.y + o.h > m.y : o.x < m.x + m.w && o.x + o.w > m.x));
    const lo = (o: Rect) => (ax === 'x' ? o.x : o.y), hi = (o: Rect) => (ax === 'x' ? o.x + o.w : o.y + o.h);
    const sorted = [...lane].sort((a, b) => lo(a) - lo(b));
    const gaps: number[] = [];
    for (let i = 0; i + 1 < sorted.length; i++) { const g = lo(sorted[i + 1]) - hi(sorted[i]); if (g > 0) gaps.push(g); }
    const before = lane.filter((o) => hi(o) <= pos + tol).sort((a, b) => hi(b) - hi(a))[0];
    const after = lane.filter((o) => lo(o) >= pos + size - tol).sort((a, b) => lo(a) - lo(b))[0];
    if (before && after && lo(after) - hi(before) > size) take((hi(before) + lo(after) - size) / 2);
    for (const g of gaps) { if (before) take(hi(before) + g); if (after) take(lo(after) - g - size); }
    return Math.round(best);
  };
  const x = lock.x ? m.x : axisSnap('x'), y = lock.y ? m.y : axisSnap('y');
  const f: Rect = { x, y, w: m.w, h: m.h };
  const guides: Guide[] = [];
  const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
  // linhas de alinhamento (só entre os elementos alinhados; a tela inteira quando o alinhamento é com a tela)
  for (const ax of ['x', 'y'] as const) {
    const mine = ax === 'x' ? [f.x, f.x + f.w / 2, f.x + f.w] : [f.y, f.y + f.h / 2, f.y + f.h];
    const full = ax === 'x' ? W : H, cross = ax === 'x' ? H : W;
    for (const v of mine) {
      if ([0, full / 2, full].some((c) => near(c, v)) && !near(v, 0) && !near(v, full)) { guides.push({ kind: 'line', axis: ax, pos: v, from: 0, to: cross }); continue; }
      const hits = others.filter((o) => (ax === 'x' ? [o.x, o.x + o.w / 2, o.x + o.w] : [o.y, o.y + o.h / 2, o.y + o.h]).some((c) => near(c, v)));
      if (!hits.length) continue;
      const all = [f, ...hits];
      const from = Math.min(...all.map((o) => (ax === 'x' ? o.y : o.x))), to = Math.max(...all.map((o) => (ax === 'x' ? o.y + o.h : o.x + o.w)));
      guides.push({ kind: 'line', axis: ax, pos: v, from, to });
    }
  }
  // setas de espaço igual
  for (const ax of ['x', 'y'] as const) {
    const lo = (o: Rect) => (ax === 'x' ? o.x : o.y), hi = (o: Rect) => (ax === 'x' ? o.x + o.w : o.y + o.h);
    const cLo = (o: Rect) => (ax === 'x' ? o.y : o.x), cHi = (o: Rect) => (ax === 'x' ? o.y + o.h : o.x + o.w);
    const lane = others.filter((o) => cLo(o) < cHi(f) && cHi(o) > cLo(f));
    const row = [...lane, f].sort((a, b) => lo(a) - lo(b));
    const pairs: { a: Rect; b: Rect; g: number }[] = [];
    for (let i = 0; i + 1 < row.length; i++) { const g = lo(row[i + 1]) - hi(row[i]); if (g > 0.5) pairs.push({ a: row[i], b: row[i + 1], g }); }
    const mineP = pairs.filter((pp) => pp.a === f || pp.b === f);
    const show = new Set<typeof pairs[number]>();
    for (const mp of mineP) for (const pp of pairs) if (pp !== mp && near(pp.g, mp.g)) { show.add(mp); show.add(pp); }
    for (const pp of show) {
      const at = (Math.max(cLo(pp.a), cLo(pp.b)) + Math.min(cHi(pp.a), cHi(pp.b))) / 2;
      guides.push({ kind: 'gap', axis: ax, a: hi(pp.a), b: lo(pp.b), at, size: Math.round(pp.g) });
    }
  }
  return { x, y, guides };
}

// ---------- campos ----------
function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block" title={hint}>
      <div className="mb-1 text-[11px] font-medium text-muted">{label}</div>
      {children}
    </label>
  );
}
const inputCls = 'h-8 w-full rounded-lg border border-line bg-surface-2 px-2 text-[12.5px] text-fg outline-none transition focus:border-accent';
function Num({ value, onChange, step = 1, min, max, suffix, disabled, slider = true }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string; disabled?: boolean; slider?: boolean }) {
  const bar = slider && min !== undefined && max !== undefined && isFinite(min) && isFinite(max);
  const [txt, setTxt] = useState(String(value));
  useEffect(() => { setTxt(String(Math.round(value * 100) / 100)); }, [value]);
  const clamp = (v: number) => Math.max(min ?? -Infinity, Math.min(max ?? Infinity, v));
  const commit = (s: string) => { const v = parseFloat(s.replace(',', '.')); if (!isNaN(v)) onChange(clamp(v)); };
  return (
    <div className="relative">
      <input disabled={disabled} className={cx(inputCls, suffix && 'pr-7', disabled && 'opacity-50')} value={txt} onChange={(e) => setTxt(e.target.value)} onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit((e.target as HTMLInputElement).value);
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); onChange(clamp(Math.round((value + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)) * 100) / 100)); }
        }} />
      {suffix && <span className="pointer-events-none absolute right-2 top-[16px] -translate-y-1/2 text-[11px] text-faint">{suffix}</span>}
      {bar && (
        <input type="range" disabled={disabled} min={min} max={max} step={step} value={Math.max(min!, Math.min(max!, value))}
          onChange={(e) => onChange(parseFloat(e.target.value))} className="mt-1 block h-3 w-full accent-[var(--accent)]" />
      )}
    </div>
  );
}
const isHex = (c: string) => /^#[0-9a-f]{6}$/i.test(c);
function ColorField({ value, onChange, allowEmpty, gradient = true }: { value: string; onChange: (v: string) => void; allowEmpty?: boolean; gradient?: boolean }) {
  return <PaintField value={value} onChange={onChange} allowEmpty={allowEmpty} gradient={gradient} />;
}
/** Projetos antigos guardavam duas cores (início e fim): aparecem como um degradê de duas cores no seletor novo. */
const merged = (c1: string, c2: string | undefined, angle: number) => (c2 && c2 !== c1 && !parseGrad(c1) ? gradToString({ type: 'linear', angle, stops: [{ pos: 0, color: c1 }, { pos: 100, color: c2 }] }) : c1);
function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: React.ReactNode; title?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-lg border border-line bg-surface-2 p-0.5">
      {options.map((o) => (
        <button key={String(o.value)} title={o.title} type="button" onClick={() => onChange(o.value)}
          className={cx('min-h-7 flex-1 rounded-md px-2 py-1 text-[12px] leading-tight transition', value === o.value ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg')}>{o.label}</button>
      ))}
    </div>
  );
}
/** Fileira de botões com ícone. Cada botão liga ou desliga uma opção, e o botão ligado fica destacado. */
function IconGroup({ items }: { items: { icon: React.ReactNode; title: string; active: boolean; onClick: () => void }[] }) {
  return (
    <div className="flex rounded-lg border border-line bg-surface-2 p-0.5">
      {items.map((it) => (
        <button key={it.title} type="button" title={it.title} aria-label={it.title} aria-pressed={it.active} onClick={it.onClick}
          className={cx('flex h-7 min-w-7 flex-1 items-center justify-center rounded-md transition', it.active ? 'bg-accent-soft text-accent shadow-sm' : 'text-muted hover:bg-hover hover:text-fg')}>{it.icon}</button>
      ))}
    </div>
  );
}
function Slider({ value, onChange, onCommit, min, max, step = 1 }: { value: number; onChange: (v: number) => void; onCommit?: () => void; min: number; max: number; step?: number }) {
  return <input type="range" className="w-full accent-[var(--accent)]" value={value} min={min} max={max} step={step} onChange={(e) => onChange(parseFloat(e.target.value))} onPointerUp={onCommit} onKeyUp={onCommit} />;
}
function Section({ title, children, icon, actions }: { title: string; children: React.ReactNode; icon?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="border-t border-line px-4 py-4 first:border-t-0">
      <div className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">{icon}{title}<div className="ml-auto normal-case tracking-normal">{actions}</div></div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

/** Escolha do sensor, com busca e o valor ao vivo de cada um. */
// Ícones da lista de sensores: o aparelho fica à esquerda do nome, e o tipo de medida fica à direita do valor.
function deviceIcon(key: string, size = 14) {
  const k = key.startsWith('sys:') ? key.slice(4) : key.slice(2).split('|')[0];
  if (/^cpu/i.test(k)) return <Cpu size={size} />;
  if (/^(gpu|vram)/i.test(k)) return <Gpu size={size} />;
  if (/^ram/i.test(k)) return <MemoryStick size={size} />;
  if (k === 'liquid') return <Droplet size={size} />;
  if (k === 'pumpRpm') return <Fan size={size} />;
  if (k === 'board') return <CircuitBoard size={size} />;
  if (k === 'disk') return <HardDrive size={size} />;
  if (k === 'battery') return <Battery size={size} />;
  if (k === 'psu') return <Plug size={size} />;
  return <Microchip size={size} />;
}
function measureIcon(unit: string, size = 13) {
  const u = unit.trim();
  if (u === '°C' || u === '°F') return <Thermometer size={size} />;
  if (/hz$/i.test(u)) return <Activity size={size} />;
  if (u === 'W') return <Zap size={size} />;
  if (u === 'V') return <PlugZap size={size} />;
  if (u === 'A') return <Cable size={size} />;
  if (/rpm/i.test(u)) return <Fan size={size} />;
  if (/\/s$/i.test(u)) return <ArrowDownUp size={size} />;
  if (/wh$/i.test(u)) return <BatteryCharging size={size} />;
  if (/^(k|m|g|t)?b$/i.test(u)) return <Database size={size} />;
  return <Gauge size={size} />;
}

/** Escolha do ícone animado: uma grade com cada ícone desenhado nas cores atuais. */
function IconPicker({ value, c1, c2, onChange }: { value: string; c1: string; c2: string; onChange: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelectorAll('canvas').forEach((cv) => {
      const g = (cv as HTMLCanvasElement).getContext('2d')!; g.clearRect(0, 0, 64, 64);
      drawIcon(g, (cv as HTMLCanvasElement).dataset.id || '', 4, 4, 56, 56, { c1: c1 || '#fff', c2: c2 || '#22d3ee', spin: 0.1, v: 0.6, t: 0.4 });
    });
  }, [c1, c2]);
  return (
    <div ref={box} className="grid max-h-[190px] grid-cols-6 gap-1 overflow-y-auto rounded-lg border border-line bg-surface-2 p-1">
      {ICONS.map((ic) => (
        <button key={ic.id} type="button" title={ic.name} onClick={() => onChange(ic.id)}
          className={cx('flex aspect-square items-center justify-center rounded-md transition', value === ic.id ? 'bg-accent-soft ring-1 ring-accent' : 'hover:bg-hover')}>
          <canvas data-id={ic.id} width={64} height={64} className="h-full w-full" />
        </button>
      ))}
    </div>
  );
}

function SensorPicker({ value, onChange }: { value: string; onChange: (k: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);
  const list = sensors.list();
  const cur = sensors.info(value);
  const filtered = list.filter((s) => !q || (tr(s.label) + ' ' + s.group).toLowerCase().includes(q.toLowerCase()));
  const groups = filtered.reduce<Record<string, SensorInfo[]>>((acc, s) => { (acc[s.group] ||= []).push(s); return acc; }, {});
  const show = (k: string) => { const v = sensors.value(k); return fmtValue(v.value, v.unit === 'V' ? 2 : 0) + (v.unit ? ' ' + v.unit : ''); };
  return (
    <div className="relative" ref={box}>
      <button type="button" onClick={() => setOpen((o) => !o)} className={cx(inputCls, 'flex h-auto min-h-8 items-center gap-2 py-1 text-left')}>
        {cur && <span className="shrink-0 text-faint">{deviceIcon(cur.key)}</span>}
        <span className="min-w-0 flex-1 break-words leading-tight">{cur ? tr(cur.label) : tr("Escolha um sensor")}</span>
        <span className="shrink-0 tabular-nums text-faint">{show(value)}</span>
        {cur && <span className="shrink-0 text-faint">{measureIcon(cur.unit)}</span>}
        <ChevronDown size={14} className="shrink-0 text-faint" />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-9 z-50 overflow-hidden rounded-xl border border-line bg-surface shadow-2xl anim-pop">
          <div className="flex items-center gap-2 border-b border-line px-2.5 py-2">
            <Search size={14} className="text-faint" />
            <input autoFocus className="w-full bg-transparent text-[12.5px] outline-none" placeholder={tr("Buscar sensor")} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="max-h-[320px] overflow-y-auto py-1">
            {Object.entries(groups).map(([g, items]) => (
              <div key={g}>
                <div className="px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-wide text-faint">{g}</div>
                {items.map((s) => (
                  <button key={s.key} type="button" onClick={() => { onChange(s.key); setOpen(false); setQ(''); }}
                    className={cx('flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12.5px] hover:bg-hover', s.key === value && 'text-accent')}>
                    <span className={cx('shrink-0', s.key === value ? 'text-accent' : 'text-muted')}>{deviceIcon(s.key)}</span>
                    <span className="min-w-0 flex-1 break-words leading-tight">{tr(s.label)}</span>
                    <span className="shrink-0 tabular-nums text-faint">{show(s.key)}</span>
                    <span className="w-[13px] shrink-0 text-faint">{measureIcon(s.unit)}</span>
                  </button>
                ))}
              </div>
            ))}
            {!filtered.length && <div className="px-3 py-4 text-center text-[12px] text-muted">{tr("Nenhum sensor tem esse nome.")}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Escolha da fonte: as fontes importadas e todas as fontes do Windows, cada uma desenhada na própria fonte, com busca. */
function FontPicker({ value, project, onChange, onImport }: { value: string; project: Project; onChange: (family: string) => void; onImport: () => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [list, setList] = useState<string[]>([]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open && !list.length) systemFonts().then(setList); }, [open, list.length]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);
  const mine = project.fonts || [];
  const ql = q.toLowerCase();
  const sys = [...new Set([...FONTS, ...list])].filter((f) => !ql || f.toLowerCase().includes(ql));
  const shown = sys.slice(0, 250);
  const item = (family: string, label: string) => (
    <button key={family} type="button" onClick={() => { onChange(family); setOpen(false); setQ(''); }}
      className={cx('flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-hover', family === value && 'bg-accent-soft')}>
      <span className="min-w-0 flex-1 break-words text-[15px] leading-tight" style={{ fontFamily: `"${family}", "Inter Variable", sans-serif` }}>{label}</span>
      <span className="shrink-0 text-[12px] text-faint" style={{ fontFamily: `"${family}", sans-serif` }}>Ag 123</span>
    </button>
  );
  return (
    <div className="relative" ref={box}>
      <button type="button" onClick={() => setOpen((o) => !o)} className={cx(inputCls, 'flex h-auto min-h-8 items-center gap-2 py-1 text-left')}>
        <span className="min-w-0 flex-1 break-words text-[14px] leading-tight" style={{ fontFamily: `"${value}", "Inter Variable", sans-serif` }}>{fontLabel(project, value)}</span>
        <ChevronDown size={14} className="shrink-0 text-faint" />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-9 z-50 overflow-hidden rounded-xl border border-line bg-surface shadow-2xl anim-pop">
          <div className="flex items-center gap-2 border-b border-line px-2.5 py-2">
            <Search size={14} className="text-faint" />
            <input autoFocus className="w-full bg-transparent text-[12.5px] outline-none" placeholder={tr("Buscar fonte")} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="max-h-[340px] overflow-y-auto py-1">
            <button type="button" onClick={() => { setOpen(false); onImport(); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-accent hover:bg-hover">
              <FileType2 size={14} /> {tr("Importar um arquivo de fonte")}
            </button>
            {mine.length > 0 && <div className="px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-wide text-faint">{tr("Fontes importadas")}</div>}
            {mine.filter((f) => !ql || f.name.toLowerCase().includes(ql)).map((f) => item(f.family, f.name))}
            <div className="px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-wide text-faint">{tr("Fontes do Windows")}</div>
            {!list.length && <div className="flex items-center gap-2 px-3 py-2 text-[12px] text-muted"><Loader2 size={13} className="animate-spin" />{tr("Carregando as fontes instaladas.")}</div>}
            {shown.map((f) => item(f, f.replace(/ Variable$/, '')))}
            {sys.length > shown.length && <div className="px-3 py-2 text-[11.5px] text-faint">{tr("Mais {0} fontes. Digite o nome para encontrar.", sys.length - shown.length)}</div>}
            {list.length > 0 && !sys.length && <div className="px-3 py-4 text-center text-[12px] text-muted">{tr("Nenhuma fonte tem esse nome.")}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Tamanho de um painel que você muda arrastando a borda (fica salvo neste computador). */
function useResizable(key: string, initial: number, min: number, max: number) {
  const [size, setSize] = useState(() => Math.max(min, Math.min(max, +(localStorage.getItem(key) || initial))));
  const start = (e: React.PointerEvent, dir: 1 | -1, axis: 'x' | 'y' = 'x') => {
    e.preventDefault();
    const p0 = axis === 'x' ? e.clientX : e.clientY, s0 = size;
    const move = (ev: PointerEvent) => setSize(Math.max(min, Math.min(max, s0 + dir * ((axis === 'x' ? ev.clientX : ev.clientY) - p0))));
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      document.body.style.cursor = '';
      setSize((v) => { localStorage.setItem(key, String(Math.round(v))); return v; });
    };
    document.body.style.cursor = axis === 'x' ? 'ew-resize' : 'ns-resize';
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  return [size, start] as const;
}
function ResizeBar({ onDown, side, axis = 'x', title }: { onDown: (e: React.PointerEvent) => void; side: 'left' | 'right' | 'top'; axis?: 'x' | 'y'; title: string }) {
  return (
    <div onPointerDown={onDown} title={title}
      className={cx('group absolute z-20', axis === 'x' ? 'top-0 h-full w-[9px] cursor-ew-resize' : 'left-0 h-[9px] w-full cursor-ns-resize',
        side === 'left' ? '-left-[5px]' : side === 'right' ? '-right-[5px]' : '-top-[5px]')}>
      <div className={cx('absolute rounded-full bg-accent opacity-0 transition group-hover:opacity-70', axis === 'x' ? 'left-[3px] top-1/2 h-12 w-[3px] -translate-y-1/2' : 'top-[3px] left-1/2 h-[3px] w-12 -translate-x-1/2')} />
    </div>
  );
}

/** Miniatura ao vivo de um modelo da biblioteca, desenhada com os seus sensores. Com o mouse em cima, ela se mexe. */
function WidgetThumb({ project, widget, width }: { project: Project; widget: Widget; width: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState(false);
  const t0 = useRef(0);
  const els = useMemo(() => widget.make(160, 120), [widget]);
  const h = Math.round(width * 0.72);
  useEffect(() => {
    const c = ref.current!; const dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(width * dpr)) { c.width = Math.round(width * dpr); c.height = Math.round(h * dpr); }
    const ctx = c.getContext('2d')!;
    const b = bounds(els), pad = 8;
    const k = Math.min((width - pad * 2) / b.w, (h - pad * 2) / b.h, 1.4);
    const sc: Scene = { id: 'thumb', name: '', duration: null, transition: null, bg: { color: 'rgba(0,0,0,0)', color2: '', media: '', fit: 'cover', dim: 0 }, elements: els };
    let raf = 0;
    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
      ctx.setTransform(k * dpr, 0, 0, k * dpr, (width / 2 - (b.x + b.w / 2) * k) * dpr, (h / 2 - (b.y + b.h / 2) * k) * dpr);
      drawScene(ctx, { ...project, width: 4000, height: 4000 }, sc, 1.2, hover ? performance.now() - t0.current + 1300 : 1300);
      if (hover) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  });
  return <canvas ref={ref} onMouseEnter={() => { t0.current = performance.now(); setHover(true); }} onMouseLeave={() => setHover(false)} style={{ width, height: h }} className="block" />;
}

const CATS: WidgetCat[] = ['basic', 'text', 'fxtext', 'gauge', 'bar', 'graph', 'value', 'shape', 'card', 'icon', 'model3d', 'bg'];
/** Miniatura de um fundo animado: parada em um quadro; ao passar o mouse, ela se mexe. */
function BgThumb({ id, width, project }: { id: string; width: number; project: Project }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState(false);
  const h = Math.round(width * 0.72);
  useEffect(() => {
    const c = ref.current!; const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(width * dpr); c.height = Math.round(h * dpr);
    const ctx = c.getContext('2d')!;
    let raf = 0; const t0 = performance.now();
    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#05050a'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.setTransform((width * dpr) / project.width, 0, 0, (h * dpr) / project.height, 0, 0);
      drawBackground(ctx, id, project.width, project.height, hover ? 2 + (performance.now() - t0) / 1000 : 2, { c1: '#22d3ee', c2: '#a855f7', speed: 1, react: 0.5 });
      if (hover) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [id, width, h, hover, project.width, project.height]);
  return <canvas ref={ref} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} style={{ width, height: h }} className="block" />;
}

/** Imagens e GIFs usados no projeto, em base64, para salvar o projeto num arquivo só. */
async function packMedia(project: Project) {
  const media: Record<string, string> = {};
  const ids = project.scenes.flatMap((s) => [s.bg.media, ...s.elements.map((e) => (e.type === 'image' ? e.media : ''))]).filter(Boolean);
  for (const id of new Set(ids)) {
    const data = await cc.lcdMedia(id);
    if (data) { let bin = ''; const u = new Uint8Array(data); for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000)); media[id] = btoa(bin); }
  }
  return media;
}
/** Lê um arquivo de projeto: guarda as imagens dele na pasta do editor e devolve o projeto apontando para elas. */
async function unpackProject(j: any): Promise<Project | null> {
  const map: Record<string, string> = {};
  for (const [id, b64] of Object.entries<string>(j?.media || {})) {
    const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const r = await cc.lcdAddMedia(id, u.buffer);
    if ('id' in r) map[id] = r.id;
  }
  const p = normalize(j?.project || j?.layout || j);
  if (!p) return null;
  return { ...p, scenes: p.scenes.map((s) => ({ ...s, bg: { ...s.bg, media: map[s.bg.media] || s.bg.media }, elements: s.elements.map((e) => (e.type === 'image' ? { ...e, media: map[e.media] || e.media } : e)) })) };
}
/** Miniatura da primeira tela do projeto (imagem JPEG pequena). */
function projectThumb(project: Project) {
  const c = document.createElement('canvas'); c.width = 240; c.height = Math.round(240 * project.height / project.width);
  const g = c.getContext('2d')!; g.scale(c.width / project.width, c.height / project.height);
  try { drawScene(g, project, project.scenes[0], 1.5, performance.now()); } catch { /* */ }
  return c.toDataURL('image/jpeg', 0.82);
}

/** Aba Projetos: salva o projeto inteiro (todas as telas, animações e transições) em Documentos e abre os salvos. */
function Projects({ project, width, onOpen }: { project: Project; width: number; onOpen: (p: Project) => void }) {
  const { toast } = useApp();
  type Meta = { id: string; name: string; savedAt: number; scenes: number; thumb: string };
  const [list, setList] = useState<Meta[]>([]);
  const [current, setCurrent] = useState<{ id: string; name: string } | null>(() => { try { return JSON.parse(localStorage.getItem('cc.lcd.projAtual') || 'null'); } catch { return null; } });
  const [name, setName] = useState(current?.name || project.name);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [dir, setDir] = useState('');
  const refresh = () => { cc.lcdProjDirGet().then(setDir).catch(() => {}); return cc.lcdProjList().then(setList).catch(() => setList([])); };
  useEffect(() => { refresh(); }, []);
  const remember = (m: { id: string; name: string } | null) => { setCurrent(m); try { localStorage.setItem('cc.lcd.projAtual', JSON.stringify(m)); } catch { /* */ } };
  const save = async (asNew: boolean) => {
    setBusy(true);
    try {
      const nm = name.trim() || project.name || tr("Projeto sem nome");
      const r = await cc.lcdProjSave(asNew ? null : current?.id || null, { name: nm, thumb: projectThumb(project), project: { ...project, name: nm }, media: await packMedia(project) });
      if ('error' in r) toast(tr("Não deu para salvar o projeto: {0}", r.error), 'error');
      else { remember(r); setName(r.name); toast(tr("O projeto {0} foi salvo em Documentos.", r.name)); await refresh(); }
    } finally { setBusy(false); }
  };
  const open = async (m: Meta, copy = false) => {
    const j = await cc.lcdProjLoad(m.id); const p = j ? await unpackProject(j) : null;
    if (!p) { toast(tr("Esse arquivo não é um projeto da tela da bomba."), 'error'); return; }
    if (copy) {
      const nm = tr("{0} (cópia)", m.name);
      const r = await cc.lcdProjSave(null, { name: nm, thumb: m.thumb, project: { ...p, name: nm }, media: j.media || {} });
      if (!('error' in r)) { toast(tr("O projeto {0} foi duplicado.", m.name)); await refresh(); }
      return;
    }
    onOpen(p); remember({ id: m.id, name: m.name }); setName(m.name);
    toast(tr("O projeto {0} foi aberto. Para voltar ao anterior, use Ctrl+Z.", m.name));
  };
  const cols = width >= 330 ? 2 : 1;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 px-3 pb-3 pt-3">
        <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("Nome do projeto")} />
        <div className="flex gap-1.5">
          <Button size="sm" className="flex-1" disabled={busy} onClick={() => save(false)}>{current ? tr("Salvar") : tr("Salvar projeto")}</Button>
          {current && <Button size="sm" variant="ghost" disabled={busy} onClick={() => save(true)}>{tr("Salvar como novo")}</Button>}
        </div>
        <p className="text-[11px] leading-relaxed text-faint">{current ? tr("Salvar troca o arquivo de {0} pela versão atual, com todas as telas.", current.name) : tr("Salva todas as telas, as animações e as transições num arquivo em Documentos.")}</p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {!list.length && <p className="px-1 py-6 text-center text-[12px] leading-relaxed text-muted">{tr("Nenhum projeto salvo ainda. Dê um nome e clique em Salvar projeto.")}</p>}
        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {list.map((m) => (
            <div key={m.id} className={cx('overflow-hidden rounded-xl border bg-surface-2/40', current?.id === m.id ? 'border-accent' : 'border-line')}>
              <button type="button" onClick={() => open(m)} title={tr("Abrir este projeto")} className="block w-full bg-black/40">
                {m.thumb ? <img src={m.thumb} alt="" className="block aspect-[4/3] w-full object-cover" /> : <div className="aspect-[4/3] w-full" />}
              </button>
              <div className="space-y-1 p-2">
                {renaming === m.id
                  ? <input autoFocus className={cx(inputCls, 'h-7')} defaultValue={m.name} onBlur={async (e) => { setRenaming(null); if (e.target.value.trim() && e.target.value !== m.name) { await cc.lcdProjRename(m.id, e.target.value); if (current?.id === m.id) { remember({ id: m.id, name: e.target.value.trim() }); setName(e.target.value.trim()); } refresh(); } }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setRenaming(null); }} />
                  : <div className="break-words text-[12.5px] font-semibold leading-tight">{m.name}</div>}
                <div className="text-[11px] text-faint">{tr("{0} telas", m.scenes)} · {new Date(m.savedAt).toLocaleString(LOCALE, { dateStyle: 'short', timeStyle: 'short' })}</div>
                <div className="flex gap-1 pt-0.5">
                  <Button size="sm" variant="ghost" className="flex-1" onClick={() => open(m)}>{tr("Abrir")}</Button>
                  <Button size="sm" variant="ghost" icon={<Pencil size={13} />} title={tr("Renomear")} onClick={() => setRenaming(m.id)} />
                  <Button size="sm" variant="ghost" icon={<Copy size={13} />} title={tr("Duplicar")} onClick={() => open(m, true)} />
                  <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} title={confirmDel === m.id ? tr("Clique de novo para apagar. Não dá para desfazer.") : tr("Apagar")}
                    className={confirmDel === m.id ? 'text-danger' : ''}
                    onClick={async () => { if (confirmDel !== m.id) { setConfirmDel(m.id); toast(tr("Clique de novo na lixeira para apagar {0}. Não dá para desfazer.", m.name)); setTimeout(() => setConfirmDel((c) => (c === m.id ? null : c)), 4000); return; } setConfirmDel(null); await cc.lcdProjDelete(m.id); if (current?.id === m.id) remember(null); toast(tr("O projeto {0} foi apagado.", m.name)); refresh(); }} />
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-lg border border-line p-2">
          <div className="text-[11px] text-faint">{tr("Pasta dos projetos")}</div>
          <div className="mb-1.5 break-all text-[11.5px] text-muted">{dir}</div>
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" className="flex-1" onClick={() => cc.lcdProjFolder()}>{tr("Abrir")}</Button>
            <Button size="sm" variant="ghost" className="flex-1" onClick={async () => { const r = await cc.lcdProjDirPick(true); if (r) { toast(r.moved ? tr("Os projetos agora ficam em {0}. {1} projetos foram movidos para lá.", r.dir, r.moved) : tr("Os projetos agora ficam em {0}.", r.dir)); refresh(); } }}>{tr("Trocar a pasta")}</Button>
          </div>
          <p className="mt-1 text-[10.5px] leading-snug text-faint">{tr("Ao trocar, os projetos da pasta atual são movidos para a nova.")}</p>
        </div>
      </div>
    </div>
  );
}

/** Biblioteca: elementos, modelos prontos e fundos animados, em seções que abrem e fecham (várias podem ficar abertas). */
function Library({ project, width, onAdd, onPickImage, onApplyBg, currentBg }: { project: Project; width: number; onAdd: (els: El[]) => void; onPickImage: () => void; onApplyBg: (id: string) => void; currentBg?: string }) {
  const [open, setOpen] = useState<WidgetCat[]>(() => { try { return JSON.parse(localStorage.getItem('cc.lcd.open') || '["gauge"]'); } catch { return ['gauge']; } });
  const all = useMemo(() => widgets(), []);
  const cols = width >= 330 ? 3 : 2;
  const tileW = Math.floor((width - 24 - (cols - 1) * 6) / cols);
  const toggle = (c: WidgetCat | 'fav') => setOpen((o) => { const n = o.includes(c as WidgetCat) ? o.filter((x) => x !== c) : [...o, c as WidgetCat]; localStorage.setItem('cc.lcd.open', JSON.stringify(n)); return n; });
  const { favs, toggle: toggleFav } = useFavs(LIB_FAV);
  const favList = favs.map((id) => all.find((w) => w.id === id)).filter((w): w is (typeof all)[number] => !!w);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {(favList.length ? ['fav' as const, ...CATS] : CATS).map((cat) => {
          const list = cat === 'fav' ? favList : all.filter((w) => w.cat === cat);
          const isOpen = cat === 'fav' ? !open.includes('fav' as WidgetCat) : open.includes(cat);
          return (
            <div key={cat} className="border-b border-line last:border-b-0">
              <button type="button" onClick={() => toggle(cat)} className="flex w-full items-center gap-2 py-2.5 text-left text-[12.5px] font-medium text-fg hover:text-accent">
                <ChevronDown size={14} className={cx('shrink-0 text-faint transition-transform', !isOpen && '-rotate-90')} />
                {cat === 'fav' && <Star size={13} className="shrink-0 text-amber-300" fill="currentColor" />}
                <span className="flex-1">{cat === 'fav' ? tr("Favoritos") : CAT_LABEL[cat]}</span>
                <span className="rounded-full bg-surface-2 px-1.5 text-[10.5px] tabular-nums text-faint">{list.length + (cat === 'basic' ? 1 : 0)}</span>
              </button>
              {isOpen && (
                <div className="grid gap-1.5 pb-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                  {cat === 'basic' && (
                    <button type="button" onClick={onPickImage} title={tr("Escolha uma imagem ou um GIF. Você também pode soltar o arquivo direto na tela.")}
                      className="group flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong p-2 text-[11.5px] text-muted transition hover:border-accent hover:text-fg" style={{ minHeight: tileW * 0.72 + 30 }}>
                      <span className="text-faint group-hover:text-accent">{ICON.image}</span>{TYPE_LABEL.image}
                    </button>
                  )}
                  {list.map((w) => {
                    const star = <FavStar fav={favs.includes(w.id)} onClick={() => toggleFav(w.id)} group="lib" />;
                    if (w.bg) {
                      const active = currentBg === w.bg;
                      return (
                        <div key={w.id} className="group/lib relative flex">
                          <button type="button" onClick={() => onApplyBg(w.bg!)} title={tr("Clique para usar este fundo animado na tela aberta.")}
                            className={cx('group flex w-full flex-col overflow-hidden rounded-xl border bg-black/40 text-left transition hover:-translate-y-px', active ? 'border-accent shadow-[0_0_0_2px_var(--accent-soft)]' : 'border-line hover:border-accent/60')}>
                            <BgThumb id={w.bg} width={tileW} project={project} />
                            <span className="border-t border-line/60 bg-surface/80 px-2 py-1.5 text-[11px] leading-tight text-muted group-hover:text-fg">{w.name}</span>
                          </button>
                          {star}
                        </div>
                      );
                    }
                    const name = w.name || TYPE_LABEL[w.make(0, 0)[0].type];
                    return (
                      <div key={w.id} className="group/lib relative flex">
                        <button type="button" draggable title={tr("Clique para adicionar no centro ou arraste até a tela.")}
                          onDragStart={(e) => { e.dataTransfer.setData(DND_WIDGET, w.id); e.dataTransfer.effectAllowed = 'copy'; }}
                          onClick={() => onAdd(w.make(project.width / 2, project.height / 2))}
                          className="group flex w-full flex-col overflow-hidden rounded-xl border border-line bg-black/40 text-left transition hover:-translate-y-px hover:border-accent/60 active:translate-y-0">
                          <div className="bg-[radial-gradient(ellipse_at_50%_30%,rgba(255,255,255,0.06),transparent_70%)]"><WidgetThumb project={project} widget={w} width={tileW} /></div>
                          <span className="border-t border-line/60 bg-surface/80 px-2 py-1.5 text-[11px] leading-tight text-muted group-hover:text-fg">{name}</span>
                        </button>
                        {star}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- miniaturas ----------
function SceneThumb({ project, scene, width = 112, t = 1.5, fluid }: { project: Project; scene: Scene; width?: number; t?: number; fluid?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const h = Math.round((width * project.height) / project.width);
  useEffect(() => {
    const c = ref.current!; const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(width * dpr); c.height = Math.round(h * dpr);
    const ctx = c.getContext('2d')!;
    ctx.setTransform((width * dpr) / project.width, 0, 0, (h * dpr) / project.height, 0, 0);
    drawScene(ctx, project, scene, t, 0);
  });
  return <canvas ref={ref} style={fluid ? { width: '100%', height: 'auto', aspectRatio: `${project.width} / ${project.height}` } : { width, height: h }} className="block" />;
}
/** Um modelo do acervo: a miniatura passa pelas telas enquanto o mouse está em cima. */
function TemplateCard({ project, name, style, onPick }: { project: Project; name: string; style?: string; onPick: () => void }) {
  const [i, setI] = useState(0);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    if (!hover || project.scenes.length < 2) { setI(0); return; }
    const iv = setInterval(() => setI((x) => (x + 1) % project.scenes.length), 1100);
    return () => clearInterval(iv);
  }, [hover, project.scenes.length]);
  return (
    <button type="button" onClick={onPick} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      className="group flex flex-col gap-2 rounded-xl border border-line bg-surface-2/50 p-2.5 text-left transition hover:border-accent/60 hover:bg-hover">
      <div className="relative overflow-hidden rounded-lg ring-1 ring-black/40">
        <SceneThumb project={project} scene={project.scenes[i] || project.scenes[0]} width={268} fluid />
        <span className="absolute right-1.5 top-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10.5px] text-white">{project.scenes.length > 1 ? tr("{0} telas", project.scenes.length) : tr("1 tela")}</span>
        {project.scenes.length > 1 && (
          <div className="absolute inset-x-0 bottom-1.5 flex justify-center gap-1">
            {project.scenes.map((s, k) => <span key={s.id} className={cx('h-1.5 rounded-full transition-all', k === i ? 'w-4 bg-white' : 'w-1.5 bg-white/45')} />)}
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 px-0.5">
        <span className="min-w-0 flex-1 text-[12.5px] font-semibold leading-tight">{name}</span>
        {style && <span className="shrink-0 rounded-full border border-line px-1.5 py-0.5 text-[10px] text-muted">{style}</span>}
      </div>
      <span className="px-0.5 text-[11px] leading-snug text-faint">{project.scenes.map((s) => s.name).join(' · ')}</span>
    </button>
  );
}
/** Acervo de modelos com filtros por quantidade de telas e por estilo. */
function TemplateGallery({ dev, onPick }: { dev: { width: number; height: number } | null | undefined; onPick: (p: Project) => void }) {
  const [screens, setScreens] = useState<number>(0);
  const [style, setStyle] = useState<GalleryStyle | ''>('');
  const [hw, setHw] = useState<HwKind | ''>('');
  const all = useMemo(() => {
    const base = templates().map((t) => ({ id: t.id, name: t.name, screens: t.id === 'showcase' ? 3 : 1, style: (t.id === 'graph' ? 'tech' : t.id === 'duo' || t.id === 'showcase' ? 'neon' : 'minimal') as GalleryStyle, hw: 'system' as HwKind, make: t.make }));
    const old = galleryTemplates().map((t) => ({ ...t, hw: 'system' as HwKind }));
    return [...base, ...hwTemplates(), ...old].map((t) => { const p0 = t.make(); return { ...t, project: dev ? fitProject(p0, dev.width, dev.height) : p0 }; });
  }, [dev]);
  const list = all.filter((t) => (!screens || t.screens === screens) && (!style || t.style === style || t.id === 'blank') && (!hw || t.hw === hw || t.id === 'blank'));
  const chip = (active: boolean) => cx('h-7 rounded-full border px-3 text-[12px] transition', active ? 'border-accent bg-accent-soft text-fg' : 'border-line text-muted hover:border-line-strong hover:text-fg');
  return (
    <div className="flex h-full flex-col">
      <p className="mb-3 text-[13px] text-muted">{tr("Escolha um modelo para começar. O modelo troca o projeto atual, e você pode voltar ao anterior com Ctrl+Z. Passe o mouse num modelo para ver as telas dele.")}</p>
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11.5px] font-semibold uppercase tracking-wide text-faint">{tr("Peça")}</span>
        <button type="button" className={chip(!hw)} onClick={() => setHw('')}>{tr("Todas")}</button>
        {HW_ORDER.map((h) => <button key={h} type="button" className={chip(hw === h)} onClick={() => setHw(h)}>{HW_LABEL[h]}</button>)}
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11.5px] font-semibold uppercase tracking-wide text-faint">{tr("Telas")}</span>
        {[0, 1, 2, 3, 4].map((n) => <button key={n} type="button" className={chip(screens === n)} onClick={() => setScreens(n)}>{n === 0 ? tr("Todas") : n === 1 ? tr("1 tela") : tr("{0} telas", n)}</button>)}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11.5px] font-semibold uppercase tracking-wide text-faint">{tr("Estilo")}</span>
        <button type="button" className={chip(!style)} onClick={() => setStyle('')}>{tr("Todos")}</button>
        {(Object.keys(STYLE_LABEL) as GalleryStyle[]).map((s) => <button key={s} type="button" className={chip(style === s)} onClick={() => setStyle(s)}>{STYLE_LABEL[s]}</button>)}
        <span className="ml-auto text-[11.5px] text-faint">{tr("{0} modelos", list.length)}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {list.map((t) => <TemplateCard key={t.id} project={t.project} name={t.name} style={STYLE_LABEL[t.style]} onPick={() => onPick(dev ? fitProject(t.make(), dev.width, dev.height) : t.make())} />)}
      </div>
    </div>
  );
}

/** Prévia animada da transição (passe o mouse para ver o movimento). */
/** Favoritos (transições e itens da biblioteca): ficam guardados neste computador e aparecem num grupo no topo da lista.
 *  Todas as listas com a mesma chave se atualizam juntas; por isso, favoritar na aba Tela também muda a aba Projeto. */
const readFavs = (key: string): string[] => { try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };
function useFavs(key: string) {
  const [favs, setFavs] = useState<string[]>(() => readFavs(key));
  useEffect(() => { const on = (e: Event) => { if ((e as CustomEvent).detail === key) setFavs(readFavs(key)); }; window.addEventListener('cc-fav', on); return () => window.removeEventListener('cc-fav', on); }, [key]);
  const toggle = (id: string) => {
    const cur = readFavs(key), next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    localStorage.setItem(key, JSON.stringify(next)); window.dispatchEvent(new CustomEvent('cc-fav', { detail: key }));
  };
  return { favs, toggle };
}
const TRANS_FAV = 'cc.lcd.transFav', LIB_FAV = 'cc.lcd.libFav';
/** Estrela de favoritar, por cima de um quadradinho (aparece ao passar o mouse, ou sempre, se já for favorito). */
function FavStar({ fav, onClick, group }: { fav: boolean; onClick: () => void; group: 'tile' | 'lib' }) {
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onClick(); }} title={fav ? tr("Tirar dos favoritos") : tr("Favoritar")} aria-pressed={fav}
      className={cx('absolute right-1.5 top-1.5 z-10 grid h-5 w-5 place-items-center rounded-full bg-black/55 transition', fav ? 'text-amber-300 opacity-100' : 'text-white/80 opacity-0 hover:text-amber-200 focus-visible:opacity-100', !fav && (group === 'tile' ? 'group-hover/tile:opacity-100' : 'group-hover/lib:opacity-100'))}>
      <Star size={11} fill={fav ? 'currentColor' : 'none'} strokeWidth={2.2} />
    </button>
  );
}
function TransTile({ type, active, onClick, fav, onFav }: { type: TransType; active: boolean; onClick: () => void; fav: boolean; onFav: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    const c = ref.current!; const dpr = window.devicePixelRatio || 1; const W = 72, H = 46;
    c.width = W * dpr; c.height = H * dpr;
    const ctx = c.getContext('2d')!; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let raf = 0; const t0 = performance.now();
    const draw = () => {
      const k = hover ? ((performance.now() - t0) / 1400) % 1.4 : 0.55;
      compositeDemo(ctx, type, Math.min(1, k), W, H);
      if (hover) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [type, hover]);
  return (
    <div className="group/tile relative" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button type="button" onClick={onClick} title={TRANS_LABEL[type]}
        className={cx('flex w-full flex-col items-center gap-1 rounded-lg border p-1 text-[10.5px] leading-tight transition', active ? 'border-accent bg-accent-soft text-fg' : 'border-line text-muted hover:border-line-strong hover:text-fg')}>
        <canvas ref={ref} style={{ width: 72, height: 46 }} className="rounded-md" />
        <span className="flex min-h-[26px] w-full items-center justify-center text-center leading-tight">{TRANS_LABEL[type]}</span>
      </button>
      <FavStar fav={fav} onClick={onFav} group="tile" />
    </div>
  );
}
/** Tira acentos e maiúsculas, para a busca achar "camera" em "Câmera". */
const plain = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Seletor de transições: cada grupo abre e fecha (accordion), e a busca procura pelo nome em todos os grupos. */
function TransPicker({ value, onChange }: { value: Transition; onChange: (t: Transition, commit?: boolean) => void }) {
  const [open, setOpen] = useState<TransGroup | 'fav' | null>(() => (readFavs(TRANS_FAV).length ? 'fav' : TRANS_GROUP[value.type] ?? 'basic'));
  const [q, setQ] = useState('');
  const nq = plain(q.trim());
  const pick = (tp: TransType) => onChange({ ...value, type: tp, ms: tp === 'none' ? 0 : value.ms || (TRANS_GROUP[tp] === 'basic' ? 600 : 900) });
  const { favs: favIds, toggle } = useFavs(TRANS_FAV);
  const favs = favIds.filter((x): x is TransType => x in TRANS_LABEL);
  const match = (tp: TransType) => !nq || plain(TRANS_LABEL[tp]).includes(nq);
  // as favoritas aparecem primeiro, num grupo próprio, além de continuarem no grupo delas
  const groups: { grp: TransGroup | 'fav'; items: TransType[] }[] = [
    { grp: 'fav' as const, items: favs.filter(match) },
    ...TRANS_GROUP_ORDER.map((grp) => ({ grp, items: TRANS_TYPES.filter((tp) => TRANS_GROUP[tp] === grp && match(tp)) })),
  ].filter((x) => x.items.length);
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-2/50 px-2.5 py-1.5">
        <Search size={14} className="shrink-0 text-faint" />
        <input className="w-full bg-transparent text-[12.5px] outline-none" placeholder={tr("Procurar transição")} value={q} onChange={(e) => setQ(e.target.value)} />
        {q && <button type="button" className="shrink-0 text-faint hover:text-fg" onClick={() => setQ('')} title={tr("Apagar a busca")}><X size={13} /></button>}
      </div>
      {groups.length === 0 && <p className="px-1 text-[12px] text-faint">{tr("Nenhuma transição tem esse nome. Tente outra palavra.")}</p>}
      {!favs.length && !nq && <p className="px-1 text-[11px] leading-snug text-faint">{tr("Passe o mouse numa transição e clique na estrela para favoritar. As favoritas aparecem no topo da lista.")}</p>}
      <div className="overflow-hidden rounded-lg border border-line">
        {groups.map(({ grp, items }) => {
          const isOpen = !!nq || open === grp;
          const hasActive = items.includes(value.type);
          return (
            <div key={grp} className="border-b border-line last:border-b-0">
              <button type="button" onClick={() => !nq && setOpen(isOpen ? null : grp)} aria-expanded={isOpen}
                className={cx('flex w-full items-center gap-2 px-2.5 py-2 text-left text-[12px] font-semibold transition hover:bg-hover', isOpen ? 'text-fg' : 'text-muted')}>
                <ChevronDown size={14} className={cx('shrink-0 text-faint transition-transform', !isOpen && '-rotate-90')} />
                {grp === 'fav' && <Star size={13} className="shrink-0 text-amber-300" fill="currentColor" />}
                <span className="flex-1">{grp === 'fav' ? tr("Favoritas") : TRANS_GROUP_LABEL[grp]}</span>
                {hasActive && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
                <span className="text-[11px] font-normal tabular-nums text-faint">{items.length}</span>
              </button>
              {isOpen && (
                <div className="px-2 pb-2.5">
                  {grp === 'morph' && (
                    <p className="mb-1.5 text-[11px] leading-snug text-faint">
                      {tr("Cada elemento da tela anterior voa até o elemento parecido da tela nova, como uma metamorfose.")}{' '}
                      {tr("As variações mudam o jeito do voo: com elástico, em cascata, girando, com rastro e outras. As miniaturas abaixo mostram só uma ideia do movimento.")}
                    </p>
                  )}
                  <div className="grid grid-cols-3 gap-1.5">
                    {items.map((tp) => <TransTile key={tp} type={tp} active={value.type === tp} onClick={() => pick(tp)} fav={favs.includes(tp)} onFav={() => toggle(tp)} />)}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {value.type !== 'none' && (
        <Field label={tr("Duração da transição: {0} segundo", fmtSec(value.ms / 1000))}>
          <Slider value={value.ms} min={150} max={3000} step={50} onChange={(v) => onChange({ ...value, ms: v })} />
        </Field>
      )}
    </div>
  );
}

// ---------- estado da bomba ----------
function useLcdStatus() {
  const [s, setS] = useState<LcdStatus | null>(null);
  const refresh = useCallback(() => cc.lcdStatus().then(setS).catch(() => {}), []);
  useEffect(() => { refresh(); const iv = setInterval(refresh, 1500); return () => clearInterval(iv); }, [refresh]);
  return { status: s, refresh, setStatus: setS };
}
/**
 * Barra do visor da bomba, acima da área de edição: liga e desliga o visor (a tela apaga e acende aos poucos, e o envio
 * continua ligado) e muda o brilho do visor. As duas escolhas ficam guardadas e valem também com o editor fechado.
 */
function DisplayBar({ mode }: { mode?: React.ReactNode }) {
  const [st, setSt] = useState<LcdStatus | null>(null);
  useEffect(() => {
    const load = () => cc.lcdStatus().then(setSt).catch(() => {});
    load();
    const iv = setInterval(load, 4000);
    return () => clearInterval(iv);
  }, []);
  if (!st || !st.platform) return mode ? <div className="flex justify-end border-b border-line bg-surface/60 px-4 py-2">{mode}</div> : null;
  const on = st.screenOn;
  const setBrightness = (v: number) => { setSt((x) => (x ? { ...x, brightness: v } : x)); cc.lcdSetBrightness(v).catch(() => {}); };
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-line bg-surface/60 px-4 py-2 text-[12px]">
      <span className="flex items-center gap-1.5 font-semibold text-fg"><MonitorSmartphone size={14} className="text-accent" />{tr("Visor da bomba")}</span>
      <button type="button" role="switch" aria-checked={on} onClick={async () => setSt(await cc.lcdSetScreen(!on))}
        title={on ? tr("Desliga o visor da bomba. A imagem apaga aos poucos, e o envio continua ligado.") : tr("Liga o visor da bomba. A imagem acende aos poucos.")}
        className="flex items-center gap-2 rounded-full text-muted hover:text-fg">
        <span className={cx('relative h-5 w-9 rounded-full transition', on ? 'bg-accent' : 'bg-surface-2 ring-1 ring-line-strong')}>
          <span className={cx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', on ? 'left-[18px]' : 'left-0.5')} />
        </span>
        <span className="font-medium">{on ? tr("Ligado") : tr("Desligado")}</span>
      </button>
      <label className={cx('flex items-center gap-2', !on && 'opacity-50')}>
        <span className="text-muted">{tr("Brilho")}</span>
        <input type="range" min={5} max={100} step={1} value={st.brightness} disabled={!on} onChange={(e) => setBrightness(+e.target.value)}
          className="h-1 w-40 cursor-pointer accent-[var(--accent)]" title={tr("Brilho do visor da bomba")} />
        <span className="w-9 tabular-nums text-fg">{st.brightness}%</span>
      </label>
      {!st.enabled && <span className="text-[11.5px] text-faint">{tr("O envio para a bomba está desligado. Para ver o efeito, clique em Enviar para a bomba.")}</span>}
      {/* o que a bomba mostra enquanto você edita: Ao vivo ou Editar */}
      {mode && <div className="ml-auto">{mode}</div>}
    </div>
  );
}

function statusLine(s: LcdStatus | null): { tone: 'ok' | 'warn' | 'off' | 'error'; text: string } {
  if (!s) return { tone: 'off', text: tr("Procurando a tela da bomba.") };
  if (!s.platform) return { tone: 'error', text: tr("A tela da bomba só funciona no Windows por enquanto.") };
  if (!s.device) return { tone: 'error', text: s.error || tr("Nenhuma tela de bomba foi encontrada.") };
  if (!s.enabled) return { tone: 'off', text: tr("O envio está desligado, e a tela da bomba fica apagada.") };
  if (s.needsSetup) return { tone: 'warn', text: tr("O Windows precisa da sua permissão de administrador para o CleanCode enviar imagens para a bomba.") };
  if (s.link === 'live') return { tone: 'ok', text: tr("Enviando {0} quadros por segundo. Cada quadro leva {1} ms para chegar.", s.fps.toLocaleString(LOCALE, { maximumFractionDigits: 1 }), s.frameMs) };
  if (s.link === 'busy' && s.holder && /asus_framework/i.test(s.holder)) return { tone: 'warn', text: tr("A bomba está recusando as imagens porque o Armoury Crate (processo {0}) segura a tela. Clique em Reiniciar a tela para liberar.", s.holder) };
  if (s.link === 'busy' && s.holder && /aida64/i.test(s.holder)) return { tone: 'warn', text: tr("A bomba está recusando as imagens porque o AIDA64 segura a tela. Desligue o LCD da ROG no AIDA64 ou feche o AIDA64.") };
  if (s.link === 'busy' && s.refuse) return { tone: 'warn', text: tr("A bomba está recusando as imagens. O motivo informado foi: {0}. Clique em Reiniciar a tela para tentar de novo.", s.refuse) };
  if (s.link === 'busy') return { tone: 'warn', text: tr("A bomba está recusando as imagens porque outro programa segura a tela. Pode ser o AIDA64 com o LCD da ROG ligado ou o processo asus_framework do Armoury Crate. Feche o AIDA64 ou encerre o asus_framework no Gerenciador de Tarefas. Enquanto isso, a bomba fica parada na última imagem que recebeu.") };
  if (s.link === 'error') return { tone: 'error', text: s.error || tr("O programa da tela parou de responder.") };
  return { tone: 'warn', text: tr("Abrindo o programa que envia as imagens para a bomba.") };
}

// ======================================================================================
export default function PumpScreen() {
  const { toast, confirm } = useApp();
  const { status, refresh, setStatus } = useLcdStatus();
  const dev = status?.device;
  const initial = useMemo(() => templates()[0].make(), []);
  const hist = useHistory(initial);
  const { project, set } = hist;
  const [loaded, setLoaded] = useState(false);
  const [sceneId, setSceneId] = useState<string>(initial.scenes[0].id);
  const [sel, setSel] = useState<string | null>(null);
  // quadros-chave escolhidos (vários com Ctrl, Shift ou a área tracejada na linha do tempo); selKey é o último
  const [selKeys, setSelKeys] = useState<string[]>([]);
  const selKey = selKeys.length ? selKeys[selKeys.length - 1] : null;
  const setSelKey = useCallback((id: string | null) => setSelKeys(id ? [id] : []), []);
  keySel = selKeys;
  const keyClip = useRef<{ elId: string; key: Key }[]>([]);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [playAll, setPlayAll] = useState(false);
  // Ao vivo: a bomba gira todas as telas, com as transições, enquanto você edita. Editar: a bomba mostra só a tela aberta.
  const [onAir, setOnAirState] = useState(() => localStorage.getItem('cc.lcd.aoVivo') === '1');
  const setOnAir = (v: boolean) => { setOnAirState(v); try { localStorage.setItem('cc.lcd.aoVivo', v ? '1' : '0'); } catch { /* */ } };
  const [globalMs, setGlobalMs] = useState(0);
  const [tplOpen, setTplOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const [leftTab, setLeftTabState] = useState<'lib' | 'proj'>(() => (localStorage.getItem('cc.lcd.aba') === 'proj' ? 'proj' : 'lib'));
  const setLeftTab = (k: 'lib' | 'proj') => { setLeftTabState(k); try { localStorage.setItem('cc.lcd.aba', k); } catch { /* */ } };
  const replaceTarget = useRef<string | null>(null);

  const scene = project.scenes.find((s) => s.id === sceneId) || project.scenes[0];
  const dur = sceneDuration(project, scene);
  const selected = scene.elements.find((e) => e.id === sel) || null;
  // seleção múltipla (Ctrl + clique). O elemento principal (sel) é o que aparece no painel de propriedades.
  const [selIds, setSelIds] = useState<string[]>([]);
  const ids = useMemo(() => (sel ? (selIds.includes(sel) ? selIds.filter((id) => scene.elements.some((e) => e.id === id)) : [sel]) : []), [sel, selIds, scene.elements]);
  const pickEl = useCallback((id: string | null, additive = false, single = false) => {
    setSelKey(null);
    if (!id) { setSel(null); setSelIds([]); return; }
    // um item de grupo traz o grupo inteiro (o clique duplo entra no grupo e pega só o item)
    const g = single ? undefined : scene.elements.find((e) => e.id === id)?.group;
    const members = g ? scene.elements.filter((e) => e.group === g).map((e) => e.id) : [id];
    if (!additive) { setSel(id); setSelIds(members); return; }
    const cur = sel ? (selIds.includes(sel) ? selIds : [sel]) : [];
    const has = cur.includes(id);
    const next = has ? cur.filter((x) => !members.includes(x)) : [...cur, ...members.filter((m) => !cur.includes(m))];
    setSelIds(next);
    setSel(has ? (next[next.length - 1] ?? null) : id);
  }, [sel, selIds, scene.elements]);
  /** Copia os elementos com ids novos (e grupos novos), deslocados em (dx, dy). */
  const cloneEls = useCallback((list: El[], dx: number, dy: number): El[] => {
    const groups = new Map<string, string>();
    return list.map((x) => ({
      ...x, id: uid(), x: x.x + dx, y: x.y + dy,
      group: x.group ? (groups.get(x.group) || (groups.set(x.group, uid()), groups.get(x.group))) : undefined,
      anim: x.anim ? { ...x.anim, keys: x.anim.keys.map((k) => ({ ...k, id: uid(), x: k.x + dx, y: k.y + dy })) } : undefined,
    }) as El);
  }, []);
  const clipRef = useRef<El[]>([]);

  // sensores ao vivo (os valores do painel e da prévia atualizam a cada segundo)
  useEffect(() => { const release = sensors.use(); const off = sensors.onChange(() => setTick((n) => n + 1)); return () => { release(); off(); }; }, []);
  // carrega o projeto salvo
  useEffect(() => {
    cc.lcdGetLayout().then((raw) => { const p = normalize(raw); if (p) { hist.reset(p); setSceneId(p.scenes[0].id); } setLoaded(true); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // ajusta o projeto ao tamanho da tela conectada
  useEffect(() => {
    if (!dev || !loaded) return;
    const w = project.rotate % 180 ? dev.height : dev.width, h = project.rotate % 180 ? dev.width : dev.height;
    if (project.width !== w || project.height !== h) set((p) => fitProject(p, w, h), false);
  }, [dev?.width, dev?.height, project.rotate, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  // salva sozinho, 400 ms depois da última mudança
  useEffect(() => {
    if (!loaded) return;
    const id = setTimeout(() => { cc.lcdSaveLayout(project); }, 400);
    return () => clearTimeout(id);
  }, [project, loaded]);
  // a prévia atualiza os sensores no mesmo intervalo da bomba
  useEffect(() => { sensors.setRate(project.sensorRate || 1000); }, [project.sensorRate]);
  // fontes importadas do projeto
  useEffect(() => { loadProjectFonts(project); }, [project.fonts]); // eslint-disable-line react-hooks/exhaustive-deps
  // a bomba mostra a tela em edição; tocando todas as telas, ela volta para a rotação
  // a bomba segue só o modo: Ao vivo gira todas as telas; Editar mostra a tela aberta. O play mexe só na prévia do editor.
  useEffect(() => { cc.lcdFocus(onAir ? null : scene.id); }, [onAir ? '' : scene.id, onAir]);
  useEffect(() => () => cc.lcdFocus(null), []);

  // reprodução
  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000; last = now;
      if (playAll) setGlobalMs((g) => g + dt * 1000);
      else setTime((t) => (t + dt) % dur);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, playAll, dur]);
  const playInfo = playing && playAll ? timelineAt(project, globalMs / 1000) : null;

  // ---------- edição ----------
  const setScene = useCallback((id: string, fn: (s: Scene) => Scene, commit = true) => set((p) => ({ ...p, scenes: p.scenes.map((s) => (s.id === id ? fn(s) : s)) }), commit), [set]);
  const setEls = useCallback((fn: (els: El[]) => El[], commit = true) => setScene(scene.id, (s) => ({ ...s, elements: fn(s.elements) }), commit), [setScene, scene.id]);
  /** Ordem das camadas selecionadas: uma para cima ou para baixo, ou direto para o topo ou para o fundo. */
  const orderIds = useCallback((to: 'up' | 'down' | 'top' | 'bottom', list: string[]) => setEls((els) => {
    const pick = (e: El) => list.includes(e.id);
    if (to === 'top') return [...els.filter((e) => !pick(e)), ...els.filter(pick)];
    if (to === 'bottom') return [...els.filter(pick), ...els.filter((e) => !pick(e))];
    const arr = [...els];
    if (to === 'up') { for (let i = arr.length - 2; i >= 0; i--) if (pick(arr[i]) && !pick(arr[i + 1])) [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]]; }
    else { for (let i = 1; i < arr.length; i++) if (pick(arr[i]) && !pick(arr[i - 1])) [arr[i], arr[i - 1]] = [arr[i - 1], arr[i]]; }
    return arr;
  }), [setEls]);
  /** Ctrl + G agrupa; Ctrl + Shift + G desagrupa. */
  const groupSel = useCallback((on: boolean, list: string[]) => {
    if (on && list.length < 2) return;
    const g = uid();
    setEls((els) => els.map((e) => (list.includes(e.id) ? ({ ...e, group: on ? g : undefined } as El) : e)));
  }, [setEls]);
  const patch = useCallback((id: string, p: Partial<El> | ((e: El) => El), commit = true) => setEls((els) => els.map((e) => {
    if (e.id !== id) return e;
    const n = typeof p === 'function' ? p(e) : ({ ...e, ...p } as El);
    // texto, fonte, tamanho, peso, legenda ou formato mudou: a caixa fica do tamanho exato do texto
    const sig = (x: any) => [x.text, x.size, x.font, x.weight, x.italic, x.label, x.labelSize, x.sensor, x.decimals, x.unit, x.format, x.spacing, x.upper, x.outlineW, x.case, x.labelPos, x.labelFont, x.labelWeight, x.labelGap].join('|');
    return isTextLike(n) && sig(n) !== sig(e) ? fitEl(n) : n;
  }), commit), [setEls]);
  const add = useCallback((el0: El) => { const el = fitEl(el0); setEls((els) => [...els, el]); setSel(el.id); setSelKey(null); }, [setEls]);
  const addMany = useCallback((list0: El[]) => { if (!list0.length) return; const list = list0.map((e) => fitEl(e)); setEls((els) => [...els, ...list]); setSel(list[list.length - 1].id); setSelKey(null); }, [setEls]);
  const [leftW, startLeft] = useResizable('cc.lcd.leftW', 264, 210, 460);
  const [rightW, startRight] = useResizable('cc.lcd.rightW', 300, 260, 560);
  const [layersH, startLayers] = useResizable('cc.lcd.layersH', 220, 90, 520);
  // largura da área do editor: em janelas estreitas, os painéis laterais cedem espaço para a tela da bomba
  const bodyRef = useRef<HTMLDivElement>(null);
  const [bodyW, setBodyW] = useState(1400);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setBodyW(e.contentRect.width));
    if (bodyRef.current) ro.observe(bodyRef.current);
    return () => ro.disconnect();
  }, []);
  const leftEff = Math.round(Math.min(leftW, Math.max(200, bodyW * 0.22)));
  const rightEff = Math.round(Math.min(rightW, Math.max(250, bodyW * 0.26)));
  const remove = useCallback((id: string) => { setEls((els) => els.filter((e) => e.id !== id)); setSel(null); setSelKey(null); }, [setEls]);
  const duplicate = useCallback((id: string) => {
    const e = scene.elements.find((x) => x.id === id); if (!e) return;
    const shift = (k: Key) => ({ ...k, id: uid(), x: k.x + 10, y: k.y + 10 });
    add({ ...e, id: uid(), x: e.x + 10, y: e.y + 10, anim: e.anim ? { ...e.anim, keys: e.anim.keys.map(shift) } : undefined } as El);
  }, [scene, add]);
  const reorder = useCallback((id: string, to: 'up' | 'down' | 'top' | 'bottom' | number) => setEls((els) => {
    const arr = [...els]; const i = arr.findIndex((e) => e.id === id); if (i < 0) return els;
    const [e] = arr.splice(i, 1);
    const j = to === 'top' ? arr.length : to === 'bottom' ? 0 : to === 'up' ? Math.min(arr.length, i + 1) : to === 'down' ? Math.max(0, i - 1) : to;
    arr.splice(j, 0, e);
    return arr;
  }), [setEls]);
  /** Muda a pose: com animação, grava o quadro-chave no segundo da agulha; sem animação, muda o próprio elemento. */
  const setPose = useCallback((id: string, pose: Partial<{ x: number; y: number; rot: number; opacity: number; scale: number }>, commit = true) => {
    patch(id, (e) => {
      if (animated(e)) return poseEdit(e, time, pose);
      const { scale, ...rest } = pose; void scale;
      return { ...e, ...rest } as El;
    }, commit);
  }, [patch, time]);

  const selectScene = (id: string) => { setSceneId(id); setSel(null); setSelKey(null); setTime(0); if (playAll) setPlaying(false); };
  const addScene = () => {
    const s = makeScene(tr("Tela {0}", project.scenes.length + 1), [], { ...scene.bg });
    set((p) => { const i = p.scenes.findIndex((x) => x.id === scene.id); const arr = [...p.scenes]; arr.splice(i + 1, 0, s); return { ...p, scenes: arr }; });
    selectScene(s.id);
  };
  const duplicateScene = (id: string) => {
    const src = project.scenes.find((s) => s.id === id); if (!src) return;
    const copy: Scene = { ...src, id: uid(), name: tr("{0} (cópia)", src.name), elements: src.elements.map((e) => ({ ...e, id: uid() }) as El) };
    set((p) => { const i = p.scenes.findIndex((x) => x.id === id); const arr = [...p.scenes]; arr.splice(i + 1, 0, copy); return { ...p, scenes: arr }; });
    selectScene(copy.id);
  };
  const deleteScene = (id: string) => {
    if (project.scenes.length <= 1) return;
    const i = project.scenes.findIndex((s) => s.id === id);
    set((p) => ({ ...p, scenes: p.scenes.filter((s) => s.id !== id) }));
    const next = project.scenes[i + 1] || project.scenes[i - 1];
    selectScene(next.id);
    toast(tr("A tela foi apagada. Para trazer de volta, use Ctrl+Z."), 'info');
  };
  const moveScene = (id: string, to: number) => set((p) => { const arr = [...p.scenes]; const i = arr.findIndex((s) => s.id === id); const [s] = arr.splice(i, 1); arr.splice(to, 0, s); return { ...p, scenes: arr }; });

  /** Adiciona imagens e GIFs (soltos na tela ou escolhidos no seletor). */
  const addFiles = useCallback(async (files: File[], at?: { x: number; y: number }) => {
    for (const f of files) {
      if (!/^image\//.test(f.type) && !/\.(gif|png|jpe?g|webp|bmp|apng)$/i.test(f.name)) { toast(tr("O arquivo {0} não é uma imagem.", f.name), 'error'); continue; }
      const r = await cc.lcdAddMedia(f.name, await f.arrayBuffer());
      if ('error' in r) { toast(r.error, 'error'); continue; }
      const m = await loadMedia(r.id);
      const W = project.width, H = project.height;
      let w = W, h = H;
      if (m) { const s = Math.min(1, Math.min(W / m.width, H / m.height)); w = Math.round(m.width * s); h = Math.round(m.height * s); }
      const big = w >= W * 0.9 && h >= H * 0.9;
      const p = at || { x: W / 2, y: H / 2 };
      add(makeEl('image', big ? W / 2 : p.x, big ? H / 2 : p.y, { media: r.id, w: big ? W : w, h: big ? H : h, name: f.name.replace(/\.[^.]+$/, '') } as Partial<El>));
    }
  }, [project.width, project.height, add, toast]);

  /** Cola quadros-chave deslocados dt segundos, cada um no próprio elemento (se ele existir nesta tela). Devolve os ids novos. */
  const pasteKeys = (list: { elId: string; key: Key }[], dt: number) => {
    const made: string[] = [];
    const byEl = new Map<string, Key[]>();
    for (const x of list) {
      if (!scene.elements.some((el) => el.id === x.elId)) continue;
      const id = uid(); made.push(id);
      byEl.set(x.elId, [...(byEl.get(x.elId) || []), { ...x.key, id, t: Math.max(0, Math.round((x.key.t + dt) * 100) / 100) }]);
    }
    setEls((els) => els.map((el) => {
      const add = byEl.get(el.id); if (!add) return el;
      const a = el.anim || { keys: [], loop: 'none' as LoopMode };
      return { ...el, anim: { ...a, preset: undefined, keys: sortKeys([...a.keys.filter((k) => !add.some((n) => Math.abs(n.t - k.t) < 0.01)), ...add]) } } as El;
    }));
    return made;
  };
  // atalhos de teclado
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? hist.redo() : hist.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); hist.redo(); return; }
      if (e.key === ' ') { e.preventDefault(); setPlaying((p) => !p); return; }
      // quadros-chave escolhidos: Delete apaga, Ctrl+C copia, Ctrl+D duplica logo depois da seleção
      if (selKeys.length && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        setEls((els) => els.map((el) => { if (!el.anim) return el; const keys = el.anim.keys.filter((k) => !selKeys.includes(k.id)); return keys.length === el.anim.keys.length ? el : ({ ...el, anim: keys.length ? { ...el.anim, keys } : undefined } as El); }));
        setSelKey(null); return;
      }
      if (selKeys.length && mod && e.key.toLowerCase() === 'c') {
        keyClip.current = scene.elements.flatMap((el) => (el.anim?.keys || []).filter((k) => selKeys.includes(k.id)).map((k) => ({ elId: el.id, key: k })));
        clipRef.current = []; return;
      }
      if (selKeys.length && mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        const list = scene.elements.flatMap((el) => (el.anim?.keys || []).filter((k) => selKeys.includes(k.id)).map((k) => ({ elId: el.id, key: k })));
        const t0 = Math.min(...list.map((x) => x.key.t)), t1 = Math.max(...list.map((x) => x.key.t));
        const ids2 = pasteKeys(list, t1 + Math.max(0.25, Math.min(1, (t1 - t0) * 0.25)) - t0);
        setSelKeys(ids2); return;
      }
      if (mod && e.key.toLowerCase() === 'v' && keyClip.current.length) {
        e.preventDefault();
        const t0 = Math.min(...keyClip.current.map((x) => x.key.t));
        setSelKeys(pasteKeys(keyClip.current, time - t0)); return;
      }
      // Ctrl + A: seleciona todos os elementos visíveis e destravados (funciona mesmo sem nada selecionado)
      if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); const all = scene.elements.filter((x) => !x.hidden && !x.locked).map((x) => x.id); if (all.length) { setSelIds(all); setSel(all[all.length - 1]); } return; }
      if (mod && e.key.toLowerCase() === 'v' && clipRef.current.length) {
        e.preventDefault();
        const copies = cloneEls(clipRef.current, 10, 10);
        clipRef.current = copies; // colar de novo desloca mais 10
        setEls((els) => [...els, ...copies]); setSel(copies[copies.length - 1].id); setSelIds(copies.map((c) => c.id));
        return;
      }
      if (!selected) return;
      if (mod && e.key.toLowerCase() === 'g') { e.preventDefault(); groupSel(!e.shiftKey, ids); return; }
      if (mod && e.key.toLowerCase() === 'c') { clipRef.current = scene.elements.filter((x) => ids.includes(x.id)); keyClip.current = []; return; }
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'l') { e.preventDefault(); const lock = !selected.locked; setEls((els) => els.map((x) => (ids.includes(x.id) ? ({ ...x, locked: lock } as El) : x))); return; }
      if (e.key === ']' || e.key === '[' || e.code === 'BracketRight' || e.code === 'BracketLeft') {
        // ] e [ (com ou sem Ctrl) sobem ou descem uma camada; com Ctrl + Alt, vão direto para o topo ou para o fundo
        e.preventDefault();
        const upKey = e.key === ']' || e.code === 'BracketRight';
        orderIds(mod && e.altKey ? (upKey ? 'top' : 'bottom') : upKey ? 'up' : 'down', ids);
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (ids.length > 1) { setEls((els) => els.filter((x) => !ids.includes(x.id))); pickEl(null); } else remove(selected.id);
      }
      else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        const copies = cloneEls(scene.elements.filter((x) => ids.includes(x.id)), 10, 10);
        setEls((els) => [...els, ...copies]); setSel(copies[copies.length - 1].id); setSelIds(copies.map((c) => c.id));
      }

      else if (e.key.toLowerCase() === 'k' && !mod) { patch(selected.id, (el) => setKey(el, time, {})); }
      else if (e.key === 'Escape') pickEl(null);
      else if (e.key.startsWith('Arrow') && !selected.locked) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1; const b = boxAt(selected, time);
        const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0, dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
        if (ids.length > 1) setEls((els) => els.map((x) => (ids.includes(x.id) && !x.locked ? (animated(x) ? poseEdit(x, time, { x: poseAt(x, time).x + dx, y: poseAt(x, time).y + dy }) : ({ ...x, x: x.x + dx, y: x.y + dy } as El)) : x)));
        else setPose(selected.id, { x: b.x + dx, y: b.y + dy });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, selKey, selKeys, hist, remove, duplicate, add, reorder, patch, setPose, time, ids, pickEl, setEls, scene.elements, cloneEls, orderIds, groupSel]);

  const toggleSend = async (on: boolean) => {
    if (on && !status?.admin && status?.needsSetup !== false) {
      const r = await confirm({
        title: tr("Ligar a tela da bomba"),
        message: tr("O CleanCode vai criar uma tarefa de administrador que envia as imagens para a bomba. O Windows pede a sua permissão uma vez. Depois disso, o app liga a tela sozinho, sem perguntar de novo. Você pode remover a tarefa quando quiser."),
        confirmLabel: tr("Ligar"),
      });
      if (!r.ok) return;
    }
    setBusy(true);
    const r = await cc.lcdSetEnabled(on);
    setBusy(false);
    toast(r.message, r.ok ? 'ok' : 'error');
    refresh();
  };

  // reinicia a tela: se o asus_framework do Armoury Crate segura a tela, pergunta antes de encerrar esse processo
  const [restarting, setRestarting] = useState(false);
  const restartScreen = async () => {
    let endAsus = false;
    if (status?.holder && /asus_framework/i.test(status.holder)) {
      const r = await confirm({
        title: tr("Liberar a tela da bomba"),
        message: tr("O processo asus_framework, do Armoury Crate, está segurando a tela, e por isso a bomba recusa as imagens do CleanCode. O CleanCode pode encerrar esse processo e reabrir o programa da tela. O Armoury Crate abre o asus_framework de novo quando precisar, e às vezes ele volta a segurar a tela. Nesse caso, clique em Reiniciar a tela outra vez."),
        confirmLabel: tr("Encerrar e reiniciar"),
      });
      if (!r.ok) return;
      endAsus = true;
    }
    setRestarting(true);
    const r = await cc.lcdRestart(endAsus);
    setRestarting(false);
    toast(r.message, r.ok ? 'ok' : 'error');
    refresh();
  };
  const updateHelper = async () => {
    setBusy(true);
    const r = await cc.lcdUpdateHelper();
    setBusy(false);
    toast(r.message, r.ok ? 'ok' : 'error');
    refresh();
  };

  // ---------- alinhar, distribuir e ordenar (menu do botão direito) ----------
  /** Move o elemento para (x, y): com animação, grava no quadro-chave do segundo atual. */
  const moved = (el: El, x: number, y: number): El => (animated(el) ? poseEdit(el, time, { x, y }) : ({ ...el, x: Math.round(x), y: Math.round(y) } as El));
  type AlignKind = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom';
  const align = useCallback((kind: AlignKind) => {
    const list = scene.elements.filter((e) => ids.includes(e.id) && !e.locked);
    if (!list.length) return;
    // um elemento: alinha com a tela; vários: alinha com a caixa que envolve a seleção
    const ref = list.length === 1 ? { x: 0, y: 0, w: project.width, h: project.height } : groupBox(list.map((e) => boxAt(e, time)));
    setEls((els) => els.map((e) => {
      if (!list.some((k) => k.id === e.id)) return e;
      const b = boxAt(e, time);
      const nx = kind === 'left' ? ref.x : kind === 'hcenter' ? ref.x + (ref.w - b.w) / 2 : kind === 'right' ? ref.x + ref.w - b.w : b.x;
      const ny = kind === 'top' ? ref.y : kind === 'vcenter' ? ref.y + (ref.h - b.h) / 2 : kind === 'bottom' ? ref.y + ref.h - b.h : b.y;
      return moved(e, nx, ny);
    }));
  }, [scene.elements, ids, project.width, project.height, time, setEls]);
  /** Distribui os selecionados com espaços iguais entre o primeiro e o último. */
  const distribute = useCallback((axis: 'x' | 'y') => {
    const list = scene.elements.filter((e) => ids.includes(e.id) && !e.locked).map((e) => ({ e, b: boxAt(e, time) }))
      .sort((a, b) => (axis === 'x' ? a.b.x - b.b.x : a.b.y - b.b.y));
    if (list.length < 3) return;
    const lo = axis === 'x' ? list[0].b.x : list[0].b.y;
    const last = list[list.length - 1].b, hi = axis === 'x' ? last.x + last.w : last.y + last.h;
    const total = list.reduce((s2, k) => s2 + (axis === 'x' ? k.b.w : k.b.h), 0);
    const gap = (hi - lo - total) / (list.length - 1);
    let cur = lo;
    const pos = new Map<string, number>();
    for (const k of list) { pos.set(k.e.id, cur); cur += (axis === 'x' ? k.b.w : k.b.h) + gap; }
    setEls((els) => els.map((e) => { const v = pos.get(e.id); if (v === undefined) return e; const b = boxAt(e, time); return axis === 'x' ? moved(e, v, b.y) : moved(e, b.x, v); }));
  }, [scene.elements, ids, time, setEls]);
  /** Muda a ordem das camadas selecionadas (para cima ou para baixo de uma camada, ou para o topo ou o fundo). */
  const order = useCallback((to: 'up' | 'down' | 'top' | 'bottom') => orderIds(to, ids), [ids, orderIds]);
  const contextMenu = (e: React.MouseEvent, count: number) => {
    const many = count > 1;
    const items: MenuItem[] = [
      { label: many ? tr("Alinhar à esquerda") : tr("Encostar na esquerda da tela"), icon: <AlignHorizontalJustifyStart size={14} />, onClick: () => align('left') },
      { label: many ? tr("Alinhar ao centro na horizontal") : tr("Centralizar na horizontal"), icon: <AlignHorizontalJustifyCenter size={14} />, onClick: () => align('hcenter') },
      { label: many ? tr("Alinhar à direita") : tr("Encostar na direita da tela"), icon: <AlignHorizontalJustifyEnd size={14} />, onClick: () => align('right') },
      { label: many ? tr("Alinhar ao topo") : tr("Encostar no topo da tela"), icon: <AlignVerticalJustifyStart size={14} />, onClick: () => align('top') },
      { label: many ? tr("Alinhar ao centro na vertical") : tr("Centralizar na vertical"), icon: <AlignVerticalJustifyCenter size={14} />, onClick: () => align('vcenter') },
      { label: many ? tr("Alinhar à base") : tr("Encostar na base da tela"), icon: <AlignVerticalJustifyEnd size={14} />, onClick: () => align('bottom') },
      ...(count >= 3 ? [
        { separator: true },
        { label: tr("Distribuir com espaços iguais na horizontal"), icon: <AlignHorizontalDistributeCenter size={14} />, onClick: () => distribute('x') },
        { label: tr("Distribuir com espaços iguais na vertical"), icon: <AlignVerticalDistributeCenter size={14} />, onClick: () => distribute('y') },
      ] as MenuItem[] : []),
      { separator: true },
      { label: tr("Trazer para a frente"), icon: <ArrowUp size={14} />, hint: 'Ctrl+]', onClick: () => order('up') },
      { label: tr("Enviar para trás"), icon: <ArrowDown size={14} />, hint: 'Ctrl+[', onClick: () => order('down') },
      { label: tr("Trazer para cima de todos"), icon: <BringToFront size={14} />, hint: 'Ctrl+Alt+]', onClick: () => order('top') },
      { label: tr("Enviar para baixo de todos"), icon: <SendToBack size={14} />, hint: 'Ctrl+Alt+[', onClick: () => order('bottom') },
      { separator: true },
      ...(many ? [{ label: tr("Agrupar"), icon: <Layers size={14} />, hint: 'Ctrl+G', onClick: () => groupSel(true, ids) }] : []),
      ...(scene.elements.some((x) => ids.includes(x.id) && x.group) ? [{ label: tr("Desagrupar"), icon: <Layers size={14} />, hint: 'Ctrl+Shift+G', onClick: () => groupSel(false, ids) }] : []),
      { label: scene.elements.find((x) => x.id === sel)?.locked ? tr("Destravar") : tr("Travar"), icon: <Lock size={14} />, hint: 'Alt+Shift+L', onClick: () => { const lock = !scene.elements.find((x) => x.id === sel)?.locked; setEls((els) => els.map((x) => (ids.includes(x.id) ? ({ ...x, locked: lock } as El) : x))); } },
      { separator: true },
      { label: tr("Duplicar"), icon: <Copy size={14} />, hint: 'Ctrl+D', onClick: () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', ctrlKey: true })) },
      { label: tr("Apagar"), icon: <Trash2 size={14} />, hint: 'Delete', danger: true, onClick: () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' })) },
    ];
    openContextMenu(e, items);
  };
  // o palco chama o menu um instante depois de trocar a seleção: a referência garante que o menu use a seleção nova
  const contextRef = useRef(contextMenu); contextRef.current = contextMenu;

  const exportProject = async () => {
    const media = await packMedia(project);
    const blob = new Blob([JSON.stringify({ cleancodeLcd: 2, project, media })], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = (project.name || 'projeto').replace(/[\\/:*?"<>|]/g, '') + '.cclcd.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const importProject = async (f: File) => {
    try {
      const p = await unpackProject(JSON.parse(await f.text()));
      if (!p) throw new Error('projeto');
      set(dev ? fitProject(p, dev.width, dev.height) : p);
      selectScene(p.scenes[0].id);
      toast(tr("O projeto {0} foi importado. Para voltar ao anterior, use Ctrl+Z.", p.name));
    } catch { toast(tr("Esse arquivo não é um projeto da tela da bomba."), 'error'); }
  };

  const onPickedFiles = async (fs: File[]) => {
    const target = replaceTarget.current; replaceTarget.current = null;
    if (target && fs.length) {
      const r = await cc.lcdAddMedia(fs[0].name, await fs[0].arrayBuffer());
      if ('id' in r) { if (target === '__bg__') setScene(scene.id, (s) => ({ ...s, bg: { ...s.bg, media: r.id } })); else patch(target, { media: r.id } as Partial<El>); }
      else toast(r.error, 'error');
      return;
    }
    addFiles(fs);
  };
  const pickImage = (target: string | null) => { replaceTarget.current = target; fileInput.current?.click(); };
  // fonte importada: guarda o arquivo nas mídias, registra a família e aplica no elemento escolhido
  const fontInput = useRef<HTMLInputElement>(null);
  const importFont = async (f: File) => {
    const r = await cc.lcdAddMedia(f.name, await f.arrayBuffer());
    if ('error' in r) { toast(r.error, 'error'); return; }
    const family = familyFor(r.id);
    if (!(await loadFont(r.id))) { toast(tr("O arquivo {0} não é uma fonte que o CleanCode consiga abrir.", f.name), 'error'); return; }
    const name = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
    set((p) => ({ ...p, fonts: [...(p.fonts || []).filter((x) => x.id !== r.id), { id: r.id, family, name }] }));
    if (selected && 'font' in selected) patch(selected.id, { font: family } as Partial<El>);
    toast(tr("A fonte {0} foi importada.", name));
  };

  const st = statusLine(status);
  const live = !!(status?.enabled && status.link === 'live');
  const stageScene = playInfo ? project.scenes[playInfo.index] : scene;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* topo */}
      <div className="flex items-center gap-3 border-b border-line px-5 py-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent"><MonitorSmartphone size={18} /></div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="whitespace-nowrap text-[15px] font-semibold">{tr("Tela da bomba")}</h1>
            {dev && bodyW >= 1000 && <span className="whitespace-nowrap rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] text-muted">{dev.name} · {dev.width} × {dev.height}</span>}
          </div>
          <div className="flex items-start gap-1.5 text-[12px] leading-snug text-muted">
            <span className={cx('mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full', st.tone === 'ok' ? 'bg-accent shadow-[0_0_8px_var(--accent)]' : st.tone === 'warn' ? 'bg-warn' : st.tone === 'error' ? 'bg-danger' : 'bg-faint')} />
            <span>{st.text}</span>
          </div>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <Button size="sm" variant="ghost" icon={<Undo2 size={14} />} disabled={!hist.canUndo} onClick={hist.undo} title={tr("Desfazer (Ctrl+Z)")} />
          <Button size="sm" variant="ghost" icon={<Redo2 size={14} />} disabled={!hist.canRedo} onClick={hist.redo} title={tr("Refazer (Ctrl+Y)")} />
          <div className="mx-1 h-5 w-px bg-line" />
          <Button size="sm" variant="ghost" icon={<Keyboard size={14} />} onClick={() => setKeysOpen(true)} title={tr("Atalhos do teclado e do mouse")} />
          <Button size="sm" icon={<LayoutTemplate size={14} />} onClick={() => setTplOpen(true)}>{tr("Modelos")}</Button>
          <Button size="sm" variant="ghost" icon={<Upload size={14} />} onClick={() => importInput.current?.click()} title={tr("Importar um projeto salvo")} />
          <Button size="sm" variant="ghost" icon={<Download size={14} />} onClick={exportProject} title={tr("Exportar o projeto com as imagens")} />
          <div className="mx-1 h-5 w-px bg-line" />
          {status?.enabled && (
            <button type="button" disabled={restarting} onClick={restartScreen} title={tr("Reabre o programa que envia as imagens e libera a tela se outro programa estiver segurando.")}
              className={cx('flex h-8 items-center gap-2 whitespace-nowrap rounded-lg border px-3 text-[12.5px] font-medium transition disabled:opacity-50',
                status.link === 'live' ? 'border-line bg-surface-2 text-fg hover:bg-hover' : 'border-warn/60 bg-warn-soft text-warn hover:brightness-110')}>
              {restarting ? <Loader2 size={14} className="animate-spin" /> : <RotateCw size={14} />}
              {tr("Reiniciar a tela")}
            </button>
          )}
          <button type="button" disabled={busy || !status?.device} onClick={() => toggleSend(!status?.enabled)}
            className={cx('flex h-8 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-[12.5px] font-medium transition disabled:opacity-50',
              status?.enabled ? 'bg-accent text-accent-fg shadow-[0_0_18px_-4px_var(--accent)]' : 'border border-line bg-surface-2 text-fg hover:bg-hover')}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Power size={14} />}
            {status?.enabled ? tr("Enviando para a bomba") : tr("Enviar para a bomba")}
          </button>
        </div>
      </div>

      {status?.enabled && status.helperOutdated && (
        <div className="flex items-center gap-3 border-b border-line bg-warn-soft px-5 py-2 text-[12.5px] text-warn">
          <Info size={14} className="shrink-0" />
          <span className="min-w-0 flex-1">{tr("A tarefa de administrador ainda usa uma versão anterior do programa da tela. Ela continua funcionando, mas a versão nova sabe se recuperar sozinha das travas. O Windows vai pedir a sua permissão para atualizar.")}</span>
          <Button size="sm" onClick={updateHelper} loading={busy}>{tr("Atualizar o programa da tela")}</Button>
        </div>
      )}
      <div ref={bodyRef} className="flex min-h-0 flex-1 overflow-hidden">
        {/* esquerda: biblioteca e camadas (arraste a borda da direita para alargar e a linha do meio para dividir) */}
        <aside className="relative flex shrink-0 flex-col border-r border-line" style={{ width: leftEff }}>
          <ResizeBar side="right" onDown={(e) => startLeft(e, 1)} title={tr("Arraste para mudar a largura do painel")} />
          <div className="flex gap-1 px-3 pt-3">
            {(['lib', 'proj'] as const).map((k) => (
              <button key={k} type="button" onClick={() => setLeftTab(k)}
                className={cx('h-7 flex-1 rounded-md text-[11.5px] font-semibold uppercase tracking-wide transition', leftTab === k ? 'bg-surface-2 text-fg' : 'text-faint hover:text-fg')}>
                {k === 'lib' ? tr("Biblioteca") : tr("Projetos")}
              </button>
            ))}
          </div>
          {leftTab === 'proj' ? <Projects project={project} width={leftEff} onOpen={(p) => { set(dev ? fitProject(p, dev.width, dev.height) : p); selectScene(p.scenes[0].id); }} /> : <Library project={project} width={leftEff} onAdd={addMany} onPickImage={() => pickImage(null)} currentBg={scene.bg.anim}
            onApplyBg={(id) => setScene(scene.id, (s2) => ({ ...s2, bg: { ...s2.bg, anim: s2.bg.anim === id ? undefined : id } }))} />}
          <div className="relative flex shrink-0 flex-col border-t border-line" style={{ height: layersH }}>
            <ResizeBar side="top" axis="y" onDown={(e) => startLayers(e, -1, 'y')} title={tr("Arraste para mudar a altura das camadas")} />
            <div className="flex items-center gap-1.5 px-4 pb-2 pt-3 text-[11px] font-semibold uppercase tracking-wide text-faint"><Layers size={12} /> {tr("Camadas")}<span className="ml-auto font-normal normal-case tracking-normal">{scene.elements.length}</span></div>
            <LayerList scene={scene} sel={sel} ids={ids} onSel={(id, additive) => pickEl(id, additive)} onPatch={(id, p) => patch(id, p)} onMove={(id, idx) => reorder(id, idx)} />
          </div>
        </aside>

        {/* centro */}
        <div className="flex min-w-0 flex-1 flex-col">
          <DisplayBar mode={
            <div className="flex gap-0.5 rounded-lg border border-line bg-surface p-0.5">
            <button type="button" onClick={() => setOnAir(true)} title={tr("Ao vivo: a bomba gira todas as telas, com as transições, enquanto você edita.")}
              className={cx('flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-semibold transition', onAir ? 'bg-[#ef4444] text-white shadow-sm' : 'text-muted hover:bg-hover hover:text-fg')}>
              <span className={cx('h-2 w-2 rounded-full', onAir ? 'animate-pulse bg-white' : 'bg-[#ef4444]')} />{tr("Ao vivo")}
            </button>
            <button type="button" onClick={() => setOnAir(false)} title={tr("Editar: a bomba mostra só a tela que você está editando, com as animações dela repetindo.")}
              className={cx('flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-semibold transition', !onAir ? 'bg-surface-2 text-fg shadow-sm' : 'text-muted hover:bg-hover hover:text-fg')}>
              <Pencil size={12} />{tr("Editar")}
            </button>
            </div>
          } />
          <div className="relative flex min-h-0 flex-1 flex-col">
          <Stage project={project} scene={stageScene} time={playInfo ? playInfo.t : time} globalMs={playInfo ? globalMs : null} sel={playInfo ? null : sel} ids={playInfo ? [] : ids}
            onSel={(id, additive, single) => { pickEl(id, additive, single); if (playing) setPlaying(false); }} set={set} setEls={setEls} cloneEls={cloneEls}
            onSelMany={(list) => { setSelIds(list); setSel(list.length ? list[list.length - 1] : null); setSelKey(null); }}
            onContext={(ev, n) => contextRef.current(ev, n)}
            onDropType={(type, x, y) => add(makeEl(type, x, y))} onDropWidget={(id, x, y) => { const w = widgets().find((k) => k.id === id); if (w) addMany(w.make(x, y)); }}
            onDropFiles={addFiles} onPickImage={() => pickImage(null)} live={live} />
          </div>
          <Timeline project={project} scene={scene} time={time} setTime={(t) => { setTime(t); if (playing && !playAll) setPlaying(false); }}
            playing={playing} setPlaying={setPlaying} playAll={playAll} setPlayAll={(v) => { setPlayAll(v); setGlobalMs(0); }} playInfo={playInfo} globalMs={globalMs}
            sel={sel} selKey={selKey} selKeys={selKeys} setSelKeys={setSelKeys} onSelEl={(id) => pickEl(id)} onSelKey={(elId, keyId, t) => { setSel(elId); setSelKey(keyId); setTime(t); }}
            set={set} setEls={setEls} onSelectScene={selectScene} onAddScene={addScene} onDuplicateScene={duplicateScene} onDeleteScene={deleteScene} onMoveScene={moveScene} />
        </div>

        {/* direita */}
        <aside data-paint-anchor className="relative shrink-0 border-l border-line" style={{ width: rightEff }}>
          <ResizeBar side="left" onDown={(e) => startRight(e, -1)} title={tr("Arraste para mudar a largura do painel")} />
          <div className="h-full overflow-y-auto">
          {selected ? (
            <Inspector key={selected.id} el={selected} project={project} time={time} selKey={selKey} onSelKey={setSelKey} onImportFont={() => fontInput.current?.click()}
              onPatch={(p, c) => patch(selected.id, p, c)} onPose={(p, c) => setPose(selected.id, p, c)}
              onDelete={() => remove(selected.id)} onDuplicate={() => duplicate(selected.id)} onOrder={(to) => reorder(selected.id, to)} onPickImage={() => pickImage(selected.id)}
              onPreset={(id) => { patch(selected.id, (e) => applyPreset(e, id, project.width, project.height)); setTime(0); setSelKey(null); setPlaying(true); setPlayAll(false); }} />
          ) : (
            <ScenePanel project={project} scene={scene} set={set} setScene={setScene} status={status} onStatus={setStatus} onPickBg={() => pickImage('__bg__')}
              onRemoveTask={async () => {
                const r = await confirm({ title: tr("Remover a tarefa da tela da bomba"), message: tr("O CleanCode para de enviar imagens e apaga a tarefa de administrador. A bomba continua mostrando a última imagem até outro programa mudar a tela. Para ligar de novo, o Windows vai pedir a sua permissão outra vez."), confirmLabel: tr("Remover") });
                if (!r.ok) return;
                const res = await cc.lcdRemove(); toast(res.message, res.ok ? 'ok' : 'error'); setStatus(null); refresh();
              }} />
          )}
          </div>
        </aside>
      </div>

      <input ref={fileInput} type="file" accept="image/gif,image/png,image/jpeg,image/webp,image/bmp,.apng" multiple className="hidden"
        onChange={(e) => { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) onPickedFiles(fs); }} />
      <input ref={fontInput} type="file" accept=".ttf,.otf,.woff,.woff2" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importFont(f); }} />
      <input ref={importInput} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importProject(f); }} />

      <Modal open={keysOpen} onClose={() => setKeysOpen(false)} title={tr("Atalhos")} width={640}>
        <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
          {([
            [tr("Seleção"), [
              ['Ctrl + ' + tr("clique"), tr("Põe ou tira da seleção")],
              [tr("Arrastar num espaço vazio"), tr("Seleciona o que o retângulo tocar")],
              ['Ctrl + A', tr("Seleciona tudo")],
              [tr("Clique duplo"), tr("Seleciona só o item dentro do grupo")],
              ['Esc', tr("Tira a seleção")],
            ]],
            [tr("Mover e ampliar"), [
              ['Shift + ' + tr("arrastar"), tr("Move só na horizontal ou só na vertical")],
              ['Alt + ' + tr("arrastar"), tr("Arrasta uma cópia")],
              ['Ctrl + ' + tr("arrastar"), tr("Desliga os ímãs de alinhamento")],
              ['Shift + ' + tr("alça"), tr("Amplia igualmente para todos os lados")],
              [tr("Setas"), tr("Move 1 pixel (com Shift, 10)")],
            ]],
            [tr("Camadas"), [
              ['Ctrl + D', tr("Duplica")],
              ['Ctrl + C / Ctrl + V', tr("Copia e cola")],
              ['Ctrl + G', tr("Agrupa")],
              ['Ctrl + Shift + G', tr("Desagrupa")],
              ['Alt + Shift + L', tr("Trava ou destrava")],
              ['Delete', tr("Apaga")],
            ]],
            [tr("Ordem e tempo"), [
              ['Ctrl + ]', tr("Traz para a frente")],
              ['Ctrl + [', tr("Envia para trás")],
              ['Ctrl + Alt + ]', tr("Traz para cima de todos")],
              ['Ctrl + Alt + [', tr("Envia para baixo de todos")],
              [tr("Barra de espaço"), tr("Toca ou pausa")],
              ['K', tr("Cria um quadro-chave no ponto da agulha")],
              ['Ctrl + Z / Ctrl + Y', tr("Desfaz e refaz")],
            ]],
          ] as [string, [string, string][]][]).map(([title, rows]) => (
            <div key={title} className="mb-4">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">{title}</div>
              {rows.map(([k, v]) => (
                <div key={k} className="flex items-center gap-3 border-b border-line py-1.5 text-[12.5px] last:border-b-0">
                  <kbd className="shrink-0 whitespace-nowrap rounded border border-line-strong bg-surface-2 px-1.5 py-0.5 font-mono text-[11px]">{k}</kbd>
                  <span className="min-w-0 flex-1 text-right text-muted">{v}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </Modal>

      <Modal open={tplOpen} onClose={() => setTplOpen(false)} title={tr("Modelos")} width={1280} height={720}>
        <TemplateGallery dev={dev} onPick={(p) => { set(p); selectScene(p.scenes[0].id); setTplOpen(false); }} />
      </Modal>
    </div>
  );
}

// ---------- camadas ----------
function LayerList({ scene, sel, ids, onSel, onPatch, onMove }: { scene: Scene; sel: string | null; ids: string[]; onSel: (id: string, additive: boolean) => void; onPatch: (id: string, p: Partial<El>) => void; onMove: (id: string, index: number) => void }) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const items = scene.elements.map((e, i) => ({ e, i })).reverse(); // a camada de cima aparece primeiro
  if (!items.length) return <div className="px-4 py-3 text-[12px] leading-relaxed text-faint">{tr("A tela está vazia. Arraste um elemento até a tela da bomba para começar.")}</div>;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
      <div className="border border-line-strong">
      {items.map(({ e, i }) => (
        <div key={e.id} draggable
          onDragStart={(ev) => { setDragId(e.id); ev.dataTransfer.effectAllowed = 'move'; }}
          onDragOver={(ev) => { if (dragId) { ev.preventDefault(); setOver(i); } }}
          onDragLeave={() => setOver(null)}
          onDrop={(ev) => { ev.preventDefault(); if (dragId && dragId !== e.id) onMove(dragId, i); setDragId(null); setOver(null); }}
          onDragEnd={() => { setDragId(null); setOver(null); }}
          onClick={(ev) => onSel(e.id, ev.ctrlKey || ev.metaKey)}
          className={cx('group relative flex cursor-pointer items-center gap-2 border-b border-line-strong px-2.5 py-2 text-[12.5px] transition last:border-b-0',
            ids.includes(e.id) ? 'bg-accent-soft text-fg' : 'text-muted hover:bg-hover hover:text-fg', over === i && dragId !== e.id && 'outline outline-1 -outline-offset-1 outline-accent', e.hidden && 'opacity-50')}>
          {ids.includes(e.id) && <span className={cx('absolute inset-y-0 left-0 w-[3px]', sel === e.id ? 'bg-accent' : 'bg-accent/50')} />}
          <span className={cx('shrink-0', sel === e.id ? 'text-accent' : 'text-faint')}>{ICON[e.type]}</span>
          <span className="min-w-0 flex-1 break-words leading-tight">{e.name}</span>
          {e.group && <span title={tr("Esta camada faz parte de um grupo. Clique duplo na tela seleciona só ela.")} className="shrink-0 border border-line-strong px-1 text-[9.5px] font-semibold uppercase tracking-wide text-faint">{tr("Grupo")}</span>}
          {animated(e) && <span title={tr("Esta camada tem animação")}><Sparkles size={12} className="text-accent" /></span>}
          <button type="button" title={e.locked ? tr("Destravar") : tr("Travar")} onClick={(ev) => { ev.stopPropagation(); onPatch(e.id, { locked: !e.locked }); }}
            className={cx('rounded p-0.5 transition hover:text-fg', e.locked ? 'text-fg' : 'text-faint opacity-0 group-hover:opacity-100')}>{e.locked ? <Lock size={13} /> : <Unlock size={13} />}</button>
          <button type="button" title={e.hidden ? tr("Mostrar") : tr("Esconder")} onClick={(ev) => { ev.stopPropagation(); onPatch(e.id, { hidden: !e.hidden }); }}
            className={cx('rounded p-0.5 transition hover:text-fg', e.hidden ? 'text-fg' : 'text-faint opacity-0 group-hover:opacity-100')}>{e.hidden ? <EyeOff size={13} /> : <Eye size={13} />}</button>
        </div>
      ))}
      </div>
    </div>
  );
}

// ---------- palco ----------
function Stage({ project, scene, time, globalMs, sel, ids, onSel, onSelMany, onContext, set, setEls, cloneEls, onDropType, onDropWidget, onDropFiles, onPickImage, live }: {
  project: Project; scene: Scene; time: number; globalMs: number | null; sel: string | null; ids: string[]; onSel: (id: string | null, additive?: boolean, single?: boolean) => void; cloneEls: (list: El[], dx: number, dy: number) => El[]; onSelMany: (ids: string[]) => void; onContext: (e: React.MouseEvent, count: number) => void; set: SetP; setEls: (fn: (els: El[]) => El[], commit?: boolean) => void;
  onDropType: (t: ElType, x: number, y: number) => void; onDropWidget: (id: string, x: number, y: number) => void; onDropFiles: (f: File[], at: { x: number; y: number }) => void; onPickImage: () => void; live: boolean;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 800, h: 500 });
  const [drag, setDrag] = useState<Drag | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [dropping, setDropping] = useState(false);
  const live$ = useRef({ project, scene, time, globalMs }); live$.current = { project, scene, time, globalMs };
  const W = project.width, H = project.height;
  const z = Math.max(0.2, Math.min((box.w - 120) / W, (box.h - 96) / H, 3));

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);
  // prévia a 60 quadros por segundo (a bomba recebe uns 5 ou 6 por segundo)
  useEffect(() => {
    let raf = 0; const t0 = performance.now();
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const c = canvas.current; if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      const cw = Math.round(W * z * dpr), ch = Math.round(H * z * dpr);
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      const ctx = c.getContext('2d')!;
      ctx.setTransform(z * dpr, 0, 0, z * dpr, 0, 0);
      const s = live$.current;
      if (s.globalMs !== null) drawProject(ctx, s.project, s.globalMs);
      else drawScene(ctx, s.project, s.scene, s.time, now - t0);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [W, H, z]);

  const toLocal = (clientX: number, clientY: number) => {
    const r = overlay.current!.getBoundingClientRect();
    return { x: (clientX - r.left) / z, y: (clientY - r.top) / z };
  };
  const writePose = (el0: El, pose: Partial<{ x: number; y: number; rot: number; w: number; h: number; size: number; labelSize: number }>) => {
    setEls((els) => els.map((e) => {
      if (e.id !== el0.id) return e;
      const { w, h, size, labelSize, ...p } = pose;
      let n: El = { ...e, ...(w !== undefined ? { w, h } : {}), ...(size !== undefined ? { size, labelSize } : {}) } as El;
      if (animated(e)) n = poseEdit(n, time, p);
      else n = { ...n, ...p } as El;
      return n;
    }), false);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    // botão direito: o menu cuida da seleção (sem isso, a seleção sumia e voltava, e o painel piscava)
    if (e.button === 2) return;
    if (e.button !== 0 || globalMs !== null) { onSel(null); return; }
    const p = toLocal(e.clientX, e.clientY);
    const target = [...scene.elements].reverse().find((el) => !el.hidden && hit(boxAt(el, time), p.x, p.y));
    const additive = e.ctrlKey || e.metaKey;
    if (!target) {
      // espaço vazio: começa a seleção por área (retângulo tracejado)
      if (!additive) onSel(null);
      try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ponteiro simulado */ }
      setDrag({ kind: 'marquee', sx: p.x, sy: p.y, x: p.x, y: p.y, additive, start: additive ? ids : [] });
      return;
    }
    // Ctrl + clique: põe ou tira o elemento da seleção, sem arrastar
    if (additive) { onSel(target.id, true); return; }
    // clique num elemento que já faz parte da seleção: arrasta a seleção inteira. Item de grupo: arrasta o grupo.
    const inSel = ids.length > 1 && ids.includes(target.id);
    if (!inSel) onSel(target.id);
    if (target.locked) return;
    let list = inSel ? scene.elements.filter((x) => ids.includes(x.id) && !x.locked)
      : target.group ? scene.elements.filter((x) => x.group === target.group && !x.locked) : [target];
    // Alt + arrastar: arrasta uma cópia e deixa o original no lugar (um passo só para desfazer)
    if (e.altKey) {
      const copies = cloneEls(list, 0, 0);
      setEls((els) => [...els, ...copies], false);
      onSelMany(copies.map((c) => c.id));
      list = copies;
    }
    const members = list.map((el) => ({ el, b: boxAt(el, time) }));
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ponteiro simulado ou já solto */ }
    setDrag({ kind: 'move', id: list[list.length - 1].id, sx: p.x, sy: p.y, b0: boxAt(target, time), el0: list[list.length - 1], base: project, group: members });
  };
  const startResize = (e: React.PointerEvent, el: El, hx: number, hy: number) => {
    e.stopPropagation(); try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ponteiro simulado ou já solto */ }
    const p = toLocal(e.clientX, e.clientY);
    setDrag({ kind: 'resize', id: el.id, hx, hy, sx: p.x, sy: p.y, b0: boxAt(el, time), el0: el, base: project });
  };
  const startGroupResize = (e: React.PointerEvent, hx: number, hy: number) => {
    e.stopPropagation(); try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ponteiro simulado */ }
    const p = toLocal(e.clientX, e.clientY);
    const group = scene.elements.filter((x) => ids.includes(x.id) && !x.locked).map((el) => ({ el, b: boxAt(el, time) }));
    if (!group.length) return;
    setDrag({ kind: 'gresize', hx, hy, sx: p.x, sy: p.y, gb0: groupBox(group.map((g) => g.b)), group, base: project });
  };
  const startRotate = (e: React.PointerEvent, el: El) => {
    e.stopPropagation(); try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ponteiro simulado ou já solto */ }
    setDrag({ kind: 'rotate', id: el.id, b0: boxAt(el, time), el0: el, base: project });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const p = toLocal(e.clientX, e.clientY);
    if (drag.kind === 'marquee') {
      const d = { ...drag, x: p.x, y: p.y };
      setDrag(d);
      const r = { x: Math.min(d.sx, d.x), y: Math.min(d.sy, d.y), w: Math.abs(d.x - d.sx), h: Math.abs(d.y - d.sy) };
      // seleciona os elementos que o retângulo toca
      const hits = scene.elements.filter((el) => {
        if (el.hidden) return false;
        const b = boxAt(el, time);
        return b.x < r.x + r.w && b.x + b.w > r.x && b.y < r.y + r.h && b.y + b.h > r.y;
      }).map((el) => el.id);
      onSelMany(d.additive ? [...new Set([...d.start, ...hits])] : hits);
      return;
    }
    if (drag.kind === 'gresize') {
      // redimensiona o grupo inteiro: o lado oposto fica parado, e cada elemento cresce na mesma proporção
      const g0 = drag.gb0, dx = p.x - drag.sx, dy = p.y - drag.sy;
      // Shift: amplia o grupo igualmente para todos os lados, a partir do centro (pelo canto, na mesma proporção)
      const center = e.shiftKey, k2 = center ? 2 : 1;
      let w = drag.hx ? Math.max(8, g0.w + k2 * drag.hx * dx) : g0.w, h = drag.hy ? Math.max(8, g0.h + k2 * drag.hy * dy) : g0.h;
      if (center && drag.hx && drag.hy) { const r = g0.w / g0.h; if (w / h > r) h = w / r; else w = h * r; }
      const nx = center ? g0.x + (g0.w - w) / 2 : drag.hx < 0 ? g0.x + g0.w - w : g0.x;
      const ny = center ? g0.y + (g0.h - h) / 2 : drag.hy < 0 ? g0.y + g0.h - h : g0.y;
      const kx = w / g0.w, ky = h / g0.h, k = drag.hx && drag.hy ? Math.min(kx, ky) : 1;
      setEls((els) => els.map((el) => {
        const g = drag.group.find((q) => q.el.id === el.id); if (!g) return el;
        const src = g.el as any;
        let n: any = { ...el, w: Math.max(4, Math.round(g.b.w * kx)), h: Math.max(4, Math.round(g.b.h * ky)) };
        // textos, legendas e espessuras acompanham quando o grupo cresce pelos cantos
        for (const key of ['size', 'labelSize', 'thickness']) if (typeof src[key] === 'number') n[key] = Math.max(1, Math.round(src[key] * k));
        const px = nx + (g.b.x - g0.x) * kx, py = ny + (g.b.y - g0.y) * ky;
        n = animated(el) ? poseEdit(n as El, time, { x: px, y: py }) : { ...n, x: Math.round(px), y: Math.round(py) };
        return n as El;
      }), false);
      return;
    }
    const b0 = drag.b0;
    if (drag.kind === 'move') {
      let dx = p.x - drag.sx, dy = p.y - drag.sy;
      // Shift: o movimento fica preso no eixo em que você mais arrastou (horizontal ou vertical)
      const lock = { x: false, y: false };
      if (e.shiftKey) { if (Math.abs(dx) >= Math.abs(dy)) { dy = 0; lock.y = true; } else { dx = 0; lock.x = true; } }
      const moving = new Set(drag.group.map((g) => g.el.id));
      const gb = groupBox(drag.group.map((g) => g.b));
      const others = scene.elements.filter((o) => !moving.has(o.id) && !o.hidden).map((o) => { const b = boxAt(o, time); return { x: b.x, y: b.y, w: b.w, h: b.h }; });
      const proposed = { x: gb.x + dx, y: gb.y + dy, w: gb.w, h: gb.h };
      // Ctrl durante o arraste desliga os ímãs (o Alt agora duplica)
      const s2 = e.ctrlKey || e.metaKey ? { x: Math.round(proposed.x), y: Math.round(proposed.y), guides: [] as Guide[] } : smartSnap(proposed, others, W, H, 8 / z, lock);
      setGuides(s2.guides);
      const ox = s2.x - gb.x, oy = s2.y - gb.y;
      setEls((els) => els.map((el) => {
        const g = drag.group.find((k) => k.el.id === el.id); if (!g) return el;
        const pose = { x: Math.round(g.b.x + ox), y: Math.round(g.b.y + oy) };
        return animated(el) ? poseEdit(el, time, pose) : ({ ...el, ...pose } as El);
      }), false);
    } else if (drag.kind === 'resize') {
      // a mudança é feita nos eixos do próprio elemento (funciona girado), e o canto oposto fica parado
      const d = rotP(p.x - drag.sx, p.y - drag.sy, -b0.rot);
      // Shift: amplia igualmente para todos os lados, a partir do centro (pelo canto, na mesma proporção)
      const center = e.shiftKey, k2 = center ? 2 : 1;
      let w = drag.hx ? Math.max(6, b0.w + (k2 * drag.hx * d.x) / b0.scale) : b0.w;
      let h = drag.hy ? Math.max(6, b0.h + (k2 * drag.hy * d.y) / b0.scale) : b0.h;
      const keep = center || ((drag.el0.type === 'image' || drag.el0.type === 'ring') && drag.hx && drag.hy);
      if (keep && drag.hx && drag.hy) { const r = b0.w / b0.h; if (w / h > r) h = w / r; else w = h * r; }
      // texto: puxar a alça muda o tamanho da fonte, e a caixa fica do tamanho exato do texto
      let fontPose: { size: number; labelSize: number } | undefined;
      if (isTextLike(drag.el0)) {
        const t0 = drag.el0 as any;
        const k = drag.hy ? h / b0.h : w / b0.w;
        fontPose = { size: Math.max(6, Math.round(t0.size * k)), labelSize: Math.max(6, Math.round((t0.labelSize || 12) * k)) };
        const f = fitSize({ ...t0, ...fontPose });
        w = f.w; h = f.h;
      }
      const c0 = { x: b0.x + b0.w / 2, y: b0.y + b0.h / 2 };
      if (center) { writePose(drag.el0, { x: Math.round(c0.x - w / 2), y: Math.round(c0.y - h / 2), w: Math.round(w), h: Math.round(h), ...fontPose }); return; }
      const a0 = rotP((-drag.hx * b0.w * b0.scale) / 2, (-drag.hy * b0.h * b0.scale) / 2, b0.rot);
      const a1 = rotP((-drag.hx * w * b0.scale) / 2, (-drag.hy * h * b0.scale) / 2, b0.rot);
      const c1 = { x: c0.x + a0.x - a1.x, y: c0.y + a0.y - a1.y };
      writePose(drag.el0, { x: Math.round(c1.x - w / 2), y: Math.round(c1.y - h / 2), w: Math.round(w), h: Math.round(h), ...fontPose });
    } else {
      const c = { x: b0.x + b0.w / 2, y: b0.y + b0.h / 2 };
      let a = (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI + 90;
      a = ((a % 360) + 360) % 360;
      if (e.shiftKey) a = Math.round(a / 15) * 15;
      else for (const s of [0, 90, 180, 270, 360]) if (Math.abs(a - s) < 4) a = s % 360;
      writePose(drag.el0, { rot: Math.round(a) });
    }
  };
  const onPointerUp = () => {
    if (!drag) return;
    if (drag.kind !== 'marquee') set((p) => p, true, drag.base);
    setDrag(null); setGuides([]);
  };
  // botão direito: escolhe o elemento (se ele ainda não estiver na seleção) e abre o menu de alinhamento e ordem
  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (globalMs !== null) return;
    const p = toLocal(e.clientX, e.clientY);
    const target = [...scene.elements].reverse().find((el) => !el.hidden && hit(boxAt(el, time), p.x, p.y));
    if (!target) return;
    const count = ids.includes(target.id) ? ids.length : 1;
    if (!ids.includes(target.id)) onSel(target.id);
    // espera a seleção nova valer antes de montar as ações do menu
    const ev = { clientX: e.clientX, clientY: e.clientY, preventDefault: () => {} } as unknown as React.MouseEvent;
    setTimeout(() => onContext(ev, count), 0);
  };
  const gsel = ids.length > 1 ? groupBox(scene.elements.filter((x) => ids.includes(x.id) && !x.hidden).map((x) => boxAt(x, time))) : null;

  const selected = scene.elements.find((x) => x.id === sel);
  const sb = selected ? boxAt(selected, time) : null;
  const S = (v: number) => v * z;
  const recording = animated(selected) && globalMs === null;
  // quadros-chave do elemento escolhido que estão selecionados na linha do tempo (só eles mudam ao mover)
  const editingKeys = recording ? (selected!.anim?.keys || []).filter((k) => keySel.includes(k.id)).length : 0;

  return (
    <div ref={wrap} className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden"
      style={{ background: 'radial-gradient(ellipse at 50% 40%, color-mix(in srgb, var(--accent) 7%, transparent), transparent 60%), repeating-linear-gradient(0deg, transparent 0 23px, color-mix(in srgb, var(--line) 40%, transparent) 23px 24px), repeating-linear-gradient(90deg, transparent 0 23px, color-mix(in srgb, var(--line) 40%, transparent) 23px 24px)' }}>
      <div className="relative rounded-[24px] p-[13px] transition-shadow duration-500"
        style={{ background: 'linear-gradient(145deg, #2a2a2e, #0c0c0e)', boxShadow: live ? '0 30px 80px -20px rgba(0,0,0,.7), 0 0 0 1px rgba(255,255,255,.06), 0 0 60px -10px var(--accent)' : '0 30px 80px -20px rgba(0,0,0,.7), 0 0 0 1px rgba(255,255,255,.06)' }}>
        <div className="relative overflow-hidden rounded-[10px] bg-black" style={{ width: S(W), height: S(H) }}
          onDragOver={(e) => { if (e.dataTransfer.types.includes(DND_TYPE) || e.dataTransfer.types.includes(DND_WIDGET) || e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true); } }}
          onDragLeave={() => setDropping(false)}
          onDrop={(e) => {
            e.preventDefault(); setDropping(false);
            const p = toLocal(e.clientX, e.clientY);
            const wid = e.dataTransfer.getData(DND_WIDGET);
            if (wid) { onDropWidget(wid, Math.round(p.x), Math.round(p.y)); return; }
            const type = e.dataTransfer.getData(DND_TYPE) as ElType;
            if (type === 'image') { onPickImage(); return; }
            if (type) { onDropType(type, Math.round(p.x), Math.round(p.y)); return; }
            const files = [...e.dataTransfer.files];
            if (files.length) onDropFiles(files, { x: Math.round(p.x), y: Math.round(p.y) });
          }}>
          <canvas ref={canvas} style={{ width: S(W), height: S(H) }} className="block" />
          <div ref={overlay} className={cx('group/ov absolute inset-0', drag?.kind === 'move' ? 'cursor-grabbing' : 'cursor-default')}
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onContextMenu={onContextMenu}
            onDoubleClick={(e) => {
              // clique duplo num item de grupo: seleciona só esse item
              const p = toLocal(e.clientX, e.clientY);
              const target = [...scene.elements].reverse().find((el) => !el.hidden && hit(boxAt(el, time), p.x, p.y));
              if (target?.group) onSel(target.id, false, true);
            }}>
            {globalMs === null && scene.elements.filter((x) => !x.hidden && x.id !== sel).map((x) => {
              const b = boxAt(x, time);
              return <div key={x.id} className="pointer-events-none absolute rounded-[2px] opacity-0 outline outline-1 outline-white/25 transition-opacity group-hover/ov:opacity-100"
                style={{ left: S(b.x), top: S(b.y), width: S(b.w), height: S(b.h), transform: `rotate(${b.rot}deg) scale(${b.scale})` }} />;
            })}
            {guides.length > 0 && (
              <svg className="pointer-events-none absolute inset-0 overflow-visible" width={S(W)} height={S(H)}>
                <defs>
                  <marker id="gap-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z" fill="#f43f5e" stroke="rgba(0,0,0,0.55)" strokeWidth={0.8} /></marker>
                </defs>
                {/* cada guia leva um contorno escuro por baixo, para aparecer em qualquer fundo (inclusive rosa e roxo) */}
                {guides.map((g, i) => g.kind === 'line' ? (
                  <g key={i}>
                    {(() => {
                      const c = g.axis === 'x' ? { x1: S(g.pos), x2: S(g.pos), y1: S(g.from), y2: S(g.to) } : { y1: S(g.pos), y2: S(g.pos), x1: S(g.from), x2: S(g.to) };
                      // o centro da tela ganha uma linha um pouco mais forte
                      const center = (g.axis === 'x' ? Math.abs(g.pos - W / 2) : Math.abs(g.pos - H / 2)) < 0.5;
                      return (<>
                        <line {...c} stroke="rgba(0,0,0,0.55)" strokeWidth={center ? 4 : 3} strokeLinecap="round" />
                        <line {...c} stroke="#f43f5e" strokeWidth={center ? 1.75 : 1.25} strokeLinecap="round" />
                      </>);
                    })()}
                  </g>
                ) : (
                  <g key={i}>
                    {g.axis === 'x'
                      ? <line x1={S(g.a) + 1} x2={S(g.b) - 1} y1={S(g.at)} y2={S(g.at)} stroke="rgba(0,0,0,0.55)" strokeWidth={3.5} />
                      : <line y1={S(g.a) + 1} y2={S(g.b) - 1} x1={S(g.at)} x2={S(g.at)} stroke="rgba(0,0,0,0.55)" strokeWidth={3.5} />}
                    {g.axis === 'x'
                      ? <line x1={S(g.a) + 1} x2={S(g.b) - 1} y1={S(g.at)} y2={S(g.at)} stroke="#f43f5e" strokeWidth={1.5} markerStart="url(#gap-arrow)" markerEnd="url(#gap-arrow)" />
                      : <line y1={S(g.a) + 1} y2={S(g.b) - 1} x1={S(g.at)} x2={S(g.at)} stroke="#f43f5e" strokeWidth={1.5} markerStart="url(#gap-arrow)" markerEnd="url(#gap-arrow)" />}
                    <g transform={g.axis === 'x' ? `translate(${S((g.a + g.b) / 2)}, ${S(g.at) - 11})` : `translate(${S(g.at) + 14}, ${S((g.a + g.b) / 2)})`}>
                      <rect x={-13} y={-8} width={26} height={16} rx={4} fill="#f43f5e" />
                      <text x={0} y={4} textAnchor="middle" fontSize={10} fontWeight={700} fill="#fff" fontFamily="Inter Variable, sans-serif">{g.size}</text>
                    </g>
                  </g>
                ))}
              </svg>
            )}
            {drag?.kind === 'marquee' && (
              <div className="pointer-events-none absolute border border-dashed border-accent bg-accent/10"
                style={{ left: S(Math.min(drag.sx, drag.x)), top: S(Math.min(drag.sy, drag.y)), width: S(Math.abs(drag.x - drag.sx)), height: S(Math.abs(drag.y - drag.sy)) }} />
            )}
            {gsel && (
              <div className="pointer-events-none absolute" style={{ left: S(gsel.x), top: S(gsel.y), width: S(gsel.w), height: S(gsel.h) }}>
                <div className="absolute inset-0 border border-dashed border-accent" />
                {HANDLES.map(([hx, hy]) => (
                  <div key={'g' + hx + hy} onPointerDown={(e) => startGroupResize(e, hx, hy)}
                    className="pointer-events-auto absolute h-[10px] w-[10px] rounded-[3px] border-[1.5px] border-accent bg-white shadow"
                    style={{ left: `calc(${(hx + 1) * 50}% - 5px)`, top: `calc(${(hy + 1) * 50}% - 5px)`, cursor: hx && hy ? (hx === hy ? 'nwse-resize' : 'nesw-resize') : hx ? 'ew-resize' : 'ns-resize' }} />
                ))}
                {drag?.kind === 'gresize' && <div className="absolute left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-black/80 px-1.5 py-0.5 text-[10.5px] tabular-nums text-white">{Math.round(gsel.w)} × {Math.round(gsel.h)}</div>}
              </div>
            )}
            {/* contorno dos outros elementos da seleção múltipla */}
            {ids.length > 1 && scene.elements.filter((x) => ids.includes(x.id) && !x.hidden).map((x) => {
              const b = boxAt(x, time);
              return <div key={'m' + x.id} className="pointer-events-none absolute outline outline-[1.5px] outline-accent/70" style={{ left: S(b.x), top: S(b.y), width: S(b.w), height: S(b.h), transform: `rotate(${b.rot}deg) scale(${b.scale})` }} />;
            })}
            {selected && sb && !selected.hidden && ids.length <= 1 && (
              <div className="pointer-events-none absolute" style={{ left: S(sb.x), top: S(sb.y), width: S(sb.w), height: S(sb.h), transform: `rotate(${sb.rot}deg) scale(${sb.scale})` }}>
                <div className={cx('absolute inset-0 outline outline-[1.5px]', recording ? 'outline-[#f43f5e]' : 'outline-accent')} style={{ boxShadow: '0 0 0 1px rgba(0,0,0,.35)' }} />
                {!selected.locked && (
                  <>
                    {HANDLES.map(([hx, hy]) => (
                      <div key={`${hx}${hy}`} onPointerDown={(e) => startResize(e, selected, hx, hy)}
                        className={cx('pointer-events-auto absolute h-[10px] w-[10px] rounded-[3px] border-[1.5px] bg-white shadow', recording ? 'border-[#f43f5e]' : 'border-accent')}
                        style={{ left: `calc(${(hx + 1) * 50}% - 5px)`, top: `calc(${(hy + 1) * 50}% - 5px)`, cursor: hx && hy ? (hx === hy ? 'nwse-resize' : 'nesw-resize') : hx ? 'ew-resize' : 'ns-resize' }} />
                    ))}
                    <div onPointerDown={(e) => startRotate(e, selected)} title={tr("Girar. Segure Shift para girar de 15 em 15 graus.")}
                      className={cx('pointer-events-auto absolute left-1/2 top-[-28px] flex h-[18px] w-[18px] -translate-x-1/2 cursor-grab items-center justify-center rounded-full border-[1.5px] bg-white shadow', recording ? 'border-[#f43f5e] text-[#f43f5e]' : 'border-accent text-accent')}>
                      <RotateCw size={10} strokeWidth={3} />
                    </div>
                    <div className={cx('absolute left-1/2 top-[-12px] h-[10px] w-px -translate-x-1/2', recording ? 'bg-[#f43f5e]' : 'bg-accent')} />
                  </>
                )}
                {drag && (
                  <div className="absolute left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-black/80 px-1.5 py-0.5 text-[10.5px] tabular-nums text-white">
                    {drag.kind === 'rotate' ? `${Math.round(sb.rot)}°` : drag.kind === 'resize' ? `${selected.w} × ${selected.h}` : `${Math.round(sb.x)}, ${Math.round(sb.y)}`}
                  </div>
                )}
              </div>
            )}
          </div>
          {dropping && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-accent/15 outline-dashed outline-2 -outline-offset-4 outline-accent">
              <span className="rounded-lg bg-black/70 px-3 py-1.5 text-[12px] font-medium text-white">{tr("Solte aqui")}</span>
            </div>
          )}
        </div>
      </div>
      {recording && (
        <span className={cx('pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium backdrop-blur', editingKeys ? 'bg-[#f43f5e]/15 text-[#f43f5e]' : 'bg-black/40 text-muted')}>
          {editingKeys ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#f43f5e]" /> : <Diamond size={10} />}
          {editingKeys === 1 ? tr("Mover muda o quadro-chave escolhido") : editingKeys > 1 ? tr("Mover muda os {0} quadros-chave escolhidos", editingKeys) : tr("Mover leva a animação inteira junto")}
        </span>
      )}
    </div>
  );
}

// ---------- linha do tempo ----------
function Timeline(props: {
  project: Project; scene: Scene; time: number; setTime: (t: number) => void; playing: boolean; setPlaying: (v: boolean | ((p: boolean) => boolean)) => void;
  playAll: boolean; setPlayAll: (v: boolean) => void; playInfo: ReturnType<typeof timelineAt> | null; globalMs: number;
  sel: string | null; selKey: string | null; selKeys: string[]; setSelKeys: (ids: string[]) => void; onSelEl: (id: string) => void; onSelKey: (elId: string, keyId: string, t: number) => void;
  set: SetP; setEls: (fn: (els: El[]) => El[], commit?: boolean) => void;
  onSelectScene: (id: string) => void; onAddScene: () => void; onDuplicateScene: (id: string) => void; onDeleteScene: (id: string) => void; onMoveScene: (id: string, to: number) => void;
}) {
  const { project, scene, time, setTime, playing, setPlaying, playAll, setPlayAll, playInfo, sel, selKeys, setSelKeys } = props;
  const dur = sceneDuration(project, scene);
  const lane = useRef<HTMLDivElement>(null);
  const [laneW, setLaneW] = useState(600);
  const [scrub, setScrub] = useState(false);
  // arrasto de quadros-chave: todos os escolhidos andam juntos; com Alt, as cópias andam e os originais ficam
  const [keyDrag, setKeyDrag] = useState<{ t0: number; orig: Record<string, number>; base: Project } | null>(null);
  // área tracejada para escolher quadros-chave (posições em pixels dentro das trilhas)
  const [marq, setMarq] = useState<{ x0: number; y0: number; x1: number; y1: number; add: boolean; prev: string[] } | null>(null);
  const tracks = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ elId: string; t: number } | null>(null);
  const [dragScene, setDragScene] = useState<string | null>(null);
  const projRef = useRef(project); projRef.current = project;
  // altura da linha do tempo: arraste a borda de cima para mudar (fica salva neste computador)
  const [height, setHeight] = useState(() => Math.max(230, Math.min(520, +(localStorage.getItem('cc.lcd.timelineH') || 300))));
  const startResize = (e: React.PointerEvent) => {
    const y0 = e.clientY, h0 = height;
    const move = (ev: PointerEvent) => setHeight(Math.max(230, Math.min(window.innerHeight * 0.62, h0 + y0 - ev.clientY)));
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); setHeight((h) => { localStorage.setItem('cc.lcd.timelineH', String(Math.round(h))); return h; }); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setLaneW(e.contentRect.width));
    if (lane.current) ro.observe(lane.current);
    return () => ro.disconnect();
  }, []);
  const pps = laneW / dur;
  const tAt = (clientX: number) => { const r = lane.current!.getBoundingClientRect(); return Math.max(0, Math.min(dur, (clientX - r.left) / pps)); };
  const snapT = (t: number) => Math.round(t * 20) / 20; // passos de 0,05 segundo
  const ticks = useMemo(() => { const step = dur <= 12 ? 1 : dur <= 30 ? 2 : dur <= 90 ? 5 : 10; const arr: number[] = []; for (let s = 0; s <= dur + 0.001; s += step) arr.push(s); return arr; }, [dur]);
  const total = project.scenes.reduce((a, s) => a + sceneDuration(project, s), 0);

  const onLaneDown = (e: React.PointerEvent) => { try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ponteiro simulado ou já solto */ } setScrub(true); setTime(snapT(tAt(e.clientX))); };
  const ROW = 28; // altura de cada trilha (h-7)
  const rows = [...scene.elements].reverse();
  const keysIn = (m: { x0: number; y0: number; x1: number; y1: number }) => {
    const xa = Math.min(m.x0, m.x1), xb = Math.max(m.x0, m.x1), ya = Math.min(m.y0, m.y1), yb = Math.max(m.y0, m.y1);
    const out: string[] = [];
    rows.forEach((el, i) => { const cy = i * ROW + ROW / 2; if (cy < ya - 6 || cy > yb + 6) return; for (const k of el.anim?.keys || []) { const x = Math.min(k.t, dur) * pps; if (x >= xa - 6 && x <= xb + 6) out.push(k.id); } });
    return out;
  };
  const trackPos = (e: React.PointerEvent | PointerEvent) => { const r = tracks.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top + tracks.current!.scrollTop }; };
  const onTracksDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* */ }
    const p = trackPos(e);
    setMarq({ x0: p.x, y0: p.y, x1: p.x, y1: p.y, add: e.ctrlKey || e.metaKey || e.shiftKey, prev: selKeys });
  };
  const onKeyDown = (e: React.PointerEvent, el: El, k: Key) => {
    e.stopPropagation(); if (e.button !== 0) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod) { setSelKeys(selKeys.includes(k.id) ? selKeys.filter((x) => x !== k.id) : [...selKeys, k.id]); anchor.current = { elId: el.id, t: k.t }; return; }
    if (e.shiftKey && anchor.current) {
      // do quadro-chave anterior até este: todos os quadros-chave entre os dois tempos (nas trilhas entre os dois também)
      const ia = rows.findIndex((r) => r.id === anchor.current!.elId), ib = rows.findIndex((r) => r.id === el.id);
      const t0 = Math.min(anchor.current.t, k.t), t1 = Math.max(anchor.current.t, k.t);
      const range = rows.slice(Math.min(ia, ib), Math.max(ia, ib) + 1).flatMap((r) => (r.anim?.keys || []).filter((x) => x.t >= t0 - 0.001 && x.t <= t1 + 0.001).map((x) => x.id));
      setSelKeys([...new Set([...selKeys, ...range])]); return;
    }
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    let chosen = selKeys.includes(k.id) ? selKeys : [k.id];
    props.onSelKey(el.id, k.id, k.t);
    anchor.current = { elId: el.id, t: k.t };
    const base = projRef.current;
    // tempo de partida de cada quadro-chave
    const tOf: Record<string, number> = {};
    for (const x of scene.elements) for (const q of x.anim?.keys || []) tOf[q.id] = q.t;
    if (e.altKey) {
      // Alt + arrastar: duplica os quadros-chave escolhidos e arrasta as cópias (os originais ficam no lugar)
      const map: Record<string, string> = {};
      const extra = new Map<string, Key[]>();
      for (const x of scene.elements) {
        const add = (x.anim?.keys || []).filter((q) => chosen.includes(q.id)).map((q) => { const id = uid(); map[q.id] = id; tOf[id] = q.t; return { ...q, id }; });
        if (add.length) extra.set(x.id, add);
      }
      props.setEls((els) => els.map((x) => (extra.has(x.id) && x.anim ? ({ ...x, anim: { ...x.anim, keys: sortKeys([...x.anim.keys, ...extra.get(x.id)!]) } } as El) : x)), false);
      chosen = chosen.map((id) => map[id] || id);
    }
    setSelKeys(chosen);
    const orig: Record<string, number> = {};
    for (const id of chosen) if (tOf[id] !== undefined) orig[id] = tOf[id];
    setKeyDrag({ t0: tAt(e.clientX), orig, base });
  };
  const onLaneMove = (e: React.PointerEvent) => {
    if (scrub) setTime(snapT(tAt(e.clientX)));
    if (marq) { const p = trackPos(e); const m = { ...marq, x1: p.x, y1: p.y }; setMarq(m); const got = keysIn(m); setSelKeys(m.add ? [...new Set([...m.prev, ...got])] : got); }
    if (keyDrag) {
      const dt = snapT(tAt(e.clientX) - keyDrag.t0);
      props.setEls((els) => els.map((el) => {
        if (!el.anim || !el.anim.keys.some((k) => keyDrag.orig[k.id] !== undefined)) return el;
        return { ...el, anim: { ...el.anim, preset: undefined, keys: sortKeys(el.anim.keys.map((k) => (keyDrag.orig[k.id] !== undefined ? { ...k, t: Math.max(0, Math.min(dur, Math.round((keyDrag.orig[k.id] + dt) * 100) / 100)) } : k))) } } as El;
      }), false);
    }
  };
  const onLaneUp = (e: React.PointerEvent) => {
    if (keyDrag) props.set((p) => p, true, keyDrag.base);
    if (marq) {
      // clique sem arrastar na trilha: leva a agulha para esse segundo e tira a seleção dos quadros-chave
      if (Math.abs(marq.x1 - marq.x0) < 4 && Math.abs(marq.y1 - marq.y0) < 4) { setTime(snapT(tAt(e.clientX))); if (!marq.add) setSelKeys([]); }
      setMarq(null);
    }
    setScrub(false); setKeyDrag(null);
  };

  return (
    <div className="relative flex min-h-[200px] shrink-0 flex-col overflow-hidden border-t border-line bg-surface/60 backdrop-blur" style={{ height, maxHeight: '55%' }}>
      <div onPointerDown={startResize} title={tr("Arraste para mudar a altura da linha do tempo")} className="group absolute inset-x-0 -top-[5px] z-20 h-[9px] cursor-ns-resize">
        <div className="mx-auto mt-[3px] h-[3px] w-12 rounded-full bg-line-strong opacity-0 transition group-hover:opacity-100" />
      </div>
      {/* faixa das telas */}
      <div className="flex items-stretch gap-0 overflow-x-auto border-b border-line px-3 py-2.5">
        {project.scenes.map((s, i) => {
          const active = s.id === scene.id;
          const tr2 = sceneTransition(project, s);
          const d = sceneDuration(project, s);
          const isPlaying = playInfo?.index === i;
          return (
            <React.Fragment key={s.id}>
              {i > 0 && (
                <div className="flex w-7 shrink-0 items-center justify-center" title={tr("Transição de entrada: {0}", TRANS_LABEL[tr2.type])}>
                  <span className={cx('flex h-5 w-5 items-center justify-center rounded-full border text-[9px]', s.transition ? 'border-accent/60 text-accent' : 'border-line text-faint')}>
                    {tr2.type === 'none' ? '|' : <Film size={10} />}
                  </span>
                </div>
              )}
              <div draggable onDragStart={() => setDragScene(s.id)} onDragEnd={() => setDragScene(null)}
                onDragOver={(e) => { if (dragScene && dragScene !== s.id) e.preventDefault(); }}
                onDrop={(e) => { e.preventDefault(); if (dragScene) props.onMoveScene(dragScene, i); setDragScene(null); }}
                onClick={() => props.onSelectScene(s.id)}
                className={cx('group relative flex w-[124px] shrink-0 cursor-pointer flex-col overflow-hidden rounded-xl border transition',
                  active ? 'border-accent shadow-[0_0_0_3px_var(--accent-soft)]' : 'border-line hover:border-line-strong', dragScene === s.id && 'opacity-40')}>
                <div className="relative overflow-hidden bg-black"><SceneThumb project={project} scene={s} width={124} />
                  {isPlaying && playInfo && <div className="absolute bottom-0 left-0 h-[3px] bg-accent" style={{ width: `${(playInfo.t / d) * 100}%` }} />}
                </div>
                <div className="flex flex-1 items-start gap-1 px-2 py-1">
                  <span className="min-w-0 flex-1 break-words text-[11px] font-medium leading-tight">{s.name}</span>
                  <span className={cx('shrink-0 rounded px-1 text-[10px] tabular-nums', s.duration !== null ? 'bg-accent-soft text-accent' : 'text-faint')} title={s.duration !== null ? tr("Duração própria desta tela") : tr("Duração padrão do projeto")}>{fmtSec(d, 0)} s</span>
                </div>
                <div className="absolute right-1 top-1 flex gap-0.5 opacity-0 transition group-hover:opacity-100">
                  <button type="button" title={tr("Duplicar a tela")} onClick={(e) => { e.stopPropagation(); props.onDuplicateScene(s.id); }} className="rounded-md bg-black/70 p-1 text-white hover:bg-black"><Copy size={11} /></button>
                  {project.scenes.length > 1 && <button type="button" title={tr("Apagar a tela")} onClick={(e) => { e.stopPropagation(); props.onDeleteScene(s.id); }} className="rounded-md bg-black/70 p-1 text-white hover:bg-[#dc2626]"><X size={11} /></button>}
                </div>
              </div>
            </React.Fragment>
          );
        })}
        <button type="button" onClick={props.onAddScene} title={tr("Adicionar uma tela à rotação")}
          className="ml-3 flex w-[86px] shrink-0 flex-col self-stretch items-center justify-center gap-1 rounded-xl border border-dashed border-line-strong text-[11px] text-muted transition hover:border-accent hover:text-accent">
          <Plus size={16} />{tr("Nova tela")}
        </button>
      </div>

      {/* controles */}
      <div className="flex min-w-0 flex-wrap items-center gap-2 px-3 py-1.5">
        <button type="button" onClick={() => { setTime(0); }} title={tr("Voltar ao começo")} className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-fg"><SkipBack size={14} /></button>
        <button type="button" onClick={() => setPlaying((p) => !p)} title={tr("Tocar ou pausar (barra de espaço)")}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-accent-fg shadow-[0_0_14px_-3px_var(--accent)] transition hover:scale-105">
          {playing ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" className="ml-0.5" />}
        </button>
        <span className="whitespace-nowrap px-1 font-mono text-[12px] tabular-nums text-muted">
          {playInfo ? `${fmtClock(props.globalMs / 1000 % total)} / ${fmtClock(total)}` : `${fmtClock(time)} / ${fmtClock(dur)}`}
        </span>
        <div className="ml-1 w-[230px] max-w-full shrink-0"><Seg value={playAll ? 1 : 0} onChange={(v) => setPlayAll(!!v)} options={[{ value: 0, label: tr("Esta tela") }, { value: 1, label: tr("Todas as telas") }]} /></div>
        {laneW > 520 && <span className="ml-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] text-faint"><Diamond size={11} />{tr("Use K para criar um key-frame")}</span>}
      </div>

      {/* trilhas */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="w-[150px] shrink-0 overflow-hidden border-r border-line">
          <div className="h-6 border-b border-line" />
          <div className="overflow-y-auto" style={{ maxHeight: 'calc(100% - 24px)' }}>
            {[...scene.elements].reverse().map((e) => (
              <button key={e.id} type="button" onClick={() => props.onSelEl(e.id)}
                className={cx('flex h-7 w-full items-center gap-1.5 px-2.5 text-left text-[11.5px] transition', sel === e.id ? 'bg-accent-soft text-fg' : 'text-muted hover:bg-hover')}>
                <span className="shrink-0 text-faint">{ICON[e.type]}</span><span className="min-w-0 whitespace-nowrap">{e.name}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="relative min-w-0 flex-1 overflow-hidden px-3" onPointerMove={onLaneMove} onPointerUp={onLaneUp} onPointerCancel={onLaneUp}>
          <div ref={lane} className="relative h-full">
            {/* régua */}
            <div className="relative h-6 cursor-ew-resize border-b border-line" onPointerDown={onLaneDown}>
              {ticks.map((s) => (
                <div key={s} className="absolute top-0 h-full" style={{ left: s * pps }}>
                  <div className="h-2 w-px bg-line-strong" />
                  <span className="absolute left-1 top-1 whitespace-nowrap text-[10px] tabular-nums text-faint">{fmtSec(s, 0)} s</span>
                </div>
              ))}
              {/* transição de entrada desta tela */}
              {project.scenes.length > 1 && sceneTransition(project, scene).type !== 'none' && (
                <div className="absolute bottom-0 left-0 h-1 rounded-r bg-gradient-to-r from-accent/70 to-transparent" style={{ width: (sceneTransition(project, scene).ms / 1000) * pps }} title={tr("Transição de entrada")} />
              )}
            </div>
            <div ref={tracks} className="relative overflow-y-auto" style={{ maxHeight: 'calc(100% - 24px)' }} onPointerDown={onTracksDown}>
              {marq && (Math.abs(marq.x1 - marq.x0) > 3 || Math.abs(marq.y1 - marq.y0) > 3) && (
                <div className="pointer-events-none absolute z-20 rounded-sm border border-dashed border-[#f43f5e] bg-[#f43f5e]/10"
                  style={{ left: Math.min(marq.x0, marq.x1), top: Math.min(marq.y0, marq.y1), width: Math.abs(marq.x1 - marq.x0), height: Math.abs(marq.y1 - marq.y0) }} />
              )}
              {[...scene.elements].reverse().map((e) => (
                <div key={e.id} className={cx('relative h-7 border-b border-line/50', sel === e.id && 'bg-accent-soft/40')}>
                  <div className={cx('absolute inset-y-1.5 left-0 right-0 rounded-md', animated(e) ? 'bg-accent/15 ring-1 ring-accent/25' : 'bg-surface-2')} onPointerDown={() => props.onSelEl(e.id)}>
                    {e.anim?.loop && e.anim.loop !== 'none' && <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-accent/70"><Repeat size={11} /></span>}
                  </div>
                  {e.anim?.keys.map((k) => (
                    <div key={k.id} title={tr("Quadro-chave em {0} s. Arraste para mudar o tempo. Ctrl escolhe vários, Shift escolhe um intervalo e Alt + arrastar duplica.", fmtSec(k.t, 2))}
                      onPointerDown={(ev) => onKeyDown(ev, e, k)}
                      className={cx('absolute top-1/2 h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-ew-resize rounded-[2px] border transition-transform hover:scale-125',
                        selKeys.includes(k.id) ? 'border-white bg-[#f43f5e] shadow-[0_0_8px_#f43f5e]' : 'border-black/40 bg-accent')}
                      style={{ left: Math.min(k.t, dur) * pps }} />
                  ))}
                </div>
              ))}
              {!scene.elements.length && <div className="py-6 text-center text-[12px] text-faint">{tr("As camadas desta tela aparecem aqui, cada uma com a sua trilha.")}</div>}
            </div>
            {/* agulha */}
            {!playInfo && (
              <div className="pointer-events-none absolute bottom-0 top-0 z-10 w-px bg-[#f43f5e]" style={{ left: Math.min(time, dur) * pps }}>
                <div className="absolute -left-[5px] top-0 h-3 w-[11px] rounded-b-sm bg-[#f43f5e]" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- painel da tela e do projeto ----------
function ScenePanel({ project, scene, set, setScene, status, onStatus, onPickBg, onRemoveTask }: {
  project: Project; scene: Scene; set: SetP; setScene: (id: string, fn: (s: Scene) => Scene, commit?: boolean) => void; status: LcdStatus | null; onStatus: (s: LcdStatus) => void; onPickBg: () => void; onRemoveTask: () => void;
}) {
  const { toast } = useApp();
  const [tab, setTab] = useState<'scene' | 'project'>('scene');
  const sc = (fn: (s: Scene) => Scene, commit = true) => setScene(scene.id, fn, commit);
  const bg = (p: Partial<Scene['bg']>, commit = true) => sc((s) => ({ ...s, bg: { ...s.bg, ...p } }), commit);
  const tr0 = sceneTransition(project, scene);
  return (
    <div>
      <div className="sticky top-0 z-10 border-b border-line bg-bg/90 p-3 backdrop-blur">
        <Seg value={tab} onChange={setTab} options={[{ value: 'scene', label: tr("Tela") }, { value: 'project', label: tr("Projeto") }]} />
      </div>
      {tab === 'scene' ? (
        <>
          <Section title={tr("Tela")}>
            <Field label={tr("Nome")}><input className={inputCls} value={scene.name} onChange={(e) => sc((s) => ({ ...s, name: e.target.value }))} /></Field>
          </Section>
          <Section title={tr("Tempo na rotação")} icon={<Timer size={12} />}>
            <Seg value={scene.duration === null ? 0 : 1} onChange={(v) => sc((s) => ({ ...s, duration: v ? sceneDuration(project, s) : null }))}
              options={[{ value: 0, label: tr("Padrão ({0} s)", project.defaultDuration) }, { value: 1, label: tr("Próprio") }]} />
            {scene.duration !== null && <Field label={tr("Segundos nesta tela")}><Num value={scene.duration} min={1} max={3600} onChange={(v) => sc((s) => ({ ...s, duration: v }))} suffix="s" /></Field>}
            <p className="text-[11.5px] leading-relaxed text-faint">{scene.duration === null ? tr("Esta tela segue o tempo padrão do projeto. Mude o padrão na aba Projeto.") : tr("Esta tela fica {0} segundos na bomba, sem seguir o padrão do projeto.", scene.duration)}</p>
          </Section>
          <Section title={tr("Transição de entrada")} icon={<Film size={12} />}>
            <Seg value={scene.transition === null ? 0 : 1} onChange={(v) => sc((s) => ({ ...s, transition: v ? { ...project.defaultTransition } : null }))}
              options={[{ value: 0, label: tr("Padrão do projeto") }, { value: 1, label: tr("Própria") }]} />
            {scene.transition !== null
              ? <TransPicker value={tr0} onChange={(t, c) => sc((s) => ({ ...s, transition: t }), c !== false)} />
              : <p className="text-[11.5px] leading-relaxed text-faint">{tr("Esta tela entra com a transição padrão: {0}.", TRANS_LABEL[tr0.type])}</p>}
            {scene.transition !== null && (
              <Button size="sm" variant="ghost" className="w-full" icon={<Wand2 size={13} />} onClick={() => set((p) => ({ ...p, defaultTransition: { ...tr0 }, scenes: p.scenes.map((s) => ({ ...s, transition: null })) }))}>{tr("Usar esta transição em todas as telas")}</Button>
            )}
          </Section>
          <Section title={tr("Fundo animado")}>
            {scene.bg.anim ? (
              <>
                <div className="flex items-center gap-2 text-[12.5px]">
                  <span className="min-w-0 flex-1 font-medium">{bgById(scene.bg.anim)?.name}</span>
                  <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => bg({ anim: undefined })} title={tr("Tirar o fundo animado")} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label={tr("Cor 1")}><ColorField value={scene.bg.animC1 || '#22d3ee'} gradient={false} onChange={(v) => bg({ animC1: v })} /></Field>
                  <Field label={tr("Cor 2")}><ColorField value={scene.bg.animC2 || '#a855f7'} gradient={false} onChange={(v) => bg({ animC2: v })} /></Field>
                </div>
                <Field label={tr("Velocidade")}><Num value={scene.bg.animSpeed ?? 1} min={0.1} max={3} step={0.1} suffix="×" onChange={(v) => bg({ animSpeed: v })} /></Field>
                {bgById(scene.bg.anim)?.kind !== 'reactive'
                  ? <Toggle checked={!!scene.bg.animReact} onChange={(v) => bg({ animReact: v })} label={tr("Acelerar com a carga do processador")} />
                  : <p className="text-[11.5px] leading-relaxed text-faint">{tr("Este fundo reage sozinho à carga do processador.")}</p>}
              </>
            ) : (
              <p className="text-[11.5px] leading-relaxed text-faint">{tr("Escolha um dos {0} fundos animados na seção Fundos animados da biblioteca, à esquerda.", BACKGROUNDS.length)}</p>
            )}
          </Section>
          <Section title={tr("Fundo")}>
            <div className="overflow-hidden border border-line-strong bg-black">
              <SceneThumb project={project} scene={{ ...scene, elements: [] }} width={520} fluid />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2"><Field label={tr("Cor ou degradê")}><ColorField value={merged(scene.bg.color, scene.bg.color2, 135)} onChange={(v) => bg({ color: v, color2: '' })} /></Field></div>
            </div>
            <div className="flex gap-1.5">
              <Button size="sm" className="flex-1" icon={<ImageIcon size={14} />} onClick={onPickBg}>{scene.bg.media ? tr("Trocar a imagem de fundo") : tr("Imagem ou GIF de fundo")}</Button>
              {scene.bg.media && <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => bg({ media: '' })} title={tr("Tirar a imagem de fundo")} />}
            </div>
            {scene.bg.media && (
              <>
                <Field label={tr("Encaixe")}><Seg value={scene.bg.fit} onChange={(v) => bg({ fit: v })} options={[{ value: 'cover', label: tr("Preencher") }, { value: 'contain', label: tr("Caber") }, { value: 'fill', label: tr("Esticar") }]} /></Field>
                <Field label={tr("Escurecer o fundo")}><Slider value={scene.bg.dim} min={0} max={0.9} step={0.05} onChange={(v) => bg({ dim: v })} /></Field>
              </>
            )}
            <Button size="sm" variant="ghost" className="w-full" onClick={() => set((p) => ({ ...p, scenes: p.scenes.map((s) => ({ ...s, bg: { ...scene.bg } })) }))}>{tr("Usar este fundo em todas as telas")}</Button>
          </Section>
        </>
      ) : (
        <>
          <Section title={tr("Projeto")}>
            <Field label={tr("Nome")}><input className={inputCls} value={project.name} onChange={(e) => set((p) => ({ ...p, name: e.target.value }))} /></Field>
            <Field label={tr("Rotação da imagem na bomba")} hint={tr("Use quando a bomba estiver montada de lado ou de cabeça para baixo.")}>
              <Seg value={project.rotate} onChange={(v) => set((p) => ({ ...p, rotate: v }))} options={[0, 90, 180, 270].map((v) => ({ value: v as Project['rotate'], label: `${v}°` }))} />
            </Field>
          </Section>
          <Section title={tr("Atualização dos sensores")} icon={<Gauge size={12} />}>
            <Seg value={project.sensorRate || 1000} onChange={(v) => set((p) => ({ ...p, sensorRate: v }))}
              options={[500, 1000, 2000, 3000, 5000, 10000].map((ms) => ({ value: ms, label: `${(ms / 1000).toLocaleString(LOCALE)} s` }))} />
            <p className="text-[11.5px] leading-relaxed text-faint">{tr((project.sensorRate || 1000) < 2000 ? "Os valores dos sensores mudam na tela a cada {0} segundo. As animações, os GIFs e as transições continuam fluidos, porque não dependem desse tempo." : "Os valores dos sensores mudam na tela a cada {0} segundos. As animações, os GIFs e as transições continuam fluidos, porque não dependem desse tempo.", ((project.sensorRate || 1000) / 1000).toLocaleString(LOCALE))}</p>
          </Section>
          <Section title={tr("Tempo padrão de cada tela")} icon={<Timer size={12} />}>
            <Num value={project.defaultDuration} min={1} max={3600} onChange={(v) => set((p) => ({ ...p, defaultDuration: v }))} suffix="s" />
            <p className="text-[11.5px] leading-relaxed text-faint">{tr("Vale para as telas que não têm um tempo próprio. Hoje, {0} de {1} telas seguem este padrão.", project.scenes.filter((s) => s.duration === null).length, project.scenes.length)}</p>
            <Button size="sm" variant="ghost" className="w-full" onClick={() => set((p) => ({ ...p, scenes: p.scenes.map((s) => ({ ...s, duration: null })) }))}>{tr("Fazer todas as telas seguirem o padrão")}</Button>
          </Section>
          <Section title={tr("Transição padrão")} icon={<Film size={12} />}>
            <TransPicker value={project.defaultTransition} onChange={(t, c) => set((p) => ({ ...p, defaultTransition: t }), c !== false)} />
            <Button size="sm" variant="ghost" className="w-full" onClick={() => set((p) => ({ ...p, scenes: p.scenes.map((s) => ({ ...s, transition: null })) }))}>{tr("Fazer todas as telas usarem a transição padrão")}</Button>
          </Section>
          <Section title={tr("Cores na bomba")} icon={<Palette size={12} />}>
            <Field label={tr("Ordem das cores")} hint={tr("Cada bomba espera as três cores de cada ponto numa ordem. Se as cores ficarem azuladas, troque a ordem.")}>
              <Seg value={status?.colorOrder || 'bgr'} onChange={(v) => cc.lcdSetColorOrder(v).then(onStatus)}
                options={[{ value: 'bgr', label: tr("Azul primeiro (BGR)") }, { value: 'rgb', label: tr("Vermelho primeiro (RGB)") }]} />
            </Field>
            <Button size="sm" className="w-full" icon={<Palette size={13} />} disabled={!status?.enabled || status?.testing}
              onClick={async () => { const r = await cc.lcdTestColors(); toast(r.message, r.ok ? 'ok' : 'error'); }}>
              {status?.testing ? tr("Testando as cores") : tr("Testar as cores")}
            </Button>
            <p className="text-[11.5px] leading-relaxed text-faint">{tr("O teste mostra quatro faixas na bomba por 10 segundos: vermelha, verde, azul e branca, da esquerda para a direita. Se a primeira faixa aparecer azul, troque a ordem das cores.")}</p>
          </Section>
          <Section title={tr("Como funciona")} icon={<Info size={12} />}>
            <div className="space-y-1.5 text-[12px] leading-relaxed text-muted">
              <p>{tr("As telas se revezam na bomba na ordem da linha do tempo. Cada tela entra com a transição dela e fica o tempo dela.")}</p>
              <p>{tr("Enquanto você edita, a bomba mostra a tela que está aberta no editor. Quando você sai desta tela do app, a bomba volta para a rotação.")}</p>
              <p>{tr("A bomba recebe até 6 quadros por segundo pelo cabo USB. Por isso, as transições e os GIFs aparecem mais lentos na bomba do que aqui na prévia.")}</p>
              {status?.library && <p className="break-all text-faint">{tr("Biblioteca da tela: {0}", status.library)}</p>}
            </div>
            {status?.enabled === false && !status.admin && (
              <button type="button" onClick={onRemoveTask} className="text-[12px] text-faint underline-offset-2 hover:text-danger hover:underline">{tr("Remover a tarefa da tela da bomba")}</button>
            )}
          </Section>
        </>
      )}
    </div>
  );
}

// ---------- propriedades do elemento ----------
// Prévia das animações prontas: cada botão mostra um bloquinho fazendo a animação, em repetição.
// As animações de entrada repetem com uma pausa, para dar para ver o começo de novo.
const ANIM_CSS = `
@keyframes ccp-slideL { 0% { transform: translateX(-70px) } 35%, 100% { transform: none } }
@keyframes ccp-slideR { 0% { transform: translateX(70px) } 35%, 100% { transform: none } }
@keyframes ccp-slideU { 0% { transform: translateY(32px) } 35%, 100% { transform: none } }
@keyframes ccp-slideD { 0% { transform: translateY(-32px) } 35%, 100% { transform: none } }
@keyframes ccp-fade { 0% { opacity: 0 } 35%, 100% { opacity: 1 } }
@keyframes ccp-zoom { 0% { transform: scale(.3); opacity: 0 } 35%, 100% { transform: none; opacity: 1 } }
@keyframes ccp-pop { 0% { transform: scale(.2); opacity: 0 } 22% { transform: scale(1.3); opacity: 1 } 34%, 100% { transform: none; opacity: 1 } }
@keyframes ccp-hide { 0%, 86% { visibility: visible } 87%, 100% { visibility: hidden } }
@keyframes ccp-pan { from { transform: translateX(-20px) } to { transform: translateX(20px) } }
@keyframes ccp-marquee { from { transform: translateX(60px) } to { transform: translateX(-60px) } }
@keyframes ccp-float { from { transform: translateY(-6px) } to { transform: translateY(6px) } }
@keyframes ccp-pulse { from { transform: scale(1) } to { transform: scale(1.3) } }
@keyframes ccp-spin { to { transform: rotate(360deg) } }
@keyframes ccp-blink { from { opacity: 1 } to { opacity: .15 } }
.ccp-in { animation-duration: 2.4s; animation-iteration-count: infinite; animation-timing-function: cubic-bezier(.2,.8,.3,1) }
@media (prefers-reduced-motion: reduce) { .ccp-box, .ccp-wrap { animation: none !important } }
`;
const ANIM_STYLE: Record<string, React.CSSProperties> = {
  pan: { animation: 'ccp-pan 1.6s ease-in-out infinite alternate' },
  marquee: { animation: 'ccp-marquee 2.4s linear infinite' },
  float: { animation: 'ccp-float 1.2s ease-in-out infinite alternate' },
  pulse: { animation: 'ccp-pulse .8s ease-in-out infinite alternate' },
  spin: { animation: 'ccp-spin 2s linear infinite' },
  blink: { animation: 'ccp-blink .7s ease-in-out infinite alternate' },
};
function AnimTiles({ group, active, onPick }: { group: 'in' | 'loop'; active?: string; onPick: (id: string) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      <style>{ANIM_CSS}</style>
      {PRESETS.filter((p) => p.group === group).map((p) => (
        <button key={p.id} type="button" title={p.label} onClick={() => onPick(p.id)}
          className={cx('flex flex-col items-stretch gap-1 rounded-lg border p-1 text-[10.5px] leading-tight transition', active === p.id ? 'border-accent bg-accent-soft text-fg' : 'border-line text-muted hover:border-accent/50 hover:text-fg')}>
          <span className="flex h-[34px] items-center justify-center overflow-hidden rounded-md bg-black/35">
            <span className="ccp-wrap flex" style={group === 'in' ? { animation: 'ccp-hide 2.4s steps(1) infinite' } : undefined}>
              <span className={cx('ccp-box block h-3.5 w-5 rounded-[3px] bg-accent shadow-[0_0_8px_var(--accent)]', group === 'in' && 'ccp-in')}
                style={group === 'in' ? { animationName: `ccp-${p.id}` } : ANIM_STYLE[p.id]} />
            </span>
          </span>
          <span className="px-0.5 pb-0.5 text-center">{p.label}</span>
        </button>
      ))}
    </div>
  );
}

// Ordem dos painéis do elemento escolhido. O painel do tipo (texto, valor do sensor, medidor e outros) vem primeiro.
// A ordem que a pessoa monta arrastando fica guardada neste computador.
const PANEL_ORDER_KEY = 'cc.lcd.ordemPaineis';
const PANELS = ['main', 'pos', 'anim', 'zones', 'glow'];
function loadPanelOrder(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(PANEL_ORDER_KEY) || '[]') as string[];
    const ok = saved.filter((k) => PANELS.includes(k));
    return [...ok, ...PANELS.filter((k) => !ok.includes(k))];
  } catch { return PANELS; }
}
let draggingPanel = '';
/** Painel que pode trocar de lugar: arraste a alça da esquerda e solte em cima de outro painel. */
function Movable({ id, onMove, children }: { id: string; onMove: (from: string, to: string) => void; children: React.ReactNode }) {
  const [over, setOver] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} className={cx('group/mv relative border-t border-line', over && 'bg-accent-soft/40 shadow-[inset_0_2px_0_var(--accent)]')}
      onDragOver={(ev) => { if (draggingPanel && draggingPanel !== id) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'move'; setOver(true); } }}
      onDragLeave={(ev) => { if (!box.current?.contains(ev.relatedTarget as Node)) setOver(false); }}
      onDrop={(ev) => { ev.preventDefault(); setOver(false); if (draggingPanel && draggingPanel !== id) onMove(draggingPanel, id); draggingPanel = ''; }}>
      <span draggable title={tr("Arraste para mudar a ordem dos painéis")}
        onDragStart={(ev) => { draggingPanel = id; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', id); if (box.current) ev.dataTransfer.setDragImage(box.current, 20, 16); }}
        onDragEnd={() => { draggingPanel = ''; }}
        className="absolute left-0.5 top-[15px] z-10 flex h-5 w-3.5 cursor-grab items-center justify-center rounded text-faint opacity-40 transition hover:bg-hover hover:text-fg group-hover/mv:opacity-100 active:cursor-grabbing">
        <GripVertical size={12} />
      </span>
      {children}
    </div>
  );
}

/** Miniatura de um efeito de texto: parada num quadro; ao passar o mouse, ela mostra o movimento (os números contam). */
function FxTile({ id, label, active, onPick }: { id: string; label: string; active: boolean; onPick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState(false);
  useEffect(() => {
    const c = ref.current!; const dpr = window.devicePixelRatio || 1, W = 84, H = 30;
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const ctx = c.getContext('2d')!;
    let raf = 0; const t0 = performance.now();
    const draw = () => {
      const ms = hover ? performance.now() - t0 + 300 : 1300;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      const n = 40 + (Math.floor(ms / 1100) % 10);
      drawText(ctx, { font: 'Inter Variable', size: 17, weight: 800, color: 'linear-gradient(90deg, #22d3ee 0%, #a855f7 100%)', align: 'center', shadow: false, fx: id || undefined }, `${n}°C`, 0, 0, W, H, 17, { ms, key: 'tile' });
      if (hover) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [id, hover]);
  return (
    <button type="button" title={label} onClick={onPick} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      className={cx('flex flex-col items-stretch gap-0.5 rounded-lg border p-1 text-[10.5px] leading-tight transition', active ? 'border-accent bg-accent-soft text-fg' : 'border-line text-muted hover:border-accent/50 hover:text-fg')}>
      <span className="flex items-center justify-center overflow-hidden rounded-md bg-black/35"><canvas ref={ref} style={{ width: 84, height: 30 }} className="block max-w-full" /></span>
      <span className="px-0.5 pb-0.5 text-center">{label}</span>
    </button>
  );
}
/** Efeito animado do texto (estilo dos textos prontos dos editores de vídeo), com velocidade e cor de apoio. */
function FxField({ e, P }: { e: any; P: (p: any) => void }) {
  const [open, setOpen] = useState(false);
  const cur = TEXT_FX.find((f) => f.id === e.fx);
  const groups = Object.keys(FX_GROUP_LABEL) as FxGroup[];
  return (
    <div className="space-y-2">
      <Field label={tr("Efeito animado")}>
        <button type="button" onClick={() => setOpen((o) => !o)} className={cx(inputCls, 'flex items-center justify-between gap-2 text-left')}>
          <span className="flex min-w-0 items-center gap-1.5"><Sparkles size={13} className={cur ? 'text-accent' : 'text-faint'} />{cur ? cur.name : tr("Nenhum")}</span>
          <ChevronDown size={14} className={cx('shrink-0 text-faint transition-transform', open && 'rotate-180')} />
        </button>
      </Field>
      {open && (
        <div className="space-y-2.5 rounded-xl border border-line bg-surface-2/40 p-2">
          <div className="grid grid-cols-3 gap-1.5"><FxTile id="" label={tr("Nenhum")} active={!cur} onPick={() => P({ fx: '' })} /></div>
          {groups.map((g) => (
            <div key={g}>
              <div className="mb-1 text-[11px] font-medium text-muted">{FX_GROUP_LABEL[g]}</div>
              <div className="grid grid-cols-3 gap-1.5">
                {TEXT_FX.filter((f) => f.group === g).map((f) => <FxTile key={f.id} id={f.id} label={f.name} active={cur?.id === f.id} onPick={() => P({ fx: f.id })} />)}
              </div>
            </div>
          ))}
          <p className="text-[11px] leading-relaxed text-faint">{tr("Passe o mouse num efeito para ver o movimento. Os números rolando e as placas que viram só se mexem quando o valor muda.")}</p>
        </div>
      )}
      {cur && (
        <div className="grid grid-cols-2 gap-2">
          <Field label={tr("Velocidade do efeito")}><Num value={e.fxSpeed ?? 1} min={0.2} max={4} step={0.1} suffix="×" onChange={(v) => P({ fxSpeed: v })} /></Field>
          <Field label={tr("Cor de apoio")} hint={tr("É a cor do cursor, do brilho, da sombra ou das placas, conforme o efeito. Se ficar vazia, o efeito usa as cores do texto.")}><ColorField value={e.fxColor || ''} gradient={false} allowEmpty onChange={(v) => P({ fxColor: v })} /></Field>
        </div>
      )}
    </div>
  );
}

function Inspector({ el, project, time, selKey, onSelKey, onPatch, onPose, onDelete, onDuplicate, onOrder, onPickImage, onPreset, onImportFont }: {
  el: El; project: Project; time: number; selKey: string | null; onSelKey: (id: string | null) => void; onImportFont: () => void;
  onPatch: (p: Partial<El> | ((e: El) => El), commit?: boolean) => void; onPose: (p: Partial<{ x: number; y: number; rot: number; opacity: number; scale: number }>, commit?: boolean) => void;
  onDelete: () => void; onDuplicate: () => void; onOrder: (to: 'up' | 'down' | 'top' | 'bottom') => void; onPickImage: () => void; onPreset: (id: string) => void;
}) {
  const P = onPatch as (p: any, commit?: boolean) => void;
  const e = el as any;
  const [order, setOrder] = useState<string[]>(loadPanelOrder);
  const move = (from: string, to: string) => setOrder((o) => {
    const n = o.filter((k) => k !== from); n.splice(n.indexOf(to), 0, from);
    try { localStorage.setItem(PANEL_ORDER_KEY, JSON.stringify(n)); } catch { /* sem espaço: a ordem vale até fechar */ }
    return n;
  });
  const pose = poseAt(el, time);
  const anim = animated(el);
  const key = el.anim?.keys.find((k) => k.id === selKey) || null;
  const caseNow = e.case || (e.upper ? 'upper' : '');
  const setCase = (c: string) => P({ case: caseNow === c ? '' : c, upper: false });
  const hasOutline = !!e.outline && (e.outlineW || 0) > 0;
  const textBlock = (
    <>
      <Field label={tr("Fonte")}><FontPicker value={e.font} project={project} onChange={(f) => P({ font: f })} onImport={onImportFont} /></Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label={tr("Tamanho")}><Num value={e.size} min={6} max={200} onChange={(v) => P({ size: v })} suffix="px" /></Field>
        <Field label={tr("Peso")}>
          <select className={inputCls} value={e.weight} onChange={(ev) => P({ weight: +ev.target.value })}>
            {[300, 400, 500, 600, 700, 800, 900].map((w) => <option key={w} value={w}>{w}</option>)}
          </select>
        </Field>
        <Field label={tr("Espaçamento")} hint={tr("Espaçamento entre letras")}><Num value={e.spacing || 0} min={-5} max={30} step={0.5} suffix="px" onChange={(v) => P({ spacing: v })} /></Field>
      </div>
      <div className="grid grid-cols-[3fr_4fr] gap-2">
        <Field label={tr("Alinhamento")}>
          <IconGroup items={[
            { icon: <AlignLeft size={15} />, title: tr("Alinhar à esquerda"), active: e.align === 'left', onClick: () => P({ align: 'left' }) },
            { icon: <AlignCenter size={15} />, title: tr("Centralizar"), active: e.align === 'center', onClick: () => P({ align: 'center' }) },
            { icon: <AlignRight size={15} />, title: tr("Alinhar à direita"), active: e.align === 'right', onClick: () => P({ align: 'right' }) },
          ]} />
        </Field>
        <Field label={tr("Letras")}>
          <IconGroup items={[
            { icon: <CaseUpper size={16} />, title: tr("Tudo em maiúsculas"), active: caseNow === 'upper', onClick: () => setCase('upper') },
            { icon: <CaseLower size={16} />, title: tr("Tudo em minúsculas"), active: caseNow === 'lower', onClick: () => setCase('lower') },
            { icon: <CaseSensitive size={16} />, title: tr("Primeira letra de cada palavra em maiúscula"), active: caseNow === 'title', onClick: () => setCase('title') },
            { icon: <span className="text-[12px] font-semibold leading-none">A<span className="text-[9px]">A</span></span>, title: tr("Versalete: as letras minúsculas viram maiúsculas pequenas"), active: caseNow === 'small', onClick: () => setCase('small') },
          ]} />
        </Field>
      </div>
      <Field label={tr("Formatação")}>
        <IconGroup items={[
          { icon: <Bold size={15} />, title: tr("Negrito"), active: e.weight >= 700, onClick: () => P({ weight: e.weight >= 700 ? 400 : 700 }) },
          { icon: <Italic size={15} />, title: tr("Itálico"), active: !!e.italic, onClick: () => P({ italic: !e.italic }) },
          { icon: <Underline size={15} />, title: tr("Sublinhado"), active: !!e.underline, onClick: () => P({ underline: !e.underline }) },
          { icon: <Strikethrough size={15} />, title: tr("Tachado"), active: !!e.strike, onClick: () => P({ strike: !e.strike }) },
          { icon: <TypeOutline size={15} />, title: tr("Contorno nas letras"), active: hasOutline, onClick: () => P(hasOutline ? { outline: '', outlineW: 0 } : { outline: e.outline || '#000000', outlineW: e.outlineW || 2 }) },
          { icon: <span className="text-[14px] font-bold leading-none" style={{ textShadow: '1.5px 1.5px 1px rgba(0,0,0,.9), 2px 2px 3px currentColor' }}>S</span>, title: tr("Sombra no texto"), active: !!e.shadow, onClick: () => P({ shadow: !e.shadow }) },
        ]} />
      </Field>
      {hasOutline ? (
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2"><Field label={tr("Cor do texto")}><ColorField value={e.color} onChange={(v) => P({ color: v })} /></Field></div>
          <Field label={tr("Contorno")}><ColorField value={e.outline} onChange={(v) => P({ outline: v })} /></Field>
          <div className="col-span-3"><Field label={tr("Espessura do contorno")}><Num value={e.outlineW || 0} min={0} max={12} step={0.5} suffix="px" onChange={(v) => P({ outlineW: v })} /></Field></div>
        </div>
      ) : (
        <Field label={tr("Cor do texto")}><ColorField value={e.color} onChange={(v) => P({ color: v })} /></Field>
      )}
      <FxField e={e} P={P} />
    </>
  );
  const range = (
    <div className="grid grid-cols-2 gap-2">
      <Field label={tr("Mínimo")}><Num value={e.min} onChange={(v) => P({ min: v })} /></Field>
      <Field label={tr("Máximo")}><Num value={e.max} onChange={(v) => P({ max: v })} /></Field>
    </div>
  );

  // aparência comum: cores por faixa (medidor, barra e valor) e brilho (todos)
  const zones = (el.type === 'ring' || el.type === 'bar' || el.type === 'sensor') && (
    <Section title={tr("Cores por faixa de valor")}>
      <p className="text-[11.5px] leading-relaxed text-faint">{tr("A cor muda quando o valor passa do limite. Deixe o limite em 0 para não usar a faixa.")}</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label={tr("Alerta a partir de")}><Num value={e.warnAt || 0} onChange={(v) => P({ warnAt: v })} /></Field>
        <Field label={tr("Cor do alerta")}><ColorField value={e.warnColor || '#f59e0b'} onChange={(v) => P({ warnColor: v })} /></Field>
        <Field label={tr("Crítico a partir de")}><Num value={e.critAt || 0} onChange={(v) => P({ critAt: v })} /></Field>
        <Field label={tr("Cor do crítico")}><ColorField value={e.critColor || '#ef4444'} onChange={(v) => P({ critColor: v })} /></Field>
      </div>
    </Section>
  );
  const glow = (
    <Section title={tr("Brilho")}>
      <Toggle checked={!!e.glow} onChange={(v) => P(v ? { glow: e.color || e.fill || '#22d3ee', glowBlur: e.glowBlur ?? 12 } : { glow: '' })} label={tr("Brilho em volta, como neon")} />
      {e.glow && (
        <div className="grid grid-cols-2 gap-2">
          <Field label={tr("Cor do brilho")}><ColorField value={e.glow} gradient={false} onChange={(v) => P({ glow: v })} /></Field>
          <Field label={tr("Intensidade")}><Num value={e.glowBlur ?? 12} min={1} max={60} onChange={(v) => P({ glowBlur: v })} suffix="px" /></Field>
        </div>
      )}
    </Section>
  );
  const TILE = (active: boolean) => cx('rounded-lg border px-2 py-1.5 text-[11.5px] leading-tight transition', active ? 'border-accent bg-accent-soft text-fg' : 'border-line text-muted hover:border-line-strong hover:text-fg');
  const variantPicker = <T extends string>(value: T, opts: { v: T; label: string }[], key: string) => (
    <div className="grid grid-cols-2 gap-1.5">
      {opts.map((o) => <button key={o.v} type="button" className={TILE(value === o.v)} onClick={() => P({ [key]: o.v })}>{o.label}</button>)}
    </div>
  );
  const sensorField = (
    <Field label={tr("Sensor")}>
      <SensorPicker value={e.sensor} onChange={(k) => { const i = sensors.info(k); P(i && 'min' in e ? { sensor: k, min: i.min, max: i.max } : { sensor: k }); }} />
    </Field>
  );
  const posBlock = (
    <>
      <Section title={tr("Posição e tamanho")} actions={anim ? <span className="flex items-center gap-1 rounded-full bg-[#f43f5e]/12 px-1.5 py-0.5 text-[10px] font-medium text-[#f43f5e]"><Diamond size={9} />{tr("no segundo {0}", fmtSec(time))}</span> : null}>
        <div className="grid grid-cols-3 gap-2">
          <Field label="X"><Num value={Math.round(pose.x)} min={-project.width} max={project.width * 2} onChange={(v) => onPose({ x: v })} /></Field>
          <Field label="Y"><Num value={Math.round(pose.y)} min={-project.height} max={project.height * 2} onChange={(v) => onPose({ y: v })} /></Field>
          <Field label={tr("Rotação")}><Num value={Math.round(pose.rot)} min={0} max={360} onChange={(v) => onPose({ rot: v })} suffix="°" /></Field>
          <Field label={tr("Largura")}><Num value={el.w} min={4} max={project.width * 2} onChange={(v) => P({ w: v })} /></Field>
          <Field label={tr("Altura")}><Num value={el.h} min={4} max={project.height * 2} onChange={(v) => P({ h: v })} /></Field>
          <Field label={tr("Opacidade")}><Num value={Math.round(pose.opacity * 100)} min={0} max={100} onChange={(v) => onPose({ opacity: v / 100 })} suffix="%" /></Field>
          {anim && <Field label={tr("Escala")}><Num value={Math.round(pose.scale * 100)} min={1} max={1000} onChange={(v) => onPose({ scale: v / 100 })} suffix="%" /></Field>}
        </div>
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" icon={<AlignHorizontalJustifyCenter size={14} />} title={tr("Centralizar na horizontal")} onClick={() => onPose({ x: Math.round((project.width - el.w) / 2) })} />
          <Button size="sm" variant="ghost" icon={<AlignVerticalJustifyCenter size={14} />} title={tr("Centralizar na vertical")} onClick={() => onPose({ y: Math.round((project.height - el.h) / 2) })} />
          <div className="flex-1" />
          <Button size="sm" variant="ghost" icon={<ArrowUpToLine size={14} />} title={tr("Trazer para a frente")} onClick={() => onOrder('top')} />
          <Button size="sm" variant="ghost" icon={<ArrowDownToLine size={14} />} title={tr("Enviar para trás")} onClick={() => onOrder('bottom')} />
        </div>
      </Section>

    </>
  );
  const animBlock = (
    <>
      {/* animação */}
      <Section title={tr("Animação")} icon={<Sparkles size={12} />}>
        <div>
          <div className="mb-1.5 text-[11px] font-medium text-muted">{tr("Entrada")}</div>
          <AnimTiles group="in" active={el.anim?.preset} onPick={onPreset} />
          <div className="mb-1.5 mt-2.5 text-[11px] font-medium text-muted">{tr("Movimento contínuo")}</div>
          <AnimTiles group="loop" active={el.anim?.preset} onPick={onPreset} />
        </div>
        {anim ? (
          <>
            <Field label={tr("Repetição")}>
              <Seg value={el.anim!.loop} onChange={(v: LoopMode) => P((x: El) => ({ ...x, anim: { ...x.anim!, loop: v } }))}
                options={[{ value: 'none', label: tr("Uma vez") }, { value: 'loop', label: tr("Repetir") }, { value: 'pingpong', label: tr("Ir e voltar") }]} />
            </Field>
            <div className="space-y-1">
              {el.anim!.keys.map((k, i) => (
                <div key={k.id} onClick={() => onSelKey(k.id)}
                  className={cx('flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-[12px] transition', selKey === k.id ? 'border-[#f43f5e]/60 bg-[#f43f5e]/8' : 'border-line hover:bg-hover')}>
                  <Diamond size={11} className={selKey === k.id ? 'text-[#f43f5e]' : 'text-accent'} />
                  <span className="tabular-nums">{fmtSec(k.t, 2)} s</span>
                  <span className="min-w-0 flex-1 text-faint">{i === 0 ? tr("Início") : EASE_LABEL[k.ease]}</span>
                  <button type="button" title={tr("Apagar o quadro-chave")} onClick={(ev) => { ev.stopPropagation(); P((x: El) => { const keys = x.anim!.keys.filter((y) => y.id !== k.id); return { ...x, anim: keys.length ? { ...x.anim!, keys } : undefined }; }); onSelKey(null); }}
                    className="rounded p-0.5 text-faint hover:text-danger"><X size={12} /></button>
                </div>
              ))}
            </div>
            {key && (
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-surface-2/50 p-2.5">
                <Field label={tr("Segundo")}><Num value={key.t} step={0.05} min={0} max={3600} suffix="s" onChange={(v) => P((x: El) => ({ ...x, anim: { ...x.anim!, preset: undefined, keys: sortKeys(x.anim!.keys.map((y) => (y.id === key.id ? { ...y, t: v } : y))) } }))} /></Field>
                <Field label={tr("Suavização até aqui")}>
                  <select className={inputCls} value={key.ease} onChange={(ev) => P((x: El) => ({ ...x, anim: { ...x.anim!, keys: x.anim!.keys.map((y) => (y.id === key.id ? { ...y, ease: ev.target.value as Ease } : y)) } }))}>
                    {(Object.keys(EASE_LABEL) as Ease[]).map((k2) => <option key={k2} value={k2}>{EASE_LABEL[k2]}</option>)}
                  </select>
                </Field>
              </div>
            )}
            <div className="flex gap-1.5">
              <Button size="sm" className="flex-1" icon={<Diamond size={13} />} onClick={() => P((x: El) => setKey(x, time, {}))}>{tr("Quadro-chave aqui")}</Button>
              <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} title={tr("Tirar a animação")} onClick={() => { P((x: El) => { const n = { ...x }; delete (n as any).anim; return n; }); onSelKey(null); }} />
            </div>
          </>
        ) : (
          <Button size="sm" className="w-full" icon={<Diamond size={13} />} onClick={() => P((x: El) => setKey(x, time, {}))}>{tr("Animar com quadros-chave")}</Button>
        )}
        <p className="text-[11px] leading-relaxed text-faint">{tr("Para mudar um quadro-chave, clique nele na linha do tempo e mexa o elemento. Sem quadro-chave escolhido, mover o elemento leva a animação inteira junto. Para criar um quadro-chave novo, aperte K.")}</p>
      </Section>

    </>
  );
  const mainBlock = (
    <>
      {el.type === 'text' && (
        <Section title={tr("Texto")}>
          <Field label={tr("Conteúdo")}><textarea className={cx(inputCls, 'h-16 resize-none py-1.5')} value={e.text} onChange={(ev) => P({ text: ev.target.value })} /></Field>
          {textBlock}
        </Section>
      )}
      {el.type === 'sensor' && (
        <Section title={tr("Valor do sensor")}>
          {sensorField}
          <div className="grid grid-cols-2 gap-2">
            <Field label={tr("Casas decimais")}><Num value={e.decimals} min={0} max={3} onChange={(v) => P({ decimals: v })} /></Field>
            <Field label={tr("Unidade")}><IconGroup items={[{ icon: <Eye size={15} />, title: tr("Mostrar a unidade"), active: !!e.unit, onClick: () => P({ unit: true }) }, { icon: <EyeOff size={15} />, title: tr("Esconder a unidade"), active: !e.unit, onClick: () => P({ unit: false }) }]} /></Field>
          </div>
          {textBlock}
          <Field label={tr("Legenda")}><input className={inputCls} value={e.label} placeholder={tr("Sem legenda")} onChange={(ev) => P({ label: ev.target.value })} /></Field>
          {e.label && (
            <div className="space-y-3 rounded-xl border border-line bg-surface-2/40 p-2.5">
              <div className="grid grid-cols-[4fr_3fr] gap-2">
                <Field label={tr("Lugar da legenda")}>
                  <IconGroup items={[
                    { icon: <PanelTop size={15} />, title: tr("Legenda em cima do valor"), active: (e.labelPos || 'top') === 'top', onClick: () => P({ labelPos: 'top' }) },
                    { icon: <PanelBottom size={15} />, title: tr("Legenda embaixo do valor"), active: e.labelPos === 'bottom', onClick: () => P({ labelPos: 'bottom' }) },
                    { icon: <PanelLeft size={15} />, title: tr("Legenda antes do valor"), active: e.labelPos === 'left', onClick: () => P({ labelPos: 'left' }) },
                    { icon: <PanelRight size={15} />, title: tr("Legenda depois do valor"), active: e.labelPos === 'right', onClick: () => P({ labelPos: 'right' }) },
                  ]} />
                </Field>
                {(e.labelPos || 'top') === 'top' || e.labelPos === 'bottom' ? (
                  <Field label={tr("Alinhamento")}>
                    <IconGroup items={[
                      { icon: <AlignLeft size={15} />, title: tr("Alinhar à esquerda"), active: (e.labelAlign || e.align) === 'left', onClick: () => P({ labelAlign: 'left' }) },
                      { icon: <AlignCenter size={15} />, title: tr("Centralizar"), active: (e.labelAlign || e.align) === 'center', onClick: () => P({ labelAlign: 'center' }) },
                      { icon: <AlignRight size={15} />, title: tr("Alinhar à direita"), active: (e.labelAlign || e.align) === 'right', onClick: () => P({ labelAlign: 'right' }) },
                    ]} />
                  </Field>
                ) : (
                  <p className="self-end pb-1 text-[11px] leading-snug text-faint">{tr("Na mesma linha, a legenda segue o alinhamento do valor.")}</p>
                )}
              </div>
              <Field label={tr("Fonte da legenda")}><FontPicker value={e.labelFont || e.font} project={project} onChange={(f) => P({ labelFont: f })} onImport={onImportFont} /></Field>
              <div className="grid grid-cols-3 gap-2">
                <Field label={tr("Tamanho")}><Num value={e.labelSize} min={6} max={80} onChange={(v) => P({ labelSize: v })} suffix="px" /></Field>
                <Field label={tr("Peso")}>
                  <select className={inputCls} value={e.labelWeight ?? 500} onChange={(ev) => P({ labelWeight: +ev.target.value })}>
                    {[300, 400, 500, 600, 700, 800, 900].map((w) => <option key={w} value={w}>{w}</option>)}
                  </select>
                </Field>
                <Field label={tr("Distância")} hint={tr("Distância entre a legenda e o valor")}><Num value={e.labelGap ?? ((e.labelPos === 'left' || e.labelPos === 'right') ? 6 : 0)} min={0} max={40} onChange={(v) => P({ labelGap: v })} suffix="px" /></Field>
              </div>
              <Field label={tr("Cor da legenda")}><ColorField value={e.labelColor} onChange={(v) => P({ labelColor: v })} /></Field>
            </div>
          )}
        </Section>
      )}
      {el.type === 'clock' && (
        <Section title={tr("Relógio")}>
          <Field label={tr("Formato")}>
            <select className={inputCls} value={e.format} onChange={(ev) => P({ format: ev.target.value })}>
              <option value="HH:mm">{tr("Horas e minutos")}</option>
              <option value="HH:mm:ss">{tr("Horas, minutos e segundos")}</option>
              <option value="date">{tr("Data")}</option>
              <option value="weekday">{tr("Dia da semana")}</option>
              <option value="full">{tr("Dia da semana e data")}</option>
            </select>
          </Field>
          {textBlock}
        </Section>
      )}
      {el.type === 'ring' && (
        <Section title={tr("Medidor circular")}>
          <Field label={tr("Estilo")}>{variantPicker(e.variant || 'arc', [{ v: 'arc', label: tr("Arco") }, { v: 'dot', label: tr("Arco fino com ponto") }, { v: 'segments', label: tr("Anel de blocos") }, { v: 'needle', label: tr("Velocímetro") }, ...RING_MORE.map((v) => ({ v, label: RING_MORE_LABEL[v] }))], 'variant')}</Field>
          {(e.variant === 'segments' || e.variant === 'needle' || e.variant === 'radial' || e.variant === 'steps' || e.variant === 'marker') && <Field label={e.variant === 'segments' || e.variant === 'steps' ? tr("Quantidade de blocos") : e.variant === 'radial' ? tr("Quantidade de raios") : tr("Quantidade de marcas")}><Num value={e.ticks || (e.variant === 'segments' ? 24 : e.variant === 'radial' ? 40 : e.variant === 'steps' ? 16 : 10)} min={2} max={90} onChange={(v) => P({ ticks: v })} /></Field>}
          {e.variant === 'poly' && <Field label={tr("Quantidade de lados")}><Num value={e.sides || 6} min={3} max={12} onChange={(v) => P({ sides: v })} /></Field>}
          {sensorField}{range}
          <Field label={tr("Cor ou degradê")}><ColorField value={merged(e.color, e.color2, 90)} onChange={(v) => P({ color: v, color2: '' })} /></Field>
          <Field label={tr("Cor do trilho")}><ColorField value={e.track} onChange={(v) => P({ track: v })} /></Field>
          <Field label={tr("Espessura")}><Slider value={e.thickness} min={2} max={40} onChange={(v) => P({ thickness: v })} /></Field>
          <Field label={tr("Abertura do arco")}><Slider value={e.sweep} min={90} max={360} step={5} onChange={(v) => P({ sweep: v })} /></Field>
          <Toggle checked={e.value} onChange={(v) => P({ value: v })} label={tr("Mostrar o valor no centro")} />
          {e.value && (
            <>
              <Field label={tr("Fonte do valor")}><FontPicker value={e.font} project={project} onChange={(f) => P({ font: f })} onImport={onImportFont} /></Field>
              <Field label={tr("Legenda")}><input className={inputCls} value={e.label} placeholder={tr("Sem legenda")} onChange={(ev) => P({ label: ev.target.value })} /></Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label={tr("Cor do valor")}><ColorField value={e.valueColor} onChange={(v) => P({ valueColor: v })} /></Field>
                <Field label={tr("Casas decimais")}><Num value={e.decimals} min={0} max={3} onChange={(v) => P({ decimals: v })} /></Field>
              </div>
            </>
          )}
        </Section>
      )}
      {el.type === 'bar' && (
        <Section title={tr("Barra")}>
          <Field label={tr("Estilo")}>{variantPicker(e.variant || 'solid', [{ v: 'solid', label: tr("Barra") }, { v: 'thermo', label: tr("Termômetro") }, { v: 'battery', label: tr("Bateria") }, ...BAR_MORE.map((v) => ({ v, label: BAR_MORE_LABEL[v] }))], 'variant')}</Field>
          {sensorField}{range}
          <Field label={tr("Cor ou degradê")}><ColorField value={merged(e.color, e.color2, 90)} onChange={(v) => P({ color: v, color2: '' })} /></Field>
          <Field label={tr("Cor do trilho")}><ColorField value={e.track} onChange={(v) => P({ track: v })} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={tr("Arredondamento")}><Num value={e.radius} min={0} max={100} onChange={(v) => P({ radius: v })} /></Field>
            <Field label={tr("Segmentos")} hint={tr("Com 0, a barra é contínua. Com um número maior, ela vira uma fileira de blocos.")}><Num value={e.segments} min={0} max={40} onChange={(v) => P({ segments: v })} /></Field>
          </div>
          <Field label={tr("Direção")}><Seg value={e.vertical ? 1 : 0} onChange={(v) => P({ vertical: !!v })} options={[{ value: 0, label: tr("Horizontal") }, { value: 1, label: tr("Vertical") }]} /></Field>
        </Section>
      )}
      {el.type === 'graph' && (
        <Section title={tr("Gráfico")}>
          <Field label={tr("Estilo")}>{variantPicker(e.variant || (e.fill ? 'area' : 'line'), [{ v: 'area', label: tr("Área") }, { v: 'line', label: tr("Linha") }, { v: 'bars', label: tr("Colunas") }, { v: 'step', label: tr("Degraus") }, { v: 'dots', label: tr("Pontos") }, ...GRAPH_MORE.map((v) => ({ v, label: GRAPH_MORE_LABEL[v] }))], 'variant')}</Field>
          {e.variant === 'cores' && <p className="text-[11px] leading-relaxed text-faint">{tr("Este estilo mostra uma coluna para cada núcleo do processador, com a carga lida na hora. Ele não usa o sensor escolhido abaixo.")}</p>}
          {sensorField}
          <Toggle checked={e.auto} onChange={(v) => P({ auto: v })} label={tr("Ajustar a escala sozinho")} />
          {!e.auto && range}
          <Field label={tr("Período mostrado")}>
            <Seg value={e.seconds} onChange={(v) => P({ seconds: v })} options={[5, 15, 30, 60, 120, 300].map((s) => ({ value: s, label: s < 60 ? `${s} s` : `${s / 60} min` }))} />
          </Field>
          <Field label={tr("Cor da linha")}><ColorField value={e.color} onChange={(v) => P({ color: v })} /></Field>
          <Field label={tr("Espessura da linha")}><Slider value={e.line} min={1} max={6} step={0.5} onChange={(v) => P({ line: v })} /></Field>
          <Toggle checked={e.fill} onChange={(v) => P({ fill: v })} label={tr("Preencher embaixo da linha")} />
          <Toggle checked={e.grid} onChange={(v) => P({ grid: v })} label={tr("Mostrar as linhas de fundo")} />
        </Section>
      )}
      {el.type === 'image' && (
        <Section title={tr("Imagem ou GIF")}>
          <Button size="sm" className="w-full" icon={<ImageIcon size={14} />} onClick={onPickImage}>{e.media ? tr("Trocar a imagem") : tr("Escolher uma imagem")}</Button>
          <Field label={tr("Encaixe")}><Seg value={e.fit} onChange={(v) => P({ fit: v })} options={[{ value: 'cover', label: tr("Preencher") }, { value: 'contain', label: tr("Caber") }, { value: 'fill', label: tr("Esticar") }]} /></Field>
          <Field label={tr("Arredondamento")}><Num value={e.radius} min={0} max={200} onChange={(v) => P({ radius: v })} /></Field>
          <Field label={tr("Velocidade do GIF")}><Seg value={e.speed} onChange={(v) => P({ speed: v })} options={[0.5, 1, 1.5, 2].map((s) => ({ value: s, label: `${s.toLocaleString(LOCALE)}×` }))} /></Field>
        </Section>
      )}
      {el.type === 'rect' && (
        <Section title={tr("Forma")}>
          <Field label={tr("Tipo")}>{variantPicker(e.shape || 'rect', [{ v: 'rect', label: tr("Retângulo") }, { v: 'ellipse', label: tr("Círculo") }, { v: 'ring', label: tr("Anel") }, { v: 'line', label: tr("Linha") }, ...SHAPE_MORE.map((v) => ({ v, label: SHAPE_MORE_LABEL[v] }))], 'shape')}</Field>
          {(e.shape === 'poly' || e.shape === 'star') && <Field label={e.shape === 'star' ? tr("Quantidade de pontas") : tr("Quantidade de lados")}><Num value={e.sides || (e.shape === 'star' ? 5 : 6)} min={3} max={12} onChange={(v) => P({ sides: v })} /></Field>}
          <Field label={tr("Cor ou degradê")}><ColorField value={merged(e.fill, e.fill2, e.angle ?? 90)} onChange={(v) => P({ fill: v, fill2: '' })} /></Field>
          <Field label={tr("Arredondamento")}><Num value={e.radius} min={0} max={200} onChange={(v) => P({ radius: v })} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={tr("Cor da borda")}><ColorField value={e.stroke} allowEmpty onChange={(v) => P({ stroke: v })} /></Field>
            <Field label={tr("Espessura da borda")}><Num value={e.strokeW} min={0} max={40} onChange={(v) => P({ strokeW: v })} /></Field>
          </div>
          <Toggle checked={!!e.dashed} onChange={(v) => P({ dashed: v })} label={tr("Borda tracejada")} />
        </Section>
      )}
      {el.type === 'icon' && (
        <Section title={tr("Ícone animado")}>
          <Field label={tr("Ícone")}><IconPicker value={e.icon} c1={e.color} c2={e.color2} onChange={(id) => P({ icon: id, name: ICONS.find((i) => i.id === id)?.name || e.name })} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={tr("Cor principal")}><ColorField value={e.color} gradient={false} onChange={(v) => P({ color: v })} /></Field>
            <Field label={tr("Cor de destaque")}><ColorField value={e.color2} gradient={false} onChange={(v) => P({ color2: v })} /></Field>
          </div>
          <Field label={tr("Velocidade")}><Num value={e.speed ?? 1} min={0.1} max={5} step={0.1} suffix="×" onChange={(v) => P({ speed: v })} /></Field>
          <Toggle checked={!!e.sensor} onChange={(v) => P({ sensor: v ? (ICONS.find((i) => i.id === e.icon)?.kind === 'level' ? 'sys:cpuTemp' : 'sys:fanRpm') : '', min: 0, max: v ? (ICONS.find((i) => i.id === e.icon)?.kind === 'level' ? 100 : 3000) : 100 })} label={tr("Seguir um sensor")} />
          {e.sensor && (
            <>
              {sensorField}
              <p className="text-[11px] leading-relaxed text-faint">{ICONS.find((i) => i.id === e.icon)?.kind === 'level' ? tr("O nível do ícone acompanha o valor do sensor, entre o mínimo e o máximo.") : tr("O ícone gira mais rápido quanto maior o valor do sensor, entre o mínimo e o máximo.")}</p>
              {range}
            </>
          )}
        </Section>
      )}
      {el.type === 'model3d' && (
        <Section title={tr("Peça em 3D")}>
          <Field label={tr("Peça")}>
            <select className={inputCls} value={e.model} onChange={(ev) => { const m = MODELS_3D.find((x) => x.id === ev.target.value); P({ model: ev.target.value, name: m?.name || e.name, sensor: m?.rpmSensor ?? '' }); }}>
              {MODELS_3D.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={tr("Cor do corpo")}><ColorField value={e.color} gradient={false} allowEmpty onChange={(v) => P({ color: v })} /></Field>
            <Field label={tr("Cor do LED")}><ColorField value={e.color2} gradient={false} onChange={(v) => P({ color2: v })} /></Field>
          </div>
          <Field label={tr("Câmera")}>
            <Seg value={e.view || 'angle'} onChange={(v) => P({ view: v })} options={[{ value: 'front', label: tr("De frente") }, { value: 'angle', label: tr("Diagonal") }, { value: 'turn', label: tr("Girando") }]} />
          </Field>
          <Field label={tr("Velocidade")}><Num value={e.speed ?? 1} min={0.1} max={5} step={0.1} suffix="×" onChange={(v) => P({ speed: v })} /></Field>
          <Toggle checked={!!e.sensor} onChange={(v) => P({ sensor: v ? (MODELS_3D.find((m) => m.id === e.model)?.rpmSensor || 'sys:fanRpm') : '' })} label={tr("Ventoinhas na rotação de um sensor")} />
          {e.sensor ? sensorField : <p className="text-[11px] leading-relaxed text-faint">{tr("Sem sensor, as ventoinhas giram numa velocidade fixa, ajustada pela velocidade acima.")}</p>}
          <p className="text-[11px] leading-relaxed text-faint">{tr("Deixe a cor do corpo vazia para usar a cor original da peça.")}</p>
        </Section>
      )}
    </>
  );
  const blocks: Record<string, React.ReactNode> = { main: mainBlock, pos: posBlock, anim: animBlock, zones, glow };
  return (
    <div>
      <div className="flex items-center gap-2 px-4 pb-1 pt-4">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent">{ICON[el.type]}</span>
        <input className="min-w-0 flex-1 rounded-md bg-transparent px-1 text-[13.5px] font-semibold outline-none focus:bg-surface-2" value={el.name}
          onChange={(ev) => P({ name: ev.target.value })} />
        <Button size="sm" variant="ghost" icon={<Copy size={14} />} onClick={onDuplicate} title={tr("Duplicar (Ctrl+D)")} />
        <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={onDelete} title={tr("Apagar (Delete)")} />
      </div>

      {order.map((k) => blocks[k] ? (
        <Movable key={k} id={k} onMove={move}>{blocks[k]}</Movable>
      ) : null)}
    </div>
  );
}

export { defaultBg };
