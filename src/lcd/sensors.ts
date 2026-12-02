// Sensores da tela da bomba: atalhos (temperatura do processador, carga, memória...) e todos os sensores do monitor de hardware.
// A leitura é feita uma vez por segundo, e cada sensor guarda até 10 minutos de histórico para os gráficos.
import { cc, HardwareLive } from '../lib/api';
import { t as tr, LOCALE } from '../lib/i18n';

export interface SensorInfo { key: string; label: string; group: string; unit: string; min: number; max: number }
export interface SensorValue { value: number | null; unit: string }

const SHORTCUTS: SensorInfo[] = [
  { key: 'sys:cpuTemp', label: tr("Temperatura do processador"), group: tr("Atalhos"), unit: '°C', min: 20, max: 100 },
  { key: 'sys:cpuLoad', label: tr("Carga do processador"), group: tr("Atalhos"), unit: '%', min: 0, max: 100 },
  { key: 'sys:cpuMHz', label: tr("Frequência do processador"), group: tr("Atalhos"), unit: 'MHz', min: 0, max: 6000 },
  { key: 'sys:cpuPower', label: tr("Consumo do processador"), group: tr("Atalhos"), unit: 'W', min: 0, max: 250 },
  { key: 'sys:gpuTemp', label: tr("Temperatura da placa de vídeo"), group: tr("Atalhos"), unit: '°C', min: 20, max: 100 },
  { key: 'sys:gpuLoad', label: tr("Carga da placa de vídeo"), group: tr("Atalhos"), unit: '%', min: 0, max: 100 },
  { key: 'sys:gpuPower', label: tr("Consumo da placa de vídeo"), group: tr("Atalhos"), unit: 'W', min: 0, max: 450 },
  { key: 'sys:vramPct', label: tr("Uso da memória de vídeo"), group: tr("Atalhos"), unit: '%', min: 0, max: 100 },
  { key: 'sys:ramPct', label: tr("Uso da memória"), group: tr("Atalhos"), unit: '%', min: 0, max: 100 },
  { key: 'sys:ramUsed', label: tr("Memória em uso"), group: tr("Atalhos"), unit: 'GB', min: 0, max: 64 },
  { key: 'sys:ramMHz', label: tr("Frequência da memória"), group: tr("Atalhos"), unit: 'MHz', min: 0, max: 4500 },
  { key: 'sys:ramMTs', label: tr("Velocidade da memória (MT/s)"), group: tr("Atalhos"), unit: 'MT/s', min: 0, max: 9000 },
  { key: 'sys:gpuMHz', label: tr("Frequência da placa de vídeo"), group: tr("Atalhos"), unit: 'MHz', min: 0, max: 3500 },
  { key: 'sys:gpuMemMHz', label: tr("Frequência da memória de vídeo"), group: tr("Atalhos"), unit: 'MHz', min: 0, max: 3000 },
  { key: 'sys:liquid', label: tr("Temperatura do líquido"), group: tr("Atalhos"), unit: '°C', min: 20, max: 60 },
  { key: 'sys:pumpRpm', label: tr("Rotação da bomba"), group: tr("Atalhos"), unit: 'RPM', min: 0, max: 4000 },
  { key: 'sys:fanRpm', label: tr("Rotação da ventoinha do gabinete"), group: tr("Atalhos"), unit: 'RPM', min: 0, max: 3000 },
  { key: 'sys:gpuFanRpm', label: tr("Rotação das ventoinhas da placa de vídeo"), group: tr("Atalhos"), unit: 'RPM', min: 0, max: 3500 },
  { key: 'sys:cpuVolt', label: tr("Tensão do processador"), group: tr("Atalhos"), unit: 'V', min: 0, max: 1.6 },
  { key: 'sys:cpuCoreMax', label: tr("Carga do núcleo mais ocupado"), group: tr("Atalhos"), unit: '%', min: 0, max: 100 },
  { key: 'sys:gpuHotspot', label: tr("Ponto mais quente da placa de vídeo"), group: tr("Atalhos"), unit: '°C', min: 20, max: 110 },
  { key: 'sys:vramUsed', label: tr("Memória de vídeo em uso"), group: tr("Atalhos"), unit: 'GB', min: 0, max: 24 },
  { key: 'sys:ramFree', label: tr("Memória livre"), group: tr("Atalhos"), unit: 'GB', min: 0, max: 64 },
  { key: 'sys:ramTotal', label: tr("Memória total"), group: tr("Atalhos"), unit: 'GB', min: 0, max: 128 },
  { key: 'sys:sysPower', label: tr("Consumo do computador inteiro"), group: tr("Atalhos"), unit: 'W', min: 0, max: 800 },
  { key: 'sys:diskTemp', label: tr("Temperatura do disco"), group: tr("Atalhos"), unit: '°C', min: 20, max: 80 },
  { key: 'sys:diskActivity', label: tr("Atividade do disco"), group: tr("Atalhos"), unit: '%', min: 0, max: 100 },
  { key: 'sys:diskUsed', label: tr("Espaço usado no disco"), group: tr("Atalhos"), unit: '%', min: 0, max: 100 },
  { key: 'sys:diskRead', label: tr("Leitura do disco"), group: tr("Atalhos"), unit: 'MB/s', min: 0, max: 3500 },
  { key: 'sys:diskWrite', label: tr("Gravação no disco"), group: tr("Atalhos"), unit: 'MB/s', min: 0, max: 3500 },
];
const RANGE: Record<string, [number, number]> = { temp: [20, 100], load: [0, 100], power: [0, 300], clock: [0, 6000], fan: [0, 3000], volt: [0, 2], data: [0, 64], control: [0, 100], level: [0, 100] };
const KIND: Record<string, string> = { cpu: tr("Processador"), gpu: tr("Placa de vídeo"), ram: tr("Memória"), board: tr("Placa-mãe"), disk: tr("Discos"), battery: tr("Bateria"), psu: tr("Fonte") };

