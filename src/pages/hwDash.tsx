// Painéis do monitor de hardware: o painel da Visão geral (abaixo do 3D) e o painel de energia.
//
// Tudo aqui usa só dados medidos de verdade. Um card só aparece quando o dado dele existe neste computador.
// O histórico de energia fica guardado enquanto o CleanCode está aberto (na memória, não em disco) e cresce só enquanto o
// Monitor de hardware está aberto, porque é só nessa hora que o app lê os sensores.
//
// Estimativa por app: a cada 5 segundos, o app lê quanto do processador cada programa usa (e, na placa de vídeo, quanto
// cada programa usa dela). Cada programa fica com a mesma porcentagem do consumo medido da peça: 4% da placa de vídeo
// é 4% do consumo dela. O que sobra (peças paradas e o Windows) aparece numa linha separada. O valor de cada app é uma
// estimativa, e a tela diz isso.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Clock, Cpu, Fan, Flame, Gauge, Gpu, HardDrive, MemoryStick, TrendingUp, Zap, Coins, AppWindow } from 'lucide-react';
import { cc, isMac, HardwareInfo, HardwareLive, ProcInfo, DiskDetail, FanState } from '../lib/api';
import { fmtSize } from '../lib/format';
import { cx } from '../components/ui';
import { useApp } from '../lib/store';
import { fanPower } from '../lib/fanPower';
import { Shell } from '../components/HardwareSummary';
import { t as tr, LOCALE } from '../lib/i18n';

type Sensor = NonNullable<NonNullable<HardwareLive['live']>['sensors']>[number];
const PWR = 'oklch(from var(--accent) .82 .16 calc(h + 70))';
const CPU_C = 'oklch(from var(--accent) .74 .17 calc(h + 220))';
const GPU_C = 'oklch(from var(--accent) .72 .19 calc(h + 300))';
const num = (v: number, d = 0) => v.toLocaleString(LOCALE, { maximumFractionDigits: d, minimumFractionDigits: d });
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

// ---------- leitura dos sensores ----------
const sensors = (live: HardwareLive | null): Sensor[] => live?.live?.sensors || [];
const watts = (s: Sensor) => s.group === 'power' && (s.unit ?? 'W') === 'W' && isFinite(s.value) && s.value > 0.05;
/** Consumo de uma peça: o maior valor de consumo dela (o do pacote, que já inclui as partes). */
const partW = (live: HardwareLive | null, kind: string) => { const v = sensors(live).filter((s) => s.kind === kind && watts(s)).map((s) => s.value); return v.length ? Math.max(...v) : undefined; };
function measuredW(live: HardwareLive | null) {
  const per = new Map<string, number>();
  for (const s of sensors(live).filter(watts)) { const k = s.hw || s.kind; per.set(k, Math.max(per.get(k) ?? 0, s.value)); }
  return per.size ? [...per.values()].reduce((a, b) => a + b, 0) : undefined;
}
/** A conta do total, escrita: "CPU Package 187 W + GPU Package 73 W". Em cada peça, entra só o valor do pacote. */
function sumText(live: HardwareLive | null) {
  const per = new Map<string, Sensor>();
  for (const s of sensors(live).filter(watts)) { const k = s.hw || s.kind; const c = per.get(k); if (!c || s.value > c.value) per.set(k, s); }
  return [...per.values()].sort((a, b) => b.value - a.value).map((s) => `${s.name} ${num(s.value)} W`).join(' + ');
}
export const totalWatts = (live: HardwareLive | null) => live?.live?.power.systemW ?? (live?.live?.power.batteryW !== undefined ? Math.abs(live.live.power.batteryW) : measuredW(live));
const hottest = (live: HardwareLive | null, kind: string, re?: RegExp) => { const v = sensors(live).filter((s) => s.kind === kind && (s.group || 'temp') === 'temp' && (!re || re.test(s.name))).map((s) => s.value); return v.length ? Math.max(...v) : undefined; };
const cpuTemp = (live: HardwareLive | null) => live?.temps.cpu ?? hottest(live, 'cpu');
const gpuTemp = (live: HardwareLive | null) => hottest(live, 'gpu', /hot\s*spot|junction/i) ?? live?.live?.gpu.temp ?? hottest(live, 'gpu');

// ---------- sessão de energia (fica na memória enquanto o app está aberto) ----------
interface Sample { t: number; total: number; cpu?: number; gpu?: number; load: number; gpuUtil?: number; cpuT?: number; gpuT?: number }
interface AppUse { name: string; nowW: number; maxW: number; wh: number; cpu: number; gpu: number }
interface PeakEvent { t: number; w: number; app?: string }
const S = {
  samples: [] as Sample[], wh: 0, cpuWh: 0, gpuWh: 0, startedAt: 0, seconds: 0, peak: null as PeakEvent | null,
  apps: new Map<string, AppUse>(), events: [] as PeakEvent[], procsAt: 0, lastLive: null as HardwareLive | null, ver: 0,
};
const MAX_SAMPLES = 2400; // cerca de 1 hora com uma leitura a cada 1,5 s
function topApp() { let best: AppUse | null = null; for (const a of S.apps.values()) if (a.nowW > 0.5 && (!best || a.nowW > best.nowW)) best = a; return best?.name; }
function addSample(live: HardwareLive) {
  if (S.lastLive === live) return; S.lastLive = live;
  const total = totalWatts(live); if (total === undefined) return;
  const now = Date.now(), prev = S.samples[S.samples.length - 1];
  const s: Sample = { t: now, total, cpu: partW(live, 'cpu'), gpu: partW(live, 'gpu'), load: live.load, gpuUtil: live.live?.gpu.util, cpuT: cpuTemp(live), gpuT: gpuTemp(live) };
  if (!S.startedAt) S.startedAt = now;
  // energia gasta: soma do consumo vezes o tempo entre as leituras (intervalos longos, com a tela fechada, ficam de fora)
  if (prev) { const dt = (now - prev.t) / 1000; if (dt > 0 && dt < 6) { S.wh += (total * dt) / 3600; S.cpuWh += ((s.cpu ?? 0) * dt) / 3600; S.gpuWh += ((s.gpu ?? 0) * dt) / 3600; S.seconds += dt; } }
  S.samples.push(s); if (S.samples.length > MAX_SAMPLES) S.samples.splice(0, S.samples.length - MAX_SAMPLES);
  if (!S.peak || total > S.peak.w) S.peak = { t: now, w: total, app: topApp() };
  // pico: bem acima da média da sessão e o maior valor dos últimos 10 segundos
  const avg = S.seconds > 20 ? (S.wh * 3600) / S.seconds : undefined;
  if (avg !== undefined && total > Math.max(avg * 1.3, avg + 12)) {
    const last = S.events[0];
    if (last && now - last.t < 10000) { if (total > last.w) { last.w = total; last.t = now; last.app = topApp() ?? last.app; } }
    else S.events.unshift({ t: now, w: total, app: topApp() });
    if (S.events.length > 8) S.events.length = 8;
  }
  S.ver++;
}
// ---------- consumo das peças paradas ----------
// Mesmo sem nenhum app usando, o processador e a placa de vídeo gastam energia. Esse consumo parado não é de nenhum app.
// O CleanCode estima esse valor pelas leituras mais baixas: ele usa o valor que fica abaixo de 95% das leituras da sessão.
// Assim, uma leitura errada e muito baixa não estraga a conta. O valor fica guardado entre as sessões, porque uma sessão
// inteira com um jogo aberto nunca mostra a peça parada.
const IDLE_KEY = 'cc.hw.idleW';
type Idle = { cpu?: number; gpu?: number };
let idleSaved: Idle = (() => { try { return JSON.parse(localStorage.getItem(IDLE_KEY) || '{}') || {}; } catch { return {}; } })();
function low(kind: 'cpu' | 'gpu') {
  const v = S.samples.map((x) => x[kind]).filter((x): x is number => x !== undefined && x > 0).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length * 0.05)] : undefined;
}
function idleW(kind: 'cpu' | 'gpu') {
  const now = low(kind), saved = idleSaved[kind];
  // com 5 minutos de leituras, o valor da sessão já é confiável e passa a ser o guardado, se for mais baixo
  if (now !== undefined && S.samples.length >= 200 && (saved === undefined || now < saved)) {
    idleSaved = { ...idleSaved, [kind]: now }; try { localStorage.setItem(IDLE_KEY, JSON.stringify(idleSaved)); } catch { /* sem espaço */ }
  }
  return Math.min(now ?? Infinity, saved ?? Infinity);
}

