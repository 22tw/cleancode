// Seletor de cor e editor de degradê da tela da bomba.
// - Aba Cor: o mesmo seletor do modelador da placa de vídeo (quadrado de saturação e brilho, barra de matiz, prévia,
//   código, conta-gotas, cores prontas e cores usadas por último), com uma barra de opacidade.
// - Aba Degradê: no estilo do editor de degradê do Photoshop. A barra mostra o degradê; os marcadores embaixo são as
//   cores (de 2 a 6), que você arrasta para mudar o local. Clique na barra para pôr uma cor nova. O tipo pode ser
//   linear ou radial, e o linear tem ângulo.
// O valor é sempre um texto (ver paint.ts): uma cor ("#rrggbb" ou "rgba(...)") ou um degradê no formato do CSS.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Trash2 } from 'lucide-react';
import { cx } from '../components/ui';
import { t as tr } from '../lib/i18n';
import { parseGrad, gradToString, Grad, GRADIENT_PRESETS, firstColor } from './paint';

// ---------- conversões ----------
type RGBA = { r: number; g: number; b: number; a: number };
function parseColor(c: string): RGBA {
  const s = (c || '').trim();
  let m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s);
  if (m) { const n = parseInt(m[1], 16); return { r: n >> 16, g: (n >> 8) & 255, b: n & 255, a: m[2] ? parseInt(m[2], 16) / 255 : 1 }; }
  m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) { const [r, g, b] = m[1].split('').map((x) => parseInt(x + x, 16)); return { r, g, b, a: 1 }; }
  m = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (m) { const p = m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat); return { r: p[0] || 0, g: p[1] || 0, b: p[2] || 0, a: p[3] === undefined ? 1 : p[3] }; }
  return { r: 0, g: 0, b: 0, a: s ? 1 : 0 };
}
const hex2 = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
const toHexStr = (c: RGBA) => '#' + hex2(c.r) + hex2(c.g) + hex2(c.b);
function colorString(c: RGBA) { return c.a >= 0.999 ? toHexStr(c) : `rgba(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)},${Math.round(c.a * 100) / 100})`; }
function toHsv(c: RGBA): [number, number, number] {
  const r = c.r / 255, g = c.g / 255, b = c.b / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), dd = mx - mn;
  let h = 0; if (dd) h = mx === r ? ((g - b) / dd) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4;
  return [(h * 60 + 360) % 360, mx ? dd / mx : 0, mx];
}
function fromHsv(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const rgb = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return { r: (rgb[0] + m) * 255, g: (rgb[1] + m) * 255, b: (rgb[2] + m) * 255 };
}

const BASE = ['#000000', '#111214', '#1d1e21', '#2b2c2e', '#3a3c40', '#55585d', '#7d8085', '#a9adb2', '#d7d9dc', '#ffffff', '#c97a3f', '#b87333', '#d4a017', '#e03a3a', '#2fd6a0', '#2f7fd6', '#7a3fd6', '#9aa1a8'];
const RECENT_KEY = 'cc.lcd.cores';
const recent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; } };
const remember = (c: string) => { if (!c) return; localStorage.setItem(RECENT_KEY, JSON.stringify([c, ...recent().filter((x) => x !== c)].slice(0, 9))); };

