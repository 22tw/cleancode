// Resumo do hardware e das fans na Visão geral, logo abaixo dos discos. São dois cartões: o do Monitor de hardware mostra o
// uso e a temperatura do processador, da placa de vídeo e da memória, com o gráfico do último minuto; o do Airflow Control
// mostra uma fan girando na velocidade da mais rápida, quantas fans estão girando, o modo de cada uma e os avisos. Clicar
// em um cartão abre a tela dele.
import React, { useEffect, useId, useRef, useState } from 'react';
import { Activity, AlertTriangle, ArrowRight, CheckCircle2, Cpu, Fan, ShieldAlert } from 'lucide-react';
import { cc, isMac, FanState, HardwareInfo, HardwareLive } from '../lib/api';
import { useApp } from '../lib/store';
import { useAlerts } from '../lib/alerts';
import { fmtSize } from '../lib/format';
import { cx } from './ui';
import { t, LOCALE } from '../lib/i18n';

const HIST = 45; // leituras guardadas para o gráfico (a cada 2 segundos, um minuto e meio)

/** Lê de tempos em tempos enquanto a janela está visível. */
function usePoll<T>(read: () => Promise<T>, ms: number, enabled = true, onValue?: (v: T) => void): T | null {
  const [v, setV] = useState<T | null>(null);
  const cb = useRef(onValue); cb.current = onValue;
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = () => { if (!document.hidden) read().then((x) => { if (alive) { setV(x); cb.current?.(x); } }).catch(() => {}); };
    load();
    const id = setInterval(load, ms);
    return () => { alive = false; clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms, enabled]);
  return v;
}

const heat = (c?: number) => (c === undefined ? 'var(--muted)' : c >= 85 ? 'var(--danger)' : c >= 75 ? 'var(--warn)' : 'var(--ok, #3ddc97)');
const cardBg = 'linear-gradient(150deg, color-mix(in srgb, var(--accent) 11%, var(--surface)), var(--surface) 62%)';
const badgeBg = 'linear-gradient(135deg, var(--accent), color-mix(in srgb, var(--accent) 55%, #000))';

export function HardwareSummary() {
  const { go, settings } = useApp();
  const alerts = useAlerts();
  const [hist, setHist] = useState<{ cpu: number[]; gpu: number[] }>({ cpu: [], gpu: [] });
  const live = usePoll<HardwareLive>(() => cc.hardwareLive(), 2000, true, (l) => setHist((h) => ({
    cpu: [...h.cpu, l.load ?? 0].slice(-HIST),
    gpu: [...h.gpu, l.live?.gpu.util ?? 0].slice(-HIST),
  })));
  const [info, setInfo] = useState<HardwareInfo | null>(null);
  useEffect(() => { cc.hardwareInfo().then(setInfo).catch(() => {}); }, []);
  const fans = usePoll<FanState | null>(() => cc.fanState(), 3000, !isMac);

  return (
    <div className="mb-5">
      <div className="mb-2.5 flex items-baseline justify-between">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold"><Activity size={16} className="text-accent" />{t("Hardware e Airflow")}</h2>
        <span className="text-[12px] text-muted">{t("Os valores mudam ao vivo, a cada 2 segundos.")}</span>
      </div>
      <div className={cx('grid gap-3', !isMac && 'lg:grid-cols-[1.25fr_1fr]')}>
        <HardwareCard live={live} info={info} hist={hist} lines={alerts.get('hardware') || []} onOpen={() => go('hardware')} />
        {!isMac && <AirflowCard fans={fans} cfg={settings?.fans} lines={alerts.get('fans') || []} onOpen={() => go('fans')} />}
      </div>
    </div>
  );
}