/** Divide o consumo do processador e da placa de vídeo entre os programas, na proporção do uso de cada um. Só entra na
 *  divisão o consumo acima do consumo da peça parada. Por exemplo, uma placa de vídeo que gasta 60 W e gasta 20 W parada
 *  tem 40 W para dividir. Um app que usa 10% dela fica com 4 W, e não com 6 W. */
function attribute(procs: ProcInfo[], live: HardwareLive) {
  const above = (w: number | undefined, kind: 'cpu' | 'gpu') => { if (w === undefined) return 0; const i = idleW(kind); return isFinite(i) ? Math.max(0, w - i) : w; };
  const cpuW = above(partW(live, 'cpu'), 'cpu'), gpuW = above(partW(live, 'gpu'), 'gpu'), now = Date.now();
  const dt = S.procsAt ? Math.min(10, (now - S.procsAt) / 1000) : 0; S.procsAt = now;
  const byName = new Map<string, { cpu: number; gpu: number }>();
  for (const p of procs) { if (!p.name || /^(cleancode-sensors|idle)$/i.test(p.name)) continue; const e = byName.get(p.name) || { cpu: 0, gpu: 0 }; e.cpu += p.cpu || 0; byName.set(p.name, e); }
  for (const g of live.live?.gpu.procs || []) { const n = g.name.replace(/\.exe$/i, ''); const e = byName.get(n) || { cpu: 0, gpu: 0 }; e.gpu += g.util || 0; byName.set(n, e); }
    for (const a of S.apps.values()) a.nowW = 0;
  for (const [name, u] of byName) {
    // cada app fica só com a parte do uso dele: 4% da placa de vídeo é 4% do consumo dela acima do consumo parado. O que
    // sobra é o consumo das peças paradas e do Windows, que não é de nenhum app
    const w = (Math.min(100, u.cpu) / 100) * cpuW + (Math.min(100, u.gpu) / 100) * gpuW; if (w < 0.05 && !S.apps.has(name)) continue;
    const a = S.apps.get(name) || { name, nowW: 0, maxW: 0, wh: 0, cpu: 0, gpu: 0 };
    a.nowW = w; a.maxW = Math.max(a.maxW, w); a.wh += (w * dt) / 3600; a.cpu = u.cpu; a.gpu = u.gpu; S.apps.set(name, a);
  }
  S.ver++;
}
/** Guarda as leituras na sessão e, com want, lê os programas a cada 5 segundos. */
function useEnergySession(live: HardwareLive | null, wantProcs: boolean) {
  const [, force] = useState(0);
  useEffect(() => { if (live) { addSample(live); force((x) => x + 1); } }, [live]);
  const [procs, setProcs] = useState<ProcInfo[]>([]);
  const liveRef = useRef(live); liveRef.current = live;
  useEffect(() => {
    if (!wantProcs) return;
    let alive = true, t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try { const p = await cc.procStats(); if (!alive) return; setProcs(p); if (liveRef.current) attribute(p, liveRef.current); force((x) => x + 1); } catch { /* próxima */ }
      if (alive) t = setTimeout(tick, 5000);
    };
    tick();
    return () => { alive = false; clearTimeout(t); };
  }, [wantProcs]);
  return { procs };
}

/** Junta os programas com o mesmo nome (um navegador abre vários processos, por exemplo). */
function byApp(procs: ProcInfo[]) {
  const m = new Map<string, ProcInfo & { n: number }>();
  for (const p of procs) { const e = m.get(p.name); if (e) { e.cpu += p.cpu; e.mem += p.mem; e.n++; } else m.set(p.name, { ...p, n: 1 }); }
  return [...m.values()];
}

