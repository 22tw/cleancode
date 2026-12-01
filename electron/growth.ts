// Descobre onde o espaço de um disco foi parar.
// O Windows e o macOS avisam cada arquivo criado ou alterado (fs.watch com recursive). O CleanCode guarda o tamanho de cada
// arquivo na primeira vez que ele muda e, quando o monitor vai avisar, compara com o tamanho atual. Depois, ele soma o
// crescimento por pasta (por exemplo, "Windows Update" ou "Downloads"). Nada disso pede permissão de administrador.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { t } from './i18n';

export interface GrowthBucket { label: string; dir: string; bytes: number }

/** Limite de arquivos lembrados por disco. Acima dele, o CleanCode para de anotar arquivos novos até a próxima contagem. */
const MAX_FILES = 60000;
/** Quantos arquivos o CleanCode mede ao mesmo tempo, para não pesar no disco. */
const STAT_BATCH = 64;

const win = process.platform === 'win32';
const norm = (p: string) => (win ? p.toLowerCase() : p);

class DriveWatch {
  /** caminho do arquivo e o tamanho dele quando o CleanCode o viu mudar pela primeira vez (0 se o arquivo foi criado depois) */
  private files = new Map<string, number>();
  private queue: { full: string; created: boolean }[] = [];
  private busy = false;
  private watcher: fs.FSWatcher | null = null;
  constructor(readonly root: string) {}

  start() {
    try {
      this.watcher = fs.watch(this.root, { recursive: true, persistent: false }, (type, name) => this.onEvent(type, name));
      this.watcher.on('error', () => this.stop());
    } catch { this.watcher = null; }
  }
  stop() { try { this.watcher?.close(); } catch { /* já fechado */ } this.watcher = null; }
  get active() { return !!this.watcher; }

  /** Começa uma contagem nova: esquece os arquivos anotados até agora. */
  reset() { this.files.clear(); this.queue = []; }

  private onEvent(type: string, name: string | Buffer | null) {
    if (!name) return;
    const rel = String(name).replace(/^[\\/]+/, '');
    if (!rel) return;
    const full = path.join(this.root, rel);
    if (this.files.has(full) || this.files.size + this.queue.length >= MAX_FILES) return;
    this.files.set(full, -1); // reservado até a medida chegar
    this.queue.push({ full, created: type === 'rename' });
    if (!this.busy) this.pump();
  }

  private async pump() {
    this.busy = true;
    try {
      while (this.queue.length) {
        const batch = this.queue.splice(0, STAT_BATCH);
        await Promise.all(batch.map(async ({ full, created }) => {
          const st = await fs.promises.stat(full).catch(() => null);
          // arquivo que sumiu ou pasta: não entra na conta
          if (!st || !st.isFile()) { this.files.delete(full); return; }
          // "rename" com o arquivo existindo quer dizer que ele foi criado (ou movido para cá) agora
          this.files.set(full, created ? 0 : st.size);
        }));
      }
    } finally { this.busy = false; }
  }

  /** Mede de novo os arquivos anotados e soma quanto cada pasta cresceu. */
  async measure(): Promise<GrowthBucket[]> {
    const entries = [...this.files].filter(([, base]) => base >= 0);
    const sums = new Map<string, GrowthBucket>();
    for (let i = 0; i < entries.length; i += STAT_BATCH) {
      await Promise.all(entries.slice(i, i + STAT_BATCH).map(async ([full, base]) => {
        const st = await fs.promises.stat(full).catch(() => null);
        const grew = (st?.isFile() ? st.size : 0) - base;
        if (!grew) return;
        const b = bucketOf(full, this.root);
        const key = norm(b.dir);
        const cur = sums.get(key);
        if (cur) cur.bytes += grew; else sums.set(key, { ...b, bytes: grew });
      }));
    }
    return [...sums.values()].filter((b) => b.bytes > 0).sort((a, b) => b.bytes - a.bytes);
  }
}