// ---------- cartão do Monitor de hardware ----------
function HardwareCard({ live, info, hist, lines, onOpen }: { live: HardwareLive | null; info: HardwareInfo | null; hist: { cpu: number[]; gpu: number[] }; lines: string[]; onOpen: () => void }) {
  const L = live?.live;
  const cpuTemp = live?.temps.cpu ?? L?.sensors?.find((s) => s.kind === 'cpu' && (s.group || 'temp') === 'temp')?.value;
  const gpuTemp = L?.gpu.temp ?? live?.temps.gpu;
  const adv = L?.advanced;
  const ghz = L?.cpuMHz ? (L.cpuMHz >= 1000 ? `${(L.cpuMHz / 1000).toLocaleString(LOCALE, { maximumFractionDigits: 2 })} GHz` : `${Math.round(L.cpuMHz)} MHz`) : '—';
  const names = [info?.cpu.name, info?.gpus[0]?.name].filter(Boolean).join(' · ');
  return (
    <Shell onOpen={onOpen} icon={<Cpu size={20} />} title={t("Monitor de hardware")} sub={names || t("Lendo as peças do computador.")} action={t("Abrir o Monitor de hardware")}>
      <div className="grid grid-cols-3 gap-2">
        <Ring label={t("Processador")} pct={live ? live.load : null} temp={cpuTemp} />
        <Ring label={t("Placa de vídeo")} pct={L?.gpu.util ?? (live ? 0 : null)} temp={gpuTemp} />
        <Ring label={t("Memória")} pct={live ? live.memory.pressure : null} note={live ? t("{0} de {1}", fmtSize(live.memory.used, 'auto', 1), fmtSize(live.memory.total, 'auto', 0)) : undefined} />
      </div>
      <div className="rounded-lg border border-[var(--line)] bg-[color-mix(in_srgb,var(--surface-2)_70%,transparent)] px-3 pb-1.5 pt-2">
        <div className="flex items-center justify-between text-[11.5px] text-muted">
          <span>{t("Uso no último minuto e meio")}</span>
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[var(--accent)]" />{t("Processador")}</span>
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#7aa2ff]" />{t("Placa de vídeo")}</span>
          </span>
        </div>
        <Area series={[{ data: hist.gpu, color: '#7aa2ff' }, { data: hist.cpu, color: 'var(--accent)' }]} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Fact label={t("Frequência")} value={ghz} />
        <Fact label={t("Consumo")} value={L?.power.systemW ? `${Math.round(L.power.systemW)} W` : '—'} />
        <Fact label={t("Ligado há")} value={live ? `${Math.floor(live.uptime / 86400)} d ${Math.floor((live.uptime % 86400) / 3600)} h` : '—'} />
      </div>
      <Status lines={lines} ok={isMac ? t("O CleanCode está lendo os sensores do Mac.") : adv?.active ? t("O monitoramento avançado está ligado e lê todos os sensores.") : t("Você vê os sensores básicos. Para ver todos, ligue o monitoramento avançado no Monitor de hardware.")} />
    </Shell>
  );
}

// ---------- cartão do Airflow Control ----------
function AirflowCard({ fans, cfg, lines, onOpen }: { fans: FanState | null; cfg?: Record<string, { mode: string; label?: string }>; lines: string[]; onOpen: () => void }) {
  const list = fans?.controls || [];
  const spinning = list.filter((c) => (c.rpm ?? 0) > 0).length;
  const fastest = Math.max(0, ...list.map((c) => c.rpm ?? 0));
  const modes = (['curve', 'fixed', 'auto'] as const).map((m) => ({ m, n: list.filter((c) => (cfg?.[c.id]?.mode ?? 'auto') === m).length }));
  const modeName = { curve: t("Curva"), fixed: t("Velocidade fixa"), auto: t("Automático") };
  const modeColor = { curve: 'var(--accent)', fixed: '#7aa2ff', auto: 'color-mix(in srgb, var(--fg) 28%, transparent)' };
  const sub = !fans ? t("Lendo as fans.") : !fans.available ? t("Nenhuma fan controlável encontrada.") : t("{0} fans encontradas", list.length);
  return (
    <Shell onOpen={onOpen} icon={<Fan size={20} />} title={t("Airflow Control")} sub={sub} action={t("Abrir o Airflow Control")}>
      {fans === null ? <div className="skeleton h-40 rounded-lg" /> : !fans.available ? (
        <p className="text-[12.5px] text-muted">{t("O CleanCode não encontrou neste PC nenhuma fan que ele consiga controlar.")}</p>
      ) : !fans.active ? (
        <p className="text-[12.5px] text-muted">{t("O controle das fans ainda não está ligado. Abra o Airflow Control para ligar o controle e escolher a velocidade de cada fan.")}</p>
      ) : (
        <>
          {fans.emergency && (
            <div className="flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-[12px] text-danger"><ShieldAlert size={14} className="mt-0.5 shrink-0" />{t("A proteção de temperatura está ligada. Por isso, todas as fans estão a 100% até a temperatura baixar.")}</div>
          )}
          <div className="flex items-center gap-4">
            <Rotor rpm={fastest} />
            <div className="min-w-0 flex-1">
              <div className="text-[11.5px] text-muted">{t("Fans girando")}</div>
              <div className="tnum text-[26px] font-semibold leading-tight text-fg">{spinning}<span className="text-[15px] font-medium text-muted"> / {list.length}</span></div>
              <div className="text-[11.5px] text-muted">{fastest > 0 ? t("A mais rápida está a {0} RPM.", Math.round(fastest).toLocaleString(LOCALE)) : t("Nenhuma fan está girando agora.")}</div>
              {/* modos: uma barra dividida pela quantidade de fans em cada modo */}
              <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--fg)_9%,transparent)]">
                {modes.map(({ m, n }) => n > 0 && <div key={m} style={{ width: `${(n / list.length) * 100}%`, background: modeColor[m] }} />)}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted">
                {modes.map(({ m, n }) => <span key={m} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: modeColor[m] }} />{modeName[m]} <b className="tnum font-semibold text-fg">{n}</b></span>)}
              </div>
            </div>
          </div>
          <div className="space-y-1.5">
            {list.slice(0, 4).map((c) => (
              <div key={c.id} className="grid grid-cols-[minmax(0,1fr)_88px_68px] items-center gap-3 text-[12px]">
                <span className="break-words text-fg">{cfg?.[c.id]?.label || c.name}</span>
                <div className="h-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--fg)_9%,transparent)]"><div className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-700" style={{ width: `${fastest ? ((c.rpm ?? 0) / fastest) * 100 : 0}%` }} /></div>
                <span className="tnum text-right text-muted">{c.rpm !== undefined ? `${Math.round(c.rpm)} RPM` : c.pct !== undefined ? `${Math.round(c.pct)} %` : '—'}</span>
              </div>
            ))}
            {list.length > 4 && <div className="text-[11.5px] text-muted">{t("Mais {0} fans aparecem no Airflow Control.", list.length - 4)}</div>}
          </div>
          <Status lines={lines} ok={t("Todas as fans estão seguindo o que você pediu.")} />
        </>
      )}
    </Shell>
  );
}

