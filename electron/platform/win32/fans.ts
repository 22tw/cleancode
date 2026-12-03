// Controle das ventoinhas no Windows, pela tarefa de administrador do LibreHardwareMonitor (helper cc-lhm).
// - O app grava o pedido em %LOCALAPPDATA%\CleanCode\fans.txt. A tarefa roda com a mesma conta e lê a mesma pasta,
//   e só essa conta (e os administradores) consegue gravar nela.
// - O pedido vale por 12 segundos, e o app renova a cada 3 segundos. Se o app travar ou fechar, o pedido vence e a
//   tarefa devolve cada ventoinha ao modo automático da placa.
// - A tarefa calcula as curvas com as leituras dela, uma vez por segundo, e aplica a proteção de temperatura
//   (100% quando o processador ou a placa de vídeo chega a 90 °C). O formato do arquivo está em Program.cs (Fans).
import { app, powerMonitor } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import * as Lhm from './lhm';
import { rivals } from './fanRivals';
import type { FanConfig, FanState, FanControlInfo, FanTempSource } from '../types';

const FILE = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'CleanCode', 'fans.txt');
const LIFE = 12000, BEAT = 3000;

let config: Record<string, FanConfig> = {};
/** testes em andamento: velocidade fixa temporária, que não fica salva */
const tests = new Map<string, number>();
let paused = false;
let timer: ReturnType<typeof setInterval> | null = null;

const num = (v: number) => String(Math.round(v * 10) / 10);
/** Velocidade mínima de uma saída marcada como bomba do water cooler: uma bomba lenta ou parada esquenta o processador rápido. */
export const PUMP_MIN = 60;
// Placas de vídeo: o LibreHardwareMonitor 0.9.6 só controla placas AMD pela interface antiga do driver (Overdrive 5), e as placas
// AMD recentes ignoram esse comando sem dar erro. Por isso, o helper controla as placas AMD pelo ADLX, o SDK novo que vem no
// driver da AMD, e avisa no sensors.json (adlx: true) quando esse caminho funciona. Sem ADLX, e nas placas NVIDIA e Intel, a
// ventoinha da placa de vídeo fica só para leitura, com o selo "em breve".
let adlxOk = false;
const gpuLocked = (id: string) => id.startsWith('/gpu-') && !(adlxOk && id.startsWith('/gpu-amd/'));
/** Velocidade da curva na temperatura t (entre dois pontos, em linha reta; fora deles, o ponto da ponta). */
function interpAt(pts: [number, number][], t: number) {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [t0, p0] = pts[i - 1], [t1, p1] = pts[i]; return p0 + ((p1 - p0) * (t - t0)) / Math.max(0.001, t1 - t0); }
  return pts[pts.length - 1][1];
}
/** Pontos que o programa dos sensores recebe. Com o Zero RPM da curva ligado, a fan fica em 0% até zeroUntil e, um grau
 *  acima, já pula para a velocidade da curva (sem rampa entre o parado e o girando). */
