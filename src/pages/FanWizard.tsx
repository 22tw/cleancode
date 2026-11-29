// Teste "Identificar fans": descobre sozinho, sem você precisar ouvir, o que está ligado em cada saída da placa.
// Funciona em duas fases, com os mesmos critérios de estabilidade usados por programas de controle de fans conhecidos:
// 1. Pareamento: todas as saídas vão para 75% e o RPM estabiliza. Depois, uma saída de cada vez desce para 35%; o sensor de
//    RPM que cair (10% em até 10 segundos, ou 20% em até 30 segundos) é o dessa saída. Se nenhum cair, a saída está vazia
//    (sem RPM) ou a fan está num hub que não segue a placa.
// 2. Calibração, com todas as fans ao mesmo tempo: 100% até estabilizar (o RPM máximo) e depois de 10 em 10 pontos até 0%,
//    guardando o RPM médio de cada passo. Onde a fan para, o teste sobe de 2 em 2 pontos para achar onde ela volta.
// "Estável" quer dizer 3 leituras seguidas, uma por segundo, com no máximo 32 RPM de diferença.
// A tela mostra o teste ao vivo: a fan em teste girando no RPM real, o gráfico do RPM, as curvas sendo medidas, o estado
// de cada saída, o tempo e uma linha do tempo. No fim, chega uma notificação na área de trabalho.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Gauge, CheckCircle2, AlertTriangle, CircleSlash, Loader2, Clock, Link2, Activity, Bell, Square, Fan as FanIcon } from 'lucide-react';
import { cc, FanCalib, FanConfig, FanControlInfo, FanState } from '../lib/api';
import { Button, Modal, cx } from '../components/ui';
import { FanSpinner } from '../components/FanArt';
import { t as tr, LOCALE } from '../lib/i18n';

const fmt = (v?: number) => (v === undefined || isNaN(v) ? '—' : Math.round(v).toLocaleString(LOCALE));
const clock = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const SUGGEST = [tr("Cooler do processador"), tr("Bomba do water cooler"), tr("Gabinete, frente"), tr("Gabinete, atrás"), tr("Gabinete, em cima"), tr("Gabinete, embaixo")];
// cores das curvas na calibração: tons girados a partir da cor de destaque
const HUES = [0, 70, 150, 220, 290, 30, 110, 190];
const tone = (i: number) => `oklch(from var(--accent) .74 .16 calc(h + ${HUES[i % HUES.length]}))`;

type Stage = 'intro' | 'pair' | 'calib' | 'done';
type Status = 'wait' | 'pairing' | 'paired' | 'empty' | 'nofollow' | 'calib' | 'ready';
interface Row { status: Status; cmd?: number; sensor?: string; drop?: number; points: [number, number][]; max?: number; stop?: number; start?: number }
interface Ev { at: number; text: string; kind: 'info' | 'ok' | 'warn' }