// ---------- peças ----------
/** Contêiner dos cards da Visão geral (também usado pelo card de energia, em hwDash.tsx). */
export function Shell({ icon, title, sub, action, onOpen, children }: { icon: React.ReactNode; title: string; sub: string; action: string; onOpen: () => void; children: React.ReactNode }) {
  return (
    <div role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}
      className="group relative flex cursor-pointer flex-col gap-3.5 overflow-hidden rounded-xl border border-line p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-accent hover:shadow-lg"
      style={{ background: cardBg, animation: 'fade-up .3s both' }}>
      <div className="card-sheen pointer-events-none absolute inset-0 opacity-0 transition-opacity group-hover:opacity-100" />
      <div className="relative flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--on-accent)] shadow-md" style={{ background: badgeBg }}>{icon}</div>
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold text-fg">{title}</div>
          <div className="break-words text-[12px] text-muted">{sub}</div>
        </div>
        <span className="flex shrink-0 items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-1 text-[12px] font-semibold text-[var(--on-accent)] shadow-sm transition-transform group-hover:translate-x-0.5">{action} <ArrowRight size={12} /></span>
      </div>
      <div className="relative flex flex-1 flex-col gap-3.5">{children}</div>
    </div>
  );
}

/** Anel de uso com a porcentagem no meio e a temperatura (ou uma nota) embaixo. O anel muda direto para o valor novo:
 *  antes, ele deslizava por 0,8 segundo a cada leitura, e a janela era redesenhada quase o tempo todo. */
function Ring({ label, pct, temp, note }: { label: string; pct: number | null; temp?: number; note?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const r = 30, C = 2 * Math.PI * r, v = Math.max(0, Math.min(100, pct ?? 0));
  const tone = temp !== undefined ? heat(temp) : undefined;
  return (
    <div className="flex flex-col items-center gap-1 rounded-lg border border-[var(--line)] bg-[color-mix(in_srgb,var(--surface-2)_70%,transparent)] px-2 py-2.5">
      <div className="relative h-[78px] w-[78px]">
        <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90">
          <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--accent)" /><stop offset="1" stopColor="color-mix(in srgb, var(--accent) 45%, #fff)" /></linearGradient></defs>
          <circle cx="38" cy="38" r={r} fill="none" stroke="color-mix(in srgb, var(--fg) 9%, transparent)" strokeWidth="6" />
          <circle cx="38" cy="38" r={r} fill="none" stroke={`url(#${id})`} strokeWidth="6" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - v / 100)}
            style={{ filter: 'drop-shadow(0 0 4px color-mix(in srgb, var(--accent) 55%, transparent))' }} />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          {pct === null ? <span className="skeleton h-4 w-8 rounded" /> : <span className="tnum text-[17px] font-semibold text-fg">{Math.round(v)}<span className="text-[11px] text-muted">%</span></span>}
        </div>
      </div>
      <div className="text-center text-[12px] font-medium text-fg">{label}</div>
      {temp !== undefined
        ? <span className="tnum rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ color: tone, background: `color-mix(in srgb, ${tone} 14%, transparent)` }}>{Math.round(temp)} °C</span>
        : <span className="text-center text-[11px] text-muted">{note ?? t("Sem temperatura")}</span>}
    </div>
  );
}