// ---------- limite do Zero RPM nas placas AMD ----------
// Nas placas AMD, quem para a fan é o driver, e ele só para abaixo de uma temperatura gravada na própria placa. Acima
// dela, o Zero RPM deixa a fan na velocidade mínima. O ADLX não informa esse limite, e cada fabricante escolhe o seu (em
// geral, entre 50 °C e 60 °C). Por isso, o app aprende o limite de cada placa medindo:
// - fan parada com o Zero RPM valendo (0% pedido pelo CleanCode, ou a placa no automático) numa temperatura T: o limite
//   é pelo menos T;
// - fan que estava parada e voltou a girar sozinha com o 0% ainda pedido numa temperatura T: o driver ligou a fan ali,
//   então o limite é T - 1.
// Sem medição, vale 55 °C, o limite que o AMD Software mostra numa RX 6800 XT. As medições ficam em fan-zero.json.
const AMD_ZERO_DEFAULT = 55, ZERO_LO = 40, ZERO_HI = 70;
const ZERO_FILE = path.join(app.getPath('userData'), 'fan-zero.json');
let zeroSeen: Record<string, { stopped?: number; started?: number }> | null = null;
const zeroPrev = new Map<string, { rpm: number; zeroReq: boolean }>();
function zeroData() {
  if (!zeroSeen) { try { zeroSeen = JSON.parse(fs.readFileSync(ZERO_FILE, 'utf8')); } catch { zeroSeen = {}; } }
  return zeroSeen!;
}
/** Limite do Zero RPM de uma placa AMD, em °C (undefined nas outras fans). */
export function amdZeroMax(id: string): number | undefined {
  if (!id.startsWith('/gpu-amd/')) return undefined;
  const m = zeroData()[id] || {};
  const v = typeof m.started === 'number' ? m.started - 1 : Math.max(AMD_ZERO_DEFAULT, m.stopped ?? 0);
  return Math.round(Math.max(ZERO_LO, Math.min(ZERO_HI, v)));
}
/** Confere cada placa AMD numa leitura dos sensores e guarda o que aprendeu sobre o limite do Zero RPM. */
function learnZero(s: Lhm.LhmSnapshot) {
  const status = new Map((s.fans || []).map((f) => [f.id, f]));
  const all: Lhm.LhmSensor[] = [];
  const walk = (h: Lhm.LhmHardware) => { all.push(...(h.sensors || [])); (h.sub || []).forEach(walk); };
  (s.hardware || []).forEach(walk);
  let changed = false;
  for (const ctl of all.filter((x) => x.type === 'Control' && x.id?.startsWith('/gpu-amd/'))) {
    const id = ctl.id as string, base = id.split('/control/')[0];
    const fan = all.find((y) => y.type === 'Fan' && y.id?.startsWith(base + '/') && y.name === ctl.name);
    const temp = all.find((y) => y.id === base + '/temperature/0');
    if (typeof fan?.value !== 'number' || typeof temp?.value !== 'number') continue;
    const st = status.get(id);
    // o Zero RPM vale quando o CleanCode pede 0% ou quando ele não controla a placa (o automático da AMD)
    const zeroReq = !st || (st.mode !== 'emergency' && st.pct === 0);
    const prev = zeroPrev.get(id);
    zeroPrev.set(id, { rpm: fan.value, zeroReq });
    if (!zeroReq) continue;
    const m = (zeroData()[id] ||= {}), t = Math.round(temp.value);
    // a medição mais nova vale: se ela contradiz uma anterior (por exemplo, depois de uma troca de driver), a anterior sai
    if (fan.value === 0 && ((m.stopped ?? 0) < t || (m.started !== undefined && t >= m.started))) {
      m.stopped = Math.max(m.stopped ?? 0, t); if (m.started !== undefined && t >= m.started) delete m.started; changed = true;
    }
    // parada na leitura anterior e girando agora, com o 0% pedido nas duas: o driver ligou a fan nesta temperatura
    if (prev && prev.zeroReq && prev.rpm === 0 && fan.value > 200 && t >= ZERO_LO && m.started !== t) {
      m.started = t; if ((m.stopped ?? 0) >= t) m.stopped = t - 1; changed = true;
    }
  }
  if (changed) { try { fs.writeFileSync(ZERO_FILE, JSON.stringify(zeroSeen)); } catch { /* tenta de novo na próxima leitura */ } }
}
function curvePoints(id: string, c: FanConfig): [number, number][] {
  const pts = [...(c.points || [])].sort((a, b) => a[0] - b[0]) as [number, number][];
  if (!c.zeroRpm || typeof c.zeroUntil !== 'number' || !pts.length) return pts;
  const z = Math.round(Math.min(amdZeroMax(id) ?? 85, c.zeroUntil));
  return [[z, 0], [z + 1, Math.max(1, interpAt(pts, z + 1))], ...pts.filter(([t]) => t > z + 1)];
}
function lines(until: number): string {
  const out = [`until\t${until}`];
  if (!until) return out.join('\n') + '\n';
  const floor = (id: string, p: number) => (config[id]?.pump ? Math.max(PUMP_MIN, p) : p);
  for (const [id, pct] of tests) if (!gpuLocked(id)) out.push(`fixed\t${id}\t${num(floor(id, pct))}`);
  // campos opcionais no fim da linha: o início mínimo medido no teste Identificar fans e os ajustes finos da curva
  const extras = (c: FanConfig) => {
    const e: string[] = [];
    if (c.useCalib !== false && c.calib?.result === 'ok' && c.calib.startPct) e.push(`start=${num(c.calib.startPct)}`);
    if (c.mode === 'curve' && c.tune) {
      const t = c.tune;
      if (t.up) e.push(`up=${num(t.up)}`);
      if (t.down) e.push(`down=${num(t.down)}`);
      if (t.hyst) e.push(`hyst=${num(t.hyst)}`);
      if (t.resp) e.push(`resp=${num(t.resp)}`);
    }
    return e.length ? '\t' + e.join('\t') : '';
  };
  for (const [id, c] of Object.entries(config)) {
    if (tests.has(id) || !c || c.mode === 'auto' || gpuLocked(id)) continue;
    if (c.mode === 'fixed' && typeof c.value === 'number') out.push(`fixed\t${id}\t${num(floor(id, c.value))}${extras(c)}`);
    // com o Zero RPM da curva, o 0% continua 0% (só a bomba do water cooler nunca fica abaixo do mínimo dela)
    else if (c.mode === 'curve' && c.source && c.points?.length) out.push(`curve\t${id}\t${c.source}\t${curvePoints(id, c).map(([t, p]) => `${num(t)}:${num(p > 0 || c.pump ? floor(id, p) : 0)}`).join(',')}${extras(c)}`);
  }
  return out.join('\n') + '\n';
}
/** Grava o pedido de uma vez (arquivo temporário e troca), para a tarefa nunca ler um pedido pela metade. */
function write(until: number) {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, lines(until), 'utf8');
    fs.renameSync(tmp, FILE);
  } catch { /* tenta de novo na próxima renovação */ }
}
const wanted = () => !paused && (tests.size > 0 || Object.values(config).some((c) => c && c.mode !== 'auto'));
function pump() {
  // atualiza se o caminho ADLX está disponível (o pedido das placas AMD só sai quando ele funciona)
  Lhm.snapshot().then((s) => { if (s) { adlxOk = !!s.adlx; learnZero(s); } }).catch(() => {});
  if (wanted()) { write(Date.now() + LIFE); return; }
  write(0);
  if (timer) { clearInterval(timer); timer = null; }
}