export function FanWizard({ open, onClose, candidates, live, nameOf, onName }: {
  open: boolean; onClose: () => void; candidates: FanControlInfo[]; live: React.MutableRefObject<FanState | null>;
  nameOf: (f: FanControlInfo) => string; onName: (id: string, patch: Partial<FanConfig>) => void;
}) {
  const [stage, setStage] = useState<Stage>('intro');
  const [step, setStep] = useState('');
  const [stepPct, setStepPct] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [events, setEvents] = useState<Ev[]>([]);
  const [t0, setT0] = useState(0);
  const [endAt, setEndAt] = useState(0);
  const [, tick] = useState(0);
  const cancelled = useRef(false);
  const testing = useRef(new Set<string>());
  const list = useRef<FanControlInfo[]>([]);
  // RPM dos últimos 90 segundos de cada sensor, para o gráfico ao vivo
  const hist = useRef(new Map<string, number[]>());
  const lastSpeeds = useRef(new Map<string, number>());

  const release = async () => { const ids = [...testing.current]; testing.current.clear(); await Promise.all(ids.map((id) => cc.fanTest(id, null).catch(() => {}))); };
  useEffect(() => () => { cancelled.current = true; void release(); void cc.setThrottle(true); }, []);
  useEffect(() => { if (open) { cancelled.current = false; list.current = candidates; setStage('intro'); setRows({}); setEvents([]); setActive(null); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // relógio da tela: redesenha uma vez por segundo enquanto o teste roda
  useEffect(() => { if (stage !== 'pair' && stage !== 'calib') return; const i = setInterval(() => tick((v) => v + 1), 1000); return () => clearInterval(i); }, [stage]);

  const patch = (id: string, p: Partial<Row>) => setRows((r) => ({ ...r, [id]: { ...(r[id] || { status: 'wait', points: [] }), ...p } }));
  const log = (text: string, kind: Ev['kind'] = 'info') => setEvents((e) => [{ at: Date.now(), text, kind }, ...e].slice(0, 7));
  const sleep = (ms: number) => new Promise<void>((ok, no) => { if (cancelled.current) { no(new Error('cancel')); return; } setTimeout(() => (cancelled.current ? no(new Error('cancel')) : ok()), ms); });
  const set = async (id: string, pct: number) => { testing.current.add(id); patch(id, { cmd: pct }); await cc.fanTest(id, pct); };
  /** Leitura nova dos sensores (uma por chamada): sem a lista completa (prévia), cada saída usa o RPM dela mesma. */
  const read = async (): Promise<Map<string, number>> => {
    const s = await cc.fanState().catch(() => null);
    if (s) live.current = s;
    const cur = live.current;
    const m = cur?.speeds?.length ? new Map(cur.speeds.map((x) => [x.id, x.value])) : new Map((cur?.controls || []).map((c) => [c.id, c.rpm ?? 0]));
    for (const [k, v] of m) { const h = hist.current.get(k) || []; h.push(v); if (h.length > 90) h.shift(); hist.current.set(k, h); }
    lastSpeeds.current = m;
    return m;
  };
  const ownRpm = (id: string) => live.current?.controls.find((c) => c.id === id)?.rpm ?? 0;
  /** Espera cada sensor ficar estável (3 leituras com até 32 RPM de diferença) e devolve a média e o maior valor. */
  const waitStable = async (ids: string[], timeoutMs: number) => {
    const h = new Map<string, number[]>(ids.map((i) => [i, []]));
    const done = new Map<string, { avg: number; max: number }>();
    const start = Date.now();
    while (done.size < ids.length && Date.now() - start < timeoutMs) {
      await sleep(1000);
      const now = await read();
      for (const id of ids) {
        if (done.has(id)) continue;
        const a = h.get(id)!; a.push(now.get(id) ?? 0); if (a.length > 6) a.shift();
        const last = a.slice(-3);
        if (last.length === 3 && Math.max(...last) - Math.min(...last) <= 32) done.set(id, { avg: last.reduce((x, y) => x + y, 0) / 3, max: Math.max(...a) });
      }
    }
    for (const id of ids) if (!done.has(id)) { const a = h.get(id)!.slice(-3); done.set(id, { avg: a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0, max: Math.max(0, ...a) }); }
    return done;
  };

  const run = async () => {
    const fans = list.current;
    setRows(Object.fromEntries(fans.map((f) => [f.id, { status: 'wait', points: [] } as Row])));
    setEvents([]); hist.current.clear(); setT0(Date.now()); setEndAt(0); setStage('pair');
    void cc.setThrottle(false);
    const result = new Map<string, FanCalib>();
    const paired = new Map<string, string>();
    const name = (f: FanControlInfo) => nameOf(f);
    try {
      // ---------- 1. pareamento ----------
      setStep(tr("Colocando todas as fans em 75% e esperando o RPM estabilizar.")); setStepPct(2);
      log(tr("O teste começou com {0} saídas.", fans.length));
      await Promise.all(fans.map((f) => set(f.id, 75)));
      await waitStable([...(await read()).keys()], 60000);
      log(tr("Todas as fans estabilizaram em 75%."), 'ok');
      for (let i = 0; i < fans.length; i++) {
        const f = fans[i];
        setActive(f.id); patch(f.id, { status: 'pairing' });
        setStep(tr("Pareando {0}: a saída desce para 35% e o CleanCode vê qual sensor de RPM cai.", name(f)));
        setStepPct(4 + (i / fans.length) * 40);
        const base = await read();
        const taken = new Set(paired.values());
        const free = [...base.keys()].filter((k) => !taken.has(k) && (base.get(k) ?? 0) > 0);
        await set(f.id, 35);
        const start = Date.now(); let found: string | undefined; let best = 0;
        while (!found && Date.now() - start < 30000) {
          await sleep(1000);
          const now = await read(), el = Date.now() - start;
          for (const k of free) {
            const b = base.get(k) ?? 0, drop = b > 0 ? (b - (now.get(k) ?? 0)) / b : 0;
            if (((el <= 10000 && drop >= 0.1) || drop >= 0.2) && drop > best) { best = drop; found = k; }
          }
        }
        if (found) {
          paired.set(f.id, found);
          const sensorName = live.current?.speeds?.find((x) => x.id === found)?.name || name(f);
          patch(f.id, { status: 'paired', sensor: found, drop: best });
          log(tr("{0} foi pareada com o sensor {1}: o RPM caiu {2}%.", name(f), sensorName, Math.round(best * 100)), 'ok');
        } else {
          const res: 'empty' | 'nofollow' = ownRpm(f.id) > 0 ? 'nofollow' : 'empty';
          result.set(f.id, { points: [], result: res, at: Date.now() });
          patch(f.id, { status: res });
          log(res === 'empty' ? tr("{0} está vazia: nenhum sensor de RPM reagiu.", name(f)) : tr("{0} tem uma fan girando, mas o RPM não seguiu o pedido.", name(f)), res === 'empty' ? 'info' : 'warn');
        }
        await set(f.id, 75);
        await sleep(3000);
      }
      setActive(null);

      // ---------- 2. calibração ----------
      const cal = fans.filter((f) => paired.has(f.id));
      setStage('calib');
      if (cal.length) {
        cal.forEach((f) => patch(f.id, { status: 'calib' }));
        setStep(tr("Calibrando: todas as fans em 100% até o RPM estabilizar.")); setStepPct(46);
        log(tr("A calibração começou com {0} fans ao mesmo tempo.", cal.length));
        await Promise.all(cal.map((f) => set(f.id, 100)));
        const top = await waitStable(cal.map((f) => paired.get(f.id)!), 80000);
        const pts = new Map<string, [number, number][]>();
        const stopAt = new Map<string, number>(), startAt = new Map<string, number>(), maxRpm = new Map<string, number>();
        for (const f of cal) { const v = top.get(paired.get(f.id)!)!; maxRpm.set(f.id, v.max); pts.set(f.id, [[100, Math.round(v.avg)]]); patch(f.id, { max: v.max, points: [[100, Math.round(v.avg)]] }); }
        log(tr("RPM máximo medido em todas as fans."), 'ok');
        for (let pct = 90; pct >= 0; pct -= 10) {
          const going = cal.filter((f) => !stopAt.has(f.id));
          if (!going.length) break;
          setStep(tr("Calibrando: medindo o RPM em {0}%.", pct)); setStepPct(46 + ((90 - pct) / 90) * 40);
          await Promise.all(going.map((f) => set(f.id, pct)));
          const r = await waitStable(going.map((f) => paired.get(f.id)!), 20000);
          for (const f of going) {
            const v = Math.round(r.get(paired.get(f.id)!)!.avg);
            const p = [...pts.get(f.id)!, [pct, v] as [number, number]]; pts.set(f.id, p); patch(f.id, { points: p });
            if (v < 50) { stopAt.set(f.id, pct); patch(f.id, { stop: pct }); log(tr("{0} parou em {1}%.", name(f), pct)); }
          }
        }
        const stopped = cal.filter((f) => stopAt.has(f.id));
        for (let up = 2; up <= 30 && stopped.some((f) => !startAt.has(f.id)); up += 2) {
          const going = stopped.filter((f) => !startAt.has(f.id));
          setStep(tr("Calibrando: procurando a porcentagem em que a fan volta a girar.")); setStepPct(88 + (up / 30) * 10);
          await Promise.all(going.map((f) => set(f.id, Math.min(100, stopAt.get(f.id)! + up))));
          const r = await waitStable(going.map((f) => paired.get(f.id)!), 20000);
          for (const f of going) if (r.get(paired.get(f.id)!)!.avg >= 50) {
            const s = Math.min(100, stopAt.get(f.id)! + up); startAt.set(f.id, s); patch(f.id, { start: s });
            log(tr("{0} volta a girar em {1}%.", name(f), s), 'ok');
          }
        }
        for (const f of cal) {
          result.set(f.id, { sensor: paired.get(f.id), maxRpm: maxRpm.get(f.id), points: pts.get(f.id)!.sort((a, b) => a[0] - b[0]), stopPct: stopAt.get(f.id), startPct: startAt.get(f.id), result: 'ok', at: Date.now() });
          patch(f.id, { status: 'ready' });
        }
      }
      setStepPct(100);
    } catch { /* cancelado: o que já foi medido fica de fora */ }
    await release();
    void cc.setThrottle(true);
    if (cancelled.current) return;
    for (const f of fans) { const c = result.get(f.id); if (c) onName(f.id, { calib: c }); }
    const ok = fans.filter((f) => result.get(f.id)?.result === 'ok').length, empty = fans.filter((f) => result.get(f.id)?.result === 'empty').length, nf = fans.filter((f) => result.get(f.id)?.result === 'nofollow').length;
    setEndAt(Date.now()); setStage('done');
    void cc.fanTestDone(tr("O teste das fans terminou"), tr("{0} fans calibradas, {1} saídas vazias e {2} fans que não seguem a placa. Clique para ver o resultado.", ok, empty, nf));
  };
  const cancel = async () => { cancelled.current = true; await release(); void cc.setThrottle(true); onClose(); };

  const fans = list.current;
  const running = stage === 'pair' || stage === 'calib';
  const elapsed = (endAt || Date.now()) - t0;
  // estimativa: cerca de 14 segundos por saída no pareamento e uns 2 minutos e meio de calibração
  const estimate = useMemo(() => fans.length * 14000 + 150000, [fans.length]);
  const remaining = Math.max(15000, estimate * (1 - stepPct / 100));
  const activeFan = fans.find((f) => f.id === active);
  const activeSensor = active ? rows[active]?.sensor || (live.current?.speeds?.length ? undefined : active) : undefined;
  const activeRpm = active ? (activeSensor ? lastSpeeds.current.get(activeSensor) : undefined) ?? ownRpm(active) : undefined;

  return (
    <Modal open={open} onClose={running ? () => void cancel() : onClose} title={tr("Identificar fans")} width={stage === 'intro' ? 640 : 1040}
      footer={stage === 'intro' ? <><Button variant="ghost" onClick={onClose}>{tr("Cancelar")}</Button><Button variant="primary" icon={<Gauge size={14} />} onClick={() => void run()}>{tr("Começar o teste")}</Button></>
        : running ? <><span className="mr-auto flex items-center gap-1.5 text-[12px] text-muted"><Bell size={13} />{tr("Pode minimizar o CleanCode. Uma notificação avisa quando o teste terminar.")}</span><Button variant="ghost" icon={<Square size={13} />} onClick={() => void cancel()}>{tr("Parar o teste")}</Button></>
          : <Button variant="primary" onClick={onClose}>{tr("Concluir")}</Button>}>
      {stage === 'intro' && <Intro count={fans.length} />}

      {running && (
        <div className="space-y-4">
          {/* etapas e tempo */}
          <div className="flex items-center gap-3">
            <Stepper stage={stage} />
            <div className="ml-auto flex items-center gap-4 text-[12px]">
              <div className="flex items-center gap-1.5 text-muted"><Clock size={13} /><span className="tabular-nums text-fg">{clock(elapsed)}</span></div>
              <div className="text-muted">{tr("Faltam cerca de {0}", clock(remaining))}</div>
            </div>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-[var(--line)]"><div className="h-full rounded-full transition-[width] duration-1000" style={{ width: `${stepPct}%`, background: 'linear-gradient(90deg, var(--accent), color-mix(in srgb, var(--accent) 55%, #fff))', boxShadow: '0 0 10px var(--accent)' }} /></div>

          <div className="grid gap-4" style={{ gridTemplateColumns: 'minmax(0, 1.55fr) minmax(0, 1fr)' }}>
            {/* palco */}
            <div className="relative overflow-hidden rounded-2xl border border-[var(--line)] p-4" style={{ background: 'radial-gradient(120% 90% at 30% 0%, color-mix(in srgb, var(--accent) 16%, transparent), transparent 60%), var(--surface)' }}>
              {stage === 'pair' ? (
                <div className="flex items-center gap-5">
                  <div className="relative flex h-[210px] w-[210px] shrink-0 items-center justify-center">
                    <ProgressRing pct={stepPct} />
                    <div className="absolute inset-[18px] rounded-full" style={{ background: 'radial-gradient(circle, color-mix(in srgb, var(--accent) 18%, transparent), transparent 70%)' }} />
                    <FanSpinner rpm={activeRpm} size={150} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{tr("Pareamento")}</div>
                    <div className="mt-0.5 break-words text-[18px] font-semibold leading-tight">{activeFan ? nameOf(activeFan) : tr("Todas as saídas")}</div>
                    <div className="mt-3 flex items-baseline gap-1.5"><span className="text-[40px] font-semibold leading-none tabular-nums">{fmt(activeRpm)}</span><span className="text-[13px] text-muted">RPM</span></div>
                    {active && rows[active]?.cmd !== undefined && <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--accent)]"><Activity size={12} />{tr("Comando: {0}%", rows[active].cmd!)}</div>}
                    <div className="mt-3"><LiveChart data={activeSensor ? hist.current.get(activeSensor) || [] : []} /></div>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-baseline justify-between">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{tr("Calibração ao vivo")}</div>
                    <div className="text-[11px] text-muted">{tr("RPM medido em cada porcentagem")}</div>
                  </div>
                  <CurveStage fans={fans.filter((f) => rows[f.id]?.points.length)} rows={rows} nameOf={nameOf} />
                </div>
              )}
              <div className="mt-3 flex items-start gap-2 border-t border-[var(--line)] pt-3 text-[12.5px]">
                <Loader2 size={14} className="mt-0.5 shrink-0 animate-spin text-[var(--accent)]" /><span>{step}</span>
              </div>
              {/* linha do tempo, embaixo da fan */}
              <div className="mt-3 border-t border-[var(--line)] pt-3">
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">{tr("Acontecimentos")}</div>
                <ul className="space-y-1">
                  {events.map((e) => (
                    <li key={e.at + e.text} className="anim-fade flex gap-2 text-[11.5px] leading-snug">
                      <span className="shrink-0 tabular-nums text-faint">{new Date(e.at).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                      <span className={cx(e.kind === 'ok' ? 'text-fg' : e.kind === 'warn' ? 'text-[var(--warn)]' : 'text-muted')}>{e.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* saídas */}
            <div className="flex min-w-0 flex-col gap-2">
              <div className="no-scrollbar max-h-[560px] space-y-1.5 overflow-y-auto pr-0.5">
                {fans.map((f, i) => <OutputRow key={f.id} name={nameOf(f)} row={rows[f.id]} active={f.id === active} rpm={rows[f.id]?.sensor ? lastSpeeds.current.get(rows[f.id].sensor!) : (f.id === active ? activeRpm : undefined)} color={tone(i)} />)}
              </div>
            </div>
          </div>
        </div>
      )}

      {stage === 'done' && <Results fans={fans} rows={rows} nameOf={nameOf} onName={onName} elapsed={elapsed} />}
    </Modal>
  );
}

// ---------- peças da tela ----------
function Intro({ count }: { count: number }) {
  const steps = [
    { icon: <Link2 size={16} />, title: tr("Pareamento"), text: tr("Cada saída desce sozinha para 35%, e o CleanCode vê qual sensor de RPM cai. Assim ele sabe qual sensor é de cada fan e quais saídas estão vazias.") },
    { icon: <Activity size={16} />, title: tr("Calibração"), text: tr("Todas as fans vão a 100% e descem de 10 em 10 pontos até 0%. O CleanCode mede o RPM em cada passo e acha onde cada fan para e volta a girar.") },
    { icon: <CheckCircle2 size={16} />, title: tr("Resultado"), text: tr("Você vê a curva de cada fan e pode dar um nome a ela. No fim, cada fan volta à configuração de antes.") },
  ];
  return (
    <div className="space-y-3 text-[13px]">
      <p>{tr("O CleanCode testa cada saída da placa sozinho, sem você precisar ouvir nada.")}</p>
      <div className="grid grid-cols-3 gap-2">
        {steps.map((s, i) => (
          <div key={i} className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3">
            <div className="flex items-center gap-1.5 font-semibold"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent)]">{s.icon}</span>{s.title}</div>
            <div className="mt-1.5 text-[12px] leading-snug text-muted">{s.text}</div>
          </div>
        ))}
      </div>
      <div className="flex items-start gap-2.5 rounded-xl border border-[color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color-mix(in_srgb,var(--warn)_8%,transparent)] p-3">
        <Clock size={16} className="mt-0.5 shrink-0 text-[var(--warn)]" />
        <div className="space-y-1">
          <div className="font-semibold">{tr("O teste leva de 3 a 8 minutos")}</div>
          <div className="text-[12px] text-muted">{tr("As fans vão acelerar e desacelerar nesse tempo. Feche jogos e programas pesados, e não use outro programa de controle de fans ao mesmo tempo. Uma bomba de water cooler nunca desce abaixo de 60%.")}</div>
          <div className="flex items-center gap-1.5 text-[12px] text-muted"><Bell size={12} />{tr("Você pode minimizar o CleanCode. Quando o teste terminar, chega uma notificação na área de trabalho.")}</div>
        </div>
      </div>
      <p className="text-[12px] text-muted">{tr("{0} saídas serão testadas.", count)}</p>
    </div>
  );
}

function Stepper({ stage }: { stage: Stage }) {
  const items: [Stage, string][] = [['pair', tr("Pareamento")], ['calib', tr("Calibração")], ['done', tr("Resultado")]];
  const idx = items.findIndex(([s]) => s === stage);
  return (
    <div className="flex items-center gap-1.5">
      {items.map(([s, label], i) => (
        <React.Fragment key={s}>
          {i > 0 && <span className={cx('h-px w-6', i <= idx ? 'bg-[var(--accent)]' : 'bg-[var(--line)]')} />}
          <span className={cx('flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold transition-colors', i === idx ? 'bg-[var(--accent)] text-[var(--on-accent)] shadow-[0_0_14px_color-mix(in_srgb,var(--accent)_50%,transparent)]' : i < idx ? 'bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent)]' : 'bg-[var(--surface-2)] text-muted')}>
            {i < idx ? <CheckCircle2 size={12} /> : <span className="tabular-nums">{i + 1}</span>}{label}
          </span>
        </React.Fragment>
      ))}
    </div>
  );
}

/** Anel de progresso em volta da fan em teste, com um brilho que gira. */
function ProgressRing({ pct }: { pct: number }) {
  const r = 98, c = 2 * Math.PI * r;
  return (
    <svg width={210} height={210} className="absolute inset-0 -rotate-90">
      <circle cx={105} cy={105} r={r} fill="none" stroke="var(--line)" strokeWidth={4} />
      <circle cx={105} cy={105} r={r} fill="none" stroke="var(--accent)" strokeWidth={4} strokeLinecap="round" strokeDasharray={`${(c * pct) / 100} ${c}`} style={{ transition: 'stroke-dasharray 1s ease', filter: 'drop-shadow(0 0 6px var(--accent))' }} />
      <circle cx={105} cy={105} r={r} fill="none" stroke="var(--accent)" strokeOpacity={0.5} strokeWidth={4} strokeLinecap="round" strokeDasharray={`14 ${c}`} className="origin-center animate-[spin_2.6s_linear_infinite]" style={{ transformBox: 'fill-box' }} />
    </svg>
  );
}

/** RPM dos últimos 90 segundos do sensor em teste. */
function LiveChart({ data }: { data: number[] }) {
  const W = 330, H = 82;
  const top = Math.max(500, ...data) * 1.12;
  const d = data.map((v, i) => `${i ? 'L' : 'M'}${((i / Math.max(1, 89)) * W).toFixed(1)},${(H - (v / top) * (H - 6) - 3).toFixed(1)}`).join(' ');
  const lx = ((data.length - 1) / 89) * W, ly = data.length ? H - (data[data.length - 1] / top) * (H - 6) - 3 : H;
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} className="overflow-visible">
      <defs><linearGradient id="lcg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--accent)" stopOpacity=".35" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></linearGradient></defs>
      {[0.25, 0.5, 0.75].map((k) => <line key={k} x1="0" x2={W} y1={H * k} y2={H * k} stroke="var(--line)" strokeDasharray="2 4" />)}
      {data.length > 1 && <><path d={`${d} L${lx},${H} L0,${H} Z`} fill="url(#lcg)" /><path d={d} fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeLinejoin="round" /><circle cx={lx} cy={ly} r="3.5" fill="var(--accent)" className="animate-pulse" /></>}
    </svg>
  );
}

/** Curvas da calibração sendo desenhadas: uma linha por fan, com os pontos aparecendo a cada medida. */
function CurveStage({ fans, rows, nameOf }: { fans: FanControlInfo[]; rows: Record<string, Row>; nameOf: (f: FanControlInfo) => string }) {
  const W = 560, H = 230, x0 = 40, y1 = H - 22;
  const top = Math.max(1000, ...fans.map((f) => rows[f.id]?.max || 0)) * 1.08;
  const X = (p: number) => x0 + (p / 100) * (W - x0 - 8), Y = (r: number) => y1 - (r / top) * (y1 - 8);
  return (
    <div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} className="mt-2 overflow-visible">
        {[0, 25, 50, 75, 100].map((p) => <g key={p}><line x1={X(p)} x2={X(p)} y1={8} y2={y1} stroke="var(--line)" strokeDasharray="2 4" /><text x={X(p)} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--muted)">{p}%</text></g>)}
        {[0.5, 1].map((k) => <text key={k} x={x0 - 6} y={Y(top * k / 1.08) + 3} textAnchor="end" fontSize="10" fill="var(--muted)">{fmt(top * k / 1.08)}</text>)}
        {fans.map((f, i) => {
          const pts = [...(rows[f.id]?.points || [])].sort((a, b) => a[0] - b[0]);
          const d = pts.map(([p, r], j) => `${j ? 'L' : 'M'}${X(p).toFixed(1)},${Y(r).toFixed(1)}`).join(' ');
          return (
            <g key={f.id}>
              {pts.length > 1 && <path d={d} fill="none" stroke={tone(i)} strokeWidth="2" strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 4px ${tone(i)})` }} />}
              {pts.map(([p, r]) => <circle key={p} cx={X(p)} cy={Y(r)} r="3.2" fill={tone(i)} className="anim-pop" />)}
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {fans.map((f, i) => <span key={f.id} className="flex items-center gap-1.5 text-[11.5px] text-muted"><span className="h-2 w-2 rounded-full" style={{ background: tone(i) }} />{nameOf(f)}</span>)}
      </div>
    </div>
  );
}

const STATUS: Record<Status, { label: string; cls: string; icon: React.ReactNode }> = {
  wait: { label: tr("Aguardando"), cls: 'text-faint', icon: <span className="h-1.5 w-1.5 rounded-full bg-current" /> },
  pairing: { label: tr("Pareando"), cls: 'text-[var(--accent)]', icon: <Loader2 size={11} className="animate-spin" /> },
  paired: { label: tr("Pareada"), cls: 'text-[var(--accent)]', icon: <Link2 size={11} /> },
  empty: { label: tr("Vazia"), cls: 'text-faint', icon: <CircleSlash size={11} /> },
  nofollow: { label: tr("Não segue a placa"), cls: 'text-[var(--warn)]', icon: <AlertTriangle size={11} /> },
  calib: { label: tr("Calibrando"), cls: 'text-[var(--accent)]', icon: <Loader2 size={11} className="animate-spin" /> },
  ready: { label: tr("Pronta"), cls: 'text-[var(--accent)]', icon: <CheckCircle2 size={11} /> },
};
function OutputRow({ name, row, active, rpm, color }: { name: string; row?: Row; active: boolean; rpm?: number; color: string }) {
  const st = STATUS[row?.status || 'wait'];
  const dim = row?.status === 'empty';
  return (
    <div className={cx('flex items-center gap-2.5 rounded-xl border px-2.5 py-1.5 transition-all duration-300', active ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_8%,var(--surface))] shadow-[0_0_16px_-4px_var(--accent)]' : 'border-[var(--line)] bg-[var(--surface)]', dim && 'opacity-55')}>
      <span className="shrink-0">{dim ? <span className="flex h-[34px] w-[34px] items-center justify-center text-faint"><FanIcon size={22} /></span> : <FanSpinner rpm={rpm} size={34} />}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {row?.points.length ? <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} /> : null}
          <span className="min-w-0 break-words text-[12.5px] font-semibold leading-tight">{name}</span>
        </div>
        <div className={cx('flex items-center gap-1 text-[11px]', st.cls)}>{st.icon}{st.label}{row?.cmd !== undefined && row.status !== 'empty' && row.status !== 'ready' && <span className="text-faint">{tr(", em {0}%", row.cmd)}</span>}</div>
      </div>
      <div className="shrink-0 text-right">
        <div className="text-[13px] font-semibold tabular-nums">{rpm !== undefined && !dim ? fmt(rpm) : '—'}</div>
        <div className="text-[10px] text-faint">RPM</div>
      </div>
    </div>
  );
}

/** Explica, em palavras simples, como a fan se comporta nas velocidades baixas. */
function describe(r: Row | undefined, pump: boolean): string {
  if (!r) return '';
  const min = [...r.points].sort((a, b) => a[0] - b[0])[0]?.[1];
  if (pump) return tr("A bomba nunca desce abaixo de 60%, por segurança. Por isso, ela gira sempre, no mínimo a {0} RPM.", fmt(min));
  if (r.stop === undefined) return tr("Esta fan nunca desliga: mesmo pedindo 0%, ela continua girando a {0} RPM.", fmt(min));
  if (r.start === undefined) return tr("Esta fan desliga em {0}% ou menos, e não voltou a girar até {1}%.", r.stop, Math.min(100, r.stop + 30));
  return tr("Esta fan desliga em {0}% ou menos. Para voltar a girar, ela precisa de pelo menos {1}%.", r.stop, r.start);
}

function Results({ fans, rows, nameOf, onName, elapsed }: { fans: FanControlInfo[]; rows: Record<string, Row>; nameOf: (f: FanControlInfo) => string; onName: (id: string, patch: Partial<FanConfig>) => void; elapsed: number }) {
  const isPump = (f: FanControlInfo) => /bomba|pump/i.test(nameOf(f));
  const count = (s: Status) => fans.filter((f) => rows[f.id]?.status === s).length;
  const ok = count('ready'), empty = count('empty'), nf = count('nofollow');
  return (
    <div className="space-y-3 text-[13px]">
      <div className="grid grid-cols-4 gap-2">
        {[[tr("Fans calibradas"), ok, 'var(--accent)'], [tr("Não seguem a placa"), nf, 'var(--warn)'], [tr("Saídas vazias"), empty, 'var(--muted)'], [tr("Tempo do teste"), clock(elapsed), 'var(--fg)']].map(([l, v, c]) => (
          <div key={l as string} className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2">
            <div className="text-[11px] text-muted">{l}</div>
            <div className="text-[22px] font-semibold tabular-nums" style={{ color: c as string }}>{v}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {fans.filter((f) => rows[f.id]?.status !== 'empty').map((f, i) => {
          const r = rows[f.id];
          return (
            <div key={f.id} className="rounded-xl border border-[var(--line)] p-3">
              <div className="flex items-center gap-2">
                {r?.status === 'ready' ? <CheckCircle2 size={15} className="shrink-0 text-[var(--accent)]" /> : <AlertTriangle size={15} className="shrink-0 text-[var(--warn)]" />}
                <span className="min-w-0 break-words font-semibold leading-tight">{nameOf(f)}</span>
                {r?.max ? <span className="ml-auto shrink-0 text-[12px] tabular-nums text-muted">{tr("até {0} RPM", fmt(r.max))}</span> : null}
              </div>
              <div className="mt-0.5 text-[12px] text-muted">
                {r?.status === 'nofollow' ? tr("Tem uma fan girando, mas o RPM não mudou com o pedido. Ela pode estar num hub que não segue a placa.")
                  : describe(r, isPump(f))}
              </div>
              {r?.points.length ? <MiniCurve points={r.points} max={r.max || 1} color={tone(i)} /> : null}
              <input list="fan-names" defaultValue={nameOf(f)} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== nameOf(f)) onName(f.id, { label: v, pump: /bomba|pump/i.test(v) || undefined }); }}
                placeholder={tr("Dê um nome, por exemplo Gabinete, frente")} className="mt-2 h-7 w-full rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 text-[12.5px] outline-none focus:border-[var(--accent)]" />
            </div>
          );
        })}
      </div>
      <datalist id="fan-names">{SUGGEST.map((s) => <option key={s} value={s} />)}</datalist>
      {empty > 0 && <div className="text-[12px] text-muted">{tr("As saídas vazias ficam escondidas na tela Airflow Control.")}</div>}
      <div className="text-[12px] text-muted">{tr("As medidas ficam salvas. Rode o teste de novo quando trocar uma fan de lugar.")}</div>
    </div>
  );
}

/** Curva do RPM medido em cada porcentagem. */
function MiniCurve({ points: raw, max, color }: { points: [number, number][]; max: number; color: string }) {
  const W = 300, H = 56;
  const points = [...raw].sort((a, b) => a[0] - b[0]);
  const d = points.map(([p, r], i) => `${i ? 'L' : 'M'}${((p / 100) * W).toFixed(1)},${(H - (r / max) * (H - 6) - 3).toFixed(1)}`).join(' ');
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} className="mt-2 overflow-visible">
      <line x1="0" x2={W} y1={H - 3} y2={H - 3} stroke="var(--line)" />
      <path d={`${d} L${W},${H - 3} L0,${H - 3} Z`} fill={color} opacity=".12" />
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      {points.map(([p, r]) => <circle key={p} cx={(p / 100) * W} cy={H - (r / max) * (H - 6) - 3} r="2.4" fill={color} />)}
    </svg>
  );
}