// ---------- conta-gotas (o mesmo do modelador) ----------
const eyeSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#000" stroke-width="4"><path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/></g><g stroke="#fff" stroke-width="2"><path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/></g></svg>';
const eyeCursor = `url("data:image/svg+xml;utf8,${encodeURIComponent(eyeSvg)}") 3 29, crosshair`;
let eyedropping = false;
function pickFromScreen(onPick: (hex: string) => void) {
  const sample = document.createElement('canvas'); sample.width = sample.height = 1; const sg = sample.getContext('2d', { willReadFrequently: true })!;
  const ov = document.createElement('div'); Object.assign(ov.style, { position: 'fixed', inset: '0', zIndex: '9998', cursor: eyeCursor });
  const dot = document.createElement('div'); Object.assign(dot.style, { position: 'fixed', zIndex: '9999', width: '60px', height: '60px', borderRadius: '50%', border: '4px solid #fff', boxShadow: '0 0 0 1px #000, 0 4px 14px rgba(0,0,0,.6)', pointerEvents: 'none', display: 'none' });
  document.body.append(ov, dot); eyedropping = true;
  let last: string | null = null;
  const colorAt = (x: number, y: number) => {
    const el = document.elementsFromPoint(x, y).find((e) => e !== ov && e !== dot) as HTMLElement | undefined;
    if (!el) return null;
    if (el.tagName === 'CANVAS') {
      const c = el as HTMLCanvasElement, b = c.getBoundingClientRect();
      try { sg.clearRect(0, 0, 1, 1); sg.drawImage(c, ((x - b.left) * c.width) / b.width, ((y - b.top) * c.height) / b.height, 1, 1, 0, 0, 1, 1); const d = sg.getImageData(0, 0, 1, 1).data; return '#' + hex2(d[0]) + hex2(d[1]) + hex2(d[2]); } catch { return null; }
    }
    let e: HTMLElement | null = el;
    while (e) { const m = getComputedStyle(e).backgroundColor.match(/\d+(\.\d+)?/g); if (m && (m.length < 4 || +m[3] > 0.5)) return '#' + m.slice(0, 3).map((q) => hex2(+q)).join(''); e = e.parentElement; }
    return null;
  };
  const move = (e: PointerEvent) => { last = colorAt(e.clientX, e.clientY); dot.style.display = last ? 'block' : 'none'; if (last) { dot.style.background = last; dot.style.left = e.clientX + 2 + 'px'; dot.style.top = e.clientY - 94 + 'px'; } };
  const end = () => { ov.remove(); dot.remove(); removeEventListener('keydown', esc, true); setTimeout(() => { eyedropping = false; }, 300); };
  const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); end(); } };
  ov.addEventListener('pointermove', move);
  ov.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); move(e); if (last) onPick(last); end(); });
  addEventListener('keydown', esc, true);
}

