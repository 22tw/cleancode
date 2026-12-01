// Monitor de hardware: modelos 3D (three.js) de cada componente e monitoramento no estilo AIDA64,
// com valor atual, mínimo, máximo, média e minigráfico de cada sensor Valores medidos desde que você abriu esta tela.
// Windows: LibreHardwareMonitor (com o driver PawnIO, quando ativado). Mac: IOReport + sensores do chip.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Cpu, Gpu, MemoryStick, CircuitBoard, Zap, Thermometer, LayoutGrid, HardDrive, Download, ShieldCheck, Loader2, Fan, Check, AlertTriangle, X, ChevronDown } from 'lucide-react';
import { cc, isMac, HardwareInfo, HardwareLive, DiskDetail } from '../lib/api';
import { fmtSize } from '../lib/format';
import { Button, cx } from '../components/ui';
import { useApp } from '../lib/store';
import { PageBody } from './common';
import Viewer3D, { LiveInput } from '../hw3d/Viewer';
import { gpuModel, cpuModel, ramModel, boardModel, ssdModel, powerModel, pcModel, laptopModel } from '../hw3d/models';
import { socModel, gpuChipModel, soDimmModel, solderedMemModel, macLogicBoardModel, laptopBoardModel, onboardFlashModel } from '../hw3d/mobile';
import { t as tr, LOCALE } from '../lib/i18n';
import { AdvancedSetupModal, OPEN_ADVANCED } from '../components/AdvancedSetupModal';
import { EnergyDashboard, OverviewDashboard, EnergyBudgetCard } from './hwDash';

type Tab = 'overview' | 'cpu' | 'gpu' | 'ram' | 'board' | 'storage' | 'power' | 'sensors';
const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: tr("Visão geral"), icon: <LayoutGrid size={15} /> },
  { id: 'cpu', label: tr("Processador"), icon: <Cpu size={15} /> },
  { id: 'gpu', label: isMac ? 'GPU' : tr("Placa de vídeo"), icon: <Gpu size={15} /> },
  { id: 'ram', label: tr("Memória"), icon: <MemoryStick size={15} /> },
  { id: 'board', label: isMac ? tr("Placa lógica") : tr("Placa-mãe"), icon: <CircuitBoard size={15} /> },
  { id: 'storage', label: tr("Armazenamento"), icon: <HardDrive size={15} /> },
  { id: 'power', label: tr("Energia"), icon: <Zap size={15} /> },
  { id: 'sensors', label: tr("Sensores"), icon: <Thermometer size={15} /> },
];
const GROUP_LABEL: Record<string, string> = { temp: tr("Temperaturas"), volt: tr("Tensões"), current: tr("Correntes"), power: tr("Consumo"), clock: tr("Frequências"), load: tr("Uso"), fan: tr("Fans"), control: tr("Controle das fans"), level: 'Níveis', data: tr("Dados"), throughput: tr("Transferência"), energy: tr("Energia"), factor: tr("Fatores"), time: tr("Tempo"), limit: tr("Limites (de fábrica)") };
const GROUP_ORDER = ['temp', 'power', 'volt', 'current', 'clock', 'load', 'fan', 'control', 'level', 'data', 'throughput', 'energy', 'factor', 'time', 'limit'];
/**
 * Botão da varredura de hardware (Windows). Ele mostra se a varredura foi feita e refaz a varredura com um clique:
 * check quando ela terminou, exclamação quando alguma peça ficou com aviso ou erro, e X quando ela ainda não foi feita.
 */
function ScanButton({ live }: { live: HardwareLive | null }) {
  const adv = live?.live?.advanced;
  if (isMac || !adv?.available) return null;
  const st = adv.scan || (adv.active ? 'ok' : 'none');
  const look = {
    running: { icon: <Loader2 size={13} className="animate-spin" />, label: tr("Fazendo a varredura"), tip: tr("O CleanCode está mapeando os sensores. Se o Windows pedir permissão, clique em Sim."), cls: 'bg-[var(--accent-soft)] text-[var(--accent)]' },
    ok: { icon: <Check size={13} />, label: tr("Varredura feita"), tip: tr("Todas as peças foram mapeadas. Clique para fazer a varredura de novo."), cls: 'bg-[var(--accent-soft)] text-[var(--accent)] hover:brightness-110' },
    partial: { icon: <AlertTriangle size={13} />, label: tr("Varredura com erros"), tip: tr("A varredura terminou, mas algumas peças ficaram sem dados. Clique para ver o resultado e fazer a varredura de novo."), cls: 'bg-[color-mix(in_srgb,#f59e0b_18%,transparent)] text-[#f59e0b] hover:brightness-110' },
    none: { icon: <X size={13} />, label: tr("Varredura não feita"), tip: tr("Clique para mapear os sensores. O Windows pede a sua permissão de administrador uma vez."), cls: 'bg-[var(--accent)] text-[var(--on-accent)] hover:brightness-110' },
  }[st];
  return (
    <button disabled={st === 'running'} title={look.tip} onClick={() => window.dispatchEvent(new Event(OPEN_ADVANCED))}
      className={cx('flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold', look.cls)}>
      {look.icon}{look.label}
    </button>
  );
}
const KIND_LABEL: Record<string, string> = { cpu: tr("Processador"), gpu: isMac ? 'GPU' : tr("Placa de vídeo"), ram: tr("Memória"), board: isMac ? tr("Placa lógica") : tr("Placa-mãe"), disk: tr("Armazenamento"), battery: tr("Bateria"), psu: tr("Energia") };
const n = (v?: number, d = 1) => (v === undefined || v === null || isNaN(v) ? '—' : v.toLocaleString(LOCALE, { maximumFractionDigits: d }));
const fmtVal = (v: number | undefined, unit = '') => {
  if (v === undefined) return '—';
  if (unit === 'B/s') return `${fmtSize(v, 'auto', 1)}/s`;
  if (unit === 'MHz' && v >= 1000) return `${n(v / 1000, 2)} GHz`;
  const d = unit === 'V' || unit === 'A' ? 3 : unit === 'W' ? 1 : unit === '°C' ? 0 : 1;
  return `${n(v, d)}${unit ? ` ${unit}` : ''}`;
};
const C = { cpu: 'oklch(from var(--accent) .74 .17 calc(h + 220))', gpu: 'oklch(from var(--accent) .72 .19 calc(h + 300))', ram: 'oklch(from var(--accent) .8 .15 calc(h + 150))', pwr: 'oklch(from var(--accent) .82 .16 calc(h + 70))' };