/** Aplica as configurações salvas das ventoinhas (chamado ao abrir o app e a cada mudança). */
let started = false;
export function apply(cfg: Record<string, FanConfig> | undefined) {
  // ao sair do app, a tarefa solta as ventoinhas na hora (ela também fecha logo depois, quando percebe que o app fechou).
  // Só a cópia do app que aplicou as configurações faz isso: uma segunda cópia que abre e fecha logo não mexe em nada.
  if (!started) {
    started = true; app.on('will-quit', () => { paused = true; write(0); });
    // ao acordar da suspensão, o pedido é renovado na hora (durante o sono, a validade dele venceu e a tarefa soltou as
    // ventoinhas); sem isso, as ventoinhas ficavam no modo da BIOS até a próxima renovação
    powerMonitor.on('resume', () => { if (wanted()) pump(); });
  }
  config = cfg || {};
  pump();
  if (wanted() && !timer) timer = setInterval(pump, BEAT);
}
/** Teste de uma ventoinha: velocidade fixa temporária (pct) ou fim do teste (null). */
export function test(id: string, pct: number | null) {
  if (pct === null) tests.delete(id); else tests.set(id, Math.max(0, Math.min(100, pct)));
  apply(config);
}

// Antes de encerrar a tarefa (ativar de novo ou desativar), o app solta as ventoinhas e espera a tarefa devolver
// cada uma ao modo automático. Um processo encerrado à força deixaria a ventoinha na última velocidade.
Lhm.onTaskRestart(async () => {
  const had = wanted();
  paused = true; tests.clear(); pump();
  if (had) await new Promise((r) => setTimeout(r, 2500));
}, () => { paused = false; if (started) apply(config); });

const NOT_TEMP = /warning|critical|limit|alarm|threshold|distance|tjmax/i;
const KIND: Record<string, FanControlInfo['kind']> = { GpuAmd: 'gpu', GpuNvidia: 'gpu', GpuIntel: 'gpu', Motherboard: 'board', SuperIO: 'board', EmbeddedController: 'board', Cooler: 'cooler' };
const TEMP_KIND: Record<string, string> = { Cpu: 'cpu', GpuAmd: 'gpu', GpuNvidia: 'gpu', GpuIntel: 'gpu', Motherboard: 'board', SuperIO: 'board', Storage: 'disk', Memory: 'ram' };