// ---------- seletor de cor sólida ----------
const SV_W = 150, SV_H = 104;
const CHECKER = 'repeating-conic-gradient(#8885 0 25%, transparent 0 50%) 0 0/10px 10px';
export function SolidPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const sv = useRef<HTMLCanvasElement>(null), hue = useRef<HTMLCanvasElement>(null);
  const start = parseColor(firstColor(value));
  const [hsv, setHsv] = useState<[number, number, number]>(() => toHsv(start));
  const [alpha, setAlpha] = useState(start.a);
  const [hexTxt, setHexTxt] = useState(toHexStr(start));
  const [, force] = useState(0);
  const lastOut = useRef(value);
  // valor mudou de fora (outro marcador do degradê, outro campo): acompanha
  useEffect(() => {
    if (value === lastOut.current) return;
    const c = parseColor(firstColor(value)); setHsv(toHsv(c)); setAlpha(c.a); setHexTxt(toHexStr(c)); lastOut.current = value;
  }, [value]);
  const emit = (h: [number, number, number], a: number) => {
    const out = colorString({ ...fromHsv(...h), a }); lastOut.current = out; setHexTxt(toHexStr({ ...fromHsv(...h), a: 1 })); onChange(out);
  };
  useLayoutEffect(() => {
    const g = sv.current!.getContext('2d')!;
    g.fillStyle = toHexStr({ ...fromHsv(hsv[0], 1, 1), a: 1 }); g.fillRect(0, 0, SV_W, SV_H);
    let gr = g.createLinearGradient(0, 0, SV_W, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, SV_W, SV_H);
    gr = g.createLinearGradient(0, 0, 0, SV_H); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, SV_W, SV_H);
    g.strokeStyle = hsv[2] > 0.5 ? '#000' : '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(hsv[1] * SV_W, (1 - hsv[2]) * SV_H, 5, 0, 7); g.stroke();
    const h = hue.current!.getContext('2d')!; gr = h.createLinearGradient(0, 0, 216, 0);
    for (let i = 0; i <= 6; i++) gr.addColorStop(i / 6, toHexStr({ ...fromHsv((i * 60) % 360, 1, 1), a: 1 }));
    h.fillStyle = gr; h.fillRect(0, 0, 216, 14); h.fillStyle = '#fff'; h.fillRect((hsv[0] / 360) * 216 - 2, 0, 4, 14);
  }, [hsv]);
  const drag = (el: HTMLCanvasElement | null, fn: (e: React.PointerEvent | PointerEvent) => void) => ({
    onPointerDown: (e: React.PointerEvent) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); fn(e); },
    onPointerMove: (e: React.PointerEvent) => { if (e.buttons & 1) fn(e); },
    onPointerUp: () => { remember(colorString({ ...fromHsv(...hsv), a: alpha })); force((n) => n + 1); },
    ref: undefined as unknown as React.Ref<HTMLCanvasElement>, el,
  });
  const onSV = (e: React.PointerEvent | PointerEvent) => {
    const b = sv.current!.getBoundingClientRect();
    const n: [number, number, number] = [hsv[0], Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), 1 - Math.min(1, Math.max(0, (e.clientY - b.top) / b.height))];
    setHsv(n); emit(n, alpha);
  };
  const onHue = (e: React.PointerEvent | PointerEvent) => {
    const b = hue.current!.getBoundingClientRect();
    const n: [number, number, number] = [Math.min(359.9, Math.max(0, ((e.clientX - b.left) / b.width) * 360)), hsv[1], hsv[2]];
    setHsv(n); emit(n, alpha);
  };
  const setFrom = (c: string) => { const p = parseColor(c); const h = toHsv(p); setHsv(h); setAlpha(p.a); emit(h, p.a); remember(colorString(p)); force((n) => n + 1); };
  const sw = (list: string[]) => (
    <div className="mt-1 grid grid-cols-9 gap-1">
      {list.map((c) => <b key={c} title={c} onClick={() => setFrom(c)} className="h-[18px] cursor-pointer rounded-[3px] border border-white/15" style={{ background: c }} />)}
    </div>
  );
  const { onPointerDown: d1, onPointerMove: m1, onPointerUp: u1 } = drag(sv.current, onSV);
  const { onPointerDown: d2, onPointerMove: m2, onPointerUp: u2 } = drag(hue.current, onHue);
  const cur = { ...fromHsv(...hsv), a: alpha };
  return (
    <div className="w-[280px]">
      <div className="flex gap-2.5">
        <canvas ref={sv} width={SV_W} height={SV_H} onPointerDown={d1} onPointerMove={m1} onPointerUp={u1} className="block h-[104px] w-[150px] shrink-0 cursor-crosshair rounded-md" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex gap-1.5">
            <b className="h-7 flex-1 rounded-[5px] border border-line" style={{ background: `linear-gradient(${colorString(cur)}, ${colorString(cur)}), ${CHECKER}` }} />
            <button type="button" title={tr("Conta-gotas: clique e escolha qualquer cor da tela")} onClick={() => pickFromScreen(setFrom)}
              className="flex h-7 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface-2 text-fg hover:bg-hover">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m2 22 1-1h3l9-9" /><path d="M3 21v-3l9-9" /><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" /></svg>
            </button>
          </div>
          <input value={hexTxt} maxLength={7} autoFocus onFocus={(e) => e.target.select()}
            onChange={(e) => { setHexTxt(e.target.value); const v = e.target.value.trim(); if (/^#?[0-9a-f]{6}$/i.test(v)) { const c = parseColor(v[0] === '#' ? v : '#' + v); const h = toHsv(c); setHsv(h); emit(h, alpha); } }}
            className="h-7 w-full min-w-0 rounded-md border border-line bg-[#111315] px-1.5 font-mono text-[12px] text-fg outline-none focus:border-accent" />
          <div className="mt-auto">
            <div className="flex justify-between text-[10.5px] text-muted"><span>{tr("Opacidade")}</span><span className="tabular-nums">{Math.round(alpha * 100)}%</span></div>
            <input type="range" min={0} max={100} value={Math.round(alpha * 100)} className="w-full accent-[var(--accent)]"
              style={{ background: `linear-gradient(90deg, transparent, ${toHexStr({ ...cur, a: 1 })})` }}
              onChange={(e) => { const a = +e.target.value / 100; setAlpha(a); emit(hsv, a); }} onPointerUp={() => remember(colorString(cur))} />
          </div>
        </div>
      </div>
      <canvas ref={hue} width={216} height={14} onPointerDown={d2} onPointerMove={m2} onPointerUp={u2} className="mt-2 block h-3 w-full cursor-crosshair rounded-md" />
      <small className="mt-1.5 block text-[10.5px] text-muted">{tr("Cores prontas")}</small>{sw(BASE)}
      {recent().length > 0 && <><small className="mt-1.5 block text-[10.5px] text-muted">{tr("Usadas por último")}</small>{sw(recent())}</>}
    </div>
  );
}

// ---------- editor de degradê ----------
function GradientEditor({ value, onChange }: { value: Grad; onChange: (g: Grad) => void }) {
  const bar = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState(0);
  const g = value;
  const stops = g.stops;
  const css = gradToString({ ...g, type: 'linear', angle: 90 });
  const setStop = (i: number, p: Partial<{ pos: number; color: string }>) => onChange({ ...g, stops: stops.map((s, k) => (k === i ? { ...s, ...p } : s)) });
  const posAt = (clientX: number) => { const b = bar.current!.getBoundingClientRect(); return Math.max(0, Math.min(100, ((clientX - b.left) / b.width) * 100)); };
  // clique na barra: cor nova naquele ponto (no máximo 6)
  const addAt = (e: React.MouseEvent) => {
    if (stops.length >= 6) return;
    const pos = posAt(e.clientX);
    const near = [...stops].sort((a, b) => Math.abs(a.pos - pos) - Math.abs(b.pos - pos))[0];
    const next = [...stops, { pos, color: near.color }];
    onChange({ ...g, stops: next }); setSel(next.length - 1);
  };
  const startDrag = (i: number) => (e: React.PointerEvent) => {
    e.stopPropagation(); setSel(i);
    const move = (ev: PointerEvent) => setStop(i, { pos: Math.round(posAt(ev.clientX)) });
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  const remove = () => { if (stops.length <= 2) return; onChange({ ...g, stops: stops.filter((_, k) => k !== sel) }); setSel(0); };
  const s = stops[Math.min(sel, stops.length - 1)];
  // mostrador do ângulo: arraste em volta do círculo
  const dial = (e: React.PointerEvent) => {
    const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId);
    const set = (ev: { clientX: number; clientY: number }) => {
      const b = el.getBoundingClientRect(); const a = (Math.atan2(ev.clientY - (b.top + b.height / 2), ev.clientX - (b.left + b.width / 2)) * 180) / Math.PI + 90;
      onChange({ ...g, angle: Math.round(((a % 360) + 360) % 360) });
    };
    set(e);
    const move = (ev: PointerEvent) => set(ev);
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
  };
  return (
    <div className="flex gap-3">
    <div className="w-[236px] shrink-0">
      <small className="block text-[10.5px] text-muted">{tr("Degradês prontos")}</small>
      <div className="mt-1 grid grid-cols-8 gap-1">
        {GRADIENT_PRESETS.map((p) => (
          <button key={p} type="button" title={tr("Usar este degradê")} onClick={() => { const pg = parseGrad(p)!; onChange({ ...pg, type: g.type, angle: pg.type === 'radial' ? g.angle : pg.angle }); setSel(0); }}
            className="aspect-square rounded-[3px] border border-white/15" style={{ background: p }} />
        ))}
      </div>
      <div className="mt-2 flex gap-1 rounded-lg border border-line bg-surface-2 p-0.5">
        {(['linear', 'radial'] as const).map((tp) => (
          <button key={tp} type="button" onClick={() => onChange({ ...g, type: tp })}
            className={cx('h-7 flex-1 rounded-md text-[12px] transition', g.type === tp ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg')}>{tp === 'linear' ? tr("Linear") : tr("Radial")}</button>
        ))}
      </div>
      {g.type === 'linear' && (
        <div className="mt-2 flex items-center gap-2">
          <div onPointerDown={dial} title={tr("Arraste para mudar a direção")} className="relative h-10 w-10 shrink-0 cursor-pointer rounded-full border border-line-strong bg-surface-2">
            <span className="absolute left-1/2 top-1/2 h-[2px] w-1/2 origin-left bg-accent" style={{ transform: `rotate(${g.angle - 90}deg)` }} />
            <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-0.5 flex justify-between text-[10.5px] text-muted"><span>{tr("Direção")}</span><span className="tabular-nums">{g.angle}°</span></div>
            <input type="range" min={0} max={360} value={g.angle} onChange={(e) => onChange({ ...g, angle: +e.target.value })} className="w-full accent-[var(--accent)]" />
          </div>
        </div>
      )}
      <small className="mt-2 block text-[10.5px] leading-snug text-muted">{tr("Clique na barra para pôr uma cor (até 6). Arraste os marcadores para mudar o local.")}</small>
      <div className="relative mx-[7px] mt-1.5">
        <div ref={bar} onClick={addAt} className="h-6 cursor-copy rounded border border-line-strong" style={{ background: `${css}, ${CHECKER}` }} />
        <div className="relative h-5">
          {stops.map((st, i) => (
            <div key={i} onPointerDown={startDrag(i)} title={`${Math.round(st.pos)}%`}
              className="absolute top-0 -translate-x-1/2 cursor-ew-resize" style={{ left: `${st.pos}%` }}>
              <div className={cx('mx-auto h-0 w-0 border-x-[5px] border-b-[6px] border-x-transparent', i === sel ? 'border-b-accent' : 'border-b-line-strong')} />
              <div className={cx('h-3.5 w-3.5 rounded-[3px] border-2', i === sel ? 'border-accent' : 'border-white/70')} style={{ background: st.color }} />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className="text-[11px] text-muted">{tr("Local")}</span>
        <input type="number" min={0} max={100} value={Math.round(s.pos)} onChange={(e) => setStop(sel, { pos: Math.max(0, Math.min(100, +e.target.value)) })}
          className="h-7 w-16 rounded-md border border-line bg-[#111315] px-1.5 text-[12px] text-fg outline-none focus:border-accent" />
        <span className="text-[11px] text-faint">%</span>
        <button type="button" onClick={remove} disabled={stops.length <= 2} title={tr("Apagar esta cor do degradê")} className="ml-auto rounded-md p-1.5 text-muted hover:bg-hover hover:text-danger disabled:opacity-30"><Trash2 size={14} /></button>
      </div>
    </div>
      <div className="border-l border-line pl-3">
        <small className="mb-1 block text-[10.5px] text-muted">{tr("Cor do marcador escolhido")}</small>
        <SolidPicker value={s.color} onChange={(c) => setStop(sel, { color: c })} />
      </div>
    </div>
  );
}

// ---------- campo de cor (quadradinho que abre o seletor) ----------
export function PaintField({ value, onChange, allowEmpty, gradient = true }: { value: string; onChange: (v: string) => void; allowEmpty?: boolean; gradient?: boolean }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const g = parseGrad(value);
  const [tab, setTab] = useState<'solid' | 'grad'>(g ? 'grad' : 'solid');
  useLayoutEffect(() => {
    if (!open) return;
    // a janela do seletor fica à esquerda do painel da direita, na altura do campo, e sempre inteira na tela.
    // Ela é recalculada quando a janela muda de tamanho, quando o painel rola e quando o próprio seletor muda de altura.
    const place = () => {
      if (!btn.current || !pop.current) return;
      const b = btn.current.getBoundingClientRect();
      const panel = (btn.current.closest('[data-paint-anchor]') as HTMLElement | null)?.getBoundingClientRect();
      const w = pop.current.offsetWidth, h = Math.min(pop.current.offsetHeight, window.innerHeight - 16);
      let left = panel ? panel.left - w - 8 : b.right - w;
      if (left < 8) left = Math.max(8, Math.min(window.innerWidth - w - 8, b.right - w));
      const top = Math.max(8, Math.min(b.top - 44, window.innerHeight - h - 8));
      setPos((p) => (p.left === left && p.top === top ? p : { left, top }));
    };
    place();
    const ro = new ResizeObserver(place);
    if (pop.current) ro.observe(pop.current);
    const panel = btn.current?.closest('[data-paint-anchor]');
    if (panel) ro.observe(panel);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { ro.disconnect(); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open, tab]);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (eyedropping) return; if (!pop.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', close, true);
    return () => window.removeEventListener('pointerdown', close, true);
  }, [open]);
  const label = !value ? tr("Nenhuma") : g ? (g.type === 'radial' ? tr("Degradê radial, {0} cores", g.stops.length) : tr("Degradê linear, {0}°, {1} cores", g.angle, g.stops.length)) : value;
  const toGrad = (): Grad => g || { type: 'linear', angle: 90, stops: [{ pos: 0, color: value || '#7c3aed' }, { pos: 100, color: '#ec4899' }] };
  return (
    <>
      <button ref={btn} type="button" onClick={() => { setTab(parseGrad(value) ? 'grad' : 'solid'); setOpen((o) => !o); }}
        className="flex h-8 w-full min-w-0 items-center gap-2 rounded-lg border border-line bg-surface-2 px-1.5 text-left text-[12px] text-fg transition hover:border-line-strong">
        <span className="h-5 w-5 shrink-0 rounded border border-white/20" style={{ background: value ? `${value.includes('gradient(') ? value : `linear-gradient(${value}, ${value})`}, ${CHECKER}` : CHECKER }} />
        <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-muted">{label}</span>
      </button>
      {open && createPortal(
        <div ref={pop} className="fixed z-[200] w-max overflow-y-auto rounded-[10px] border border-line-strong bg-[#1b1e21] p-[10px] shadow-[0_12px_40px_rgba(0,0,0,.6)]"
          style={{ left: pos.left, top: pos.top, maxHeight: 'calc(100vh - 16px)' }} onPointerDown={(e) => e.stopPropagation()}>
          {(gradient || allowEmpty) && (
            <div className="mb-2.5 flex gap-1 rounded-lg border border-line bg-surface-2 p-0.5">
              <button type="button" onClick={() => { setTab('solid'); if (g) onChange(g.stops[0].color); }} className={cx('h-7 flex-1 rounded-md text-[12px]', tab === 'solid' ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg')}>{tr("Cor")}</button>
              {gradient && <button type="button" onClick={() => { setTab('grad'); if (!g) onChange(gradToString(toGrad())); }} className={cx('h-7 flex-1 rounded-md text-[12px]', tab === 'grad' ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg')}>{tr("Degradê")}</button>}
              {allowEmpty && <button type="button" onClick={() => { onChange(''); setOpen(false); }} className="h-7 flex-1 rounded-md text-[12px] text-muted hover:text-fg">{tr("Nenhuma")}</button>}
            </div>
          )}
          {tab === 'grad' && g ? <GradientEditor value={g} onChange={(ng) => onChange(gradToString(ng))} /> : <SolidPicker value={value} onChange={onChange} />}
        </div>,
        document.body,
      )}
    </>
  );
}
