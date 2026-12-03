// Ventoinhas (Windows): velocidade fixa ou curva pela temperatura para cada ventoinha que aceita controle.
// Quem aplica é a tarefa de administrador do monitoramento avançado (helper cc-lhm). O app só grava o pedido e renova
// a cada 3 segundos (ver electron/platform/win32/fans.ts). Proteções: 100% a partir de 90 °C, modo automático quando o
// app fecha ou para de renovar o pedido, e modo automático quando a placa não obedece ao comando.
//
// Layout: topo com degradê e resumo; cartões pequenos (um por ventoinha, com o anel de velocidade); painel de edição
// da ventoinha escolhida (modo, velocidade fixa, curva, bomba e teste).
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ShieldCheck, AlertTriangle, Loader2, FlaskConical, Pencil, Check, Info, Thermometer, Cpu, Gpu, Droplets, Plus, Minus, ChevronDown, Sparkles, Wand2, Bot, Fan } from 'lucide-react';
import { FanWizard } from './FanWizard';
import { FanHelp } from './FanHelp';
import { setAlert, fanAlert } from '../lib/alerts';
import { cc, FanConfig, FanControlInfo, FanRival, FanState, FanTempSource, FanTune } from '../lib/api';
import { fanPower } from '../lib/fanPower';
import { useApp } from '../lib/store';
import { PageBody } from './common';
import { Button, Select, cx } from '../components/ui';
import { OPEN_ADVANCED } from '../components/AdvancedSetupModal';
import { GpuHero, GpuTileArt, useGpuCard } from '../components/GpuArt';
import { FanSpinner, FanTrioHero } from '../components/FanArt';
import { PumpArt } from '../components/PumpArt';
import { t as tr, LOCALE } from '../lib/i18n';

type Points = [number, number][];
type Mode = FanConfig['mode'];
const PUMP_MIN = 60;
const PRESETS: { id: string; label: string; points: Points }[] = [
  { id: 'quiet', label: tr("Silenciosa"), points: [[30, 20], [50, 30], [70, 55], [85, 100]] },
  { id: 'balanced', label: tr("Equilibrada"), points: [[30, 30], [50, 45], [70, 70], [85, 100]] },
  { id: 'performance', label: tr("Desempenho"), points: [[30, 45], [50, 60], [65, 85], [80, 100]] },
];
const T_MIN = 20, T_MAX = 100;
/** Até onde a barreira do Zero RPM pode ir. Nas placas AMD, quem para a fan é o driver, e ele só para abaixo de uma
 *  temperatura da própria placa: acima dela, a fan gira na velocidade mínima mesmo com o Zero RPM ligado. O processo
 *  principal mede esse limite em cada placa (zeroMax; ver fans.ts). Nas outras fans, o limite é 85 °C. */
const zeroMaxOf = (fan: FanControlInfo) => fan.zeroMax ?? (fan.id.startsWith('/gpu-amd/') ? 55 : 85);
// segunda cor dos degradês: a cor de destaque girada no círculo de cores (a mesma técnica do Monitor de hardware)
// segunda cor dos degradês: a própria cor de destaque, um pouco mais clara (mesmo tom e mesma saturação)
// (com uma cor de destaque cinza ou branca, o degradê fica no mesmo tom, em vez de virar rosa)
const ACC2 = 'oklch(from var(--accent) calc(l + 0.08) c h)';
const fmt = (v: number | undefined | null, d = 0) => (v === undefined || v === null || isNaN(v) ? '—' : v.toLocaleString(LOCALE, { maximumFractionDigits: d }));
function interp(pts: Points, t: number) {
  if (!pts.length) return 0;
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a, pa] = pts[i - 1], [b, pb] = pts[i]; return b - a <= 0 ? pb : pa + ((pb - pa) * (t - a)) / (b - a); }
  return pts[pts.length - 1][1];
}
/** Temperatura que guia a curva quando você ainda não escolheu: a do processador para a placa-mãe, a da própria placa de vídeo para ela. */
function defaultSource(fan: FanControlInfo, temps: FanTempSource[]) {
  if (fan.kind === 'gpu') return (temps.find((t) => t.kind === 'gpu' && fan.hw.startsWith(t.hw) && t.name === 'GPU Core') || temps.find((t) => t.kind === 'gpu'))?.id;
  return (temps.find((t) => t.kind === 'cpu' && /package|tctl/i.test(t.name)) || temps.find((t) => t.kind === 'cpu') || temps[0])?.id;
}
/** Nome mostrado: o apelido que você deu ou o nome da biblioteca ("Fan #2"). Com apelido, o nome da biblioteca fica embaixo. */
const fanName = (fan: FanControlInfo, cfg?: FanConfig) => cfg?.label || fan.name;
const fanSub = (fan: FanControlInfo, cfg?: FanConfig) => (cfg?.label ? `${fan.name}, ${fan.hw}` : fan.hw);
const kindLabel =(k: FanControlInfo['kind']) => (k === 'gpu' ? tr("Placa de vídeo") : k === 'board' ? tr("Placa-mãe") : k === 'cooler' ? tr("Refrigeração") : tr("Outras fans"));

// ---------- estado das ventoinhas (consulta a cada 1,5 segundo enquanto a tela está aberta) ----------
function useFans(active: boolean) {
  const [state, setState] = useState<FanState | null>(null);
  const ref = useRef<FanState | null>(null);
  useEffect(() => {
    if (!active) return;
    let alive = true, t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try { const s = await cc.fanState(); if (alive && s) { ref.current = s; setState(s); } } catch { /* próxima */ }
      // a cada 0,75 s: a velocidade nova aparece logo depois que o programa dos sensores grava a leitura
      if (alive) t = setTimeout(tick, 750);
    };
    tick();
    return () => { alive = false; clearTimeout(t); };
  }, [active]);
  return { state, ref };
}

// ---------- ícone da ventoinha: sete pás curvas em volta do eixo, dentro de um círculo com o anel de velocidade ----------
function FanGlyph({ size, spin, gid }: { size: number; spin: number; gid: string }) {
  const blades = Array.from({ length: 7 }, (_, i) => (i * 360) / 7);
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={spin ? { animation: `spin ${spin}s linear infinite` } : undefined} aria-hidden>
      <defs>
        <linearGradient id={`${gid}-blade`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="1" stopColor={ACC2} />
        </linearGradient>
      </defs>
      {blades.map((a) => (
        <path key={a} transform={`rotate(${a} 50 50)`} fill={`url(#${gid}-blade)`} opacity={0.92}
          stroke="var(--surface)" strokeWidth="1.2" d="M46.3 38.6 C45 28 48 15 56.1 6.4 Q67 4 75.9 14.4 C69 24 61 31 53.7 38.6 Z" />
      ))}
      <circle cx="50" cy="50" r="13" fill="var(--surface)" stroke={`url(#${gid}-blade)`} strokeWidth="3" />
      <circle cx="50" cy="50" r="3.5" fill="var(--accent)" />
    </svg>
  );
}
function FanDial({ size, pct, rpm, tone = 'ok', dim }: { size: number; pct?: number; rpm?: number; tone?: 'ok' | 'warn' | 'danger'; dim?: boolean }) {
  const gid = useId().replace(/:/g, '');
  const r = 46, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct ?? 0));
  const spin = rpm && rpm > 0 ? Math.max(0.3, Math.min(3, 1400 / rpm)) : 0;
  const stroke = tone === 'danger' ? 'var(--danger)' : tone === 'warn' ? 'var(--warn)' : `url(#${gid}-ring)`;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <defs>
          <linearGradient id={`${gid}-ring`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={ACC2} /><stop offset="1" stopColor="var(--accent)" /></linearGradient>
          <radialGradient id={`${gid}-disc`} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="color-mix(in srgb, var(--accent) 22%, var(--surface))" /><stop offset="1" stopColor="var(--surface)" /></radialGradient>
        </defs>
        <circle cx="50" cy="50" r="40" fill={`url(#${gid}-disc)`} />
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--line)" strokeWidth="5" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={stroke} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(c * p) / 100} ${c}`} style={{ transition: 'stroke-dasharray .6s cubic-bezier(.2,.8,.2,1)' }} />
      </svg>
      <div className={cx('absolute inset-0 flex items-center justify-center', dim && 'opacity-40')}><FanGlyph size={size * 0.56} spin={spin} gid={gid} /></div>
    </div>
  );
}

