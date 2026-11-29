// Assistente "Identificar fans": descobre sozinho, sem você precisar ouvir, o que está ligado em cada saída da placa.
// Funciona em duas fases, com os mesmos critérios de estabilidade usados por programas de controle de fans conhecidos:
// 1. Pareamento: todas as saídas vão para 75% e o RPM estabiliza. Depois, uma saída de cada vez desce para 35%; o sensor de
//    RPM que cair (10% em até 10 segundos, ou 20% em até 30 segundos) é o dessa saída. Se nenhum cair, a saída está vazia
//    (sem RPM) ou a fan está num hub que não segue a placa.
// 2. Calibração, com todas as fans ao mesmo tempo: 100% até estabilizar (o RPM máximo) e depois de 10 em 10 pontos até 0%,
//    guardando o RPM médio de cada passo. Onde a fan para, o assistente sobe de 2 em 2 pontos para achar onde ela volta.
// "Estável" quer dizer 3 leituras seguidas, uma por segundo, com no máximo 32 RPM de diferença.
// Uma bomba de water cooler nunca desce abaixo de 60% (o pedido é limitado no processo principal).
import React, { useEffect, useRef, useState } from 'react';
import { Gauge, CheckCircle2, AlertTriangle, CircleSlash, Loader2 } from 'lucide-react';
import { cc, FanCalib, FanConfig, FanControlInfo, FanState } from '../lib/api';
import { Button, Modal, cx } from '../components/ui';
import { t as tr, LOCALE } from '../lib/i18n';

const fmt = (v?: number) => (v === undefined || isNaN(v) ? '—' : Math.round(v).toLocaleString(LOCALE));
const SUGGEST = [tr("Cooler do processador"), tr("Bomba do water cooler"), tr("Gabinete, frente"), tr("Gabinete, atrás"), tr("Gabinete, em cima"), tr("Gabinete, embaixo")];
type Phase = 'intro' | 'running' | 'done';
interface Out { id: string; calib: FanCalib }