// ---------- peças visuais ----------
function Card({ title, icon, children, className, right }: { title: string; icon?: React.ReactNode; children: React.ReactNode; className?: string; right?: React.ReactNode }) {
  return (
    <div className={cx('min-w-0 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4', className)}>
      <div className="mb-3 flex items-center gap-2 text-[12.5px] font-semibold"><span className="text-muted">{icon}</span><span className="flex-1">{title}</span>{right}</div>
      {children}
    </div>
  );
}
function Kpi({ label, value, sub, icon, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; icon?: React.ReactNode; tone?: string }) {
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
      <div className="flex items-center gap-1.5 text-[11.5px] text-muted">{icon}{label}</div>
      <div className="mt-1 text-[21px] font-semibold tabular-nums tracking-tight" style={tone ? { color: tone } : undefined}>{value}</div>
      {sub && <div className="mt-0.5 text-[11.5px] leading-snug text-muted">{sub}</div>}
    </div>
  );
}
function Bar({ k, color = 'var(--accent)', h = 6 }: { k: number; color?: string; h?: number }) {
  return <div className="overflow-hidden rounded-full bg-[var(--surface-2)]" style={{ height: h }}><div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${clamp01(k) * 100}%`, background: color }} /></div>;
}
/** Cor da temperatura: azul quando frio, verde, amarelo e vermelho quando quente. */
const tempColor = (v: number, hot = 95) => `hsl(${(1 - clamp01((v - 35) / (hot - 35))) * 200}, 85%, 58%)`;
const ago = (ms: number) => { const s = Math.round((Date.now() - ms) / 1000); return s < 60 ? tr("há {0} s", s) : s < 3600 ? tr("há {0} min", Math.round(s / 60)) : tr("há {0} h", Math.round(s / 3600)); };
const dur = (sec: number) => { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60); return h ? tr("{0} h {1} min", h, m) : m ? tr("{0} min", m) : tr("{0} s", Math.round(sec)); };

/** Gráfico do consumo no tempo: o processador e a placa de vídeo empilhados, e o total em cima. */
function PowerChart({ samples, height = 190 }: { samples: Sample[]; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  useEffect(() => { const el = ref.current; if (!el) return; const ro = new ResizeObserver(() => setW((v) => (Math.abs(v - el.clientWidth) > 1 ? el.clientWidth : v))); ro.observe(el); setW(el.clientWidth); return () => ro.disconnect(); }, []);
  const data = samples.slice(-400);
  if (data.length < 2) return <div ref={ref} className="flex w-full min-w-0 items-center justify-center text-[12.5px] text-muted" style={{ height }}>{tr("Juntando as primeiras leituras…")}</div>;
  const top = Math.max(10, ...data.map((d) => d.total)) * 1.12, t0 = data[0].t, t1 = data[data.length - 1].t, span = Math.max(1, t1 - t0);
  const X = (t: number) => ((t - t0) / span) * w, Y = (v: number) => height - 18 - (v / top) * (height - 26);
  const area = (f: (d: Sample) => number, g: (d: Sample) => number) => `M${data.map((d) => `${X(d.t)},${Y(f(d))}`).join(' L')} L${[...data].reverse().map((d) => `${X(d.t)},${Y(g(d))}`).join(' L')} Z`;
  const line = (f: (d: Sample) => number) => `M${data.map((d) => `${X(d.t)},${Y(f(d))}`).join(' L')}`;
  const ticks = [0.25, 0.5, 0.75, 1].map((k) => top * k);
  const peak = data.reduce((a, b) => (b.total > a.total ? b : a));
  return (
    <div ref={ref} className="relative w-full min-w-0 overflow-hidden" style={{ height }}>
      <svg width={w} height={height} className="absolute left-0 top-0 block">
        {ticks.map((v) => <g key={v}><line x1={0} x2={w} y1={Y(v)} y2={Y(v)} stroke="var(--line)" strokeDasharray="3 4" /><text x={4} y={Y(v) - 3} fontSize="10" fill="var(--faint)">{num(v)} W</text></g>)}
        <path d={area((d) => d.cpu ?? 0, () => 0)} fill={CPU_C} opacity={0.35} />
        <path d={area((d) => (d.cpu ?? 0) + (d.gpu ?? 0), (d) => d.cpu ?? 0)} fill={GPU_C} opacity={0.35} />
        <path d={line((d) => d.total)} fill="none" stroke={PWR} strokeWidth={2} />
        <circle cx={X(peak.t)} cy={Y(peak.total)} r={4} fill={PWR} stroke="var(--surface)" strokeWidth={2} />
        <text x={Math.min(w - 60, Math.max(4, X(peak.t) - 20))} y={Y(peak.total) - 9} fontSize="10.5" fontWeight={600} fill="var(--fg)">{tr("pico {0} W", num(peak.total))}</text>
        <text x={0} y={height - 3} fontSize="10" fill="var(--faint)">{ago(t0)}</text>
        <text x={w} y={height - 3} fontSize="10" fill="var(--faint)" textAnchor="end">{tr("agora")}</text>
      </svg>
    </div>
  );
}
/** Medidor em arco (0 a 100). */
function Arc({ value, color, size = 150, label }: { value: number; color: string; size?: number; label: React.ReactNode }) {
  const r = size / 2 - 10, c = size / 2, a0 = Math.PI * 0.8, a1 = Math.PI * 2.2, k = clamp01(value / 100);
  const pt = (a: number) => `${c + Math.cos(a) * r},${c + Math.sin(a) * r}`;
  const arc = (from: number, to: number) => `M${pt(from)} A${r},${r} 0 ${to - from > Math.PI ? 1 : 0} 1 ${pt(to)}`;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size * 0.82 }}>
      <svg width={size} height={size} className="absolute left-0 top-0">
        <path d={arc(a0, a1)} fill="none" stroke="var(--surface-2)" strokeWidth={11} strokeLinecap="round" />
        {k > 0.005 && <path d={arc(a0, a0 + (a1 - a0) * k)} fill="none" stroke={color} strokeWidth={11} strokeLinecap="round" style={{ filter: `drop-shadow(0 0 6px ${color})` }} />}
      </svg>
      <div className="absolute inset-x-0 top-[34%] text-center">{label}</div>
    </div>
  );
}

// =====================================================================================================================
// Painel de energia
// =====================================================================================================================
const PRICE_KEY = 'cc.hw.kwhPrice';
const CURRENCY = LOCALE.startsWith('pt') ? 'BRL' : LOCALE.startsWith('es') ? 'EUR' : 'USD';
const money = (v: number) => v.toLocaleString(LOCALE, { style: 'currency', currency: CURRENCY, maximumFractionDigits: v < 1 ? 3 : 2 });

export function EnergyDashboard({ live, info }: { live: HardwareLive | null; info: HardwareInfo | null }) {
  useEnergySession(live, true);
  const { settings } = useApp();
  const p = settings?.kwhPrice || 0;
  const smp = S.samples, last = smp[smp.length - 1];
  const now = last?.total, avg = S.seconds > 5 ? (S.wh * 3600) / S.seconds : undefined;
  const low = smp.length ? Math.min(...smp.map((s) => s.total)) : undefined;
  // no Windows, o total é a soma das peças que informam o consumo (o processador e a placa de vídeo)
  const fromParts = !isMac || (live?.live?.power.systemW === undefined && live?.live?.power.batteryW === undefined);
  const hist = useEnergyHistory();
  const apps = useMemo(() => [...S.apps.values()].filter((a) => a.nowW > 0.2 || a.wh > 0.001).sort((a, b) => b.nowW - a.nowW || b.wh - a.wh), [S.ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const appsWh = [...S.apps.values()].filter((a) => a.wh > 0.0005).sort((a, b) => b.wh - a.wh).slice(0, 6);

  // nível de esforço: a carga, o calor e o consumo, cada um de 0 a 100, com pesos; os três aparecem na tela
  const loadK = Math.max((last?.load ?? live?.load ?? 0) / 100, (last?.gpuUtil ?? 0) / 100);
  const cT = last?.cpuT, gT = last?.gpuT;
  const heatK = Math.max(cT !== undefined ? clamp01((cT - 40) / 60) : 0, gT !== undefined ? clamp01((gT - 40) / 65) : 0);
  const pwrK = now !== undefined && S.peak ? clamp01(now / Math.max(S.peak.w, 60)) : 0;
  const stress = Math.round(100 * (0.5 * loadK + 0.3 * heatK + 0.2 * pwrK));
  const level = stress < 25 ? { t: tr("Leve"), c: 'hsl(160, 70%, 50%)' } : stress < 50 ? { t: tr("Moderado"), c: 'hsl(90, 70%, 52%)' } : stress < 75 ? { t: tr("Alto"), c: 'hsl(38, 95%, 55%)' } : { t: tr("Muito alto"), c: 'hsl(0, 85%, 60%)' };
  const main = [{ k: loadK, t: tr("a carga do processador e da placa de vídeo") }, { k: heatK, t: tr("a temperatura das peças") }, { k: pwrK, t: tr("o consumo perto do pico") }].sort((a, b) => b.k - a.k)[0];

  if (!smp.length && now === undefined) {
    return (
      <Card title={tr("Painel de energia")} icon={<Zap size={15} />}>
        <p className="text-[13px] leading-relaxed text-muted">{tr("Nenhuma peça deste computador informou o consumo até agora. No Windows, o consumo do processador precisa do monitoramento avançado. Algumas placas de vídeo informam o consumo sem ele.")}</p>
      </Card>
    );
  }
  const cpuShare = S.wh > 0 ? S.cpuWh / S.wh : 0, gpuShare = S.wh > 0 ? S.gpuWh / S.wh : 0;
  const perHour = avg ?? now ?? 0; // Wh por hora, se continuar como está
  return (
    <div className="space-y-4">
      {/* números principais */}
      <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(175px,1fr))]">
        <Kpi icon={<Zap size={13} />} label={tr("Agora")} value={now !== undefined ? `${num(now)} W` : '—'} sub={fromParts ? (sumText(live) || tr("Soma das peças que informam o consumo")) : tr("Consumo do sistema")} tone={PWR} />
        <Kpi icon={<Activity size={13} />} label={tr("Média")} value={avg !== undefined ? `${num(avg)} W` : '—'} sub={S.seconds ? tr("Em {0} de leitura, com {1} gastos", dur(S.seconds), whText(S.wh)) : undefined} />
        <Kpi icon={<TrendingUp size={13} />} label={tr("Pico")} value={S.peak ? `${num(S.peak.w)} W` : '—'} sub={S.peak ? (S.peak.app ? tr("{0}. Na hora, {1} era o app que mais usava o processador e a placa de vídeo.", ago(S.peak.t), S.peak.app) : ago(S.peak.t)) : undefined} />
        <Kpi icon={<Gauge size={13} />} label={tr("Menor consumo")} value={low !== undefined ? `${num(low)} W` : '—'} sub={tr("O menor valor lido desde que você abriu esta tela")} />
        <Kpi icon={<Flame size={13} />} label={tr("Hoje")} value={hist ? whText(hist.todayWh) : '—'} sub={hist ? (isFinite(p) && p > 0 ? tr("Custo estimado: {0}", money((hist.todayWh / 1000) * p)) : tr("Informe o preço do kWh no card de preço e meta para ver o custo")) : undefined} />
        <Kpi icon={<Coins size={13} />} label={tr("Este mês")} value={hist ? whText(hist.monthWh) : '—'} sub={hist ? (isFinite(p) && p > 0 ? tr("Custo estimado: {0}", money((hist.monthWh / 1000) * p)) : (hist.monthDays === 1 ? tr("Em 1 dia com registro") : tr("Em {0} dias com registro", hist.monthDays))) : undefined} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_330px]">
        <Card title={tr("Consumo ao longo do tempo")} icon={<Activity size={15} />}
          right={<span className="flex items-center gap-3 text-[11px] font-normal text-muted"><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full" style={{ background: PWR }} />{tr("Total")}</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full" style={{ background: CPU_C }} />{tr("Processador")}</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full" style={{ background: GPU_C }} />{tr("Placa de vídeo")}</span></span>}>
          <PowerChart samples={smp} />
        </Card>
        <Card title={tr("Nível de esforço")} icon={<Gauge size={15} />}>
          <Arc value={stress} color={level.c} label={<><div className="text-[30px] font-semibold tabular-nums leading-none" style={{ color: level.c }}>{stress}</div><div className="mt-1 text-[12.5px] font-medium">{level.t}</div></>} />
          <p className="mb-3 text-center text-[11.5px] leading-snug text-muted">{tr("O que mais pesa agora é {0}.", main.t)}</p>
          <div className="space-y-2 text-[12px]">
            {[{ t: tr("Carga"), k: loadK, v: `${Math.round(loadK * 100)}%` }, { t: tr("Calor"), k: heatK, v: [cT !== undefined ? `CPU ${Math.round(cT)} °C` : '', gT !== undefined ? `GPU ${Math.round(gT)} °C` : ''].filter(Boolean).join(' · ') || '—' }, { t: tr("Consumo em relação ao pico"), k: pwrK, v: `${Math.round(pwrK * 100)}%` }].map((r) => (
              <div key={r.t}><div className="mb-1 flex justify-between gap-2"><span className="text-muted">{r.t}</span><span className="font-medium tabular-nums">{r.v}</span></div><Bar k={r.k} color={level.c} h={5} /></div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-snug text-muted">{tr("Este número é uma conta com três medidas de agora: a carga vale 50%, o calor vale 30% e o consumo em relação ao pico da sessão vale 20%.")}</p>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title={tr("Quem está consumindo agora")} icon={<AppWindow size={15} />} className="xl:col-span-2"
          right={<span className="text-[11px] font-normal text-muted">{tr("Os watts de cada app são estimados")}</span>}>
          {apps.length ? (
            <div className="space-y-2.5">
              {apps.slice(0, 8).map((a) => (
                <div key={a.name}>
                  <div className="mb-1 flex items-baseline gap-2 text-[12.5px]">
                    <span className="min-w-0 flex-1 truncate font-medium">{a.name}</span>
                    <span className="shrink-0 text-[11px] text-muted tabular-nums">{[a.cpu > 0.05 ? `CPU ${num(a.cpu, 1)}%` : '', a.gpu > 0.05 ? `GPU ${num(a.gpu, 1)}%` : ''].filter(Boolean).join(' · ')}</span>
                    <span className="w-16 shrink-0 text-right font-semibold tabular-nums">≈ {num(a.nowW, a.nowW < 10 ? 1 : 0)} W</span>
                  </div>
                  <Bar k={a.nowW / Math.max(1, apps[0].nowW)} color={PWR} h={5} />
                </div>
              ))}
              {now !== undefined && (() => { const rest = Math.max(0, now - apps.reduce((a, b) => a + b.nowW, 0)); return rest > 0.5 ? <div className="flex items-baseline gap-2 border-t border-[var(--line)] pt-2 text-[12.5px] text-muted"><span className="min-w-0 flex-1">{tr("Windows e peças paradas (o consumo que não é de nenhum app)")}</span><span className="w-16 shrink-0 text-right font-semibold tabular-nums text-[var(--fg)]">≈ {num(rest)} W</span></div> : null; })()}
            </div>
          ) : <p className="text-[12.5px] text-muted">{tr("Lendo os programas abertos…")}</p>}
          <p className="mt-3 text-[11px] leading-snug text-muted">{tr("O uso do processador e da placa de vídeo de cada app é medido pelo Windows. O Windows não mede os watts de cada app. Por isso, o CleanCode faz uma conta. Primeiro, ele separa o consumo que a peça tem quando está parada. Depois, cada app fica com a mesma porcentagem do consumo que sobra. Por exemplo, se a placa de vídeo gasta 60 W e gasta 20 W parada, um app que usa 10% dela fica com 4 W.")}</p>
        </Card>
        <Card title={tr("Quem mais gastou energia")} icon={<Flame size={15} />}>
          {appsWh.length ? (
            <div className="space-y-2">
              {appsWh.map((a, i) => (
                <div key={a.name} className="flex items-baseline gap-2 text-[12.5px]">
                  <span className="w-4 shrink-0 text-[11px] text-faint tabular-nums">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{a.name}</span>
                  <span className="shrink-0 font-semibold tabular-nums">≈ {num(a.wh, a.wh < 1 ? 2 : 1)} Wh</span>
                </div>
              ))}
              <p className="pt-1 text-[11px] leading-snug text-muted">{tr("Estimativa desde que você abriu esta tela. Maior valor estimado de cada um: {0}.", appsWh.slice(0, 3).map((a) => `${a.name} ≈ ${num(a.maxW)} W`).join(', '))}</p>
            </div>
          ) : <p className="text-[12.5px] text-muted">{tr("A lista aparece depois de alguns segundos de leitura.")}</p>}
        </Card>
      </div>

      {hist && hist.days.length > 0 && <DaysCard hist={hist} price={isFinite(p) && p > 0 ? p : undefined} />}

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title={tr("Picos de consumo")} icon={<TrendingUp size={15} />} className="xl:col-span-2">
          {S.events.length ? (
            <div className="divide-y divide-[var(--line)]">
              {S.events.map((e) => (
                <div key={e.t} className="flex items-baseline gap-3 py-1.5 text-[12.5px]">
                  <span className="w-20 shrink-0 text-muted tabular-nums">{new Date(e.t).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                  <span className="w-16 shrink-0 font-semibold tabular-nums" style={{ color: PWR }}>{num(e.w)} W</span>
                  <span className="min-w-0 flex-1 truncate text-muted">{e.app ? tr("{0} era o app que mais usava o processador e a placa de vídeo", e.app) : tr("Sem um app em destaque")}</span>
                </div>
              ))}
            </div>
          ) : <p className="text-[12.5px] leading-relaxed text-muted">{tr("Nenhum pico até agora. Um pico é um momento em que o consumo passa bem da média, por exemplo ao abrir um jogo ou exportar um vídeo.")}</p>}
        </Card>
        <Card title={tr("Para onde vai a energia")} icon={<Cpu size={15} />}>
          <div className="space-y-3 text-[12.5px]">
            {[{ t: tr("Processador"), k: cpuShare, wh: S.cpuWh, c: CPU_C, now: last?.cpu }, { t: tr("Placa de vídeo"), k: gpuShare, wh: S.gpuWh, c: GPU_C, now: last?.gpu }].filter((r) => r.wh > 0 || r.now !== undefined).map((r) => (
              <div key={r.t}>
                <div className="mb-1 flex justify-between gap-2"><span className="text-muted">{r.t}</span><span className="font-medium tabular-nums">{r.now !== undefined ? `${num(r.now)} W · ` : ''}{Math.round(r.k * 100)}%</span></div>
                <Bar k={r.k} color={r.c} h={6} />
              </div>
            ))}
            {!fromParts && S.wh > 0 && (
              <div><div className="mb-1 flex justify-between gap-2"><span className="text-muted">{tr("Resto do computador")}</span><span className="font-medium tabular-nums">{Math.round(clamp01(1 - cpuShare - gpuShare) * 100)}%</span></div><Bar k={1 - cpuShare - gpuShare} color="var(--faint)" h={6} /></div>
            )}
            <p className="border-t border-[var(--line)] pt-3 text-[11px] leading-snug text-muted">{tr("O custo usa o consumo medido das peças. O custo real é maior, porque a placa-mãe, os discos, as fans e a própria fonte também gastam energia e não informam quanto.")}</p>
          </div>
        </Card>
      </div>
      {!isMac && <OtherPartsCard live={live} info={info} />}
    </div>
  );
}

/** Energia guardada pelo app (por dia), lida a cada 30 segundos. */
interface EnergyHist { days: { key: string; wh: number; s: number; peak: number }[]; todayWh: number; monthWh: number; monthDays: number; today: string; now?: number }
function useEnergyHistory() {
  const [h, setH] = useState<EnergyHist | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => cc.energyHistory().then((r) => {
      if (!alive) return;
      const month = r.today.slice(0, 7);
      const days = Object.entries(r.days).map(([key, d]) => ({ key, wh: d.wh, s: d.s, peak: d.peak })).sort((a, b) => a.key.localeCompare(b.key));
      const inMonth = days.filter((d) => d.key.startsWith(month));
      setH({ days, todayWh: r.days[r.today]?.wh ?? 0, monthWh: inMonth.reduce((a, d) => a + d.wh, 0), monthDays: inMonth.length, today: r.today, now: r.now });
    }).catch(() => {});
    load(); const t = setInterval(load, 10000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  return h;
}
const whText = (wh: number) => (wh >= 1000 ? `${num(wh / 1000, 2)} kWh` : `${num(wh, wh < 10 ? 2 : wh < 100 ? 1 : 0)} Wh`);
/** Barras dos últimos 30 dias, com a energia de cada dia. */
function DaysCard({ hist, price }: { hist: EnergyHist; price?: number }) {
  const days: { key: string; wh: number; s: number; peak: number }[] = [];
  const by = new Map(hist.days.map((d) => [d.key, d]));
  for (let i = 29; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; days.push(by.get(key) || { key, wh: 0, s: 0, peak: 0 }); }
  const top = Math.max(1, ...days.map((d) => d.wh));
  const label = (key: string) => new Date(key + 'T12:00:00').toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit' });
  return (
    <Card title={tr("Últimos 30 dias")} icon={<Flame size={15} />} right={<span className="text-[11px] font-normal text-muted">{tr("Conta enquanto o CleanCode está aberto, mesmo na bandeja. Não zera ao atualizar.")}</span>}>
      <div className="flex h-32 items-end gap-1">
        {days.map((d) => (
          <div key={d.key} className="group relative flex h-full flex-1 items-end" title={d.wh > 0 ? tr("{0}: {1} em {2} de registro. Pico de {3} W.", label(d.key), whText(d.wh), dur(d.s), num(d.peak)) + (price ? ' ' + tr("Custo estimado: {0}", money((d.wh / 1000) * price)) : '') : tr("{0}: sem registro", label(d.key))}>
            <div className="w-full rounded-t transition-[height] duration-500" style={{ height: `${d.wh > 0 ? Math.max(3, (d.wh / top) * 100) : 1}%`, background: d.wh > 0 ? PWR : 'var(--surface-2)', opacity: d.wh > 0 ? 0.85 : 1 }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[10.5px] text-faint"><span>{label(days[0].key)}</span><span>{tr("hoje")}</span></div>
      <p className="mt-2 text-[11px] leading-snug text-muted">{tr("Passe o mouse numa barra para ver a energia, o tempo de registro e o pico do dia. O total usa o consumo medido das peças; a placa-mãe, os discos e as fans ficam fora da conta.")}</p>
    </Card>
  );
}

// ---------- preço do kWh e meta do mês ----------
const parseNum = (v: string) => { const x = parseFloat(v.replace(/\s/g, '').replace(',', '.')); return isFinite(x) && x > 0 ? x : 0; };
const fmtIn = (v: number) => (v > 0 ? v.toLocaleString(LOCALE, { maximumFractionDigits: 4, useGrouping: false }) : '');
const daysInMonth = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); };
/** Abre o Monitor de hardware direto na aba Energia. */
export function openEnergyTab(go: (p: any) => void) { sessionStorage.setItem('cc.hw.tab', 'power'); window.dispatchEvent(new CustomEvent('cc-hw-tab', { detail: 'power' })); go('hardware'); }

/** Barra da meta: quanto do dinheiro da meta o mês já gastou, com a previsão no ritmo dos dias registrados. */
function BudgetBar({ hist, price, budget }: { hist: EnergyHist; price: number; budget: number }) {
  const cost = (hist.monthWh / 1000) * price, k = cost / budget;
  const forecast = hist.monthDays ? ((hist.monthWh / hist.monthDays) * daysInMonth() / 1000) * price : undefined;
  const color = k >= 1 ? 'hsl(0, 85%, 60%)' : k >= 0.8 ? 'hsl(38, 95%, 55%)' : 'hsl(150, 65%, 48%)';
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[12.5px]">
        <span><b className="text-[15px] font-semibold tabular-nums" style={{ color }}>{money(cost)}</b> <span className="text-muted">{tr("de {0}", money(budget))}</span></span>
        <span className="font-semibold tabular-nums" style={{ color }}>{Math.round(k * 100)}%</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-[var(--surface-2)]"><div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.min(100, k * 100)}%`, background: color, boxShadow: `0 0 10px ${color}` }} /></div>
      <p className="mt-1.5 text-[11px] leading-snug text-muted">
        {k >= 1 ? tr("Este mês já passou da meta.") : k >= 0.8 ? tr("Este mês já chegou a 80% da meta.") : tr("Faltam {0} para a meta deste mês.", money(Math.max(0, budget - cost)))}
        {forecast !== undefined && hist.monthDays >= 2 ? ' ' + tr("No ritmo dos {0} dias registrados, a previsão para o mês inteiro é {1}.", hist.monthDays, money(forecast)) : ''}
      </p>
    </div>
  );
}

