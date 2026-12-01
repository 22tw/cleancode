// Monitor em segundo plano: crescimento do uso dos discos e programas novos ou atualizados.
import { drives, system } from './platform';
import type { MonitorEvent, DriveInfo } from './platform';
import { t, LOCALE } from './i18n';
import { GrowthTracker } from './growth';

export type { MonitorEvent };

interface MonitorOpts { disk: boolean; apps: boolean; appUpdates: boolean; thresholdMB: number }

/**
 * Limite de verdade para o aviso de disco. O valor das Configurações é o mínimo. Quando mais da metade do disco está
 * livre, o limite fica 4 vezes maior. Quando mais de um quarto está livre, ele dobra. Assim, um disco com muito espaço
 * sobrando não gera avisos por pouca coisa, e um disco quase cheio avisa cedo.
 */
export function effectiveThreshold(thresholdMB: number, free: number, total: number) {
  const base = Math.max(50, thresholdMB) * 1048576;
  const share = total > 0 ? free / total : 0;
  return base * (share >= 0.5 ? 4 : share >= 0.25 ? 2 : 1);
}

/** Discos vigiados para descobrir o que cresceu: só os fixos (vigiar um pendrive impediria a remoção segura). */
const watchable = (d: DriveInfo) => d.total > 0 && (process.platform === 'win32' ? d.type === 'Local' : d.root === '/');

export class Monitor {
  private timer: NodeJS.Timeout | null = null;
  /** uso de cada disco no começo da contagem e quando ela começou */
  private baseline = new Map<string, { used: number; at: number }>();
  /** discos que passaram do limite na última conferência; o aviso só sai se continuarem acima na próxima */
  private armed = new Set<string>();
  private known: Set<string> | null = null;
  private tick = 0;
  private unwatch: (() => void) | null = null;
  private appsBusy = false;
  private growth = new GrowthTracker();
  /** avisos silenciados até (ms): por disco e para todos os programas */
  private quietDisk = new Map<string, number>();
  private quietApps = 0;
  constructor(private getOpts: () => MonitorOpts, private emit: (e: MonitorEvent) => void) {}

  start() {
    if (this.timer) return;
    this.resetBaseline();
    this.snapshotApps().then((s) => { this.known = s; });
    this.timer = setInterval(() => this.check().catch(() => {}), 30000);
    this.syncWatch();
    // onde o SO avisa (macOS: fs.watch em /Applications), confere os apps na hora em vez de esperar o próximo ciclo
    this.unwatch = system.watchInstalls?.(() => { if (this.getOpts().apps) this.checkApps().catch(() => {}); }) || null;
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; this.known = null; this.unwatch?.(); this.unwatch = null; this.growth.stop(); }
  get running() { return !!this.timer; }

  state() {
    return { running: this.running, baseline: [...this.baseline.entries()], now: drives().map((d) => [d.root, d.used]), known: this.known?.size ?? null, opts: this.getOpts() };
  }

  resetBaseline() {
    this.baseline.clear();
    this.armed.clear();
    const now = Date.now();
    for (const d of drives()) if (d.total > 0) { this.baseline.set(d.root, { used: d.used, at: now }); this.growth.reset(d.root); }
  }

  /** Para de avisar sobre um disco por um tempo. A contagem continua, mas recomeça a cada aviso que ficaria escondido. */
  silenceDisk(root: string, ms: number) { this.quietDisk.set(root, Date.now() + ms); }
  /** Para de avisar sobre programas instalados por um tempo. */
  silenceApps(ms: number) { this.quietApps = Date.now() + ms; }

  /** Liga a vigilância das gravações nos discos fixos quando o aviso de disco está ligado, e desliga quando não está. */
  private syncWatch() {
    if (!this.timer || !this.getOpts().disk) { this.growth.stop(); return; }
    this.growth.sync(drives().filter(watchable).map((d) => d.root));
  }

  private snapshotApps(): Promise<Set<string>> {
    return system.installedAppKeys();
  }

  async check() {
    const o = this.getOpts();
    this.syncWatch();
    // 1) crescimento de uso por unidade (a cada 30 s)
    if (o.disk) {
      for (const d of drives()) {
        if (d.total <= 0) continue;
        const now = Date.now();
        const base = this.baseline.get(d.root);
        // o uso caiu (ou o disco é novo): a contagem recomeça a partir daqui
        if (!base || d.used < base.used) {
          this.baseline.set(d.root, { used: d.used, at: now });
          this.growth.reset(d.root);
          this.armed.delete(d.root);
          continue;
        }
        const delta = d.used - base.used;
        if (delta < effectiveThreshold(o.thresholdMB, d.free, d.total)) { this.armed.delete(d.root); continue; }
        // espera a próxima conferência: um aumento que some logo (um arquivo temporário grande) não vira aviso
        if (!this.armed.has(d.root)) { this.armed.add(d.root); continue; }
        this.armed.delete(d.root);
        const quiet = (this.quietDisk.get(d.root) || 0) > now;
        const buckets = quiet ? [] : await this.growth.measure(d.root).catch(() => []);
        this.baseline.set(d.root, { used: d.used, at: now });
        this.growth.reset(d.root);
        if (quiet) continue;
        this.emit({
          kind: 'disk', title: t("O uso do disco aumentou"), drive: /^[a-zA-Z]:/.test(d.root) ? d.root.slice(0, 2) : d.root, driveLabel: d.label,
          amount: delta, at: now, since: base.at, free: d.free, total: d.total, root: d.root, buckets: buckets.slice(0, 8),
          detail: t("Agora com {0} livres de {1}", fmt(d.free), fmt(d.total)),
        });
      }
    }
    // 2) programas novos (a cada ~60 s)
    this.tick++;
    if (o.apps && this.tick % 2 === 0) await this.checkApps();
  }

  private async checkApps() {
    if (this.appsBusy) return;
    this.appsBusy = true;
    try {
      const now = await this.snapshotApps();
      if (this.known && this.quietApps <= Date.now()) {
        const known = this.known;
        const removed = [...known].filter((k) => !now.has(k));
        for (const key of now) {
          if (known.has(key)) continue;
          const e = await system.describeInstalledApp(key, { removed, present: now }).catch(() => null);
          // atualizações só avisam com a opção ligada nas Configurações
          if (!e || (e.updated && !this.getOpts().appUpdates)) continue;
          this.emit({ ...e, at: Date.now() });
        }
      }
      this.known = now;
    } finally { this.appsBusy = false; }
  }
}

function fmt(n: number) {
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0, v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return v.toLocaleString(LOCALE, { maximumFractionDigits: 1 }) + ' ' + u[i];
}