export function FanWizard({ open, onClose, candidates, live, nameOf, onName }: {
  open: boolean; onClose: () => void; candidates: FanControlInfo[]; live: React.MutableRefObject<FanState | null>;
  nameOf: (f: FanControlInfo) => string; onName: (id: string, patch: Partial<FanConfig>) => void;
}) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [step, setStep] = useState('');
  const [progress, setProgress] = useState(0);
  const [outs, setOuts] = useState<Out[]>([]);
  const cancelled = useRef(false);
  const testing = useRef(new Set<string>());
  const list = useRef<FanControlInfo[]>([]);

  // termina todos os testes (ao fechar, ao cancelar ou ao sair da tela): as fans voltam à configuração de antes
  const release = async () => { const ids = [...testing.current]; testing.current.clear(); await Promise.all(ids.map((id) => cc.fanTest(id, null).catch(() => {}))); };
  useEffect(() => () => { cancelled.current = true; void release(); }, []);
  useEffect(() => { if (open) { cancelled.current = false; list.current = candidates; setPhase('intro'); setOuts([]); setProgress(0); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const sleep = (ms: number) => new Promise<void>((ok, no) => { const t = setTimeout(ok, ms); if (cancelled.current) { clearTimeout(t); no(new Error('cancel')); } });
  const set = async (id: string, pct: number) => { testing.current.add(id); await cc.fanTest(id, pct); };
  // RPM de cada sensor; sem a lista completa (prévia), cada saída usa o RPM dela mesma
  const speeds = (): Map<string, number> => {
    const s = live.current;
    if (s?.speeds?.length) return new Map(s.speeds.map((x) => [x.id, x.value]));
    return new Map((s?.controls || []).map((c) => [c.id, c.rpm ?? 0]));
  };
  const ownRpm = (id: string) => live.current?.controls.find((c) => c.id === id)?.rpm ?? 0;
  /** Espera cada sensor ficar estável (3 leituras com até 32 RPM de diferença) e devolve a média e o maior valor. */
  const waitStable = async (ids: string[], timeoutMs: number) => {
    const hist = new Map<string, number[]>(ids.map((i) => [i, []]));
    const done = new Map<string, { avg: number; max: number }>();
    const t0 = Date.now();
    while (done.size < ids.length && Date.now() - t0 < timeoutMs) {
      await sleep(1000);
      const now = speeds();
      for (const id of ids) {
        if (done.has(id)) continue;
        const h = hist.get(id)!; h.push(now.get(id) ?? 0); if (h.length > 6) h.shift();
        const last = h.slice(-3);
        if (last.length === 3 && Math.max(...last) - Math.min(...last) <= 32) done.set(id, { avg: last.reduce((a, b) => a + b, 0) / 3, max: Math.max(...h) });
      }
    }
    // quem não estabilizou no tempo fica com a média das últimas leituras
    for (const id of ids) if (!done.has(id)) { const h = hist.get(id)!.slice(-3); done.set(id, { avg: h.length ? h.reduce((a, b) => a + b, 0) / h.length : 0, max: Math.max(0, ...h) }); }
    return done;
  };

  const run = async () => {
    setPhase('running'); setOuts([]);
    const fans = list.current;
    const result = new Map<string, FanCalib>();
    const paired = new Map<string, string>(); // saída → sensor de RPM
    try {
      // ---------- 1. pareamento ----------
      setStep(tr("Colocando todas as fans em 75% e esperando o RPM estabilizar.")); setProgress(3);
      await Promise.all(fans.map((f) => set(f.id, 75)));
      await waitStable([...speeds().keys()], 60000);
      for (let i = 0; i < fans.length; i++) {
        const f = fans[i];
        setStep(tr("Pareando {0} ({1} de {2}): a saída desce para 35% e o CleanCode vê qual sensor de RPM cai.", nameOf(f), i + 1, fans.length));
        setProgress(5 + (i / fans.length) * 40);
        const base = speeds();
        const free = [...base.keys()].filter((k) => ![...paired.values()].includes(k) && (base.get(k) ?? 0) > 0);
        await set(f.id, 35);
        const t0 = Date.now(); let found: string | undefined;
        while (!found && Date.now() - t0 < 30000) {
          await sleep(1000);
          const now = speeds(), el = Date.now() - t0;
          let best = 0;
          for (const k of free) {
            const b = base.get(k) ?? 0, drop = b > 0 ? (b - (now.get(k) ?? 0)) / b : 0;
            if (((el <= 10000 && drop >= 0.1) || drop >= 0.2) && drop > best) { best = drop; found = k; }
          }
        }
        if (found) paired.set(f.id, found);
        else result.set(f.id, { points: [], result: ownRpm(f.id) > 0 ? 'nofollow' : 'empty', at: Date.now() });
        await set(f.id, 75);
        await sleep(3000);
      }

      // ---------- 2. calibração, com todas as fans pareadas ao mesmo tempo ----------
      const cal = fans.filter((f) => paired.has(f.id));
      const points = new Map<string, [number, number][]>(cal.map((f) => [f.id, []]));
      const maxRpm = new Map<string, number>(), stopAt = new Map<string, number>(), startAt = new Map<string, number>();
      if (cal.length) {
        setStep(tr("Calibrando: todas as fans em 100% até o RPM estabilizar.")); setProgress(48);
        await Promise.all(cal.map((f) => set(f.id, 100)));
        const top = await waitStable(cal.map((f) => paired.get(f.id)!), 80000);
        for (const f of cal) { const v = top.get(paired.get(f.id)!)!; maxRpm.set(f.id, v.max); points.get(f.id)!.push([100, Math.round(v.avg)]); }
        // de 10 em 10 pontos até 0%; quem parou sai da descida
        for (let pct = 90; pct >= 0; pct -= 10) {
          const going = cal.filter((f) => !stopAt.has(f.id));
          if (!going.length) break;
          setStep(tr("Calibrando: medindo o RPM em {0}%.", pct)); setProgress(48 + ((90 - pct) / 90) * 35);
          await Promise.all(going.map((f) => set(f.id, pct)));
          const r = await waitStable(going.map((f) => paired.get(f.id)!), 20000);
          for (const f of going) {
            const v = Math.round(r.get(paired.get(f.id)!)!.avg);
            points.get(f.id)!.push([pct, v]);
            if (v < 50) stopAt.set(f.id, pct);
          }
        }
        // onde a fan volta a girar: sobe de 2 em 2 pontos a partir de onde ela parou
        const stopped = cal.filter((f) => stopAt.has(f.id));
        for (let up = 2; up <= 30 && stopped.some((f) => !startAt.has(f.id)); up += 2) {
          const going = stopped.filter((f) => !startAt.has(f.id));
          setStep(tr("Calibrando: procurando a porcentagem em que a fan volta a girar.")); setProgress(85 + (up / 30) * 12);
          await Promise.all(going.map((f) => set(f.id, Math.min(100, stopAt.get(f.id)! + up))));
          const r = await waitStable(going.map((f) => paired.get(f.id)!), 20000);
          for (const f of going) if ((r.get(paired.get(f.id)!)!.avg) >= 50) startAt.set(f.id, Math.min(100, stopAt.get(f.id)! + up));
        }
        for (const f of cal) result.set(f.id, { sensor: paired.get(f.id), maxRpm: maxRpm.get(f.id), points: points.get(f.id)!.sort((a, b) => a[0] - b[0]), stopPct: stopAt.get(f.id), startPct: startAt.get(f.id), result: 'ok', at: Date.now() });
      }
      setProgress(100);
    } catch { /* cancelado: o que já foi medido fica de fora */ }
    await release();
    if (cancelled.current) return;
    const done = fans.filter((f) => result.has(f.id)).map((f) => ({ id: f.id, calib: result.get(f.id)! }));
    for (const o of done) onName(o.id, { calib: o.calib });
    setOuts(done); setPhase('done');
  };
  const cancel = async () => { cancelled.current = true; await release(); onClose(); };

  const fanById = (id: string) => list.current.find((x) => x.id === id);
  return (
    <Modal open={open} onClose={phase === 'running' ? () => void cancel() : onClose} title={tr("Identificar fans")} width={640}
      footer={phase === 'intro' ? <><Button variant="ghost" onClick={onClose}>{tr("Cancelar")}</Button><Button variant="primary" icon={<Gauge size={14} />} onClick={() => void run()}>{tr("Começar o teste")}</Button></>
        : phase === 'running' ? <Button variant="ghost" onClick={() => void cancel()}>{tr("Parar o teste")}</Button>
          : <Button variant="primary" onClick={onClose}>{tr("Concluir")}</Button>}>
      {phase === 'intro' && (
        <div className="space-y-2.5 text-[13px]">
          <p>{tr("O CleanCode testa cada saída da placa sozinho, sem você precisar ouvir nada. Ele descobre qual sensor de RPM pertence a cada saída, quais saídas estão vazias e mede cada fan de 100% a 0%.")}</p>
          <p className="text-muted">{tr("O teste leva de 3 a 8 minutos, e as fans vão acelerar e desacelerar nesse tempo. Feche jogos e programas pesados antes, e não use outro programa de controle de fans ao mesmo tempo. Uma bomba de water cooler nunca desce abaixo de 60%.")}</p>
          <p className="text-muted">{tr("{0} saídas serão testadas.", list.current.length)}</p>
        </div>
      )}
      {phase === 'running' && (
        <div className="space-y-3 text-[13px]">
          <div className="flex items-center gap-2.5"><Loader2 size={16} className="shrink-0 animate-spin text-[var(--accent)]" /><span>{step}</span></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--line)]"><div className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-700" style={{ width: `${progress}%` }} /></div>
          <div className="text-[12px] text-muted">{tr("Quando o teste terminar, as fans voltam sozinhas para a configuração de antes.")}</div>
        </div>
      )}
      {phase === 'done' && (
        <div className="space-y-2 text-[13px]">
          <div className="mb-1 font-semibold">{tr("Pronto. Veja o que o CleanCode mediu em cada saída:")}</div>
          {outs.map(({ id, calib: c }) => {
            const f = fanById(id);
            return (
              <div key={id} className="flex items-start gap-2.5 rounded-lg border border-[var(--line)] p-2.5">
                {c.result === 'ok' ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" /> : c.result === 'empty' ? <CircleSlash size={16} className="mt-0.5 shrink-0 text-faint" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0 text-[var(--warn)]" />}
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{f ? nameOf(f) : id}</div>
                  <div className="text-[12px] text-muted">
                    {c.result === 'empty' ? tr("Saída vazia: nenhuma fan ligada nela.")
                      : c.result === 'nofollow' ? tr("Tem uma fan girando, mas o RPM não mudou com o pedido. Ela pode estar num hub que não segue a placa.")
                        : [tr("Até {0} RPM.", fmt(c.maxRpm)), c.stopPct !== undefined ? tr("Para em {0}% e volta a girar em {1}%.", c.stopPct, c.startPct ?? '—') : tr("Não para nem em 0%.")].join(' ')}
                  </div>
                  {c.result === 'ok' && c.points.length > 1 && <MiniCurve points={c.points} max={c.maxRpm || 1} />}
                  {c.result !== 'empty' && f && (
                    <input list="fan-names" defaultValue={f ? nameOf(f) : ''} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== nameOf(f)) onName(id, { label: v, pump: /bomba|pump/i.test(v) || undefined }); }}
                      placeholder={tr("Dê um nome, por exemplo Gabinete, frente")} className="mt-1.5 h-7 w-full rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 text-[12.5px] outline-none focus:border-[var(--accent)]" />
                  )}
                </div>
              </div>
            );
          })}
          <datalist id="fan-names">{SUGGEST.map((s) => <option key={s} value={s} />)}</datalist>
          <div className="pt-1 text-[12px] text-muted">{tr("As medidas ficam salvas. Rode o teste de novo quando trocar uma fan de lugar.")}</div>
        </div>
      )}
    </Modal>
  );
}

/** Curvinha do RPM medido em cada porcentagem. */
function MiniCurve({ points, max }: { points: [number, number][]; max: number }) {
  const W = 220, H = 40;
  const d = points.map(([p, r], i) => `${i ? 'L' : 'M'}${((p / 100) * W).toFixed(1)},${(H - (r / max) * (H - 4) - 2).toFixed(1)}`).join(' ');
  return (
    <svg width={W} height={H} className="mt-1.5 overflow-visible">
      <line x1="0" x2={W} y1={H - 2} y2={H - 2} stroke="var(--line)" />
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth="1.6" strokeLinejoin="round" />
      {points.map(([p, r]) => <circle key={p} cx={(p / 100) * W} cy={H - (r / max) * (H - 4) - 2} r="2" fill="var(--accent)" />)}
    </svg>
  );
}