/** Card de preço do kWh e meta de gasto do mês, com o botão de salvar e o aviso da meta. */
export function EnergyBudgetCard() {
  const { settings, setSettings } = useApp();
  const hist = useEnergyHistory();
  const [price, setPrice] = useState(''), [budget, setBudget] = useState(''), [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!settings) return;
    // o preço era guardado só nesta tela (até a versão de teste); ele passa para as configurações do app uma vez
    const old = parseNum(localStorage.getItem(PRICE_KEY) || '');
    if (!(settings.kwhPrice > 0) && old > 0) { setSettings({ kwhPrice: old }); localStorage.removeItem(PRICE_KEY); }
    setPrice(fmtIn(settings.kwhPrice || old)); setBudget(fmtIn(settings.energyBudget || 0));
  }, [settings?.kwhPrice, settings?.energyBudget]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!settings) return null;
  const dirty = parseNum(price) !== (settings.kwhPrice || 0) || parseNum(budget) !== (settings.energyBudget || 0);
  const save = () => { setSettings({ kwhPrice: parseNum(price), energyBudget: parseNum(budget) }); setSaved(true); setTimeout(() => setSaved(false), 3000); };
  const field = (label: string, value: string, set: (v: string) => void, ph: string) => (
    <label className="block min-w-0 flex-1">
      <span className="mb-1 block text-[11.5px] text-muted">{label}</span>
      <input inputMode="decimal" value={value} onChange={(e) => set(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && dirty) save(); }} placeholder={ph}
        className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[13px] tabular-nums outline-none focus:border-[var(--accent)]" />
    </label>
  );
  const p = settings.kwhPrice || 0, b = settings.energyBudget || 0;
  return (
    <Card title={tr("Preço da energia e meta do mês")} icon={<Coins size={15} />}>
      <div className="flex gap-2">
        {field(tr("Preço do kWh ({0})", CURRENCY), price, setPrice, CURRENCY === 'BRL' ? '0,85' : '0.20')}
        {field(tr("Meta por mês ({0})", CURRENCY), budget, setBudget, CURRENCY === 'BRL' ? '50' : '15')}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button type="button" onClick={save} disabled={!dirty} className={cx('rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition', dirty ? 'accent-fill bg-[var(--accent)] text-[var(--on-accent)] hover:brightness-110' : 'cursor-default bg-[var(--surface-2)] text-muted')}>{tr("Salvar")}</button>
        <span className="text-[11.5px] text-muted">{saved ? tr("Salvo. O custo e a meta já usam estes valores.") : dirty ? tr("Clique em Salvar para guardar.") : p > 0 ? tr("Valores guardados neste computador.") : tr("O preço do kWh aparece na sua conta de luz.")}</span>
      </div>
      {p > 0 && b > 0 && hist && <div className="mt-3 border-t border-[var(--line)] pt-3"><BudgetBar hist={hist} price={p} budget={b} /></div>}
      {b > 0 && (
        <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-[12px]">
          <input type="checkbox" checked={settings.notifyEnergy !== false} onChange={(e) => setSettings({ notifyEnergy: e.target.checked })} className="accent-[var(--accent)]" />
          <span>{tr("Avisar quando o gasto do mês chegar a 80% e a 100% da meta")}</span>
        </label>
      )}
    </Card>
  );
}