type Live = NonNullable<NonNullable<HardwareLive['live']>['sensors']>[number];
const skey = (s: Live) => `s:${s.kind}|${s.hw || ''}|${s.group || ''}|${s.name}`;

class Source {
  private values = new Map<string, number>();
  private history = new Map<string, { t: number; v: number }[]>();
  private catalog: SensorInfo[] = SHORTCUTS;
  private users = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<() => void>();
  private rate = 1000;
  /** Muda o intervalo da leitura (de 0,5 a 10 segundos). A próxima leitura já segue o intervalo novo. */
  setRate(ms: number) {
    const r = Math.max(500, Math.min(10000, ms || 1000));
    // o programa dos sensores passa a ler no mesmo ritmo (só vale enquanto o app renova o pedido)
    try { cc.lcdSensorRate?.(r); } catch { /* */ }
    if (r === this.rate) return;
    this.rate = r;
    if (this.users && this.timer) { clearTimeout(this.timer); this.timer = setTimeout(() => this.tick(), r); }
  }

  use(): () => void {
    this.users++;
    if (this.users === 1) this.tick();
    return () => { this.users--; if (!this.users && this.timer) { clearTimeout(this.timer); this.timer = null; } };
  }
  onChange(cb: () => void) { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; }

  // velocidade da RAM: o Windows informa a velocidade configurada dos pentes (o perfil XMP ou EXPO ativo), em MT/s.
  // O programa dos sensores não lê a frequência atual da RAM em todos os processadores (nos Intel recentes, não lê).
  private ramMTs: number | null | undefined;
  private async tick() {
    if (this.ramMTs === undefined) { this.ramMTs = null; cc.hardwareInfo().then((i: any) => { this.ramMTs = Number(i?.memory?.speed) || null; }).catch(() => {}); }
    try { this.ingest(await cc.hardwareLive()); } catch { /* sem leitura nesta volta */ }
    if (simulating()) this.simulate();
    this.listeners.forEach((l) => l());
    if (this.users) this.timer = setTimeout(() => this.tick(), this.rate);
  }