// ---------- dados ao vivo + estatísticas da sessão ----------
interface Stat { min: number; max: number; sum: number; count: number; hist: number[] }
function useHardware(active: boolean) {
  const [info, setInfo] = useState<HardwareInfo | null>(null);
  const [live, setLive] = useState<HardwareLive | null>(null);
  const stats = useRef(new Map<string, Stat>());
  const hist = useRef<{ cpu: number[]; gpu: number[]; mem: number[]; pwr: number[] }>({ cpu: [], gpu: [], mem: [], pwr: [] });
  useEffect(() => { cc.hardwareInfo().then(setInfo).catch(() => null); }, []);
  useEffect(() => {
    if (!active) return;
    let alive = true, t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const l = await cc.hardwareLive(); if (!alive) return;
        for (const s of l.live?.sensors || []) {
          const k = `${s.kind}|${s.hw || ''}|${s.group || 'temp'}|${s.name}`;
          const st = stats.current.get(k) || { min: s.value, max: s.value, sum: 0, count: 0, hist: [] };
          st.min = Math.min(st.min, s.value); st.max = Math.max(st.max, s.value); st.sum += s.value; st.count++; st.hist = [...st.hist.slice(-59), s.value];
          stats.current.set(k, st);
        }
        const h = hist.current; const pw = totalW(l);
        h.cpu = [...h.cpu.slice(-59), l.load]; if (l.live?.gpu.util !== undefined) h.gpu = [...h.gpu.slice(-59), l.live.gpu.util]; h.mem = [...h.mem.slice(-59), l.memory.pressure]; if (pw !== undefined) h.pwr = [...h.pwr.slice(-59), pw];
        setLive(l);
      } catch { /* próxima */ }
      if (alive) t = setTimeout(tick, 1500);
    };
    tick();
    return () => { alive = false; clearTimeout(t); };
  }, [active]);
  return { info, live, stats: stats.current, hist: hist.current };
}
/** Peças que informam o consumo em watts, da que mais consome para a que menos consome. */
const powerUsers = (live: HardwareLive | null) => (live?.live?.sensors || []).filter((x) => x.group === 'power' && (x.unit ?? 'W') === 'W' && isFinite(x.value) && x.value > 0.05).sort((a, b) => b.value - a.value);
/** Consumo por peça: o maior valor de cada peça é o principal (o pacote, que já inclui as partes). As outras leituras da
 *  mesma peça, como os núcleos, já estão dentro desse valor e não entram na soma. */
function powerParts(live: HardwareLive | null) {
  const per = new Map<string, ReturnType<typeof powerUsers>>();
  for (const x of powerUsers(live)) { const k = x.hw || x.kind; const a = per.get(k); a ? a.push(x) : per.set(k, [x]); }
  return [...per.values()].map((l) => ({ main: l[0], subs: l.slice(1) })).sort((a, b) => b.main.value - a.main.value);
}
/** Consumo medido das peças: em cada peça, vale o maior valor (o do pacote, que já inclui as partes, como os núcleos), e
 *  depois as peças são somadas. O resto do computador (placa-mãe, discos, fans) não informa o consumo e fica fora da conta. */
function measuredW(live: HardwareLive | null) {
  const per = new Map<string, number>();
  for (const x of powerUsers(live)) { const k = x.hw || x.kind; per.set(k, Math.max(per.get(k) ?? 0, x.value)); }
  return per.size ? [...per.values()].reduce((a, b) => a + b, 0) : undefined;
}
/** Consumo para mostrar: o do sistema (notebooks e Mac), o da bateria ou, no desktop, a soma das peças que informam. */
const totalW = (live: HardwareLive | null) => live?.live?.power.systemW ?? (live?.live?.power.batteryW !== undefined ? Math.abs(live.live.power.batteryW) : measuredW(live));
const toLive = (live: HardwareLive | null): LiveInput => {
  const L = live?.live;
  return {
    load: (live?.load ?? 0) / 100, cores: (live?.cores || []).map((c) => c / 100), gpu: (L?.gpu.util ?? 0) / 100, fanRpm: L?.fans?.[0]?.rpm, mem: (live?.memory.pressure ?? 0) / 100,
    watts: totalW(live), battery: live?.battery ? live.battery.percent / 100 : undefined, charging: live?.battery?.charging,
    temps: { cpu: live?.temps.cpu ?? L?.sensors?.find((s) => s.kind === 'cpu' && (s.group || 'temp') === 'temp')?.value ?? 0, gpu: L?.gpu.temp ?? 0 },
  };
};