/** Resumo da energia para a Visão geral do app: agora, hoje, ontem, o mês, o custo e a barra da meta. */
export function EnergySummary() {
  const { settings, go } = useApp();
  const hist = useEnergyHistory();
  const p = settings?.kwhPrice || 0, b = settings?.energyBudget || 0;
  const cost = (wh: number) => (p > 0 ? money((wh / 1000) * p) : undefined);
  const day = (k: string) => hist?.days.find((d) => d.key === k);
  const yKey = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const today = hist ? day(hist.today) : undefined, yest = day(yKey);
  const tile = (label: string, value: string, lines: (string | undefined)[]) => (
    <div className="rounded-lg border border-[var(--line)] bg-[color-mix(in_srgb,var(--surface-2)_70%,transparent)] px-3 py-2.5">
      <div className="text-[11.5px] text-muted">{label}</div>
      <div className="text-[19px] font-semibold tabular-nums leading-tight">{value}</div>
      {lines.filter(Boolean).map((l) => <div key={l} className="text-[11px] leading-snug text-muted">{l}</div>)}
    </div>
  );
  return (
    <div className="mb-5">
      <div className="mb-2.5 flex items-baseline justify-between">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold"><Zap size={16} className="text-accent" />{tr("Energia")}</h2>
        <span className="text-[12px] text-muted">{tr("Conta enquanto o CleanCode está aberto, mesmo na bandeja.")}</span>
      </div>
      <Shell onOpen={() => openEnergyTab(go)} icon={<Zap size={20} />} title={tr("Consumo de energia")}
        sub={p > 0 ? tr("Preço do kWh: {0}", money(p)) : tr("Informe o preço do kWh no painel de energia para ver o custo.")} action={tr("Abrir o painel de energia")}>
        {!hist || !hist.days.length ? (
          <p className="text-[12.5px] leading-relaxed text-muted">{tr("O CleanCode ainda não registrou o consumo. Ele conta a energia enquanto está aberto, mesmo na bandeja. No Windows, isso precisa do monitoramento avançado do Monitor de hardware.")}</p>
        ) : (<>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {tile(tr("Agora"), hist.now !== undefined ? `${num(hist.now)} W` : '—', [hist.now !== undefined && p > 0 ? tr("{0} por hora neste ritmo", money((hist.now / 1000) * p)) : tr("Consumo medido das peças")])}
            {tile(tr("Hoje"), whText(hist.todayWh), [cost(hist.todayWh), today?.peak ? tr("Pico de {0} W", num(today.peak)) : undefined])}
            {tile(tr("Ontem"), yest ? whText(yest.wh) : '—', [yest ? cost(yest.wh) : tr("Sem registro"), yest ? tr("Em {0} de registro", dur(yest.s)) : undefined])}
            {tile(tr("Este mês"), whText(hist.monthWh), [cost(hist.monthWh), hist.monthDays ? tr("Média de {0} por dia", whText(hist.monthWh / hist.monthDays)) : undefined])}
          </div>
          <div className="rounded-lg border border-[var(--line)] bg-[color-mix(in_srgb,var(--surface-2)_70%,transparent)] px-3 py-2.5">
            <div className="mb-1.5 text-[11.5px] text-muted">{tr("Meta do mês")}</div>
            {p > 0 && b > 0 ? <BudgetBar hist={hist} price={p} budget={b} /> : (
              <p className="text-[12px] leading-snug text-muted">{tr("Informe o preço do kWh e uma meta de gasto no painel de energia. Assim, você acompanha o custo e recebe um aviso antes de passar da meta.")}</p>
            )}
          </div>
        </>)}
      </Shell>
    </div>
  );
}