  private ingest(h: HardwareLive) {
    const now = Date.now();
    const set = (k: string, v: number | undefined | null) => {
      if (v === undefined || v === null || !isFinite(v)) return;
      this.values.set(k, v);
      const arr = this.history.get(k) || [];
      arr.push({ t: now, v });
      while (arr.length && now - arr[0].t > 600000) arr.shift();
      this.history.set(k, arr);
    };
    const sensors = h.live?.sensors || [];
    const find = (kind: string, group: string, re: RegExp[]) => {
      const list = sensors.filter((s) => s.kind === kind && s.group === group);
      for (const r of re) { const x = list.find((s) => r.test(s.name)); if (x) return x.value; }
      return list[0]?.value;
    };
    // leitura direta do programa dos sensores primeiro: o campo temps passa por um cache de 2,5 segundos
    set('sys:cpuTemp', find('cpu', 'temp', [/package/i, /tctl|tdie/i, /core max/i]) ?? h.temps.cpu);
    set('sys:cpuLoad', h.load);
    set('sys:cpuMHz', h.live?.cpuMHz ?? find('cpu', 'clock', [/core #?1$/i, /core/i]));
    set('sys:cpuPower', find('cpu', 'power', [/package/i]));
    set('sys:gpuTemp', find('gpu', 'temp', [/core|gpu temperature|^gpu$/i]) ?? h.live?.gpu.temp ?? h.temps.gpu);
    set('sys:gpuLoad', h.live?.gpu.util ?? find('gpu', 'load', [/core|d3d 3d/i]));
    set('sys:gpuPower', find('gpu', 'power', [/package|total|board|gpu power/i]));
    const g = h.live?.gpu;
    if (g?.memUsed && g.memTotal) set('sys:vramPct', (g.memUsed / g.memTotal) * 100);
    set('sys:ramPct', h.memory.pressure);
    set('sys:ramUsed', h.memory.used / 1024 ** 3);
    const ramNow = (h.live as any)?.ramMHz as number | undefined;
    if (ramNow) { set('sys:ramMHz', ramNow); set('sys:ramMTs', ramNow * 2); }
    else if (this.ramMTs) { set('sys:ramMTs', this.ramMTs); set('sys:ramMHz', this.ramMTs / 2); }
    set('sys:gpuMHz', find('gpu', 'clock', [/core|gpu clock|^gpu$/i]));
    set('sys:gpuMemMHz', find('gpu', 'clock', [/memory/i]));
    set('sys:liquid', sensors.find((s) => s.group === 'temp' && /liquid|coolant|water|líquido/i.test(s.name))?.value);
    set('sys:pumpRpm', sensors.find((s) => s.group === 'fan' && /pump|bomba|aio/i.test(s.name))?.value);
    // ventoinha do gabinete: a primeira da placa-mãe que está girando (sem contar a bomba)
    set('sys:fanRpm', sensors.find((s) => s.group === 'fan' && s.kind !== 'gpu' && s.value > 0 && !/pump|bomba|aio/i.test(s.name))?.value);
    set('sys:gpuFanRpm', find('gpu', 'fan', [/fan/i]));
    set('sys:cpuVolt', sensors.find((s) => s.kind === 'cpu' && s.group === 'volt' && /core|vid|vcore/i.test(s.name))?.value);
    this.coreLoads = Array.isArray(h.cores) ? h.cores.filter((c) => isFinite(c)) : [];
    if (this.coreLoads.length) set('sys:cpuCoreMax', Math.max(...this.coreLoads));
    set('sys:gpuHotspot', sensors.find((s) => s.kind === 'gpu' && s.group === 'temp' && /hot ?spot|junction/i.test(s.name))?.value);
    if (g?.memUsed) set('sys:vramUsed', g.memUsed / 1024 ** 3);
    set('sys:ramFree', Math.max(0, h.memory.total - h.memory.used) / 1024 ** 3);
    set('sys:ramTotal', h.memory.total / 1024 ** 3);
    set('sys:sysPower', h.live?.power?.systemW);
    const disk = (re: RegExp) => sensors.find((s) => s.kind === 'disk' && re.test(s.name));
    set('sys:diskTemp', sensors.find((s) => s.kind === 'disk' && s.group === 'temp')?.value ?? h.temps.ssd);
    set('sys:diskActivity', disk(/total activity/i)?.value);
    set('sys:diskUsed', disk(/used space/i)?.value);
    const rate = (re: RegExp) => { const s = sensors.find((x) => x.kind === 'disk' && x.group === 'throughput' && re.test(x.name)); return s ? s.value / 1e6 : undefined; };
    set('sys:diskRead', rate(/read/i));
    set('sys:diskWrite', rate(/write/i));
    const cat: SensorInfo[] = [...SHORTCUTS];
    for (const s of sensors) {
      const k = skey(s);
      set(k, s.value);
      const r = RANGE[s.group || ''] || [0, Math.max(100, s.value * 1.5)];
      cat.push({ key: k, label: s.name, group: `${KIND[s.kind] || s.kind}${s.hw ? ': ' + s.hw : ''}`, unit: s.unit || '', min: r[0], max: r[1] });
    }
    this.catalog = cat;
  }

  /**
   * Leituras de mentira, só para testar o visual dos modelos num computador sem os sensores (por exemplo, sem permissão
   * de administrador). Liga com localStorage['cc.lcd.simular'] = '1'. Os sensores que já têm leitura de verdade não mudam.
   * Na primeira vez, ela também cria 10 minutos de histórico, para os gráficos já aparecerem cheios.
   */
  private simulated = false;
  private simulate() {
    const now = Date.now();
    const fake = (k: string, t: number) => {
      const i = SHORTCUTS.findIndex((x) => x.key === k), info = SHORTCUTS[i];
      const w = (a: number, b: number) => Math.sin(t / (9000 + i * 1300) + i) * a + Math.sin(t / (2300 + i * 500) + i * 2) * b;
      const span = info.max - info.min, mid = info.min + span * (0.45 + (i % 5) * 0.06);
      return Math.max(info.min, Math.min(info.max, mid + w(span * 0.18, span * 0.07)));
    };
    for (const info of SHORTCUTS) {
      const k = info.key;
      if (this.values.has(k) && !this.fakeKeys.has(k)) continue;
      this.fakeKeys.add(k);
      const arr = this.history.get(k) || [];
      if (!this.simulated) { for (let t = now - 600000; t < now; t += 1000) arr.push({ t, v: fake(k, t) }); }
      const v = fake(k, now);
      arr.push({ t: now, v }); while (arr.length && now - arr[0].t > 600000) arr.shift();
      this.history.set(k, arr); this.values.set(k, v);
    }
    if (!this.coreLoads.length || this.fakeCores) { this.fakeCores = true; this.coreLoads = Array.from({ length: 16 }, (_, i) => Math.max(2, Math.min(100, 35 + Math.sin(now / 1500 + i * 1.7) * 30 + Math.sin(now / 700 + i) * 12))); }
    this.simulated = true;
  }
  private fakeKeys = new Set<string>();
  private fakeCores = false;
  /** Carga de cada núcleo do processador (0 a 100), na última leitura. */
  private coreLoads: number[] = [];
  cores() { return this.coreLoads; }
  list() { return this.catalog; }
  info(key: string) { return this.catalog.find((s) => s.key === key); }
  value(key: string): SensorValue {
    const i = this.info(key);
    return { value: this.values.has(key) ? this.values.get(key)! : null, unit: i?.unit || '' };
  }
  series(key: string, seconds: number) {
    const arr = this.history.get(key) || [];
    const from = Date.now() - seconds * 1000;
    return arr.filter((p) => p.t >= from);
  }
}

const simulating = () => { try { return localStorage.getItem('cc.lcd.simular') === '1'; } catch { return false; } };
export const sensors = new Source();

export function fmtValue(v: number | null, decimals: number) {
  if (v === null) return '--';
  return v.toLocaleString(LOCALE, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}