export default function FansPage() {
  const { page, go, settings, setSettings } = useApp();
  const { state, ref } = useFans(page === 'fans');
  const [draft, setDraft] = useState<Record<string, FanConfig>>(() => settings?.fans || {});
  const draftRef = useRef(draft);
  const [showEmpty, setShowEmpty] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const save = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // as mudanças aparecem na hora e são salvas (e aplicadas) depois de uma pausa curta, para não gravar a cada passo do controle deslizante
  const change = (id: string, patch: Partial<FanConfig>) => {
    const next = { ...draftRef.current, [id]: { ...(draftRef.current[id] || { mode: 'auto' }), ...patch } as FanConfig };
    draftRef.current = next; setDraft(next);
    clearTimeout(save.current);
    save.current = setTimeout(() => setSettings({ fans: next }), 150);
  };
  const openActivation = () => { go('hardware'); setTimeout(() => window.dispatchEvent(new Event(OPEN_ADVANCED)), 400); };

  const controls = state?.controls || [];
  // o alerta do menu segue a mesma leitura desta tela (a cada 1,5 segundo), para os dois nunca discordarem
  useEffect(() => { if (state) setAlert('fans', fanAlert(state, draft)); }, [state, draft]);
  const hidden = controls.filter((c) => c.kind === 'board' && !c.rpm && (draft[c.id]?.mode || 'auto') === 'auto');
  const visible = showEmpty ? controls : controls.filter((c) => !hidden.includes(c));
  const sel = visible.find((c) => c.id === selected) || visible[0];
  // assistente: as saídas que podem ser controladas e têm uma ventoinha girando
  const [wizard, setWizard] = useState(false);
  const candidates = visible.filter((c) => !c.locked && (c.rpm || 0) > 0);
  const generic = candidates.some((c) => !draft[c.id]?.label);
  // o teste automático passa por todas as saídas que aceitam controle, inclusive as vazias (para descobrir que estão vazias)
  const testable = controls.filter((c) => !c.locked);
  const untested = testable.some((c) => !draft[c.id]?.calib);
  const ready = !!state && state.active && state.helperReady && controls.length > 0;

  return (
    <PageBody>
      <Hero state={state} draft={draft} ready={ready} onIdentify={testable.length > 0 && (untested || generic) ? () => setWizard(true) : undefined} />
      <div className="mt-4 space-y-4">
        {!state ? (
          <div className="flex items-center gap-2 text-[13px] text-muted"><Loader2 size={15} className="animate-spin" />{tr("O CleanCode está lendo as fans.")}</div>
        ) : !state.active ? (
          <Notice icon={<ShieldCheck size={22} />} title={tr("Ative o monitoramento avançado primeiro")}
            text={tr("O controle das fans precisa do monitoramento avançado.")}
            action={<Button variant="primary" icon={<ShieldCheck size={14} />} onClick={openActivation}>{tr("Ativar o monitoramento avançado")}</Button>} />
        ) : !state.helperReady ? (
          <Notice icon={<Loader2 size={22} className="animate-spin" />} title={tr("O CleanCode está esperando a tarefa de administrador")}
            text={tr("Se este aviso continuar, ative o monitoramento avançado de novo.")}
            action={<Button icon={<ShieldCheck size={14} />} onClick={openActivation}>{tr("Ativar de novo")}</Button>} />
        ) : !controls.length ? (
          <Notice icon={<Info size={22} />} title={tr("Nenhuma fan aceita controle neste PC")}
            text={tr("O chip de sensores desta placa-mãe não aceita comandos.")} />
        ) : (
          <>
            {state.preview && <Banner tone="warn" icon={<FlaskConical size={18} />} title={tr("Esta é uma prévia com fans simuladas")}
              text={tr("Nenhuma mudança chega às fans de verdade.")} />}
            {state.emergency && <Banner tone="danger" icon={<AlertTriangle size={18} />} title={tr("A proteção de temperatura está ativa")}
              text={tr("Uma peça chegou a 90 °C. Só as fans dessa peça ficam em 100%, até ela ficar abaixo de 85 °C por 10 segundos. O processador leva as fans da placa-mãe e do water cooler, e a placa de vídeo leva só as fans dela.")} />}
            {!!state.rivals?.length && <RivalStrip rivals={state.rivals} />}

            <FanWizard open={wizard} onClose={() => setWizard(false)} candidates={testable} live={ref} nameOf={(f) => fanName(f, draftRef.current[f.id])}
              onName={(id, patch) => change(id, patch)} />
            {/* as saídas sem ventoinha ligada ficam escondidas; o botão fica no canto direito, em cima dos cartões */}
            {hidden.length > 0 && (
              <div className="flex justify-end">
                <Button size="sm" variant="outline" onClick={() => setShowEmpty((v) => !v)}>{showEmpty ? tr("Esconder as saídas vazias") : tr("Mostrar as saídas vazias")}</Button>
              </div>
            )}
            <div className="grid gap-2.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))' }}>
              {visible.map((f) => <FanTile key={f.id} fan={f} cfg={draft[f.id]} active={sel?.id === f.id} onClick={() => setSelected(f.id)} />)}
            </div>
            {showEmpty && hidden.length > 0 && <p className="-mt-2 text-[12px] text-muted">{tr("As saídas com 0 RPM estão sem fan ligada.")}</p>}
            {sel && <SelectedGpu key={`foto-${sel.id}-${draft[sel.id]?.pump ? 'bomba' : 'fan'}`} fan={sel} cfg={draft[sel.id]} />}
            {sel && <Editor key={sel.id} fan={sel} cfg={draft[sel.id]} temps={state.temps} onChange={(p) => change(sel.id, p)} live={ref} />}
            {/* com uma fan escolhida (e controlável), a ajuda fica dentro do editor, embaixo do gráfico */}
            {(!sel || sel.locked) && <><HowItWorks /><FanHelp general /></>}
            <GpuCredit hw={controls.find((f) => f.kind === 'gpu')?.hw} />
          </>
        )}
      </div>
    </PageBody>
  );
}

// ---------- topo: degradê, ícone grande e resumo ----------
function Hero({ state, draft, ready, onIdentify }: { state: FanState | null; draft: Record<string, FanConfig>; ready: boolean; onIdentify?: () => void }) {
  const cpu = state?.temps.find((t) => t.kind === 'cpu' && /package|tctl/i.test(t.name)) || state?.temps.find((t) => t.kind === 'cpu');
  const gpu = state?.temps.find((t) => t.kind === 'gpu' && t.name === 'GPU Core') || state?.temps.find((t) => t.kind === 'gpu');
  const controls = state?.controls || [];
  const managed = controls.filter((c) => !c.locked && (draft[c.id]?.mode || 'auto') !== 'auto').length;
  // conta só as saídas com ventoinha ligada (ou já controladas), e não as saídas vazias da placa-mãe
  const connected = controls.filter((c) => !c.locked).filter((c) => (c.rpm || 0) > 0 || c.kind !== 'board' || (draft[c.id]?.mode || 'auto') !== 'auto').length;
  const spinning = controls.filter((c) => (c.rpm || 0) > 0);
  const avgPct = spinning.length ? spinning.reduce((a, c) => a + (c.pct || 0), 0) / spinning.length : 0;
  const maxRpm = spinning.reduce((a, c) => Math.max(a, c.rpm || 0), 0);
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[var(--line)] p-5"
      style={{ background: `radial-gradient(120% 140% at 0% 0%, color-mix(in srgb, var(--accent) 24%, transparent) 0%, transparent 55%), radial-gradient(90% 120% at 100% 100%, color-mix(in srgb, ${ACC2} 18%, transparent) 0%, transparent 60%), var(--surface)` }}>
      <div className="flex flex-wrap items-center gap-5">
        <FanDial size={92} pct={avgPct} rpm={maxRpm} />
        <div className="min-w-[240px] flex-1">
          <h1 className="text-[22px] font-semibold tracking-tight">{tr("Airflow Control")}</h1>
          <p className="mt-0.5 max-w-[620px] text-[13px] text-muted">{tr("Escolha a velocidade de cada fan.")}</p>
          {ready && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--accent)]">
                <ShieldCheck size={13} />{tr("A proteção de 90 °C está ligada")}
              </div>
            </div>
          )}
        </div>
        {ready && (
          <div className="grid grid-cols-3 gap-2">
            <HeroStat icon={<Cpu size={14} />} label={tr("Processador")} value={cpu ? `${fmt(cpu.value)} °C` : '—'} />
            <HeroStat icon={<Gpu size={14} />} label={tr("Placa de vídeo")} value={gpu ? `${fmt(gpu.value)} °C` : '—'} />
            <HeroStat icon={<Thermometer size={14} />} label={tr("No controle do CleanCode")} value={tr("{0} de {1}", managed, connected)} />
          </div>
        )}
      </div>
      {/* convite discreto para o assistente, só enquanto há ventoinhas sem nome */}
      {ready && onIdentify && (
        <div className="mt-4 flex items-center gap-2.5 border-t border-[var(--line)] pt-3 text-[12px]">
          <Fan size={15} className="shrink-0 animate-[spin_2.4s_linear_infinite] text-[var(--accent)]" />
          <span className="min-w-0 flex-1 text-muted">{tr("O CleanCode pode testar cada saída sozinho: ele descobre qual sensor é de cada fan, quais saídas estão vazias e mede cada fan de 100% a 0%.")}</span>
          <Button size="sm" variant="primary" onClick={onIdentify}>{tr("Identificar fans")}</Button>
        </div>
      )}
    </div>
  );
}
function HeroStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="min-w-[118px] rounded-xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--surface)_70%,transparent)] px-3 py-2 backdrop-blur-md">
      <div className="flex items-center gap-1.5 text-[11px] text-muted">{icon}{label}</div>
      <div className="mt-0.5 text-[18px] font-semibold tabular-nums">{value}</div>
    </div>
  );
}