// ---------- nomes das pastas ----------
const env = (k: string) => process.env[k] || '';
const home = os.homedir();
/** Pastas conhecidas, com um nome que a pessoa reconhece. A primeira que contém o arquivo ganha. */
function knownDirs(): { dir: string; label: string }[] {
  if (!win) {
    return [
      { dir: path.join(home, 'Library', 'Caches'), label: t("Caches dos apps") },
      { dir: path.join(home, 'Downloads'), label: t("Downloads") },
      { dir: path.join(home, '.Trash'), label: t("Lixeira") },
      { dir: '/private/var/vm', label: t("Memória virtual do macOS") },
      { dir: '/Library/Updates', label: t("Atualizações do macOS") },
      { dir: os.tmpdir(), label: t("Arquivos temporários") },
    ];
  }
  const sys = env('SystemRoot') || 'C:\\Windows';
  const drive = sys.slice(0, 3);
  const local = env('LOCALAPPDATA'), roaming = env('APPDATA'), pd = env('ProgramData') || drive + 'ProgramData';
  return [
    { dir: path.join(sys, 'SoftwareDistribution'), label: t("Windows Update") },
    { dir: path.join(sys, 'Temp'), label: t("Arquivos temporários do Windows") },
    { dir: path.join(sys, 'Installer'), label: t("Instaladores guardados pelo Windows") },
    { dir: path.join(sys, 'WinSxS'), label: t("Componentes do Windows") },
    { dir: path.join(sys, 'Prefetch'), label: t("Arquivos de inicialização rápida do Windows") },
    { dir: path.join(sys, 'Logs'), label: t("Registros do Windows") },
    { dir: path.join(drive, 'pagefile.sys'), label: t("Memória virtual do Windows") },
    { dir: path.join(drive, 'swapfile.sys'), label: t("Memória virtual do Windows") },
    { dir: path.join(drive, 'hiberfil.sys'), label: t("Arquivo de hibernação") },
    { dir: path.join(drive, '$Recycle.Bin'), label: t("Lixeira") },
    { dir: path.join(pd, 'Microsoft', 'Windows Defender'), label: t("Microsoft Defender") },
    { dir: path.join(pd, 'Package Cache'), label: t("Cópias de instaladores") },
    { dir: os.tmpdir(), label: t("Arquivos temporários") },
    { dir: path.join(local, 'Google', 'Chrome'), label: 'Google Chrome' },
    { dir: path.join(local, 'Microsoft', 'Edge'), label: 'Microsoft Edge' },
    { dir: path.join(local, 'BraveSoftware'), label: 'Brave' },
    { dir: path.join(local, 'Mozilla'), label: 'Firefox' },
    { dir: path.join(roaming, 'Mozilla'), label: 'Firefox' },
    { dir: path.join(local, 'Microsoft', 'Windows', 'INetCache'), label: t("Cache da internet do Windows") },
    { dir: path.join(home, 'Downloads'), label: t("Downloads") },
    ...(env('OneDrive') ? [{ dir: env('OneDrive'), label: 'OneDrive' }] : []),
  ].filter((k) => k.dir && path.isAbsolute(k.dir));
}
let KNOWN: { dir: string; key: string; label: string }[] | null = null;

/** Pastas que se repartem em pastas de programas: o grupo é a pasta logo abaixo delas (por exemplo, AppData\Local\Discord). */
function parentDirs(root: string): string[] {
  if (!win) return [path.join(home, 'Library', 'Application Support'), path.join(home, 'Library', 'Containers'), path.join(home, 'Library'), '/Applications', home];
  const pf = env('ProgramFiles'), pf86 = env('ProgramFiles(x86)'), pd = env('ProgramData');
  return [env('LOCALAPPDATA'), env('APPDATA'), path.join(home, 'AppData', 'LocalLow'), pf, pf86, pd, home].filter(Boolean)
    .filter((d) => norm(d).startsWith(norm(root)));
}

const under = (file: string, dir: string) => { const f = norm(file), d = norm(dir); return f === d || f.startsWith(d.endsWith(path.sep) ? d : d + path.sep); };

export function bucketOf(file: string, root: string): { label: string; dir: string } {
  KNOWN ??= knownDirs().map((k) => ({ ...k, key: norm(k.dir) }));
  for (const k of KNOWN) if (under(file, k.dir)) return { label: k.label, dir: k.dir };
  // jogos da Steam: o nome da pasta do jogo
  const steam = /^(.*[\\/]steamapps)[\\/](common|downloading|shadercache)[\\/]([^\\/]+)/i.exec(file);
  if (steam) {
    if (steam[2].toLowerCase() === 'common') return { label: steam[3], dir: path.join(steam[1], 'common', steam[3]) };
    return { label: t("Downloads da Steam"), dir: path.join(steam[1], steam[2]) };
  }
  for (const p of parentDirs(root)) {
    if (!under(file, p) || norm(file) === norm(p)) continue;
    const first = path.relative(p, file).split(path.sep)[0];
    return { label: first, dir: path.join(p, first) };
  }
  // qualquer outro lugar: a pasta logo abaixo da raiz do disco
  const first = path.relative(root, file).split(path.sep)[0];
  return { label: first || root, dir: first ? path.join(root, first) : root };
}

// ---------- vários discos ----------
export class GrowthTracker {
  private watches = new Map<string, DriveWatch>();

  /** Vigia os discos fixos. Discos removíveis ficam de fora, porque a vigilância impediria a remoção segura. */
  sync(roots: string[]) {
    const want = new Set(roots);
    for (const [r, w] of this.watches) if (!want.has(r)) { w.stop(); this.watches.delete(r); }
    for (const r of want) {
      if (this.watches.has(r)) continue;
      const w = new DriveWatch(r);
      w.start();
      if (w.active) this.watches.set(r, w);
    }
  }
  stop() { for (const w of this.watches.values()) w.stop(); this.watches.clear(); }
  watching(root: string) { return this.watches.has(root); }
  reset(root: string) { this.watches.get(root)?.reset(); }
  async measure(root: string): Promise<GrowthBucket[]> { return (await this.watches.get(root)?.measure()) ?? []; }
}