// ---------- peças ----------
function Spark({ data, color = 'var(--accent)', h = 28 }: { data: number[]; color?: string; h?: number }) {
  if (data.length < 2) return <svg className="w-full" style={{ height: h }} />;
  const w = 120, top = Math.max(...data), bot = Math.min(...data), span = top - bot || 1;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - ((v - bot) / span) * (h - 4) - 2}`).join(' L');
  return <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full" style={{ height: h }}><path d={`M${pts}`} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" /></svg>;
}
/** Lista curta do que está consumindo (para os cards de energia). */
function PowerMini({ live, max = 4 }: { live: HardwareLive | null; max?: number }) {
  const parts = powerParts(live).slice(0, max);
  if (!parts.length) return null;
  // no desktop, a linha de baixo soma as peças sem sensor e a perda da fonte; assim, as linhas fecham o total do card
  const P = live?.live?.power, other = (P?.othersW ?? 0) + (P?.lossW ?? 0);
  return (
    <div className="mt-2 space-y-0.5 border-t border-[var(--line)] pt-2">
      {parts.map(({ main: x, subs }) => (
        <div key={`${x.kind}|${x.hw}|${x.name}`} className="flex items-baseline justify-between gap-2 text-[11px]" title={[x.hw, ...subs.map((u) => tr("{0} ({1}) já está dentro deste valor", u.name, fmtVal(u.value, 'W')))].filter(Boolean).join('\n')}>
          <span className="min-w-0 truncate text-muted">{x.name}</span><span className="shrink-0 font-medium tabular-nums">{fmtVal(x.value, 'W')}</span>
        </div>
      ))}
      {other > 0 && (
        <div className="flex items-baseline justify-between gap-2 text-[11px]" title={tr("Estimativa: outras peças {0} e perda da fonte {1}. A placa-mãe, as memórias, os discos e as fans não têm sensor de consumo.", fmtVal(P?.othersW ?? 0, 'W'), fmtVal(P?.lossW ?? 0, 'W'))}>
          <span className="min-w-0 text-muted">{tr("Outros componentes")}</span><span className="shrink-0 font-medium tabular-nums">{fmtVal(other, 'W')}</span>
        </div>
      )}
    </div>
  );
}
function Metric({ label, value, sub, data, color = 'var(--accent)', extra }: { label: string; value: React.ReactNode; sub?: React.ReactNode; data?: number[]; color?: string; extra?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
      <div className="flex items-center gap-2 text-[12px] text-muted"><span className="h-2 w-2 rounded-full" style={{ background: color, boxShadow: `0 0 8px ${color}` }} />{label}</div>
      <div className="mt-1 text-[22px] font-semibold tabular-nums tracking-tight">{value}</div>
      {sub && <div className="text-[11.5px] text-muted">{sub}</div>}
      {data && <div className="mt-1.5"><Spark data={data} color={color} /></div>}
      {extra}
    </div>
  );
}
function Spec({ title, rows }: { title?: string; rows: [string, React.ReactNode][] }) {
  const r = rows.filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== '—');
  if (!r.length) return null;
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
      {title && <div className="border-b border-[var(--line)] px-4 py-2.5 text-[13px] font-semibold">{title}</div>}
      <div className="divide-y divide-[var(--line)]">{r.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-4 px-4 py-2 text-[13px]"><span className="text-muted">{k}</span><span className="text-right font-medium tabular-nums">{v}</span></div>)}</div>
    </div>
  );
}
/** Card de energia: os dados da energia à esquerda e, à direita, o que está consumindo watts agora (do maior para o menor). */
function PowerSpec({ live, rows }: { live: HardwareLive | null; rows: [string, React.ReactNode][] }) {
  const r = rows.filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== '—');
  const parts = powerParts(live);
  // no desktop, entram também a estimativa das peças sem sensor e a perda da fonte, que fazem parte do total
  const P = live?.live?.power;
  const est = [P?.othersW ? { k: tr("Outras peças (estimativa)"), v: P.othersW } : null, P?.lossW ? { k: tr("Perda da fonte (estimativa)"), v: P.lossW } : null].filter(Boolean) as { k: string; v: number }[];
  const top = Math.max(parts[0]?.main.value || 1, ...est.map((e) => e.v));
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
      <div className="divide-y divide-[var(--line)]">
        {r.map(([k, v]) => <div key={k} className="px-4 py-2 text-[13px]"><div className="text-[11.5px] text-muted">{k}</div><div className="font-medium tabular-nums">{v}</div></div>)}
      </div>
      <div className="border-l border-[var(--line)]">
        <div className="px-4 pb-1 pt-2.5 text-[11.5px] font-semibold text-muted">{tr("Consumindo agora")}</div>
        {parts.length ? (
          <div className="space-y-2.5 px-4 pb-3 pt-1">
            {parts.map(({ main: x, subs }) => (
              <div key={`${x.kind}|${x.hw}|${x.name}`} title={[x.hw || x.name, ...subs.map((u) => tr("{0} ({1}) já está dentro deste valor", u.name, fmtVal(u.value, 'W')))].join('\n')}>
                <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                  <span className="min-w-0 truncate">{x.name}</span>
                  <span className="shrink-0 font-semibold tabular-nums">{fmtVal(x.value, 'W')}</span>
                </div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-[var(--surface-2)]"><div className="h-full rounded-full" style={{ width: `${Math.max(3, (x.value / top) * 100)}%`, background: C.pwr }} /></div>
                {/* as partes de cada peça (como os núcleos, já dentro do valor da peça) ficam só na dica: a linha aparecia e
                    sumia conforme o sensor informava ou não, e o bloco mudava de altura o tempo todo */}
              </div>
            ))}
            {est.map((e) => (
              <div key={e.k} title={tr("Estas peças não têm sensor de consumo. O valor vem das faixas típicas do card Outras peças, na aba Energia.")}>
                <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                  <span className="min-w-0 text-muted">{e.k}</span>
                  <span className="shrink-0 font-semibold tabular-nums">{fmtVal(e.v, 'W')}</span>
                </div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-[var(--surface-2)]"><div className="h-full rounded-full opacity-60" style={{ width: `${Math.max(3, (e.v / top) * 100)}%`, background: C.pwr }} /></div>
              </div>
            ))}
          </div>
        ) : <div className="px-4 pb-3 text-[12px] leading-snug text-muted">{isMac ? tr("Nenhuma peça informou o consumo agora.") : tr("Nenhuma peça informou o consumo. Com o monitoramento avançado, o processador também aparece aqui.")}</div>}
      </div>
    </div>
  );
}
/** Sensores que são de energia: consumo, tensão, corrente, energia gasta e os limites de consumo (em watts). */
const isEnergySensor = (s: { group?: string; unit?: string }) => ['power', 'volt', 'current', 'energy'].includes(s.group || 'temp') || (s.group === 'limit' && (s.unit === 'W' || s.unit === 'A' || s.unit === 'V'));
/** Tabela de sensores no estilo AIDA64: agrupada, com atual/mín/máx/média e minigráfico. */
function SensorTable({ live, stats, kinds, title = 'Sensores', firstOpen, only }: { live: HardwareLive | null; stats: Map<string, Stat>; kinds?: string[]; title?: string; firstOpen?: string; only?: (s: NonNullable<NonNullable<HardwareLive['live']>['sensors']>[number]) => boolean }) {
  const list = (live?.live?.sensors || []).filter((s) => (!kinds || kinds.includes(s.kind)) && (!only || only(s)));
  const groups = useMemo(() => {
    const g = new Map<string, typeof list>();
    for (const s of list) { const k = s.group || 'temp'; const a = g.get(k); a ? a.push(s) : g.set(k, [s]); }
    return [...g.entries()].sort((a, b) => GROUP_ORDER.indexOf(a[0]) - GROUP_ORDER.indexOf(b[0]));
  }, [list]);
  // cada grupo abre e fecha; sem escolha guardada, só o primeiro grupo começa aberto
  const openKey = `cc.hw.open.${(kinds || ['all']).join(',')}`;
  const [opened, setOpened] = useState<string[] | null>(() => { try { const v = JSON.parse(localStorage.getItem(openKey) || 'null'); return Array.isArray(v) ? v : null; } catch { return null; } });
  const first = firstOpen && groups.some(([k]) => k === firstOpen) ? firstOpen : groups[0]?.[0];
  const isOpen = (g: string) => (opened ? opened.includes(g) : g === first);
  const toggle = (g: string) => {
    const cur = opened ?? (first ? [first] : []);
    const next = cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g];
    setOpened(next); try { localStorage.setItem(openKey, JSON.stringify(next)); } catch { /* */ }
  };
  if (!list.length) return <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 text-center text-[13px] text-muted">{tr("Nenhum sensor disponível para este componente")}{!isMac ? tr(" sem o monitoramento avançado") : ''}.</div>;
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
      <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-2.5"><span className="text-[13px] font-semibold">{title}</span><span className="text-[11px] text-muted">{tr("Valores medidos desde que você abriu esta tela")}</span></div>
      <table className="w-full table-fixed text-[12.5px]">
        <thead><tr className="text-left text-[11px] uppercase tracking-wider text-muted"><th className="px-4 py-1.5 font-medium">{tr("Sensor")}</th><th className="w-[92px] px-2 text-right font-medium">{tr("Atual")}</th><th className="w-[84px] px-2 text-right font-medium">{tr("Mín.")}</th><th className="w-[84px] px-2 text-right font-medium">{tr("Máx.")}</th><th className="w-[84px] px-2 text-right font-medium">{tr("Média")}</th><th className="w-[130px] px-4 font-medium">{tr("Histórico")}</th></tr></thead>
        <tbody>
          {groups.map(([g, rows]) => (
            <React.Fragment key={g}>
              <tr className="cursor-pointer select-none border-t border-[var(--line)] hover:brightness-110" onClick={() => toggle(g)} aria-expanded={isOpen(g)}>
                <td colSpan={6} className="bg-[var(--surface-2)] px-4 py-2">
                  <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                    <ChevronDown size={13} className={cx('shrink-0 transition-transform', !isOpen(g) && '-rotate-90')} />
                    <span className="flex-1">{GROUP_LABEL[g] || g}</span>
                    <span className="rounded-full bg-[var(--surface)] px-1.5 text-[10.5px] font-medium normal-case tracking-normal text-muted tabular-nums">{rows.length}</span>
                  </div>
                </td>
              </tr>
              {isOpen(g) && rows.map((s) => {
                const st = stats.get(`${s.kind}|${s.hw || ''}|${s.group || 'temp'}|${s.name}`);
                const unit = s.unit ?? '°C';
                const hot = (s.group || 'temp') === 'temp' && s.value >= 85;
                return (
                  <tr key={`${s.hw}|${s.name}|${g}`} className="border-t border-[var(--line)] hover:bg-[var(--hover)]">
                    <td className="px-4 py-1.5"><div className="truncate font-medium">{s.name}</div>{s.hw && <div className="truncate text-[11px] text-muted">{s.hw}</div>}</td>
                    <td className={cx('px-2 text-right font-semibold tabular-nums', hot && 'text-[var(--danger)]')}>{fmtVal(s.value, unit)}</td>
                    <td className="px-2 text-right tabular-nums text-muted">{fmtVal(st?.min ?? s.min, unit)}</td>
                    <td className="px-2 text-right tabular-nums text-muted">{fmtVal(st?.max ?? s.max, unit)}</td>
                    <td className="px-2 text-right tabular-nums text-muted">{fmtVal(st ? st.sum / st.count : undefined, unit)}</td>
                    <td className="px-4"><Spark data={st?.hist || []} color={hot ? 'var(--danger)' : 'var(--accent)'} h={22} /></td>
                  </tr>
                );
              })}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function AdvancedBanner({ live }: { live: HardwareLive | null }) {
  const adv = live?.live?.advanced;
  // a ativação (e a reativação) é feita pelo popup de ativação; este aviso fica só para a leitura que travou
  if (isMac || !adv || adv.cpuBlocked !== 'crash') return null;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] p-4">
      <ShieldCheck size={22} className="shrink-0 text-[var(--accent)]" />
      <div className="min-w-0 flex-1 text-[13px]">
        <div className="font-semibold">{tr("A leitura do processador travou neste PC")}</div>
        <div className="text-muted">{tr("Os sensores do processador ficaram de fora para não travar as outras leituras. O CleanCode tenta de novo amanhã.")}</div>
      </div>
      <button onClick={() => cc.hardwareReport()} className="flex shrink-0 items-center gap-2 rounded-lg border border-[var(--line)] px-3.5 py-2 text-[13px] font-semibold hover:bg-[var(--hover)]">{tr("Enviar relatório")}</button>
    </div>
  );
}
/** Caixa do 3D. Todas as abas usam a mesma coluna ao lado (360 px) e a mesma altura (600 px), então a caixa tem sempre
 *  o mesmo tamanho. A coluna ao lado ocupa a mesma altura: o último card dela estica até o fim da caixa (SIDE), então
 *  não sobra espaço vazio embaixo de nenhum dos dois. Em telas estreitas, a coluna vai para baixo do 3D, e a caixa fica
 *  com 440 px. */
const SIDE = 'flex flex-col gap-3 [&>*:last-child]:flex-1';
function Stage({ build, buildKey, live, kind, name }: { build: () => any; buildKey: string; live: LiveInput; kind: string; name?: string }) {
  // caixa com borda: o 3D fica todo dentro dela. Antes, ele vazava por trás das abas e sumia com desfoque, o que pesava
  // na placa de vídeo (ver createViewer em hw3d/core)
  return (
    <div className="relative isolate flex flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)]">
      <Viewer3D build={build} buildKey={buildKey} live={live} height="auto" className="min-h-[440px] flex-1 xl:min-h-[600px]" />
      {/* o degradê atrás do título deixa o texto legível quando a câmera passa perto de uma peça clara */}
      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-[var(--surface)] via-[color-mix(in_srgb,var(--surface)_70%,transparent)] to-transparent px-4 pb-10 pt-3">
        <div className="text-[12px] font-semibold uppercase tracking-wider text-muted">{kind}</div>
        <div className="text-[18px] font-semibold">{name || tr("Modelo não informado")}</div>
      </div>
    </div>
  );
}

// ---------- marca e nome de cada peça, para o título da caixa do 3D ----------
const BRANDS: [RegExp, string][] = [
  [/asustek|^asus\b/i, 'ASUS'], [/micro-?star|^msi\b/i, 'MSI'], [/gigabyte/i, 'Gigabyte'], [/asrock/i, 'ASRock'], [/advanced micro devices|^amd\b/i, 'AMD'],
  [/^intel/i, 'Intel'], [/nvidia/i, 'NVIDIA'], [/^dell/i, 'Dell'], [/hewlett|^hp\b/i, 'HP'], [/lenovo/i, 'Lenovo'], [/^apple/i, 'Apple'], [/^acer/i, 'Acer'],
  [/samsung/i, 'Samsung'], [/kingston/i, 'Kingston'], [/corsair/i, 'Corsair'], [/g\.?skill/i, 'G.Skill'], [/crucial|micron/i, 'Crucial'], [/hynix/i, 'SK hynix'],
  [/western digital|^wdc?\b/i, 'WD'], [/teamgroup|team group/i, 'TeamGroup'], [/adata/i, 'ADATA'],
];
/** Nome curto da marca: "ASUSTeK COMPUTER INC." vira "ASUS". Valores de fábrica sem sentido (por exemplo, "To Be Filled
 *  By O.E.M.") e códigos numéricos do fabricante da memória ficam de fora. */
function brandOf(s?: string) {
  const t = (s || '').trim();
  if (!t || /to be filled|default string|system manufacturer|unknown|^o\.?e\.?m/i.test(t) || /^[0-9a-f]{4,}$/i.test(t)) return '';
  for (const [re, b] of BRANDS) if (re.test(t)) return b;
  return t.replace(/\b(inc|corporation|corp|co|ltd|technology|computer)\b\.?,?/gi, '').replace(/\s+/g, ' ').trim();
}
/** Junta a marca e o nome, sem repetir a marca quando o nome já começa com ela. */
function withBrand(brand: string, name?: string) {
  const n = (name || '').trim();
  if (!brand) return n;
  if (!n) return brand;
  return n.toLowerCase().includes(brand.toLowerCase()) ? n : `${brand} ${n}`;
}

/** Liberar memória. Windows: rápido (programas do usuário) ou completo (também a memória em espera, com administrador). */
function FreeMemoryCard() {
  const [busy, setBusy] = useState<'' | 'quick' | 'deep'>('');
  const [msg, setMsg] = useState('');
  const run = async (deep: boolean) => {
    setBusy(deep ? 'deep' : 'quick'); setMsg('');
    try { setMsg((await cc.freeMemory(deep)).message); } catch { setMsg(tr("Não foi possível liberar a memória")); }
    setBusy('');
  };
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="sm" loading={busy === 'quick'} disabled={!!busy} icon={<MemoryStick size={14} />} onClick={() => run(false)}>{tr("Liberar memória")}</Button>
        {!isMac && <Button size="sm" loading={busy === 'deep'} disabled={!!busy} onClick={() => run(true)}>{tr("Completa (administrador)")}</Button>}
      </div>
      <div className="mt-2 text-[12px] text-muted">{msg || (isMac ? tr("Libera a memória que os apps não estão usando. O macOS pede a sua senha.") : tr("Libera a memória que os programas reservaram e não estão usando."))}</div>
    </div>
  );
}

// ---------- modelo 3D de cada peça conforme a máquina ----------
// Mac (Apple Silicon): CPU, GPU e memória ficam no mesmo chip; a placa é a placa lógica do MacBook.
// Notebook Windows: processador soldado (BGA) com GPU integrada, GPU dedicada como chip na placa,
// memória SO-DIMM ou soldada, placa-mãe de notebook. Desktop Windows: peças de PC (soquete, placa de vídeo, DIMM).
const DGPU = /nvidia|geforce|quadro|rtx|gtx|radeon\s*(rx|pro)|radeon\s*\d{3,4}m|arc\s*a\d/i;
function machineProfile(info: HardwareInfo | null, laptop: boolean) {
  const appleSi = isMac && !/intel/i.test(info?.cpu.arch || '');
  const vendor: 'intel' | 'amd' = /amd|ryzen/i.test(info?.cpu.name || '') ? 'amd' : 'intel';
  const mods = info?.memory.modules || [];
  const dg = info?.gpus.find((g) => DGPU.test(g.name || ''));
  const dgpu = !isMac && !!dg;
  const soldered = laptop && !isMac && (mods.some((x) => x.formFactor === 'onboard') || /^LP/i.test(info?.memory.type || '')) && !mods.some((x) => x.formFactor === 'sodimm');
  const memChips = /max|ultra/i.test(info?.board.chip || info?.cpu.name || '') ? 4 : 2;
  const total = info?.memory.total || 0;
  const memLabel = total ? fmtSize(total / memChips, 'auto', 0) : '';
  const gddr = dg?.vram ? Math.max(2, Math.min(8, Math.round(dg.vram / 2 ** 31))) : 4;
  const apple = (highlight: 'cpu' | 'gpu' | 'mem') => socModel({ vendor: 'apple', pCores: info?.cpu.pCores, eCores: info?.cpu.eCores, gpuCores: info?.gpus[0]?.cores, memChips, memLabel, highlight });
  const x86 = (highlight: 'cpu' | 'gpu') => socModel({ vendor, cores: info?.cpu.cores, highlight });
  // o processador do soquete da placa-mãe é o mesmo da aba Processador
  const cpuInfo = { name: (info?.cpu.name || 'Processador').replace(/\(R\)|\(TM\)|CPU|@.*$/gi, '').replace(/\s+/g, ' ').trim(), sub: info?.cpu.arch, cores: info?.cpu.cores };
  return {
    key: `${appleSi ? 'asi' : isMac ? 'imac' : laptop ? 'nb' : 'pc'}-${dgpu}-${soldered}-${mods.length}-${info?.cpu.cores || 0}-${info?.gpus[0]?.cores || 0}`,
    cpu: (name: string) => (appleSi ? apple('cpu') : laptop || isMac ? x86('cpu') : cpuModel({ name, sub: info?.cpu.arch, cores: info?.cpu.cores })),
    gpu: () => (appleSi ? apple('gpu') : dgpu ? (laptop ? gpuChipModel({ memChips: gddr }) : gpuModel()) : x86('gpu')),
    ram: () => (appleSi ? apple('mem') : laptop || isMac ? (soldered || isMac ? solderedMemModel({ chips: 4, label: total ? fmtSize(total / 4, 'auto', 0) : '' }) : soDimmModel({ count: Math.max(1, mods.length) })) : ramModel({ count: Math.max(1, mods.length || 2) })),
    board: () => (appleSi ? macLogicBoardModel({ pro: /pro|max/i.test(`${info?.board.system || ''} ${info?.board.chip || ''}`), pCores: info?.cpu.pCores, eCores: info?.cpu.eCores, gpuCores: info?.gpus[0]?.cores, memChips, memLabel })
      : laptop || isMac ? laptopBoardModel({ vendor, cores: info?.cpu.cores, dgpu, sodimm: mods.length, soldered: soldered || isMac })
      : boardModel({ sticks: mods.length || 2, dimms: Math.max(2, info?.memory.slots || 4), cpu: cpuInfo })),
  };
}

// ---------- página ----------
export default function Hardware() {
  const { page } = useApp();
  const [tab, setTab] = useState<Tab>(() => { const v = sessionStorage.getItem('cc.hw.tab') as Tab | null; if (v) sessionStorage.removeItem('cc.hw.tab'); return v || 'overview'; });
  // a Visão geral do app pode pedir para abrir uma aba (por exemplo, a Energia)
  useEffect(() => { const on = (e: Event) => { const v = (e as CustomEvent).detail as Tab; if (v) { setTab(v); sessionStorage.removeItem('cc.hw.tab'); } }; window.addEventListener('cc-hw-tab', on); return () => window.removeEventListener('cc-hw-tab', on); }, []);
  const { info, live, stats, hist } = useHardware(page === 'hardware');
  const L = live?.live;
  const lv = toLive(live);
  const laptop = isMac ? info?.board.chassis !== 'desktop' : info?.board.chassis === 'laptop' || !!live?.battery;
  const watts = lv.watts;
  // no Windows, o "consumo do sistema" é a soma do processador e da placa de vídeo, e não o computador inteiro
  const pwFromParts = watts !== undefined && (!isMac || (L?.power.systemW === undefined && L?.power.batteryW === undefined));
  const m = machineProfile(info, laptop);
  const cpuShort = (info?.cpu.name || 'Processador').replace(/\(R\)|\(TM\)|CPU|@.*$/gi, '').replace(/\s+/g, ' ').trim();
  // títulos das caixas do 3D: marca e nome de cada peça
  const boardName = withBrand(brandOf(info?.board.manufacturer), info?.board.model);
  const mainGpu = info?.gpus.find((g) => DGPU.test(g.name || '')) || info?.gpus[0];
  const psuName = live?.live?.sensors?.find((x) => x.kind === 'psu' && x.hw)?.hw;
  return (
    <PageBody>
      <div className="relative z-10 flex items-center gap-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><CircuitBoard size={22} /></div>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">{tr("Monitor de hardware")}</h1>
          <p className="truncate text-[13px] text-muted">{info ? [info.board.system || info.board.model, cpuShort, tr("{0} de RAM", fmtSize(info.memory.total, 'auto', 0)), info.gpus[0]?.name].filter(Boolean).join(' · ') : tr("Lendo o hardware…")}</p>
        </div>
        <ScanButton live={live} />
        <AdvancedSetupModal live={live} />
      </div>
      {/* abas e aviso ficam por cima do 3D, que vaza para cima delas em fade */}
      <div className="relative z-10 mt-4 inline-flex flex-wrap gap-1 rounded-xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--surface)_70%,transparent)] p-1 backdrop-blur-md">
        {TABS.map((t) => <button key={t.id} onClick={() => setTab(t.id)} className={cx('flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors', tab === t.id ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'text-muted hover:bg-[var(--hover)] hover:text-[var(--fg)]')}>{t.icon}{t.label}</button>)}
      </div>
      <div className="relative z-10 mt-4"><AdvancedBanner live={live} /></div>
      <div key={tab} className="anim-fade-in mt-4 space-y-4">
        {tab === 'overview' && (
          <>
          <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
            <Stage build={() => (isMac ? laptopModel({ mac: true }) : laptop ? laptopModel({}) : pcModel({ sticks: info?.memory.modules.length || 2, cpu: { name: cpuShort, sub: info?.cpu.arch, cores: info?.cpu.cores } }))} buildKey={`dev-${isMac}-${laptop}-${info?.memory.modules.length || 0}`} live={lv}
              kind={isMac ? tr("Mac") : laptop ? tr("Notebook") : tr("Computador")} name={isMac || laptop ? withBrand(brandOf(info?.board.manufacturer), info?.board.system) : boardName} />
            <div className={SIDE}>
              <Metric label={tr("Processador")} value={`${live?.load ?? '—'} %`} sub={[L?.cpuMHz ? fmtVal(L.cpuMHz, 'MHz') : '', live?.temps.cpu !== undefined ? `${Math.round(live.temps.cpu)} °C` : ''].filter(Boolean).join(' · ')} data={hist.cpu} color={C.cpu} />
              <Metric label={tr("Placa de vídeo")} value={L?.gpu.util !== undefined ? `${L.gpu.util} %` : '—'} sub={L?.gpu.temp !== undefined || L?.gpu.coreMHz ? [L?.gpu.coreMHz ? fmtVal(L.gpu.coreMHz, 'MHz') : '', L?.gpu.temp !== undefined ? `${Math.round(L.gpu.temp)} °C` : ''].filter(Boolean).join(' · ') : info?.gpus[0]?.name} data={hist.gpu} color={C.gpu} />
              <Metric label={tr("Memória")} value={`${live?.memory.pressure ?? '—'} %`} sub={live ? tr("{0} de {1}", fmtSize(live.memory.used, 'auto', 1), fmtSize(live.memory.total, 'auto', 0)) : ''} data={hist.mem} color={C.ram} />
              <Metric label={tr("Energia")} value={watts !== undefined ? `${n(watts)} W` : '—'} sub={live?.battery ? tr("Bateria {0}%{1}", live.battery.percent, live.battery.charging ? ' · carregando' : '') : L?.power.othersW ? tr("Na tomada, com as peças sem sensor") : pwFromParts ? tr("Soma das peças que informam o consumo") : tr("Na tomada")} data={hist.pwr} color={C.pwr} extra={<PowerMini live={live} />} />
            </div>
          </div>
          <OverviewDashboard live={live} info={info} />
          </>
        )}
        {tab === 'cpu' && (
          <>
            <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
              <Stage build={() => m.cpu(cpuShort)} buildKey={`cpu-${m.key}-${cpuShort}`} live={lv} kind={tr("Processador")} name={cpuShort.replace(/^\d+(st|nd|rd|th) Gen\s+/i, '')} />
              <div className={SIDE}>
                <Metric label={tr("Carga total")} value={`${live?.load ?? '—'} %`} sub={live ? tr("Usuário {0}% · Sistema {1}%", live.split.user, live.split.system) : ''} data={hist.cpu} color={C.cpu} />
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
                  <div className="mb-2 text-[12px] text-muted">{tr("Carga por núcleo")}</div>
                  <div className="grid grid-cols-4 gap-1.5">{(live?.cores || []).map((c, i) => <div key={i} className="rounded-md p-1.5 text-center" style={{ background: `color-mix(in srgb, var(--accent) ${8 + c * 0.8}%, var(--surface-2))` }}><div className="text-[10px] text-muted">{info?.cpu.pCores ? (i >= (info.cpu.eCores || 0) ? 'P' : 'E') : 'N'}{i}</div><div className="text-[12px] font-semibold tabular-nums">{c}%</div></div>)}</div>
                </div>
              </div>
            </div>
            <div className="grid gap-4 xl:grid-cols-[360px_1fr]">
              <Spec title={tr("Especificações")} rows={[[tr("Modelo"), info?.cpu.name], [tr("Arquitetura"), info?.cpu.arch], [tr("Núcleos e threads"), info ? `${info.cpu.cores} / ${info.cpu.threads}` : undefined], [tr("Núcleos de desempenho"), info?.cpu.pCores], [tr("Núcleos de eficiência"), info?.cpu.eCores], [tr("Frequência atual"), L?.cpuMHz ? fmtVal(L.cpuMHz, 'MHz') : undefined], [tr("Frequência máxima"), info?.cpu.maxMHz ? fmtVal(info.cpu.maxMHz, 'MHz') : undefined], ['Cache L2', info?.cpu.l2 ? fmtSize(info.cpu.l2, 'auto', 0) : undefined], ['Cache L3', info?.cpu.l3 ? fmtSize(info.cpu.l3, 'auto', 0) : undefined], [tr("Ligado há"), live ? `${Math.floor(live.uptime / 86400)} d ${Math.floor((live.uptime % 86400) / 3600)} h` : undefined]]} />
              <SensorTable live={live} stats={stats} kinds={['cpu']} title={tr("Sensores do processador")} />
            </div>
          </>
        )}
        {tab === 'gpu' && (
          <>
            <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
              <Stage build={m.gpu} buildKey={`gpu-${m.key}`} live={lv} kind={tr("Placa de vídeo")} name={withBrand(brandOf(mainGpu?.vendor), mainGpu?.name)} />
              <div className={SIDE}>
                <Metric label={tr("Uso da GPU")} value={L?.gpu.util !== undefined ? `${L.gpu.util} %` : '—'} sub={L?.gpu.temp !== undefined ? `${Math.round(L.gpu.temp)} °C` : undefined} data={hist.gpu} color={C.gpu} />
                {(L?.gpu.coreMHz || L?.gpu.memMHz) ? <Metric label={tr("Frequência da GPU")} value={L?.gpu.coreMHz ? fmtVal(L.gpu.coreMHz, 'MHz') : '—'} sub={L?.gpu.memMHz ? tr("Memória de vídeo: {0}", `${Math.round(L.gpu.memMHz).toLocaleString(LOCALE)} MHz`) : undefined} /> : null}
                <Metric label={tr("Memória de vídeo em uso")} value={L?.gpu.memUsed ? fmtSize(L.gpu.memUsed, 'auto', 1) : '—'} sub={L?.gpu.memTotal ? tr("de {0}", fmtSize(L.gpu.memTotal, 'auto', 0)) : undefined} />
                {L?.gpu.procs?.length ? <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5"><div className="mb-1.5 text-[12px] text-muted">{tr("Apps que mais usam a placa de vídeo")}</div>{L.gpu.procs.map((p) => <div key={p.pid} className="flex justify-between py-0.5 text-[13px]"><span className="truncate">{p.name}</span><span className="tabular-nums text-muted">{n(p.util)} %</span></div>)}</div> : null}
              </div>
            </div>
            <div className="grid gap-4 xl:grid-cols-[360px_1fr]">
              <Spec title={tr("Especificações")} rows={[...((info?.gpus || []).flatMap((g, i) => [[`GPU ${i + 1}`, g.name], [tr("Fabricante"), g.vendor], [tr("Núcleos"), g.cores], [isMac ? tr("Gráficos") : 'API', g.api], ['Driver', g.driver], [tr("Memória de vídeo"), g.vram ? fmtSize(g.vram, 'auto', 0) : isMac ? tr("unificada com a RAM") : undefined]] as [string, any][])), ...((info?.displays || []).map((d, i) => [`Tela ${i + 1}`, `${d.name}${d.resolution ? ` · ${d.resolution}` : ''}`] as [string, string]))]} />
              <SensorTable live={live} stats={stats} kinds={['gpu']} title={isMac ? tr("Sensores da GPU") : tr("Sensores da placa de vídeo")} />
            </div>
          </>
        )}
        {tab === 'ram' && (
          <>
            <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
              <Stage build={m.ram} buildKey={`ram-${m.key}`} live={lv} kind={tr("Memória")} name={info ? withBrand(brandOf(info.memory.manufacturer), [fmtSize(info.memory.total, 'auto', 0), info.memory.type, info.memory.speed ? `${info.memory.speed} MT/s` : ''].filter(Boolean).join(' ')) : undefined} />
              <div className={SIDE}>
                <Metric label={tr("Em uso")} value={live ? `${fmtSize(live.memory.used, 'auto', 1)}` : '—'} sub={live ? tr("de {0} · pressão {1}%", fmtSize(live.memory.total, 'auto', 0), live.memory.pressure) : ''} data={hist.mem} color={C.ram} />
                {(L?.ramMHz || info?.memory.speed) && !isMac ? <Metric label={tr("Frequência da memória")} value={`${Math.round(L?.ramMHz ?? info!.memory.speed! / 2).toLocaleString(LOCALE)} MHz`} sub={tr("{0} MT/s agora. Num PC de mesa, a RAM fica no perfil XMP ou EXPO e só varia junto com o clock base da placa-mãe.", Math.round((L?.ramMHz ?? info!.memory.speed! / 2) * 2))} /> : null}
                <FreeMemoryCard />
                {live?.memoryDetail && <Spec rows={[['Apps (ativa)', fmtSize(live.memoryDetail.active, 'auto', 1)], [tr("Fixa"), fmtSize(live.memoryDetail.wired, 'auto', 1)], [tr("Comprimida"), live.memoryDetail.compressed ? fmtSize(live.memoryDetail.compressed, 'auto', 1) : undefined], [tr("Disponível"), fmtSize(live.memoryDetail.available, 'auto', 1)], ['Swap', live.memoryDetail.swapTotal ? tr("{0} de {1}", fmtSize(live.memoryDetail.swapUsed, 'auto', 1), fmtSize(live.memoryDetail.swapTotal, 'auto', 1)) : undefined]]} />}
              </div>
            </div>
            <div className="grid gap-4 xl:grid-cols-[360px_1fr]">
              <Spec title={tr("Módulos")} rows={[[tr("Tipo"), info?.memory.type], [tr("Velocidade"), info?.memory.speed ? `${info.memory.speed} MT/s` : undefined], [tr("Fabricante"), info?.memory.manufacturer], ['Slots', info ? (isMac ? tr("memória unificada no chip") : `${info.memory.modules.length}${info.memory.slots ? ` de ${info.memory.slots}` : ''} ocupados`) : undefined], ...(!isMac ? (info?.memory.modules || []).map((m, i) => [m.slot || `Slot ${i + 1}`, `${fmtSize(m.size, 'auto', 0)}${m.speed ? ` · ${m.speed} MT/s` : ''}${m.manufacturer ? ` · ${m.manufacturer}` : ''}${m.part ? ` · ${m.part}` : ''}`] as [string, string]) : [])]} />
              <SensorTable live={live} stats={stats} kinds={['ram']} title={tr("Sensores da memória")} />
            </div>
          </>
        )}
        {tab === 'board' && (
          <>
            <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
              <Stage build={m.board} buildKey={`board-${m.key}`} live={lv} kind={isMac ? tr("Placa lógica") : tr("Placa-mãe")} name={isMac ? withBrand('Apple', info?.board.system) : boardName} />
              <Spec title={tr("Placa")} rows={[[tr("Computador"), info?.board.system], [tr("Fabricante"), info?.board.manufacturer], [isMac ? tr("Identificador do modelo") : tr("Modelo da placa"), info?.board.model], [isMac ? tr("Número do modelo") : tr("Revisão"), info?.board.version], [isMac ? 'Chip' : tr("Processador"), info?.board.chip || info?.cpu.name], [isMac ? 'Firmware (iBoot)' : 'BIOS', info?.board.firmware], [tr("Data do firmware"), info?.board.firmwareDate], [tr("Memória"), info ? `${fmtSize(info.memory.total, 'auto', 0)}${info.memory.type ? ` ${info.memory.type}` : ''}` : undefined], [tr("Slots de memória"), !isMac && info?.memory.slots ? info.memory.slots : undefined]]} />
            </div>
            <SensorTable live={live} stats={stats} kinds={['board']} title={isMac ? tr("Sensores da placa") : tr("Sensores da placa-mãe (tensões e fans)")} />
          </>
        )}
        {tab === 'storage' && <StorageTab live={live} stats={stats} />}
        {tab === 'power' && (
          <>
            <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
              <Stage build={() => powerModel({ laptop })} buildKey={`power-${laptop}`} live={lv} kind={laptop ? tr("Bateria e carregador") : tr("Fonte de alimentação")} name={psuName || (laptop ? withBrand(brandOf(info?.board.manufacturer), info?.board.system) : tr("A fonte não informa a marca e o modelo"))} />
              <div className={SIDE}>
                <Metric label={L?.power.othersW ? tr("Consumo na tomada (estimativa)") : pwFromParts ? tr("Consumo medido das peças") : L?.power.systemW !== undefined ? tr("Consumo do sistema") : tr("Potência da bateria")} value={watts !== undefined ? `${n(watts)} W` : '—'} sub={L?.power.othersW ? tr("Os sensores medem o processador e a placa de vídeo. A placa-mãe, as memórias, os discos, as fans e a perda da fonte entram por estimativa.") : pwFromParts ? tr("A placa-mãe, os discos e as fans não informam o consumo e ficam fora da conta.") : undefined} data={hist.pwr} color={C.pwr} />
                <PowerSpec live={live} rows={[[tr("Carregador"), L?.power.adapterW ? `${L.power.adapterW} W` : live?.battery ? (live.battery.plugged ? 'conectado' : 'desconectado') : tr("fonte de alimentação")], [L?.power.batteryW !== undefined && L.power.batteryW < 0 ? tr("Saindo da bateria") : tr("Entrando na bateria"), L?.power.batteryW !== undefined ? `${n(Math.abs(L.power.batteryW))} W` : undefined], [tr("Tensão da bateria"), L?.power.voltage ? `${n(L.power.voltage, 2)} V` : undefined], [tr("Corrente"), L?.power.current !== undefined ? `${n(L.power.current, 2)} A` : undefined], [tr("Carga"), live?.battery ? `${live.battery.percent}%` : undefined], [tr("Capacidade máxima"), live?.batteryHealth?.maxCapacity !== undefined ? `${live.batteryHealth.maxCapacity}%` : undefined], [tr("Ciclos"), live?.batteryHealth?.cycles], [tr("Plano de energia"), L?.power.plan]]} />
                <EnergyBudgetCard />
              </div>
            </div>
            <EnergyDashboard live={live} info={info} />
            <SensorTable live={live} stats={stats} kinds={['psu', 'battery', 'cpu', 'gpu']} title={tr("Consumo, tensões e correntes")} firstOpen="power" only={isEnergySensor} />
          </>
        )}
        {tab === 'sensors' && <SensorsTab live={live} stats={stats} />}
      </div>
    </PageBody>
  );
}

function StorageTab({ live, stats }: { live: HardwareLive | null; stats: Map<string, Stat> }) {
  const [disks, setDisks] = useState<DiskDetail[] | null>(null);
  const [sel, setSel] = useState(0);
  useEffect(() => { let alive = true; const load = () => cc.hardwareDisks().then((d) => alive && setDisks(d)).catch(() => alive && setDisks([])); load(); const t = setInterval(load, 15000); return () => { alive = false; clearInterval(t); }; }, []);
  const d = disks?.[sel];
  const kind = !d ? 'nvme' : d.bus === 'USB' ? 'usb' : d.media === 'HD' || d.media === 'HDD' ? 'hdd' : d.bus === 'NVMe' ? (isMac ? 'onboard' : 'nvme') : 'sata';
  if (!disks) return <div className="flex justify-center py-10"><Loader2 className="animate-spin text-muted" /></div>;
  if (!disks.length) return <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 text-center text-[13px] text-muted">{tr("Nenhum disco encontrado.")}</div>;
  return (
    <>
      <div className="flex flex-wrap gap-2">{disks.map((x, i) => <button key={x.id + i} onClick={() => setSel(i)} className={cx('flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-[13px]', i === sel ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--hover)]')}><HardDrive size={15} /><span><span className="block font-medium">{x.name}</span><span className="block text-[11px] text-muted">{[x.bus, x.size ? fmtSize(x.size, 'auto', 0) : ''].filter(Boolean).join(' · ')}</span></span></button>)}</div>
      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <Stage build={() => (kind === 'onboard' ? onboardFlashModel({ label: d?.size ? fmtSize(d.size / 2, 'auto', 0) : '', chips: 2 }) : ssdModel({ kind, label: d?.model || d?.name }))} buildKey={`ssd-${sel}-${kind}`} live={{ disk: 0.4 }} kind={kind === 'hdd' ? tr("Disco rígido") : kind === 'usb' ? tr("Disco externo") : 'SSD'} name={withBrand(brandOf(d?.model || d?.name), d?.model || d?.name)} />
        <div className={SIDE}>
          <Metric label={tr("Saúde")} value={d?.healthPct !== undefined ? `${d.healthPct} %` : d?.health || '—'} sub={d?.health && d.healthPct !== undefined ? d.health : undefined} />
          <Metric label={tr("Temperatura")} value={d?.temp !== undefined ? `${Math.round(d.temp)} °C` : '—'} sub={d?.needsAdmin && !isMac ? tr("Para ver a saúde do disco (SMART), ative o monitoramento avançado.") : undefined} />
        </div>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Spec title={tr("Unidade")} rows={[[tr("Modelo"), d?.model], ['Firmware', d?.firmware], ['Interface', d?.bus], [tr("Tipo"), d?.media], [tr("Capacidade"), d?.size ? fmtSize(d.size, 'auto', 1) : undefined], ['Link', d?.link], ['TRIM', d?.trim === undefined ? undefined : d.trim ? tr("Ativado") : tr("Desativado")]]} />
        <Spec title="SMART" rows={[[tr("Estado"), d?.health], [tr("Vida útil restante"), d?.healthPct !== undefined ? `${d.healthPct}%` : undefined], [tr("Horas ligado"), d?.powerOnHours !== undefined ? `${n(d.powerOnHours, 0)} h` : undefined], [tr("Ciclos de energia"), d?.powerCycles], [tr("Dados gravados"), d?.written ? fmtSize(d.written, 'auto', 1) : undefined], [tr("Dados lidos"), d?.read ? fmtSize(d.read, 'auto', 1) : undefined], [tr("Desligamentos inesperados"), d?.unsafeShutdowns], [tr("Erros de mídia"), d?.mediaErrors], [tr("Reserva disponível"), d?.spare !== undefined ? `${d.spare}%` : undefined]]} />
      </div>
      {d?.partitions?.length ? <Spec title={tr("Partições e volumes")} rows={d.partitions.map((p) => [`${p.name}${p.mount && !p.mount.startsWith('/') ? ` · ${p.mount}` : ''}`, `${fmtSize(p.size, 'auto', 1)}${p.fs ? ` · ${p.fs}` : ''}${p.mount?.startsWith('/') ? ` · ${p.mount}` : ''}`] as [string, string])} /> : null}
      <SensorTable live={live} stats={stats} kinds={['disk']} title={tr("Sensores dos discos")} />
    </>
  );
}

function SensorsTab({ live, stats }: { live: HardwareLive | null; stats: Map<string, Stat> }) {
  const temps = (live?.live?.sensors || []).filter((s) => (s.group || 'temp') === 'temp');
  const byKind = new Map<string, number>();
  for (const s of temps) byKind.set(s.kind, Math.max(byKind.get(s.kind) ?? -Infinity, s.value));
  const fans = live?.live?.fans || [];
  const exportCsv = () => {
    const rows = [[tr("Componente"), 'Hardware', tr("Grupo"), 'Sensor', tr("Atual"), tr("Mínimo"), tr("Máximo"), tr("Média"), tr("Unidade")]];
    for (const s of live?.live?.sensors || []) { const st = stats.get(`${s.kind}|${s.hw || ''}|${s.group || 'temp'}|${s.name}`); rows.push([KIND_LABEL[s.kind] || s.kind, s.hw || '', GROUP_LABEL[s.group || 'temp'] || s.group || '', s.name, String(s.value), String(st?.min ?? ''), String(st?.max ?? ''), st ? String(st.sum / st.count) : '', s.unit ?? '°C']); }
    const blob = new Blob(['﻿' + rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `cleancode-sensores-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const tile = (k: string, label: string, icon: React.ReactNode) => {
    const v = byKind.get(k); const has = v !== undefined && isFinite(v);
    const hue = has ? Math.max(0, Math.min(1, (v! - 30) / 65)) : 0;
    const col = has ? `hsl(${(1 - hue) * 220}, 90%, 55%)` : 'var(--line)';
    return (
      <div className="relative overflow-hidden rounded-xl border border-[var(--line)] p-4" style={{ background: has ? `radial-gradient(120% 120% at 50% 100%, color-mix(in srgb, ${col} 35%, transparent), var(--surface) 70%)` : 'var(--surface)' }}>
        <div className="flex items-center gap-2 text-[12px] text-muted">{icon}{label}</div>
        <div className="mt-1 text-[26px] font-semibold tabular-nums" style={{ color: has ? col : undefined }}>{has ? `${Math.round(v!)} °C` : '—'}</div>
        {!has && k === 'cpu' && live?.live?.advanced?.cpuBlocked && <div className="mt-1 text-[11.5px] leading-snug text-muted">{live.live.advanced.cpuBlocked === 'crash' ? tr("A leitura travou neste PC.") : live.live.advanced.cpuBlocked === 'nodata' ? tr("Os sensores avançados não estão respondendo.") : tr("Precisa do monitoramento avançado.")}</div>}
      </div>
    );
  };
  return (
    <>
      <div className="flex items-center justify-between">
        <div className="text-[14px] font-semibold">{tr("Mapa térmico")}</div>
        <button onClick={exportCsv} className="flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-1.5 text-[12px] font-semibold hover:bg-[var(--hover)]"><Download size={13} />{tr("Exportar CSV")}</button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tile('cpu', tr("Processador"), <Cpu size={14} />)}{tile('gpu', tr("Placa de vídeo"), <Gpu size={14} />)}{tile('ram', tr("Memória"), <MemoryStick size={14} />)}
        {tile('board', isMac ? tr("Placa lógica") : tr("Placa-mãe"), <CircuitBoard size={14} />)}{tile('disk', tr("Armazenamento"), <HardDrive size={14} />)}{tile('battery', tr("Bateria"), <Zap size={14} />)}
      </div>
      <AdvancedBanner live={live} />
      {live?.live?.needsAdmin && !live.live.advanced?.active && <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-[12.5px] text-muted">{live.live.needsAdmin}</div>}
      {fans.length > 0 && <div className="flex flex-wrap gap-2">{fans.map((f) => <span key={f.name} className="flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-[12.5px]"><Fan size={13} className="text-[var(--accent)]" />{f.name}<b className="tabular-nums">{f.rpm} {tr("RPM")}</b></span>)}</div>}
      <SensorTable live={live} stats={stats} title={tr("Todos os sensores")} />
    </>
  );
}
