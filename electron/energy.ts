// Registro da energia gasta por dia, guardado num arquivo na pasta de dados do app (energia.json).
//
// O CleanCode lê o consumo a cada 5 segundos enquanto está aberto, inclusive minimizado na bandeja, e soma a energia de
// cada dia. O arquivo fica na pasta de dados do app, que a atualização não apaga; por isso, o total do dia e do mês não
// zera ao atualizar. Quando o CleanCode está fechado (ou o computador está desligado ou dormindo), nada é somado.
//
// A leitura é leve: no Windows, o app lê só o arquivo que o programa dos sensores já grava (sem abrir outros programas)
// e só quando o monitoramento avançado está ativo. O consumo é o mesmo do Monitor de hardware: em cada peça, vale o
// maior valor de consumo (o do pacote, que já inclui as partes), e as peças são somadas.
import { app, ipcMain } from 'electron';
import fs from 'fs';
import path from 'path';
import { system } from './platform';
import { t, LOCALE } from './i18n';
import { withOthers } from './otherPower';

export interface EnergyDay { wh: number; s: number; peak: number; peakAt: number }
interface EnergyFile { v: 1; days: Record<string, EnergyDay>; /** avisos da meta já enviados, por mês (80 e 100) */ alerts?: Record<string, number[]> }

const TICK = 5000, KEEP_DAYS = 400;
const file = () => path.join(app.getPath('userData'), 'energia.json');
let data: EnergyFile = { v: 1, days: {} };
let last: { at: number; w: number } | null = null;
let dirty = false;

/** Data local no formato AAAA-MM-DD. */
const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function load() {
  try { const j = JSON.parse(fs.readFileSync(file(), 'utf8')); if (j && j.v === 1 && j.days && typeof j.days === 'object') data = j; } catch { /* primeiro uso */ }
}
function save() {
  if (!dirty) return;
  const keys = Object.keys(data.days).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete data.days[k];
  try { const tmp = file() + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, file()); dirty = false; } catch { /* tenta de novo no próximo minuto */ }
}

/** Soma de um valor por peça: o maior valor de consumo de cada peça. */
function sumParts(list: { hw?: string; kind: string; group?: string; unit?: string; value: number }[]) {
  const per = new Map<string, number>();
  for (const x of list) {
    if (x.group !== 'power' || (x.unit ?? 'W') !== 'W' || !isFinite(x.value) || x.value <= 0.05) continue;
    const k = x.hw || x.kind; per.set(k, Math.max(per.get(k) ?? 0, x.value));
  }
  return per.size ? [...per.values()].reduce((a, b) => a + b, 0) : undefined;
}

async function readWatts(): Promise<number | undefined> {
  if (process.platform === 'win32') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Lhm = require('./platform/win32/lhm') as typeof import('./platform/win32/lhm');
    // no desktop, o total soma a estimativa das peças sem sensor e a perda da fonte (ver otherPower.ts), igual ao Monitor
    const wall = (flat: ReturnType<typeof Lhm.flatten>) => { const m = sumParts(flat); return m === undefined ? undefined : withOthers(m, flat.filter((x) => x.group === 'fan' && x.kind !== 'gpu').map((x) => ({ name: x.name, rpm: x.value }))).total; };
    if (await Lhm.advancedActive().catch(() => false)) return wall(Lhm.flatten(await Lhm.snapshot().catch(() => null)));
    // sem a tarefa desta versão, vale o arquivo que a tarefa de sensores grava, se ele for recente (as leituras continuam
    // válidas; só a versão do programa é outra)
    try {
      const f = path.join(process.env.ProgramData || 'C:\\ProgramData', 'CleanCode', 'sensors.json');
      if (Date.now() - fs.statSync(f).mtimeMs > 15000) return undefined;
      return wall(Lhm.flatten(JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))));
    } catch { return undefined; }
  }
  const live = await system.metrics.hwLive().catch(() => null);
  if (!live) return undefined;
  // no Mac, o consumo do sistema inteiro vem do próprio sistema; a bateria só conta quando está descarregando
  return live.power.systemW ?? (live.power.batteryW !== undefined && live.power.batteryW < 0 ? -live.power.batteryW : sumParts(live.sensors || []));
}

async function tick() {
  const w = await readWatts().catch(() => undefined);
  const now = Date.now();
  if (w === undefined) { last = null; return; }
  if (last) {
    const dt = (now - last.at) / 1000;
    // intervalos longos (computador dormindo, app travado) ficam de fora, para não somar energia que não foi medida
    if (dt > 0 && dt < 20) {
      const k = dayKey(now), d = data.days[k] || (data.days[k] = { wh: 0, s: 0, peak: 0, peakAt: 0 });
      d.wh += (((last.w + w) / 2) * dt) / 3600; d.s += dt;
      if (w > d.peak) { d.peak = w; d.peakAt = now; }
      dirty = true;
    }
  }
  last = { at: now, w };
}

// ---------- meta de gasto do mês ----------
interface EnergyOpts { cfg: () => { price: number; budget: number; notify: boolean }; notify: (title: string, detail: string) => void }
const CURRENCY = LOCALE.startsWith('pt') ? 'BRL' : LOCALE.startsWith('es') ? 'EUR' : 'USD';
const money = (v: number) => v.toLocaleString(LOCALE, { style: 'currency', currency: CURRENCY, maximumFractionDigits: 2 });
/** Avisa uma vez por mês quando o gasto estimado chega a 80% da meta e outra vez quando passa da meta. */
function checkBudget(o: EnergyOpts) {
  const { price, budget, notify } = o.cfg();
  if (!notify || !(price > 0) || !(budget > 0)) return;
  const month = dayKey(Date.now()).slice(0, 7);
  const wh = Object.entries(data.days).filter(([k]) => k.startsWith(month)).reduce((a, [, d]) => a + d.wh, 0);
  const cost = (wh / 1000) * price, sent = (data.alerts ||= {})[month] ||= [];
  for (const th of [100, 80]) {
    if (cost < (budget * th) / 100 || sent.includes(th)) continue;
    sent.push(th); if (th === 100 && !sent.includes(80)) sent.push(80); dirty = true; save();
    if (th === 100) o.notify(t("Você passou da meta de energia do mês"), t("O gasto estimado deste mês está em {0}, e a meta é {1}.", money(cost), money(budget)));
    else o.notify(t("Você chegou a 80% da meta de energia do mês"), t("O gasto estimado deste mês está em {0}, e a meta é {1}.", money(cost), money(budget)));
    break;
  }
}

let started = false;
export function startEnergy(o: EnergyOpts) {
  if (started) return; started = true;
  load();
  const loop = async () => { await tick(); setTimeout(loop, TICK); };
  setTimeout(loop, 8000); // espera o app terminar de abrir
  setInterval(() => { save(); try { checkBudget(o); } catch { /* */ } }, 60000);
  app.on('before-quit', save);
  ipcMain.handle('energy:history', () => ({ days: data.days, today: dayKey(Date.now()), now: last?.w }));
}