/** Gráfico de área com uma ou mais séries de 0 a 100. */
function Area({ series }: { series: { data: number[]; color: string }[] }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const w = 300, h = 46;
  const path = (d: number[]) => d.map((v, i) => `${(i / (HIST - 1)) * w + (HIST - d.length) * (w / (HIST - 1))},${h - (Math.min(100, v) / 100) * (h - 3) - 1.5}`).join(' L');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="mt-1 block h-[46px] w-full">
      <defs>{series.map((s, i) => <linearGradient key={i} id={`${id}${i}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.color} stopOpacity=".35" /><stop offset="1" stopColor={s.color} stopOpacity="0" /></linearGradient>)}</defs>
      {[0.25, 0.5, 0.75].map((g) => <line key={g} x1="0" x2={w} y1={h * g} y2={h * g} stroke="var(--line)" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />)}
      {series.map((s, i) => s.data.length > 1 && (
        <g key={i}>
          <path d={`M${path(s.data)} L${w},${h} L${(HIST - s.data.length) * (w / (HIST - 1))},${h} Z`} fill={`url(#${id}${i})`} />
          <path d={`M${path(s.data)}`} fill="none" stroke={s.color} strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </g>
      ))}
    </svg>
  );
}

/** Fan desenhada que gira na velocidade da fan mais rápida. O giro passa pelo controle de ritmo (classe paced-anim, ver
 *  lib/ambient.ts): 30 passos por segundo, e não um em cada quadro do monitor. Com 30 passos, uma volta mais rápida que
 *  0,7 segundo faria as 7 pás parecerem girar para trás; por isso, a volta mais rápida mostrada leva 0,7 segundo. */
function Rotor({ rpm }: { rpm: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const dur = rpm > 0 ? Math.max(0.7, Math.min(3, 1400 / rpm)) : 0;
  return (
    <div className="relative h-[104px] w-[104px] shrink-0">
      <div className="absolute inset-2 rounded-full" style={{ background: 'radial-gradient(circle, color-mix(in srgb, var(--accent) 22%, transparent), transparent 70%)' }} />
      <svg viewBox="-52 -52 104 104" className="relative h-full w-full">
        <defs><linearGradient id={id} x1="0" y1="-1" x2="0" y2="1"><stop offset="0" stopColor="color-mix(in srgb, var(--accent) 70%, #fff)" /><stop offset="1" stopColor="color-mix(in srgb, var(--accent) 70%, #000)" /></linearGradient></defs>
        <rect x="-50" y="-50" width="100" height="100" rx="14" fill="var(--surface-2)" stroke="var(--line)" />
        {[[-41, -41], [41, -41], [-41, 41], [41, 41]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="3" fill="var(--surface)" stroke="var(--line)" />)}
        <circle r="44" fill="var(--surface)" stroke="var(--line)" />
        <g className="paced-anim" style={dur ? { animation: `spin ${dur}s linear infinite`, transformOrigin: '0 0' } : undefined}>
          {Array.from({ length: 7 }, (_, i) => (
            <path key={i} transform={`rotate(${(360 / 7) * i})`} d="M0,-11 C10,-14 22,-26 17,-40 C9,-41 1,-30 -3,-12 Z" fill={`url(#${id})`} opacity=".95" />
          ))}
          <circle r="12" fill="color-mix(in srgb, var(--accent) 40%, var(--surface))" stroke="var(--accent)" strokeWidth="1.2" />
        </g>
        <circle r="4" fill="var(--accent)" />
      </svg>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[var(--line)] bg-[color-mix(in_srgb,var(--surface-2)_70%,transparent)] px-3 py-1.5">
      <div className="text-[11px] text-muted">{label}</div>
      <div className="tnum text-[14px] font-semibold text-fg">{value}</div>
    </div>
  );
}

/** Os avisos da tela, com um triângulo vermelho, ou uma frase dizendo que está tudo certo. */
function Status({ lines, ok }: { lines: string[]; ok: string }) {
  if (lines.length) return (
    <ul className="mt-auto space-y-1 rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,var(--line))] bg-[color-mix(in_srgb,var(--danger)_7%,transparent)] px-3 py-2">
      {lines.slice(0, 2).map((l) => <li key={l} className="flex items-start gap-2 text-[12px] text-fg"><AlertTriangle size={13} className="mt-0.5 shrink-0 text-danger" />{l}</li>)}
      {lines.length > 2 && <li className="pl-5 text-[11.5px] text-muted">{t("Há mais {0} avisos na tela.", lines.length - 2)}</li>}
    </ul>
  );
  return <div className="mt-auto flex items-start gap-2 text-[12px] text-muted"><CheckCircle2 size={13} className="mt-0.5 shrink-0 text-accent" />{ok}</div>;
}