// ---------- outras peças: estimativa com faixas típicas ----------
// Faixas de consumo típicas de cada tipo de peça (em watts), usadas só quando a peça não informa o consumo.
const TYPICAL: Record<string, [number, number]> = { board: [15, 35], dimm: [2, 5], nvme: [2, 8], ssd: [1, 4], hdd: [4, 9], fan: [0.5, 3], pump: [4, 12] };
function OtherPartsCard({ live, info }: { live: HardwareLive | null; info: HardwareInfo | null }) {
  const { settings } = useApp();
  const [disks, setDisks] = useState<DiskDetail[] | null>(null);
  useEffect(() => { cc.hardwareDisks().then(setDisks).catch(() => setDisks([])); }, []);
  // as saídas de fan do Airflow Control, com o giro de agora (a cada 5 segundos)
  const [fanState, setFanState] = useState<FanState | null>(null);
  useEffect(() => { let alive = true; const load = () => cc.fanState().then((f) => alive && setFanState(f)).catch(() => {}); load(); const t = setInterval(load, 5000); return () => { alive = false; clearInterval(t); }; }, []);
  const outs = (fanState?.controls || []).map((f) => ({ f, cfg: settings?.fans?.[f.id], p: fanPower(f, settings?.fans?.[f.id]) })).filter((x) => x.p && x.f.rpm);
  const measured = totalWatts(live);
  const fans = (live?.live?.fans || []).filter((f) => f.rpm > 0);
  const pumps = fans.filter((f) => /pump|bomba|aio/i.test(f.name)).length;
  const dimms = (info?.memory.modules || []).filter((m) => m.formFactor !== 'onboard').length;
  const ds = (disks || []).filter((d) => d.bus !== 'USB');
  const nvme = ds.filter((d) => d.bus === 'NVMe').length, hdd = ds.filter((d) => /^(HD|HDD)$/i.test(d.media || '')).length, ssd = ds.length - nvme - hdd;
  const rows: { t: string; n: number; r: [number, number]; abs?: boolean }[] = [
    { t: tr("Placa-mãe"), n: 1, r: TYPICAL.board },
    { t: tr("Pentes de memória"), n: dimms, r: TYPICAL.dimm },
    { t: tr("SSDs NVMe"), n: nvme, r: TYPICAL.nvme },
    { t: tr("SSDs SATA"), n: ssd, r: TYPICAL.ssd },
    { t: tr("HDs"), n: hdd, r: TYPICAL.hdd },
    // com o Airflow Control, cada saída entra com a quantidade de fans e o giro dela; sem ele, a faixa típica por fan
    ...(outs.length
      ? outs.map((x) => ({ t: (x.cfg?.label || x.f.name) + (x.cfg?.pump ? ` (${tr("bomba")})` : ''), n: x.p!.count, r: [x.p!.lo, x.p!.hi] as [number, number], abs: true }))
      : [{ t: tr("Fans"), n: fans.length - pumps, r: TYPICAL.fan }, { t: tr("Bomba do watercooler"), n: pumps, r: TYPICAL.pump }]),
  ].filter((r) => r.n > 0);
  const lo = rows.reduce((a, r) => a + (r.abs ? 1 : r.n) * r.r[0], 0), hi = rows.reduce((a, r) => a + (r.abs ? 1 : r.n) * r.r[1], 0);
  // perda da fonte: uma fonte boa entrega de 87% a 92% do que tira da tomada; o resto vira calor
  const lossLo = measured !== undefined ? (measured + lo) * (1 / 0.92 - 1) : undefined, lossHi = measured !== undefined ? (measured + hi) * (1 / 0.87 - 1) : undefined;
  const range = (a: number, b: number) => (b - a < 0.15 ? `≈ ${num((a + b) / 2, b < 10 ? 1 : 0)} W` : tr("{0} a {1} W", num(a, b < 10 ? 1 : 0), num(b, b < 10 ? 1 : 0)));
  return (
    <Card title={tr("Outras peças (estimativa)")} icon={<HardDrive size={15} />} right={<span className="text-[11px] font-normal text-muted">{tr("Estas peças não têm sensor de consumo")}</span>}>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="divide-y divide-[var(--line)] text-[12.5px]">
          {rows.map((r) => (
            <div key={r.t} className="flex items-baseline justify-between gap-2 py-1.5"><span className="text-muted">{r.n > 1 ? `${r.n} × ` : ''}{r.t}</span><span className="tabular-nums">{range((r.abs ? 1 : r.n) * r.r[0], (r.abs ? 1 : r.n) * r.r[1])}</span></div>
          ))}
          {lossLo !== undefined && lossHi !== undefined && <div className="flex items-baseline justify-between gap-2 py-1.5"><span className="text-muted">{tr("Perda da fonte (de 8% a 13%)")}</span><span className="tabular-nums">{range(lossLo, lossHi)}</span></div>}
        </div>
        <div className="space-y-2 text-[12.5px]">
          <div className="flex items-baseline justify-between gap-2"><span className="text-muted">{tr("Medido pelos sensores")}</span><span className="font-semibold tabular-nums">{measured !== undefined ? `${num(measured)} W` : '—'}</span></div>
          <div className="flex items-baseline justify-between gap-2"><span className="text-muted">{tr("Outras peças")}</span><span className="font-semibold tabular-nums">{range(lo, hi)}</span></div>
          {measured !== undefined && lossLo !== undefined && lossHi !== undefined && (
            <div className="flex items-baseline justify-between gap-2 border-t border-[var(--line)] pt-2"><span className="font-medium">{tr("Total na tomada (estimativa)")}</span><span className="text-[15px] font-semibold tabular-nums" style={{ color: PWR }}>{range(measured + lo + lossLo, measured + hi + lossHi)}</span></div>
          )}
          <p className="text-[11px] leading-snug text-muted">{tr("Estas peças não informam o consumo. Os valores usam faixas típicas de cada tipo de peça e a quantidade encontrada neste computador. Para saber o valor exato, use um medidor de energia na tomada.")}{outs.length ? ' ' + tr("As fans seguem o giro de cada saída do Airflow Control, com a quantidade e a etiqueta informadas lá.") : ''}</p>
        </div>
      </div>
    </Card>
  );
}