// ---------- ajustes finos da curva ----------
// Os valores padrão repetem o comportamento de sempre: a velocidade sobe na hora, desce até 3 pontos por segundo, e a curva
// recalcula a cada mudança de temperatura.
/** Coluna à direita do controle: os ajustes finos, um embaixo do outro, e por último a quantidade de fans da saída. */
function FanSide({ fan, cfg, mode, onChange }: { fan: FanControlInfo; cfg?: FanConfig; mode: Mode; onChange: (p: Partial<FanConfig>) => void }) {
  const tune = cfg?.tune;
  const t = { up: tune?.up ?? 100, down: tune?.down ?? 3, hyst: tune?.hyst ?? 0, resp: tune?.resp ?? 0 };
  const rows: { key: keyof FanTune; label: string; min: number; max: number; step: number; show: (v: number) => string; help: string; curveOnly?: boolean }[] = [
    { key: 'up', label: tr("Subida máxima"), min: 1, max: 100, step: 1, show: (v) => (v >= 100 ? tr("na hora") : tr("{0} pontos por segundo", v)), help: tr("Quanto a velocidade pode subir a cada segundo. Valores baixos evitam que a fan acelere de repente.") },
    { key: 'down', label: tr("Descida máxima"), min: 1, max: 30, step: 1, show: (v) => tr("{0} pontos por segundo", v), help: tr("Quanto a velocidade pode descer a cada segundo. Valores baixos deixam a fan desacelerar devagar.") },
    { key: 'hyst', label: tr("Histerese"), min: 0, max: 10, step: 0.5, show: (v) => (v ? tr("{0} °C", v) : tr("desligada")), help: tr("A curva só muda a velocidade quando a temperatura sobe ou desce pelo menos esses graus. Isso evita que a fan fique acelerando e desacelerando por variações pequenas."), curveOnly: true },
    { key: 'resp', label: tr("Tempo de resposta"), min: 0, max: 15, step: 1, show: (v) => (v ? tr("{0} segundos", v) : tr("na hora")), help: tr("A mudança de velocidade só vale quando dura esses segundos. Picos curtos de temperatura não mexem na fan."), curveOnly: true },
  ];
  const set = (k: keyof FanTune, v: number) => onChange({ tune: { ...t, [k]: v } });
  return (
    <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
      <div className="flex items-center gap-2 text-[12.5px] font-semibold">
        <Sparkles size={14} className="text-[var(--accent)]" />{tr("Ajustes finos")}
        {tune && Object.keys(tune).length > 0 && <button className="ml-auto text-[11.5px] font-semibold text-[var(--accent)] hover:underline" onClick={() => onChange({ tune: {} })}>{tr("Voltar ao padrão")}</button>}
      </div>
      {mode === 'auto' && <p className="text-[11.5px] leading-snug text-muted">{tr("Os ajustes finos valem para a velocidade fixa e para a curva. No modo automático, quem decide é a placa-mãe.")}</p>}
      {rows.map((r) => {
        const off = mode === 'auto' || (r.curveOnly && mode !== 'curve');
        return (
          <div key={r.key} className={cx(off && 'opacity-45')} title={r.help}>
            <div className="flex items-baseline justify-between gap-2 text-[12px]"><span className="font-medium">{r.label}</span><span className="tabular-nums text-[var(--accent)]">{r.show(t[r.key] as number)}</span></div>
            <input type="range" disabled={off} min={r.min} max={r.max} step={r.step} value={t[r.key] as number} onChange={(e) => set(r.key, Number(e.target.value))} className="mt-1 w-full accent-[var(--accent)]" />
            <div className="text-[10.5px] leading-snug text-muted">{off && mode === 'fixed' ? tr("Vale só para a curva.") : r.help}</div>
          </div>
        );
      })}
      {(mode === 'fixed' || mode === 'curve') && cfg?.calib?.result === 'ok' && !!cfg.calib.startPct && (
        <label className="flex cursor-pointer items-start gap-2 border-t border-[var(--line)] pt-3 text-[12px]">
          <input type="checkbox" className="mt-0.5 accent-[var(--accent)]" checked={cfg.useCalib !== false} onChange={(e) => onChange({ useCalib: e.target.checked })} />
          <span><span className="font-medium">{tr("Usar a calibração do teste")}</span><br /><span className="text-[10.5px] leading-snug text-muted">{tr("O teste mediu que esta fan só volta a girar a partir de {0}%. Com esta opção ligada, o CleanCode nunca pede menos que isso, a não ser 0%. Assim, a fan não fica parada sem querer.", cfg.calib.startPct)}</span></span>
        </label>
      )}
      {fan.kind !== 'gpu' && <div className="border-t border-[var(--line)] pt-3"><FanCountFields fan={fan} cfg={cfg} onChange={onChange} /></div>}
    </div>
  );
}
// ---------- outros programas que brigam pelas ventoinhas ----------
// Uma linha por programa, só quando o leitor viu a briga (ver fanRivals.ts). O botão para o serviço de ventoinhas do
// programa (o Windows pede a permissão de administrador) ou devolve o controle a ele.
function RivalStrip({ rivals }: { rivals: FanRival[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const act = async (r: FanRival, on: boolean) => {
    setBusy(r.id); setFailed(null);
    try { const res = await cc.fanTakeover(r.id, on); if (!res.ok) setFailed(r.id); } catch { setFailed(r.id); }
    setBusy(null);
  };
  const text = (r: FanRival) =>
    r.takenOver ? tr("O CleanCode assumiu as fans no lugar do {0}.", r.name)
      : r.kind === 'board' ? (r.canTakeOver ? tr("O {0} está mudando as fans da placa-mãe ao mesmo tempo que o CleanCode.", r.name) : tr("O {0} está mudando as fans da placa-mãe. Desligue o controle de fans dele para o CleanCode controlar sozinho.", r.name))
        : r.kind === 'usb' ? tr("Uma fan não seguiu o pedido. Se ela estiver num hub do {0}, ligue nele a sincronização com a placa-mãe.", r.name)
          : tr("O {0} está mudando a fan da placa de vídeo. Desligue o controle de fans dele.", r.name);
  return (
    <div className="divide-y divide-[var(--line)] rounded-lg border border-[var(--line)] bg-[var(--surface)]">
      {rivals.map((r) => (
        <div key={r.id} className="flex items-center gap-2.5 px-3 py-2 text-[12px]">
          {r.takenOver ? <ShieldCheck size={14} className="shrink-0 text-[var(--accent)]" /> : <AlertTriangle size={14} className="shrink-0 text-[var(--warn)]" />}
          <span className="min-w-0 flex-1 text-muted">{text(r)}{failed === r.id ? ' ' + tr("O Windows não deu a permissão, então nada mudou.") : ''}</span>
          {r.canTakeOver && (
            <Button size="sm" variant={r.takenOver ? 'outline' : 'primary'} disabled={busy === r.id} onClick={() => act(r, !r.takenOver)}>
              {busy === r.id ? <Loader2 size={13} className="animate-spin" /> : r.takenOver ? tr("Devolver") : tr("Assumir o controle")}
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}

function Notice({ icon, title, text, action }: { icon: React.ReactNode; title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5">
      <div className="shrink-0 text-[var(--accent)]">{icon}</div>
      <div className="min-w-[260px] flex-1 text-[13px]"><div className="font-semibold">{title}</div><div className="mt-0.5 text-muted">{text}</div></div>
      {action}
    </div>
  );
}
function Banner({ tone, icon, title, text }: { tone: 'warn' | 'danger'; icon: React.ReactNode; title: string; text: string }) {
  const col = tone === 'danger' ? 'var(--danger)' : 'var(--warn)';
  return (
    <div className="flex items-start gap-3 rounded-xl border p-3.5 text-[13px]" style={{ borderColor: `color-mix(in srgb, ${col} 45%, transparent)`, background: `linear-gradient(90deg, color-mix(in srgb, ${col} 14%, transparent), transparent)` }}>
      <div className="mt-0.5 shrink-0" style={{ color: col }}>{icon}</div>
      <div><div className="font-semibold">{title}</div><div className="text-muted">{text}</div></div>
    </div>
  );
}

// ---------- estado de cada ventoinha (texto e cor) ----------
export function fanStatus(fan: FanControlInfo, mode: Mode): { tone: 'ok' | 'warn' | 'danger' | 'idle'; short: string; long: string } {
  const st = fan.status;
  if (fan.locked) return { tone: 'ok', short: tr("Em breve"), long: tr("Por enquanto, o CleanCode só mostra a velocidade desta fan.") };
  if (mode === 'auto') return { tone: 'idle', short: tr("Automático"), long: tr("A placa decide a velocidade desta fan, pelo perfil do BIOS.") };
  if (!st) return { tone: 'ok', short: tr("Aplicando"), long: tr("O CleanCode está aplicando a configuração.") };
  // a ventoinha continua no controle do CleanCode nesses dois casos: o aviso só diz que algo de fora está atrapalhando
  if (st.error === 'refused') return { tone: 'warn', short: tr("Em disputa"), long: tr("Outro programa ou a BIOS também está mudando esta fan. O CleanCode continua aplicando o valor dele.") };
  if (st.error === 'norpm') return { tone: 'warn', short: tr("RPM não acompanha"), long: tr("O RPM não acompanhou o pedido. Se a fan estiver num hub, ligue nele a sincronização com a placa-mãe. O CleanCode continua aplicando o valor.") };
  if (st.error === 'notfound') return { tone: 'warn', short: tr("Não encontrada"), long: tr("A tarefa de administrador não encontrou esta fan.") };
  if (st.error === 'nosource') return { tone: 'warn', short: tr("Sem temperatura"), long: tr("A temperatura escolhida está sem leitura agora. Por isso, a fan ficou no modo automático.") };
  if (st.error) return { tone: 'warn', short: tr("Erro"), long: tr("A placa recusou o comando: {0}", st.error.replace(/^error:\s*/, '')) };
  if (st.mode === 'emergency') return { tone: 'danger', short: tr("Proteção"), long: tr("A proteção de temperatura colocou esta fan em 100%.") };
  const long = typeof st.read === 'number' ? tr("O CleanCode está aplicando {0}%, e a placa informa {1}%.", fmt(st.pct), fmt(st.read)) : tr("O CleanCode está aplicando {0}%.", fmt(st.pct));
  return { tone: 'ok', short: `${fmt(st.pct)}%`, long };
}
export const TONE: Record<string, string> = { ok: 'var(--accent)', warn: 'var(--warn)', danger: 'var(--danger)', idle: 'var(--faint)' };
export const MODE_LABEL: Record<Mode, string> = { auto: tr("Automático"), fixed: tr("Velocidade fixa"), curve: tr("Curva") };

// ---------- desenho do modo no canto do cartão ----------
// Robô para o modo automático, uma linha reta para a velocidade fixa e uma linha ondulada para a curva. Os desenhos se
// movem devagar: na linha reta, as bolinhas andam sobre a linha; na curva, a onda anda para o lado com as bolinhas nos
// picos e nos vales. A onda só desliza, sem mudar de forma, e as duas linhas têm a mesma espessura. As pontas somem num
// degradê, para as bolinhas entrarem e saírem da linha sem cortes. O nome do modo aparece ao passar o mouse.
export function ModeIcon({ mode, color }: { mode: Mode; color: string }) {
  const id = useId().replace(/:/g, '');
  const label = MODE_LABEL[mode];
  if (mode === 'auto') return <span title={label} aria-label={label} className="flex h-4 items-center" style={{ color }}><Bot size={16} strokeWidth={1.9} /></span>;
  const W = 30, H = 14, mid = H / 2, x0 = 2, x1 = W - 2;
  // período do movimento: a distância entre duas bolinhas iguais. Ao andar um período, o desenho fica igual ao do começo
  // e a animação recomeça sem salto.
  let period: number, line: string, dots: [number, number][];
  if (mode === 'curve') {
    // 4 ondulações (dois picos e dois vales) dentro da largura. Cada ondulação é um meio círculo, então os picos e os
    // vales têm um raio redondo, sem ponta. A onda é desenhada um período a mais para a esquerda, para deslizar.
    const half = (x1 - x0) / 4, R = half / 2;
    period = half * 2;
    let d = `M${x0 - period} ${mid}`;
    dots = [];
    for (let k = -2; k < 4; k++) {
      const up = k % 2 === 0; // par: pico (meio círculo para cima); ímpar: vale
      d += ` A${R} ${R} 0 0 ${up ? 1 : 0} ${x0 + half * (k + 1)} ${mid}`;
      dots.push([x0 + half * (k + 0.5), up ? mid - R : mid + R]);
    }
    line = d;
  } else {
    period = (x1 - x0) / 2;
    line = `M${x0} ${mid} L${x1} ${mid}`;
    dots = [-1, 0, 1, 2].map((k) => [x0 + period * k, mid]);
  }
  // paced-anim: a onda anda 30 passos por segundo (ver lib/ambient.ts), e não em todo quadro do monitor
  const move = { animation: 'mode-slide 1.8s linear infinite', ['--d' as any]: `${period}px` } as React.CSSProperties;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="mode-icon shrink-0" style={{ color }}>
      <title>{label}</title>
      <defs>
        <linearGradient id={`f${id}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="0.14" stopColor="#fff" /><stop offset="0.86" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id={`m${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}><rect x="0" y="0" width={W} height={H} fill={`url(#f${id})`} /></mask>
      </defs>
      <g mask={`url(#m${id})`}>
        {mode === 'curve'
          ? <g className="paced-anim" style={move}><path d={line} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />{dots.map(([x, yy], i) => <circle key={i} cx={x} cy={yy} r={1.9} fill="currentColor" />)}</g>
          : <><path d={line} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" /><g className="paced-anim" style={move}>{dots.map(([x, yy], i) => <circle key={i} cx={x} cy={yy} r={1.9} fill="currentColor" />)}</g></>}
      </g>
    </svg>
  );
}
/** Etiqueta do cartão: o desenho do modo, ou um texto quando a ventoinha tem um aviso (erro, proteção ou "Em breve"). */
/** Consumo estimado de uma saída, em texto curto ("≈ 2,1 W" ou "≈ 1,5 a 3,6 W"). */
function wattsText(fan: FanControlInfo, cfg?: FanConfig) {
  const p = fanPower(fan, cfg); if (!p) return '';
  const f = (v: number) => v.toLocaleString(LOCALE, { maximumFractionDigits: v < 10 ? 1 : 0 });
  return p.hi - p.lo < 0.15 ? `≈ ${f((p.lo + p.hi) / 2)} W` : tr("≈ {0} a {1} W", f(p.lo), f(p.hi));
}
/** Quantas fans estão nesta saída e a corrente da etiqueta delas: usados para estimar o consumo (painel de energia). */
function FanCountFields({ fan, cfg, onChange }: { fan: FanControlInfo; cfg?: FanConfig; onChange: (p: Partial<FanConfig>) => void }) {
  const count = Math.max(1, Math.min(10, cfg?.count || 1));
  const [amps, setAmps] = useState(cfg?.amps ? String(cfg.amps).replace('.', ',') : '');
  useEffect(() => { setAmps(cfg?.amps ? String(cfg.amps).replace('.', ',') : ''); }, [fan.id, cfg?.amps]);
  const saveAmps = () => { const v = parseFloat(amps.replace(',', '.')); onChange({ amps: isFinite(v) && v > 0 && v < 5 ? v : undefined }); };
  const p = fanPower(fan, cfg);
  return (
    <div className="space-y-2.5 text-[12.5px]">
      <div>
        <div className="mb-1 text-[11.5px] text-muted">{cfg?.pump ? tr("Bombas nesta saída") : tr("Fans nesta saída")}</div>
        <div className="flex items-center gap-1">
          <button type="button" disabled={count <= 1} onClick={() => onChange({ count: count - 1 })} className="grid h-7 w-7 place-items-center rounded-md border border-[var(--line)] hover:bg-[var(--hover)] disabled:opacity-40"><Minus size={13} /></button>
          <span className="w-7 text-center text-[14px] font-semibold tabular-nums">{count}</span>
          <button type="button" disabled={count >= 10} onClick={() => onChange({ count: count + 1 })} className="grid h-7 w-7 place-items-center rounded-md border border-[var(--line)] hover:bg-[var(--hover)] disabled:opacity-40"><Plus size={13} /></button>
        </div>
      </div>
      <label className="block">
        <span className="mb-1 block text-[11.5px] text-muted">{tr("Corrente da etiqueta (A)")}</span>
        <input inputMode="decimal" value={amps} onChange={(e) => setAmps(e.target.value)} onBlur={saveAmps} onKeyDown={(e) => { if (e.key === 'Enter') saveAmps(); }} placeholder="0,20"
          className="h-7 w-24 rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 text-[13px] tabular-nums outline-none focus:border-[var(--accent)]" />
      </label>
      <div className="text-[11px] leading-snug text-muted">
        {p && fan.rpm ? tr("Consumo estimado agora: {0}.", wattsText(fan, cfg)) + ' ' : ''}
        {cfg?.amps ? tr("A etiqueta informa {0} W por fan, no giro máximo.", (12 * cfg.amps).toLocaleString(LOCALE, { maximumFractionDigits: 2 })) : tr("A corrente aparece na etiqueta da fan, como \"12V 0.20A\". Sem ela, o CleanCode usa uma faixa típica.")}
        {!p?.calibrated && fan.rpm ? ' ' + tr("Faça o teste desta saída para a estimativa seguir o giro real.") : ''}
      </div>
    </div>
  );
}
function TileBadge({ fan, mode, s }: { fan: FanControlInfo; mode: Mode; s: ReturnType<typeof fanStatus> }) {
  // "Aplicando" não vira texto no cartão: o estado da ventoinha chega vazio por um instante em várias leituras, e o
  // texto ficava aparecendo e sumindo. Nesse caso, o cartão continua mostrando o desenho do modo.
  const text = fan.locked || s.tone === 'warn' || s.tone === 'danger';
  if (text) return <span title={s.long} className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold" style={{ color: TONE[s.tone], background: `color-mix(in srgb, ${TONE[s.tone]} 14%, transparent)` }}>{s.short}</span>;
  return <ModeIcon mode={mode} color={mode === 'auto' ? 'var(--muted)' : 'var(--accent)'} />;
}

// ---------- cartão pequeno de uma ventoinha ----------
function FanTile({ fan, cfg, active, onClick }: { fan: FanControlInfo; cfg?: FanConfig; active: boolean; onClick: () => void }) {
  const mode = fan.locked ? 'auto' : cfg?.mode || 'auto';
  const s = fanStatus(fan, mode);
  const card = useGpuCard(fan.kind === 'gpu' ? fan.hw : undefined);
  if (card) {
    // placa de vídeo com foto: a placa em 3D no lado esquerdo, sumindo num degradê antes do nome e do RPM
    const fill = active ? 'color-mix(in srgb, var(--accent) 8%, var(--surface))' : 'var(--surface)';
    return (
      <button onClick={onClick} className={cx('group relative min-h-[84px] overflow-hidden rounded-xl border text-left transition-all duration-200', active ? 'border-[color-mix(in_srgb,var(--accent)_60%,transparent)] shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_14%,transparent)]' : 'border-[var(--line)] hover:border-[color-mix(in_srgb,var(--accent)_35%,var(--line))]')}
        style={{ background: fill }}>
        <GpuTileArt card={card} rpm={fan.rpm} />
        <div className="pointer-events-none absolute inset-0" style={{ background: `linear-gradient(90deg, transparent 0%, transparent 34%, color-mix(in srgb, ${fill} 88%, transparent) 50%, ${fill} 60%)` }} />
        <div className="absolute bottom-2 left-[44%] right-2.5 top-2 flex flex-col">
          <div className="flex items-start gap-1.5">
            <span className="min-w-0 flex-1 break-words text-[12.5px] font-semibold leading-tight">{fanName(fan, cfg)}</span>
            <TileBadge fan={fan} mode={mode} s={s} />
          </div>
          <div className="text-[10.5px] text-muted">{cfg?.label ? fan.name : kindLabel(fan.kind)}</div>
          <div className="mt-auto flex items-baseline gap-1.5">
            <span className="text-[17px] font-semibold tabular-nums leading-none">{fmt(fan.rpm)}</span>
            <span className="text-[10.5px] text-muted">RPM</span>
            <span className="ml-auto text-[11px] tabular-nums text-muted">{fmt(fan.pct)}%</span>
          </div>
        </div>
      </button>
    );
  }
  return (
    <button onClick={onClick} className={cx('group relative flex items-center gap-3 overflow-hidden rounded-xl border p-3 text-left transition-all duration-200', active ? 'border-[color-mix(in_srgb,var(--accent)_60%,transparent)] shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_14%,transparent)]' : 'border-[var(--line)] hover:border-[color-mix(in_srgb,var(--accent)_35%,var(--line))]')}
      style={{ background: active ? `linear-gradient(135deg, color-mix(in srgb, var(--accent) 12%, var(--surface)), var(--surface) 70%)` : 'var(--surface)' }}>
      {fan.kind === 'gpu' ? <FanDial size={54} pct={fan.pct} rpm={fan.rpm} tone={s.tone === 'warn' ? 'warn' : s.tone === 'danger' ? 'danger' : 'ok'} dim={!fan.rpm} /> : cfg?.pump ? <PumpArt compact rpm={fan.rpm} size={56} /> : <FanSpinner rpm={fan.rpm} size={56} />}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {cfg?.pump && <Droplets size={12} className="shrink-0 text-[var(--accent)]" />}
          <span className="break-words text-[13px] font-semibold leading-tight">{fanName(fan, cfg)}</span>
        </div>
        <div className="text-[11px] text-muted">{cfg?.label ? fan.name : kindLabel(fan.kind)}</div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="text-[17px] font-semibold tabular-nums leading-none">{fmt(fan.rpm)}</span>
          <span className="text-[10.5px] text-muted">RPM</span>
        </div>
      </div>
      <div className="flex flex-col items-end gap-1 self-start">
        <TileBadge fan={fan} mode={mode} s={s} />
        <span className="text-[11px] tabular-nums text-muted">{fmt(fan.pct)}%</span>
        {fan.kind !== 'gpu' && !!fan.rpm && <span className="text-[10.5px] tabular-nums text-muted" title={tr("Consumo estimado desta saída")}>{wattsText(fan, cfg)}{(cfg?.count || 1) > 1 ? ` · ${cfg!.count}×` : ''}</span>}
      </div>
    </button>
  );
}

// crédito das fotos das placas de vídeo e aviso de marcas (só aparece quando a tela mostra uma dessas fotos)
function GpuCredit({ hw }: { hw?: string }) {
  const card = useGpuCard(hw);
  if (!card) return null;
  return <p className="text-[11.5px] text-faint">{tr("A TechPowerUp cedeu as fotos das placas de vídeo. AMD, Radeon, NVIDIA, GeForce, Intel e Arc são marcas das empresas donas delas.")}</p>;
}

// ventoinha escolhida: a foto da placa de vídeo, ou três ventoinhas unidas (nas outras saídas), soltas acima do painel
function SelectedGpu({ fan, cfg }: { fan: FanControlInfo; cfg?: FanConfig }) {
  const card = useGpuCard(fan.kind === 'gpu' ? fan.hw : undefined);
  if (card) return <div className="rise-in"><GpuHero card={card} rpm={fan.rpm} height={300} /></div>;
  if (fan.kind === 'gpu') return null;
  // saída marcada como bomba do water cooler: a bomba em 3D; nas outras, as três ventoinhas unidas
  return <div className="rise-in">{cfg?.pump ? <PumpArt rpm={fan.rpm} height={300} /> : <FanTrioHero rpm={fan.rpm} height={300} />}</div>;
}

// ---------- painel de edição da ventoinha escolhida ----------
type TestStep = { phase: 'low' | 'high' | 'done'; lowPct: number; low?: number; high?: number };
function Editor({ fan, cfg, temps, onChange, live }: { fan: FanControlInfo; cfg?: FanConfig; temps: FanTempSource[]; onChange: (p: Partial<FanConfig>) => void; live: React.MutableRefObject<FanState | null> }) {
  const locked = !!fan.locked;
  const mode = locked ? 'auto' : cfg?.mode || 'auto';
  const pump = !!cfg?.pump;
  const floor = pump ? PUMP_MIN : 0;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(cfg?.label || '');
  const [test, setTest] = useState<TestStep | null>(null);
  const testing = !!test && test.phase !== 'done';
  const source = cfg?.source && temps.some((t) => t.id === cfg.source) ? cfg.source : defaultSource(fan, temps);
  const points: Points = (cfg?.points?.length ? cfg.points : PRESETS[1].points).map(([t, p]) => [t, Math.max(floor, p)]) as Points;
  const temp = temps.find((t) => t.id === source)?.value;
  // Zero RPM da curva: abaixo da barreira, a fan fica parada
  const zeroOn = !!cfg?.zeroRpm && !pump;
  const zeroMax = zeroMaxOf(fan);
  const zeroAt = Math.min(zeroMax, Math.round(cfg?.zeroUntil ?? 45));
  const want = (t: number) => (zeroOn && t <= zeroAt ? 0 : Math.max(floor, interp(points, t)));
  const [fine, setFine] = useState(() => localStorage.getItem('cc.fans.fine') === '1');
  const toggleFine = () => setFine((v) => { localStorage.setItem('cc.fans.fine', v ? '0' : '1'); return !v; });
  const s = fanStatus(fan, mode);
  const value = Math.max(floor, cfg?.value ?? Math.round(fan.pct ?? 50));
  const gpuCard = useGpuCard(fan.kind === 'gpu' ? fan.hw : undefined);
  // com arte em cima (a foto da placa de vídeo ou as ventoinhas desenhadas), o cabeçalho sobe para dentro dela
  const card = !!gpuCard || fan.kind !== 'gpu';

  const setMode = (m: Mode) => {
    if (m === 'fixed') onChange({ mode: m, value });
    else if (m === 'curve') onChange({ mode: m, source, points });
    else onChange({ mode: m });
  };
  const runTest = async () => {
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const read = () => live.current?.controls.find((c) => c.id === fan.id)?.rpm;
    const lowPct = pump ? PUMP_MIN : 30;
    try {
      setTest({ phase: 'low', lowPct }); await cc.fanTest(fan.id, lowPct); await wait(8000); const low = read();
      setTest({ phase: 'high', lowPct, low }); await cc.fanTest(fan.id, 100); await wait(8000); const high = read();
      setTest({ phase: 'done', lowPct, low, high });
    } finally { await cc.fanTest(fan.id, null); }
  };

  return (
    // os controles ficam soltos na página, sem caixa em volta, logo abaixo da placa. Com a foto da placa de vídeo, o
    // cabeçalho sobe para dentro do degradê da foto e fica no centro
    <div className={cx('relative', card && 'z-10 -mt-16 min-[1500px]:-mt-[300px]')}>
      <div className="rise-stagger py-1">
        {/* cabeçalho: anel grande, nome, peça, RPM e ações */}
        <div className={cx('flex flex-wrap items-center gap-4', card && 'flex-col justify-center text-center min-[1500px]:min-h-[300px] min-[1500px]:!items-start min-[1500px]:pl-[50%] min-[1500px]:text-left')}>
          {!card && <FanDial size={76} pct={fan.pct} rpm={fan.rpm} tone={s.tone === 'warn' ? 'warn' : s.tone === 'danger' ? 'danger' : 'ok'} dim={!fan.rpm} />}
          <div className={cx('min-w-[220px]', card ? 'flex-none' : 'flex-1')}>
            {editing ? (
              <form className={cx('flex items-center gap-1.5', card && 'justify-center min-[1500px]:justify-start')} onSubmit={(e) => { e.preventDefault(); onChange({ label: name.trim() || undefined }); setEditing(false); }}>
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={fan.name} className="h-8 min-w-0 flex-1 rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 text-[14px] outline-none focus:border-[var(--accent)]" />
                <Button size="sm" type="submit" icon={<Check size={13} />}>{tr("Salvar")}</Button>
              </form>
            ) : (
              <div className={cx('flex items-center gap-1.5', card && 'justify-center min-[1500px]:justify-start')}>
                {/* com arte atrás: sombra escura no tema escuro e brilho branco suave no claro, para o nome se destacar da imagem */}
                <span className={cx('font-semibold text-[var(--accent)]', card ? 'text-[26px] leading-tight [text-shadow:0_1px_10px_rgba(255,255,255,.85)] dark:[text-shadow:0_2px_12px_rgba(0,0,0,.85)]' : 'text-[17px]')}>{fanName(fan, cfg)}</span>
                <button title={tr("Dar um nome para esta fan")} onClick={() => { setName(cfg?.label || ''); setEditing(true); }} className="rounded p-1 text-faint hover:bg-[var(--hover)] hover:text-[var(--fg)]"><Pencil size={13} /></button>
              </div>
            )}
            <div className="text-[12px] text-muted">{fanSub(fan, cfg)}</div>
            <div className={cx('mt-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[12.5px]', card && 'justify-center min-[1500px]:justify-start')}>
              <span><span className="text-[20px] font-semibold tabular-nums">{fmt(fan.rpm)}</span> <span className="text-muted">RPM</span></span>
              <span className="text-muted">{tr("{0}% da velocidade", fmt(fan.pct))}</span>
              {fan.kind !== 'gpu' && <span className="text-muted" title={tr("Estimativa: a potência da etiqueta (ou uma faixa típica) vezes o cubo do giro em relação ao giro máximo do teste.")}>{fan.rpm ? tr("{0} estimados", wattsText(fan, cfg)) : tr("parada, sem consumo")}</span>}
            </div>
          </div>
          {!locked && <div className="flex flex-wrap items-center gap-2">
            {fan.kind === 'board' && (
              <button onClick={() => onChange(pump ? { pump: false } : { pump: true, value: Math.max(PUMP_MIN, value), points: points.map(([t, p]) => [t, Math.max(PUMP_MIN, p)]) as Points })} title={tr("Marque esta opção se a saída for a bomba do water cooler. Assim, o CleanCode nunca deixa a velocidade abaixo de {0}%.", PUMP_MIN)}
                className={cx('flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[12.5px] font-medium transition-colors', pump ? 'border-[color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent)]' : 'border-[var(--line)] text-muted hover:bg-[var(--hover)] hover:text-[var(--fg)]')}>
                <Droplets size={14} />{tr("Bomba do water cooler")}
              </button>
            )}
            <Button variant="outline" icon={testing ? <Loader2 size={14} className="animate-spin" /> : <FlaskConical size={14} />} disabled={testing} onClick={runTest}>{tr("Testar")}</Button>
          </div>}
        </div>

        {locked ? (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-[var(--line)] p-4 text-[13px]" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${ACC2} 12%, var(--surface)), var(--surface) 70%)` }}>
            <Sparkles size={18} className="mt-0.5 shrink-0 text-[var(--accent)]" />
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-semibold">{tr("Controle da placa de vídeo")}<span className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-[var(--on-accent)]" style={{ background: `linear-gradient(135deg, var(--accent), ${ACC2})` }}>{tr("Em breve")}</span></div>
              <div className="text-muted">{tr("O CleanCode ainda não controla a fan desta placa de vídeo.")}</div>
              <div className="text-muted">{tr("Até lá, use o programa da fabricante da placa.")}</div>
            </div>
          </div>
        ) : (<>
        {/* controles: as abas de modo em cima e, separado delas, o bloco com o status e o controle do modo escolhido.
            O conjunto ocupa a largura de três cartões da grade de cima */}
        {/* com arte em cima, na tela larga, o bloco sobe até ficar a 80 pixels dos botões ao lado da imagem */}
        <div className={cx('mt-4 grid gap-2.5', card && 'min-[1500px]:-mt-1')} style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))' }}>
        <div className="col-span-full min-w-0">
        <div className="flex w-fit gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-1">
          {(['auto', 'fixed', 'curve'] as Mode[]).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={cx('rounded-lg px-4 py-1.5 text-[12.5px] font-semibold transition-all', mode === m ? 'text-[var(--on-accent)] shadow-sm' : 'text-muted hover:text-[var(--fg)]')}
              style={mode === m ? { background: `linear-gradient(135deg, var(--accent), ${ACC2})` } : undefined}>{MODE_LABEL[m]}</button>
          ))}
        </div>
        {/* o bloco do controle e os ajustes finos lado a lado, com o topo alinhado e a mesma altura; a ajuda fica embaixo do controle */}
        <div className="mt-3 grid items-stretch gap-3 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <div className="flex items-start gap-2 text-[12.5px]" style={{ color: s.tone === 'idle' ? undefined : TONE[s.tone] }}>
          <span className="mt-[5px] h-2 w-2 shrink-0 rounded-full" style={{ background: TONE[s.tone] }} />
          <span className={s.tone === 'idle' || s.tone === 'ok' ? 'text-muted' : ''}>{s.long}</span>
        </div>
        {!locked && (fan.status?.error === 'norpm' || fan.status?.error === 'refused') && <div className="mt-2"><FanHelp compact /></div>}
        {pump && <div className="mt-1 text-[12px] text-muted">{tr("Como bomba do water cooler, esta saída nunca fica abaixo de {0}%.", PUMP_MIN)}</div>}

        {mode === 'fixed' && (
          <div className="mt-4">
            <GradientSlider value={value} min={floor} onChange={(v) => onChange({ value: v })} />
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {[30, 50, 75, 100].filter((v) => v >= floor).map((v) => (
                <button key={v} onClick={() => onChange({ value: v })} className={cx('rounded-full border px-3 py-1 text-[12px] font-medium tabular-nums transition-colors', value === v ? 'border-[var(--accent)] text-[var(--accent)]' : 'border-[var(--line)] text-muted hover:text-[var(--fg)]')}>{v}%</button>
              ))}
              {value < 30 && <span className="text-[12px] text-[var(--warn)]">{tr("Abaixo de 30%, algumas fans param de girar. A proteção de temperatura continua ligada.")}</span>}
            </div>
          </div>
        )}

        {mode === 'curve' && (
          <div className="mt-4 flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="text-[12.5px] text-muted">{tr("Temperatura que guia a curva")}</span>
              <Select className="min-w-[260px] flex-1" value={source || ''} onChange={(v) => onChange({ source: v })} options={temps.map((t) => ({ value: t.id, label: `${t.name}, ${t.hw}: ${fmt(t.value)} °C` }))} />
            </div>
            <CurveEditor points={points} temp={temp} floor={floor} onChange={(pts) => onChange({ points: pts, source })}
              zero={zeroOn ? zeroAt : null} zeroMax={zeroMax} onZero={(t) => onChange({ zeroUntil: t })} />
            {/* ajuste fino: cada ponto da curva com a velocidade e a temperatura em números, como no AMD Software */}
            <div className="rounded-xl border border-[var(--line)]">
              <button type="button" onClick={toggleFine} className="flex w-full items-center justify-center gap-1.5 py-2 text-[12px] font-medium text-muted hover:text-[var(--fg)]">
                <ChevronDown size={14} className={cx('transition-transform', fine && 'rotate-180')} />{tr("Ajuste fino dos pontos")}
              </button>
              {fine && <FineTune points={points} floor={floor} onChange={(pts) => onChange({ points: pts, source })} />}
            </div>
            {/* embaixo do gráfico: os modelos, a leitura de agora e a dica */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[12px] text-muted">{tr("Começar de um modelo")}</span>
                {PRESETS.map((p) => <button key={p.id} onClick={() => onChange({ points: p.points.map(([t, v]) => [t, Math.max(floor, v)]) as Points, source })} className="rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-[12px] font-medium hover:border-[var(--accent)] hover:text-[var(--accent)]">{p.label}</button>)}
              </div>
              {!pump && (
                <button type="button" role="switch" aria-checked={zeroOn} onClick={() => onChange(zeroOn ? { zeroRpm: false } : { zeroRpm: true, zeroUntil: zeroAt })}
                  title={tr("Com o Zero RPM ligado, a fan fica parada abaixo da barreira do gráfico. Arraste a barreira para escolher a temperatura.")}
                  className="flex items-center gap-2 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-[12px] font-medium hover:border-[var(--accent)]">
                  <span className={cx('relative h-4 w-7 rounded-full transition', zeroOn ? 'bg-[var(--accent)]' : 'bg-[var(--surface-2)] ring-1 ring-[var(--line)]')}>
                    <span className={cx('absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-all', zeroOn ? 'left-[14px]' : 'left-0.5')} />
                  </span>
                  {zeroOn ? tr("Zero RPM até {0} °C", zeroAt) : tr("Zero RPM desligado")}
                </button>
              )}
              <div className="rounded-lg bg-[var(--surface-2)] px-2.5 py-1.5 text-[12px] text-muted">
                {temp !== undefined ? tr("Agora: {0} °C. A curva pede {1}%.", fmt(temp), fmt(want(temp))) : tr("A temperatura escolhida está sem leitura agora.")}
              </div>
            </div>
          </div>
        )}
        </div>
        <FanSide fan={fan} cfg={cfg} mode={mode} onChange={onChange} />
        <div className="min-w-0 space-y-2.5"><HowItWorks /><FanHelp general /></div>
        </div>
        </div>
        </div>
        </>)}

        {test && (
          <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3 text-[12.5px]">
            {test.phase === 'low' ? tr("Teste em andamento: a fan está em {0}% por 8 segundos.", test.lowPct)
              : test.phase === 'high' ? tr("Teste em andamento: a fan está em 100% por 8 segundos.")
              : testResult(test.lowPct, test.low, test.high)}
          </div>
        )}
      </div>
    </div>
  );
}
function testResult(lowPct: number, low?: number, high?: number) {
  if (low === undefined || high === undefined) return tr("Esta saída não informa o RPM, então o teste não consegue conferir a fan.");
  if (!low && !high) return tr("A fan não girou no teste. Talvez não exista uma fan nesta saída.");
  if (high - low > Math.max(150, high * 0.15)) return tr("A fan obedeceu: {0} RPM em {1}% e {2} RPM em 100%.", fmt(low), lowPct, fmt(high));
  return tr("O RPM quase não mudou: {0} RPM em {1}% e {2} RPM em 100%.", fmt(low), lowPct, fmt(high));
}

// ---------- controle deslizante com degradê (o campo nativo fica por cima, invisível, para o teclado e o leitor de tela) ----------
function GradientSlider({ value, min, onChange }: { value: number; min: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-7 flex-1">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-[var(--surface-2)] ring-1 ring-[var(--line)]" />
        <div className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full" style={{ width: `${value}%`, background: `linear-gradient(90deg, ${ACC2}, var(--accent))`, boxShadow: '0 0 14px color-mix(in srgb, var(--accent) 45%, transparent)' }} />
        <div className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[var(--accent)] bg-[var(--surface)] shadow" style={{ left: `${value}%` }} />
        <input type="range" min={0} max={100} step={1} value={value} onChange={(e) => onChange(Math.max(min, Number(e.target.value)))} aria-label={tr("Velocidade fixa")} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </div>
      <span className="w-14 text-right text-[17px] font-semibold tabular-nums">{fmt(value)}%</span>
    </div>
  );
}

// ---------- editor da curva (temperatura no eixo horizontal, velocidade no vertical) ----------
// proporção larga e baixa: o gráfico ocupa a largura de três cartões sem ficar alto
// O gráfico mede o espaço disponível e se desenha nesse tamanho, em pixels de verdade. Assim, ele ocupa o bloco inteiro,
// ao lado da coluna dos ajustes finos, e os pontos e os textos ficam sempre no mesmo tamanho, sem esticar.
const PL = 36, PR = 20, PT = 18, PB = 26;
function CurveEditor({ points, temp, floor, onChange, zero = null, zeroMax = 85, onZero }: { points: Points; temp?: number; floor: number; onChange: (p: Points) => void; zero?: number | null; zeroMax?: number; onZero?: (t: number) => void }) {
  const gid = useId().replace(/:/g, '');
  const svg = useRef<SVGSVGElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 900, h: 320 });
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => { const w = Math.round(el.clientWidth), h = Math.round(el.clientHeight); if (w > 0 && h > 0) setSize((o) => (o.w === w && o.h === Math.max(180, h) ? o : { w, h: Math.max(180, h) })); });
    ro.observe(el); return () => ro.disconnect();
  }, []);
  const W = size.w, H = size.h;
  const sx = (t: number) => PL + ((t - T_MIN) / (T_MAX - T_MIN)) * (W - PL - PR);
  const sy = (p: number) => PT + (1 - p / 100) * (H - PT - PB);
  const [local, setLocalState] = useState<Points>(points);
  // a última posição fica também numa referência: o fim do arrasto pode chegar antes de a tela redesenhar o último movimento
  const localRef = useRef<Points>(points);
  const setLocal = (f: (p: Points) => Points) => { localRef.current = f(localRef.current); setLocalState(localRef.current); };
  const drag = useRef<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  // ponto escolhido (clique num ponto): é nele que os botões Adicionar e Remover agem
  const [sel, setSel] = useState<number | null>(null);
  // arrasto em andamento: o ponteiro vira a mão de arrastar, e a prévia e o clique na linha ficam desligados
  const [dragging, setDragging] = useState(false);
  const draggedAt = useRef(0);
  // barreira do Zero RPM: arrastada para os lados, de 1 em 1 grau
  const zdrag = useRef(false);
  // com o Ctrl segurado, os pontos ficam vermelhos, e um clique num ponto apaga esse ponto
  const [ctrl, setCtrl] = useState(false);
  useEffect(() => {
    // ao soltar a própria tecla Ctrl, o evento ainda pode dizer que ela está apertada
    const on = (e: KeyboardEvent) => setCtrl(e.type === 'keyup' && e.key === 'Control' ? false : e.ctrlKey);
    const off = () => setCtrl(false);
    window.addEventListener('keydown', on); window.addEventListener('keyup', on); window.addEventListener('blur', off);
    return () => { window.removeEventListener('keydown', on); window.removeEventListener('keyup', on); window.removeEventListener('blur', off); };
  }, []);
  const [zLocal, setZLocal] = useState<number | null>(zero);
  useEffect(() => { if (!zdrag.current) setZLocal(zero); }, [zero]);
  useEffect(() => { if (drag.current === null) { localRef.current = points; setLocalState(points); } }, [points]);
  const toData = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
    return [T_MIN + ((x - PL) / (W - PL - PR)) * (T_MAX - T_MIN), (1 - (y - PT) / (H - PT - PB)) * 100];
  };
  const move = (e: React.PointerEvent) => {
    // o Ctrl pode ter sido solto com a janela sem foco: o movimento do mouse confere de novo
    if (e.ctrlKey !== ctrl) setCtrl(e.ctrlKey);
    if (zdrag.current && svg.current) { const [tx] = toData(e); setZLocal(Math.round(Math.max(T_MIN + 1, Math.min(zeroMax, tx)))); return; }
    const i = drag.current; if (i === null || !svg.current) return;
    const [tx, py] = toData(e); const cur = localRef.current;
    const lo = i > 0 ? cur[i - 1][0] + 1 : T_MIN, hi = i < cur.length - 1 ? cur[i + 1][0] - 1 : T_MAX;
    const t = Math.round(Math.max(lo, Math.min(hi, tx))), p = Math.round(Math.max(floor, Math.min(100, py)));
    setLocal((pts) => pts.map((q, k) => (k === i ? [t, p] : q)) as Points);
  };
  const end = () => {
    if (zdrag.current) { zdrag.current = false; if (zLocal !== null) onZero?.(zLocal); }
    if (drag.current !== null) { drag.current = null; setDragging(false); draggedAt.current = Date.now(); onChange(localRef.current); }
  };
  const add = (e: React.MouseEvent) => {
    if (!svg.current || localRef.current.length >= 8) return;
    const [tx, py] = toData(e); const t = Math.round(Math.max(T_MIN, Math.min(T_MAX, tx)));
    if (localRef.current.some(([q]) => Math.abs(q - t) < 2)) return;
    const next = [...localRef.current, [t, Math.round(Math.max(floor, Math.min(100, py)))] as [number, number]].sort((a, b) => a[0] - b[0]) as Points;
    localRef.current = next; setLocalState(next); onChange(next);
  };
  // prévia do ponto: com o mouse em cima da linha, um ponto mais transparente mostra onde o clique cria o ponto
  const [ghost, setGhost] = useState<number | null>(null);
  const ghostAt = (e: React.PointerEvent) => {
    if (!svg.current || e.ctrlKey || drag.current !== null || localRef.current.length >= 8) { setGhost(null); return; }
    const t = Math.round(Math.max(T_MIN, Math.min(T_MAX, toData(e)[0])));
    setGhost(localRef.current.some(([q]) => Math.abs(q - t) < 2) ? null : t);
  };
  /** Clique na linha da curva: cria um ponto em cima da linha, na temperatura do clique. */
  const addOnLine = (e: React.MouseEvent) => {
    if (e.ctrlKey || !svg.current || localRef.current.length >= 8 || drag.current !== null || Date.now() - draggedAt.current < 300) return;
    const [tx] = toData(e); const t = Math.round(Math.max(T_MIN, Math.min(T_MAX, tx)));
    if (localRef.current.some(([q]) => Math.abs(q - t) < 2)) return;
    const p = Math.round(Math.max(floor, Math.min(100, interp(localRef.current, t))));
    const next = [...localRef.current, [t, p] as [number, number]].sort((a, b) => a[0] - b[0]) as Points;
    localRef.current = next; setLocalState(next); onChange(next); setGhost(null); setSel(next.findIndex(([q]) => q === t));
  };
  const remove = (i: number) => {
    if (localRef.current.length <= 2) return;
    let next = localRef.current.filter((_, k) => k !== i) as Points;
    // nenhum ponto com velocidade: os dois pontos ficam nas pontas do gráfico, no mínimo (0%, ou o mínimo da bomba)
    if (next.every(([, p]) => p <= floor)) next = [[T_MIN, floor], [T_MAX, floor]] as Points;
    localRef.current = next; setLocalState(next); onChange(next); setSel(null);
  };
  /** Botão Adicionar: um ponto no meio entre o ponto escolhido e o próximo (no último ponto, entre o anterior e ele). */
  const addAfterSel = () => {
    const pts = localRef.current;
    if (sel === null || pts.length >= 8 || pts.length < 2) return;
    const i = sel < pts.length - 1 ? sel : sel - 1;
    const a = pts[i], b = pts[i + 1];
    if (b[0] - a[0] < 2) return;
    const t = Math.round((a[0] + b[0]) / 2), next = [...pts.slice(0, i + 1), [t, Math.round((a[1] + b[1]) / 2)] as [number, number], ...pts.slice(i + 1)] as Points;
    localRef.current = next; setLocalState(next); onChange(next); setSel(i + 1);
  };
  // Delete ou Backspace apaga o ponto escolhido
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (sel === null || (e.key !== 'Delete' && e.key !== 'Backspace')) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault(); remove(sel);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const line = useMemo(() => {
    const pts = [[T_MIN, local[0][1]] as [number, number], ...local, [T_MAX, local[local.length - 1][1]] as [number, number]];
    return pts.map(([t, p], k) => `${k ? 'L' : 'M'}${sx(t).toFixed(1)},${sy(p).toFixed(1)}`).join(' ');
  }, [local, W, H]); // eslint-disable-line react-hooks/exhaustive-deps
  const area = `${line} L${sx(T_MAX)},${sy(0)} L${sx(T_MIN)},${sy(0)} Z`;
  const now = temp !== undefined ? Math.max(T_MIN, Math.min(T_MAX, temp)) : undefined;
  return (
    <div className="flex min-h-[260px] flex-1 flex-col rounded-xl border border-[var(--line)] p-3" style={{ background: 'linear-gradient(180deg, color-mix(in srgb, var(--accent) 5%, var(--surface)), var(--surface))' }}>
      <div ref={box} className="relative min-h-0 flex-1">
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className={cx('absolute inset-0 h-full w-full touch-none select-none', dragging && 'cursor-grabbing')} onPointerMove={move} onPointerUp={end} onPointerLeave={end} role="img" aria-label={tr("Curva de velocidade pela temperatura")}>
        <defs>
          <linearGradient id={`${gid}-area`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--accent)" stopOpacity=".38" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></linearGradient>
          <linearGradient id={`${gid}-line`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={ACC2} /><stop offset="1" stopColor="var(--accent)" /></linearGradient>
          <linearGradient id={`${gid}-hot`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="var(--danger)" stopOpacity="0" /><stop offset="1" stopColor="var(--danger)" stopOpacity=".14" /></linearGradient>
        </defs>
        {/* clique no fundo do gráfico: nenhum ponto escolhido */}
        <rect x={0} y={0} width={W} height={H} fill="transparent" onPointerDown={() => setSel(null)} />
        {/* faixa quente: a partir de 80 °C, e a linha da proteção em 90 °C */}
        <rect x={sx(80)} y={PT} width={sx(T_MAX) - sx(80)} height={H - PT - PB} fill={`url(#${gid}-hot)`} />
        <line x1={sx(90)} x2={sx(90)} y1={PT} y2={H - PB} stroke="var(--danger)" strokeOpacity=".5" strokeDasharray="2 4" />
        <text x={sx(90) - 4} y={H - PB - 6} textAnchor="end" fontSize="9.5" fill="var(--danger)" fillOpacity=".8">{tr("proteção")}</text>
        {floor > 0 && <rect x={PL} y={sy(floor)} width={W - PL - PR} height={sy(0) - sy(floor)} fill="var(--line)" opacity=".35" />}
        {[0, 25, 50, 75, 100].map((p) => <g key={p}><line x1={PL} x2={W - PR} y1={sy(p)} y2={sy(p)} stroke="var(--line)" strokeOpacity=".7" /><text x={PL - 6} y={sy(p) + 3.5} textAnchor="end" fontSize="10" fill="var(--faint)">{p}%</text></g>)}
        {[20, 30, 40, 50, 60, 70, 80, 90, 100].map((t) => <text key={t} x={sx(t)} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--faint)">{t}°</text>)}
        <path d={area} fill={`url(#${gid}-area)`} />
        <path d={line} fill="none" stroke={`url(#${gid}-line)`} strokeWidth={2.6} strokeLinejoin="round" />
        {/* faixa invisível sobre a linha: o ponteiro vira a mão, e um clique cria um ponto ali */}
        <path d={line} fill="none" stroke="transparent" strokeWidth={14} strokeLinejoin="round" className={local.length < 8 && !ctrl && !dragging ? 'cursor-pointer' : ''} onClick={addOnLine}
          onPointerMove={ghostAt} onPointerLeave={() => setGhost(null)} />
        {ghost !== null && !ctrl && !dragging && (
          <g pointerEvents="none">
            <circle cx={sx(ghost)} cy={sy(Math.max(floor, interp(local, ghost)))} r={6.5} fill="var(--surface)" stroke="var(--accent)" strokeWidth={2.6} opacity={0.45} />
            <text x={sx(ghost)} y={sy(Math.max(floor, interp(local, ghost))) - 13} textAnchor="middle" fontSize="10" fill="var(--muted)">{tr("{0} °C: {1}%", ghost, Math.round(Math.max(floor, interp(local, ghost))))}</text>
          </g>
        )}
        {/* Zero RPM: à esquerda da barreira a fan fica parada. A faixa cobre a curva, e a linha cinza mostra o 0% */}
        {zLocal !== null && (
          <g>
            <rect x={PL} y={PT} width={Math.max(0, sx(zLocal) - PL)} height={H - PT - PB} fill="var(--surface)" opacity=".78" />
            <line x1={PL} x2={sx(zLocal)} y1={sy(0)} y2={sy(0)} stroke="var(--faint)" strokeWidth={2.6} />
            <text x={(PL + sx(zLocal)) / 2} y={sy(50)} textAnchor="middle" fontSize="13" fontWeight={600} fill="var(--muted)">{tr("Zero RPM")}</text>
            <line x1={sx(zLocal)} x2={sx(zLocal)} y1={PT} y2={H - PB} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="5 4" />
            {/* limite da placa: a barreira não passa daqui (nas placas AMD, o driver só para a fan abaixo dele) */}
            {zeroMax < 85 && (
              <g pointerEvents="none">
                <line x1={sx(zeroMax)} x2={sx(zeroMax)} y1={PT + 22} y2={H - PB} stroke="var(--faint)" strokeWidth={1} strokeDasharray="2 4" />
                <text x={sx(zeroMax) + 5} y={H - PB - 8} fontSize="10" fill="var(--faint)">{tr("Limite da placa: {0} °C", zeroMax)}</text>
              </g>
            )}
            <g className="cursor-ew-resize" onPointerDown={(e) => { zdrag.current = true; try { (e.target as Element).setPointerCapture?.(e.pointerId); } catch { /* sem captura */ } }}>
              <rect x={sx(zLocal) - 10} y={PT} width={20} height={H - PT - PB} fill="transparent" />
              <rect x={sx(zLocal) - 17} y={PT - 2} width={34} height={17} rx={8.5} fill="var(--surface-2)" stroke="var(--line)" />
              <text x={sx(zLocal)} y={PT + 10} textAnchor="middle" fontSize="10" fontWeight={600} fill="var(--fg)">{zLocal}°</text>
            </g>
          </g>
        )}
        {now !== undefined && (
          <g pointerEvents="none">
            <line x1={sx(now)} x2={sx(now)} y1={PT} y2={H - PB} stroke="var(--fg)" strokeOpacity={0.45} strokeDasharray="3 3" />
            <circle cx={sx(now)} cy={sy(zLocal !== null && now <= zLocal ? 0 : Math.max(floor, interp(local, now)))} r={5} fill="var(--fg)" stroke="var(--surface)" strokeWidth={2} />
          </g>
        )}
        {local.map(([t, p], i) => (
          <g key={i} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover((h) => (h === i ? null : h))}>
            <circle cx={sx(t)} cy={sy(p)} r={13} fill={ctrl ? 'var(--danger)' : 'var(--accent)'} opacity={sel === i && !ctrl ? 0.28 : hover === i ? 0.18 : 0} />
            <circle cx={sx(t)} cy={sy(p)} r={6.5} fill={sel === i && !ctrl ? 'var(--accent)' : 'var(--surface)'} stroke={ctrl ? 'var(--danger)' : 'var(--accent)'} strokeWidth={2.6}
              className={ctrl ? (local.length > 2 ? 'cursor-pointer' : 'cursor-not-allowed') : dragging ? 'cursor-grabbing' : 'cursor-pointer'}
              onPointerDown={(e) => {
                e.stopPropagation();
                // Ctrl + clique apaga o ponto (a curva precisa de pelo menos 2 pontos)
                if (e.ctrlKey) { e.preventDefault(); remove(i); return; }
                // clique: escolhe o ponto. Segurando e movendo, o ponto é arrastado
                setSel(i); setGhost(null);
                drag.current = i; setDragging(true); try { (e.target as Element).setPointerCapture?.(e.pointerId); } catch { /* sem captura: o arrasto continua pela área do gráfico */ }
              }}
              onContextMenu={(e) => { e.preventDefault(); remove(i); }} />
            {/* o valor fica sempre dentro do gráfico: abaixo do ponto quando ele está perto do topo, e alinhado para dentro perto das bordas */}
            {hover === i && <text x={sx(t)} y={sy(p) < 34 ? sy(p) + 26 : sy(p) - 14} textAnchor={sx(t) > W - PR - 50 ? "end" : sx(t) < PL + 50 ? "start" : "middle"} fontSize="10.5" fontWeight={600} fill="var(--fg)">{tr("{0} °C: {1}%", t, p)}</text>}
          </g>
        ))}
      </svg>
      </div>
      <div className="flex items-center justify-end gap-1.5 pt-1">
        <Button size="sm" variant="ghost" icon={<Plus size={13} />} disabled={sel === null || local.length >= 8} onClick={addAfterSel}
          title={sel === null ? tr("Escolha um ponto primeiro. O ponto novo fica no meio entre ele e o próximo.") : tr("Adiciona um ponto no meio entre o ponto escolhido e o próximo.")}>{tr("Adicionar ponto")}</Button>
        <Button size="sm" variant="ghost" icon={<Minus size={13} />} disabled={sel === null || local.length <= 2} onClick={() => { if (sel !== null) remove(sel); }}
          title={sel === null ? tr("Escolha um ponto primeiro.") : tr("Remove o ponto escolhido. Você também pode apertar Delete.")}>{tr("Remover ponto")}</Button>
      </div>
    </div>
  );
}

/** Um mostrador pequeno: um arco que enche conforme o valor (0 a 1), como os botões giratórios do AMD Software. */
function Dial({ k }: { k: number }) {
  const r = 13, c = 2 * Math.PI * r, a = 0.75;
  return (
    <svg width={34} height={34} viewBox="0 0 34 34" className="shrink-0">
      <circle cx={17} cy={17} r={r} fill="none" stroke="var(--line)" strokeWidth={3} strokeDasharray={`${c * a} ${c}`} transform="rotate(135 17 17)" strokeLinecap="round" />
      <circle cx={17} cy={17} r={r} fill="none" stroke="var(--accent)" strokeWidth={3} strokeDasharray={`${c * a * Math.max(0, Math.min(1, k))} ${c}`} transform="rotate(135 17 17)" strokeLinecap="round" />
    </svg>
  );
}
/** Ajuste fino: a velocidade e a temperatura de cada ponto da curva em números. Cada temperatura fica entre as dos
 *  pontos vizinhos, para a curva continuar em ordem. */
function FineTune({ points, floor, onChange }: { points: Points; floor: number; onChange: (p: Points) => void }) {
  const set = (i: number, k: 0 | 1, v: number) => {
    if (!isFinite(v)) return;
    const lo = k === 1 ? (i > 0 ? points[i - 1][0] + 1 : T_MIN) : floor, hi = k === 1 ? (i < points.length - 1 ? points[i + 1][0] - 1 : T_MAX) : 100;
    const next = points.map((p, j) => (j === i ? (k === 0 ? [p[0], Math.round(Math.max(lo, Math.min(hi, v)))] : [Math.round(Math.max(lo, Math.min(hi, v))), p[1]]) : p)) as Points;
    onChange(next);
  };
  const field = 'h-7 w-full max-w-[96px] rounded-md border border-[var(--line)] bg-[var(--surface-2)] text-center text-[12px] tabular-nums outline-none focus:border-[var(--accent)]';
  return (
    <div className="overflow-x-auto border-t border-[var(--line)] px-3 py-3">
      {/* as colunas dos pontos dividem a largura inteira; com mais pontos, cada coluna fica mais estreita */}
      <div className="grid w-full min-w-[420px] items-center gap-x-3 gap-y-2" style={{ gridTemplateColumns: `auto repeat(${points.length}, minmax(0, 1fr))` }}>
        <span />
        {points.map((_, i) => <span key={i} className="text-center text-[11px] font-semibold text-muted">P{i + 1}</span>)}
        <span className="text-[12px] text-muted">{tr("Velocidade (%)")}</span>
        {points.map(([, p], i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <Dial k={p / 100} />
            <input type="number" min={floor} max={100} value={p} onChange={(e) => set(i, 0, +e.target.value)} className={field} />
          </div>
        ))}
        <span className="text-[12px] text-muted">{tr("Temperatura (°C)")}</span>
        {points.map(([t], i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <Dial k={(t - T_MIN) / (T_MAX - T_MIN)} />
            <input type="number" min={T_MIN} max={T_MAX} value={t} onChange={(e) => set(i, 1, +e.target.value)} className={field} />
          </div>
        ))}
      </div>
    </div>
  );
}

function HowItWorks() {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[13px]">
      <button className="flex w-full items-center gap-2 px-4 py-3 text-left font-semibold" onClick={() => setOpen((v) => !v)}>
        <Info size={15} className="text-[var(--accent)]" />{tr("Como o controle funciona")}
        <ChevronDown size={15} className={cx('ml-auto text-faint transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <ul className="list-disc space-y-1 px-4 pb-3 pl-9 text-muted">
          <li>{tr("O CleanCode só muda as fans que saem do modo Automático.")}</li>
          <li>{tr("Se a placa não obedecer, a fan volta ao modo automático.")}</li>
          <li>{tr("Quando o processador ou a placa de vídeo chega a 90 °C, o CleanCode coloca só as fans dessa peça em 100%, até ela ficar abaixo de 85 °C por 10 segundos.")}</li>
          <li>{tr("Quando você fecha o CleanCode, as fans voltam ao modo automático.")}</li>
          <li>{tr("Se o programa dos sensores fechar de repente, uma fan pode ficar na última velocidade até você reiniciar o Windows.")}</li>
          <li>{tr("Para desfazer uma mudança, escolha Automático na fan.")}</li>
        </ul>
      )}
    </div>
  );
}