// Lista estável: com o processador no máximo, as peças abrem em momentos diferentes e uma leitura pode vir sem uma
// delas. Antes, as fans sumiam da lista e voltavam em outra ordem (a placa de vídeo ora em primeiro, ora em último).
// Agora a ordem é fixa (placa de vídeo, water cooler, placa-mãe e outras; dentro de cada tipo, pelo número da saída),
// e uma fan que some de uma leitura continua na lista, com os últimos valores, por até 2 minutos.
const KIND_ORDER: Record<FanControlInfo['kind'], number> = { gpu: 0, cooler: 1, board: 2, other: 3 };
const KEEP_MS = 120000;
// a tarefa que controla as fans também não "some" por causa de uma leitura atrasada: o aviso de esperar a tarefa só
// aparece quando ela fica 2 minutos sem confirmar o controle
let readyAt = 0;
const lastSeen = new Map<string, { info: FanControlInfo; at: number }>();
function stableControls(controls: FanControlInfo[]): FanControlInfo[] {
  const now = Date.now(), ids = new Set(controls.map((c) => c.id));
  for (const c of controls) lastSeen.set(c.id, { info: c, at: now });
  const out = [...controls];
  for (const [id, k] of lastSeen) {
    if (ids.has(id)) continue;
    if (now - k.at < KEEP_MS) out.push(k.info); else lastSeen.delete(id);
  }
  return out.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.id.localeCompare(b.id, undefined, { numeric: true }));
}

/** Ventoinhas que aceitam controle, temperaturas que podem guiar uma curva e o que a tarefa aplicou em cada uma. */
export async function state(): Promise<FanState> {
  const s = await Lhm.snapshot().catch(() => null);
  if (s) { adlxOk = !!s.adlx; learnZero(s); }
  const active = await Lhm.advancedActive().catch(() => false);
  const controls: FanControlInfo[] = [], temps: FanTempSource[] = [], speeds: { id: string; name: string; hw: string; value: number }[] = [];
  const status = new Map((s?.fans || []).map((f) => [f.id, f]));
  const walk = (h: Lhm.LhmHardware, top: Lhm.LhmHardware) => {
    const sensors = h.sensors || [];
    for (const x of sensors) {
      if (!x.id) continue;
      if (x.type === 'Control') {
        const fan = sensors.find((y) => y.type === 'Fan' && y.name === x.name);
        controls.push({
          id: x.id, name: x.name, hw: top === h ? h.name : `${top.name} (${h.name})`, kind: KIND[h.type] || KIND[top.type] || 'other',
          pct: x.value ?? undefined, rpm: fan?.value ?? undefined, status: status.get(x.id), locked: gpuLocked(x.id) || undefined, zeroMax: amdZeroMax(x.id),
        });
      } else if (x.type === 'Fan' && typeof x.value === 'number') {
        speeds.push({ id: x.id, name: x.name, hw: top === h ? h.name : `${top.name} (${h.name})`, value: x.value });
      } else if (x.type === 'Temperature' && typeof x.value === 'number' && x.value > 0 && x.value < 125 && !NOT_TEMP.test(x.name)) {
        temps.push({ id: x.id, name: x.name, hw: h.name, kind: TEMP_KIND[h.type] || TEMP_KIND[top.type] || 'board', value: x.value });
      }
    }
    (h.sub || []).forEach((c) => walk(c, top));
  };
  (s?.hardware || []).forEach((h) => walk(h, h));
  if (s?.fanControl) readyAt = Date.now();
  return {
    available: !!Lhm.helperPath(), active, helperReady: !!s?.fanControl || Date.now() - readyAt < KEEP_MS, controls: stableControls(controls), temps, speeds,
    emergency: (s?.fans || []).some((f) => f.mode === 'emergency'),
    // outro programa só é apontado com prova: uma ventoinha que mudou sozinha ou não seguiu o pedido
    rivals: rivals({
      board: controls.some((c) => c.kind !== 'gpu' && c.status?.error === 'refused'),
      usb: controls.some((c) => c.kind !== 'gpu' && c.status?.error === 'norpm'),
      gpu: controls.some((c) => c.kind === 'gpu' && (c.status?.error === 'refused' || c.status?.error === 'norpm')),
    }),
  };
}