// =====================================================================================================================
// Painel da Visão geral
// =====================================================================================================================
export function OverviewDashboard({ live, info }: { live: HardwareLive | null; info: HardwareInfo | null }) {
  const { procs } = useEnergySession(live, true);
  const L = live?.live;
  const cT = cpuTemp(live), gT = gpuTemp(live), w = totalWatts(live);
  const fans = (L?.fans || []).filter((f) => f.rpm > 0);
  const disks = sensors(live).filter((s) => s.kind === 'disk' && (s.group || 'temp') === 'temp');
  const diskT = disks.length ? Math.max(...disks.map((d) => d.value)) : live?.temps.ssd;
  const cores = live?.cores || [];
  const apps = byApp(procs);
  const topCpu = [...apps].sort((a, b) => b.cpu - a.cpu).slice(0, 5);
  const topMem = [...apps].sort((a, b) => b.mem - a.mem).slice(0, 5);
  const gpuApps = [...(L?.gpu.procs || [])].sort((a, b) => b.util - a.util).filter((g) => g.util >= 0.5).slice(0, 5);
  const vram = L?.gpu.memUsed !== undefined && L?.gpu.memTotal ? { u: L.gpu.memUsed, t: L.gpu.memTotal } : undefined;
  const temps = [
    cT !== undefined && { t: tr("Processador"), v: cT, hot: 100 },
    gT !== undefined && { t: tr("Placa de vídeo"), v: gT, hot: 105 },
    diskT !== undefined && { t: tr("Armazenamento"), v: diskT, hot: 75 },
    live?.temps.battery !== undefined && { t: tr("Bateria"), v: live.temps.battery, hot: 50 },
  ].filter(Boolean) as { t: string; v: number; hot: number }[];
  const kpis = [
    cT !== undefined && <Kpi key="ct" icon={<Cpu size={13} />} label={tr("Temperatura do processador")} value={`${Math.round(cT)} °C`} tone={tempColor(cT, 100)} sub={L?.cpuMHz ? tr("Rodando a {0}", L.cpuMHz >= 1000 ? `${num(L.cpuMHz / 1000, 2)} GHz` : `${num(L.cpuMHz)} MHz`) : undefined} />,
    gT !== undefined && <Kpi key="gt" icon={<Gpu size={13} />} label={tr("Temperatura da placa de vídeo")} value={`${Math.round(gT)} °C`} tone={tempColor(gT, 105)} sub={L?.gpu.coreMHz ? tr("Rodando a {0}", `${num(L.gpu.coreMHz)} MHz`) : undefined} />,
    w !== undefined && <Kpi key="w" icon={<Zap size={13} />} label={tr("Consumo agora")} value={`${num(w)} W`} tone={PWR} sub={S.peak ? tr("Pico de {0} W nesta sessão", num(S.peak.w)) : undefined} />,
    fans.length > 0 && <Kpi key="f" icon={<Fan size={13} />} label={tr("Fans")} value={`${num(Math.max(...fans.map((f) => f.rpm)))} RPM`} sub={fans.length === 1 ? tr("1 fan girando") : tr("{0} fans girando. Este é o giro da mais rápida.", fans.length)} />,
    vram && <Kpi key="v" icon={<MemoryStick size={13} />} label={tr("Memória da placa de vídeo")} value={`${Math.round((vram.u / vram.t) * 100)}%`} sub={tr("{0} de {1}", fmtSize(vram.u, 'auto', 1), fmtSize(vram.t, 'auto', 0))} />,
    live && <Kpi key="u" icon={<Clock size={13} />} label={tr("Ligado há")} value={dur(live.uptime)} sub={tr("Desde a última vez que o computador ligou ou reiniciou")} />,
  ].filter(Boolean);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(175px,1fr))]">{kpis}</div>
      <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(300px,1fr))]">
        {cores.length > 0 && (
          <Card title={tr("Núcleos do processador")} icon={<Cpu size={15} />} right={live ? <span className="text-[11px] font-normal text-muted">{tr("Usuário {0}% · Sistema {1}%", live.split.user, live.split.system)}</span> : undefined}>
            <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(8, cores.length)}, minmax(0, 1fr))` }}>
              {cores.map((c, i) => (
                <div key={i} title={tr("Núcleo {0}: {1}%", i + 1, Math.round(c))} className="flex h-9 items-end overflow-hidden rounded-md bg-[var(--surface-2)]">
                  <div className="w-full rounded-md transition-[height] duration-500" style={{ height: `${Math.max(4, c)}%`, background: CPU_C, opacity: 0.35 + clamp01(c / 100) * 0.65 }} />
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-muted">{tr("Cada barra é um núcleo. Quanto mais alta, mais ocupado ele está.")}</p>
          </Card>
        )}
        {temps.length > 0 && (
          <Card title={tr("Temperaturas")} icon={<Flame size={15} />}>
            <div className="space-y-2.5">
              {temps.map((t) => (
                <div key={t.t} className="text-[12.5px]">
                  <div className="mb-1 flex justify-between gap-2"><span className="text-muted">{t.t}</span><span className="font-semibold tabular-nums" style={{ color: tempColor(t.v, t.hot) }}>{Math.round(t.v)} °C</span></div>
                  <Bar k={(t.v - 20) / (t.hot - 20)} color={tempColor(t.v, t.hot)} h={5} />
                </div>
              ))}
            </div>
          </Card>
        )}
        {fans.length > 0 && (
          <Card title={tr("Fans")} icon={<Fan size={15} />}>
            <div className="space-y-2">
              {fans.slice(0, 7).map((f, i) => (
                <div key={f.name + i} className="text-[12.5px]">
                  <div className="mb-1 flex justify-between gap-2"><span className="min-w-0 truncate text-muted">{f.name}</span><span className="shrink-0 font-medium tabular-nums">{num(f.rpm)} RPM</span></div>
                  <Bar k={f.rpm / Math.max(...fans.map((x) => x.rpm), 1)} h={4} />
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title={tr("Apps que mais usam o processador")} icon={<Activity size={15} />}>
          {topCpu.length ? topCpu.map((p) => (
            <div key={p.name} className="mb-2 text-[12.5px] last:mb-0">
              <div className="mb-1 flex justify-between gap-2"><span className="min-w-0 truncate">{p.name}</span><span className="shrink-0 font-medium tabular-nums">{num(p.cpu, 1)}%</span></div>
              <Bar k={p.cpu / Math.max(1, topCpu[0].cpu)} color={CPU_C} h={4} />
            </div>
          )) : <p className="text-[12.5px] text-muted">{tr("Lendo os programas abertos…")}</p>}
        </Card>
        <Card title={tr("Apps que mais usam a memória")} icon={<MemoryStick size={15} />}>
          {topMem.length ? topMem.map((p) => (
            <div key={p.name} className="mb-2 text-[12.5px] last:mb-0">
              <div className="mb-1 flex justify-between gap-2"><span className="min-w-0 truncate">{p.name}</span><span className="shrink-0 font-medium tabular-nums">{fmtSize(p.mem, 'auto', 1)}</span></div>
              <Bar k={p.mem / Math.max(1, topMem[0].mem)} color="oklch(from var(--accent) .8 .15 calc(h + 150))" h={4} />
            </div>
          )) : <p className="text-[12.5px] text-muted">{tr("Lendo os programas abertos…")}</p>}
        </Card>
        <Card title={gpuApps.length ? tr("Apps que mais usam a placa de vídeo") : tr("Peças do computador")} icon={gpuApps.length ? <Gpu size={15} /> : <HardDrive size={15} />}>
          {gpuApps.length ? gpuApps.map((g) => (
            <div key={g.pid} className="mb-2 text-[12.5px] last:mb-0">
              <div className="mb-1 flex justify-between gap-2"><span className="min-w-0 truncate">{g.name.replace(/\.exe$/i, '')}</span><span className="shrink-0 font-medium tabular-nums">{num(g.util, 1)}%</span></div>
              <Bar k={g.util / Math.max(1, gpuApps[0].util)} color={GPU_C} h={4} />
            </div>
          )) : (
            <div className="space-y-1.5 text-[12.5px]">
              {[[tr("Processador"), info?.cpu.name], [tr("Placa de vídeo"), info?.gpus[0]?.name], [tr("Memória"), info ? `${fmtSize(info.memory.total, 'auto', 0)}${info.memory.type ? ` ${info.memory.type}` : ''}` : undefined], [tr("Placa-mãe"), info?.board.model]].filter((r) => r[1]).map(([k, v]) => (
                <div key={k}><div className="text-[11px] text-muted">{k}</div><div className="truncate font-medium">{v}</div></div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
