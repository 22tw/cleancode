export interface Row {
  id: number; kind: 'dir' | 'file'; name: string; depth: number; expanded: boolean;
  size: number; alloc: number; files: number; dirs: number; pct: number;
  mtime: number; atime: number; ctime: number; attr: number; err: number; link: number; level: number;
  hasChildren: boolean; prevSize?: number; prevFiles?: number; owner?: string; path?: string; dir?: string;
}
/** Resultado da validação de uma peça depois da ativação: ok, aviso (a peça não informa esse dado neste PC) ou falha. */
export interface HwCheck {
  id: 'cpu' | 'gpu' | 'ram' | 'board' | 'disk' | 'power';
  /** nome da peça (por exemplo, o modelo da placa de vídeo ou do disco), quando ajuda a identificar */
  name?: string;
  status: 'ok' | 'warn' | 'fail';
  /** resumo em uma frase */
  detail: string;
  /** dados que foram mapeados, com o valor lido */
  found: { what: string; value?: string }[];
  /** dados que não foram mapeados e o motivo */
  missing: { what: string; why: string }[];
}
export interface Progress {
  scanId: number; scanning: boolean; files: number; dirs: number; size: number; alloc: number;
  current: string; errors: number; elapsed: number; pending: number;
}
export interface Drive { root: string; label: string; fs: string; type: string; total: number; free: number; used: number }
export interface DriveHardware {
  letter: string; media: 'SSD' | 'HD' | 'Desconhecido'; bus: string; usb?: string; usbNote?: string;
  model: string; brand?: string; firmware?: string; health?: string; diskSize?: number; removable?: boolean;
}
export interface AppEntry {
  id: string; source: 'win32' | 'store' | 'mac' | 'folder'; game?: boolean; name: string; version?: string; publisher?: string; installDate?: number;
  size?: number; sizeSource?: string; location?: string; lastUsed?: number; lastUsedSource?: string; runCount?: number;
  uninstall?: string; quiet?: string; icon?: string; hive?: string; arch?: string; regPath?: string;
  packageFullName?: string; family?: string; msi?: boolean; canUninstall: boolean; background?: boolean; orphan?: boolean; exes?: string[];
  bundleId?: string; origin?: string;
}
export interface Settings {
  theme: 'system' | 'light' | 'dark'; accent: 'monarch' | 'green' | 'purple' | 'blue' | 'orange' | 'white'; units: string; decimals: number; displayMode: 'size' | 'alloc' | 'files' | 'pct';
  showFilesInTree: boolean; hideEmpty: boolean; boldLarge: boolean; sizeBars: boolean; compressedBlue: boolean;
  datesWithTime: boolean; showErrorsAfterScan: boolean; autoSaveHistory: boolean; alwaysAdmin: boolean;
  /** energia: preço do kWh e meta de gasto por mês (0 = não informado) e o aviso da meta */
  kwhPrice: number; energyBudget: number; notifyEnergy: boolean;
  staleMonths: number; sidebarCollapsed: boolean; silentUninstall: boolean; columns: string[]; recent: string[];
  treemap: { depth: number; showFiles: boolean; labels: boolean; hierarchy: boolean; freeSpace: boolean; cushion: boolean };
  runInBackground: boolean; startWithWindows: boolean; notifyEnabled: boolean; notifyDisk: boolean; notifyApps: boolean; notifyAppUpdates?: boolean; notifyThresholdMB: number;
  updateSource: string; autoCheckUpdates: boolean; autoInstallUpdates: boolean;
  language: 'auto' | 'pt' | 'en' | 'es';
  fans: Record<string, FanConfig>;
}
/** Ventoinhas (Windows): configuração de cada uma, estado das ventoinhas com controle e temperaturas que guiam uma curva. */
/** Resultado da identificação automática de uma saída: o sensor de RPM que reagiu, o RPM máximo, o RPM medido em cada
 *  porcentagem (de 100% a 0%), onde a fan para e onde ela volta a girar. */
export interface FanCalib { sensor?: string; maxRpm?: number; points: [number, number][]; stopPct?: number; startPct?: number; result: 'ok' | 'empty' | 'nofollow'; at: number }
/** Ajustes finos da curva: up e down, pontos por segundo que a velocidade pode subir e descer; hyst, graus que a temperatura
 *  precisa mudar para a curva recalcular; resp, segundos que a mudança precisa durar antes de valer. */
export interface FanTune { up?: number; down?: number; hyst?: number; resp?: number }
/** useCalib: usar a calibração do teste (false desliga; sem o campo, vale ligada) */
export interface FanConfig { mode: 'auto' | 'fixed' | 'curve'; value?: number; source?: string; points?: [number, number][]; label?: string; pump?: boolean; calib?: FanCalib; tune?: FanTune; useCalib?: boolean;
  /** quantas fans estão ligadas nesta saída (hub ou cabo em Y) e a corrente da etiqueta de cada uma, em ampères (para estimar o consumo) */
  count?: number; amps?: number;
  /** Zero RPM da curva: abaixo de zeroUntil (°C), a fan fica parada (0%). Acima, ela segue a curva. */
  zeroRpm?: boolean; zeroUntil?: number }
export interface FanControlInfo { id: string; name: string; hw: string; kind: 'board' | 'gpu' | 'cooler' | 'other'; pct?: number; rpm?: number; locked?: boolean; zeroMax?: number; status?: { mode: 'fixed' | 'curve' | 'emergency'; pct: number | null; read?: number | null; error: string | null } }
export interface FanTempSource { id: string; name: string; hw: string; kind: string; value: number }
/** Outro programa que briga pelas ventoinhas (ver electron/platform/win32/fanRivals.ts). */
export interface FanRival { id: string; name: string; kind: 'board' | 'usb' | 'gpu'; canTakeOver: boolean; takenOver?: boolean }
/** speeds: todos os sensores de RPM, inclusive os que não têm controle (para a identificação automática parear cada saída) */
export interface FanState { available: boolean; active: boolean; helperReady: boolean; controls: FanControlInfo[]; temps: FanTempSource[]; emergency: boolean; preview?: boolean; rivals?: FanRival[]; speeds?: { id: string; name: string; hw: string; value: number }[] }
export interface UpdateNote { version: string; date: string; headline: string; groups: { title: string; icon: string; items: string[] }[] }
export interface UpdateState {
  status: 'idle' | 'checking' | 'available' | 'none' | 'downloading' | 'ready' | 'installing' | 'restarting' | 'error';
  info?: { version: string; file: string; size: number; date?: string; source: string; notes?: UpdateNote[] } | null; error?: string; done?: number; total?: number; checkedAt?: number;
  /** etapas da instalação (popup de atualização) e a atual */
  steps?: string[]; step?: number;
  defaultSource?: string; source?: 'found' | 'searching' | 'missing';
}

export interface AppInfo {
  version: string; isAdmin: boolean; electron: string; userData: string;
  platform: string; osName: string; fileManager: string; canElevate: boolean; contextMenu: boolean; home: string;
}

export interface MetricsSnapshot {
  machine: string; os: string; at: number;
  cpu: { load: number; cores: number; temperature?: number; user: number; system: number };
  memory: { total: number; used: number; pressure: number; level: 'normal' | 'warn' | 'critical' };
  disk: { root: string; label: string; total: number; free: number } | null;
  battery: { percent: number; charging: boolean; plugged: boolean; minutesLeft?: number } | null;
  temperatures: { cpu?: number; gpu?: number; battery?: number; ssd?: number };
  network: { kind: string; iface: string; rxRate: number; txRate: number; rxTotal: number; txTotal: number } | null;
  devices: { name: string; kind: string; battery?: number }[];
  gpu: { util?: number; temp?: number } | null;
  power: { systemW?: number; batteryW?: number; adapterW?: number } | null;
  health: { level: 'good' | 'fair' | 'attention'; issues: string[] };
}
export interface JunkCategoryInfo { id: string; name: string; description: string; group: string; selected: boolean; risk: 'safe' | 'review'; removal?: 'delete'; special?: boolean; paths: string[] }
export interface JunkItem { path: string; name: string; size: number; mtime: number; dir: boolean }
export interface JunkResult { id: string; size: number; count: number; items: JunkItem[]; truncated?: boolean; denied?: boolean }
export interface StartupItem { id: string; name: string; detail: string; kind: 'login' | 'agent' | 'daemon' | 'run' | 'folder'; scope: 'user' | 'system'; enabled: boolean; control: 'toggle' | 'remove' | 'none'; admin?: boolean; location?: string; publisher?: string }
export interface MaintenanceTask { id: string; name: string; description: string; admin: boolean; duration: string; recommended?: boolean }
export interface ProcInfo { pid: number; name: string; cpu: number; mem: number; path?: string }
export interface ActivityEntry {
  at: number; kind: 'cleanup' | 'maintenance' | 'startup' | 'uninstall' | 'delete' | 'protection';
  freed?: number; removed?: number; failed?: number; mode?: string; tasks?: string[]; name?: string; enabled?: boolean; sample?: string[];
}
export interface SecurityCheck { id: string; name: string; ok: boolean | null; detail: string; critical?: boolean; settingsUrl?: string }
export interface SignatureInfo { status: 'apple' | 'developer' | 'adhoc' | 'unsigned' | 'invalid' | 'missing' | 'unknown'; signer?: string }
export interface PersistenceFinding { id: string; name: string; kind: string; executable: string; detail: string; signature: SignatureInfo; level: 'ok' | 'warn' | 'risk'; reasons: string[]; startupId?: string; enabled: boolean; control?: 'toggle' | 'remove' | 'none' }
export interface ExtensionInfo { id: string; name: string; browser: string; version?: string; path: string; allSites?: boolean; profile?: string }
export interface ProtectionReport { at: number; checks: SecurityCheck[]; persistence: PersistenceFinding[]; extensions: ExtensionInfo[]; quickScanName?: string }
export interface ClutterFile { path: string; name: string; size: number; mtime: number; atime: number; thumb?: string; width?: number; height?: number }
export interface HardwareInfo {
  cpu: { name: string; cores: number; threads: number; pCores?: number; eCores?: number; baseMHz?: number; maxMHz?: number; l2?: number; l3?: number; arch: string };
  gpus: { name: string; cores?: number; vram?: number; driver?: string; api?: string; vendor?: string }[];
  memory: { total: number; type?: string; speed?: number; manufacturer?: string; slots?: number; modules: { size: number; speed?: number; manufacturer?: string; part?: string; slot?: string; formFactor?: 'dimm' | 'sodimm' | 'onboard' }[] };
  board: { system?: string; manufacturer?: string; model?: string; version?: string; firmware?: string; firmwareDate?: string; chip?: string; chassis?: 'desktop' | 'laptop' };
  displays: { name: string; resolution?: string; builtin?: boolean }[];
}
export interface HwLive {
  gpu: { util?: number; memUsed?: number; memTotal?: number; temp?: number; coreMHz?: number; memMHz?: number; procs?: { name: string; pid: number; util: number }[] };
  /** frequência real da RAM agora, em MHz: a velocidade configurada dos módulos vezes o clock base (BCLK) lido na hora */
  ramMHz?: number;
  power: { systemW?: number; batteryW?: number; adapterW?: number; voltage?: number; current?: number; plan?: string;
    /** no desktop com Windows: o medido pelos sensores, a estimativa das peças sem sensor e a perda da fonte (systemW é a soma) */
    measuredW?: number; othersW?: number; lossW?: number; otherRows?: import('./otherPower').OtherRow[] };
  cpuMHz?: number; fans: { name: string; rpm: number }[];
  sensors?: { kind: 'cpu' | 'gpu' | 'disk' | 'battery' | 'board' | 'ram' | 'psu'; group?: string; hw?: string; name: string; value: number; min?: number; max?: number; unit?: string }[];
  advanced?: { available: boolean; active: boolean; source?: string; cpuBlocked?: 'driver' | 'admin' | 'crash' | 'nodata'; logPath?: string; scan?: 'ok' | 'partial' | 'none' | 'running' };
  needsAdmin?: string;
}
export interface HardwareLive {
  live: HwLive | null; temps: { cpu?: number; gpu?: number; battery?: number; ssd?: number }; memory: { total: number; used: number; pressure: number; level: string };
  memoryDetail: { active: number; wired: number; compressed: number; available: number; swapUsed: number; swapTotal: number } | null;
  battery: { percent: number; charging: boolean; plugged: boolean; minutesLeft?: number } | null; batteryHealth: { cycles?: number; condition?: string; maxCapacity?: number } | null;
  cores: number[]; load: number; split: { user: number; system: number; idle: number }; uptime: number;
}
export interface DiskDetail {
  id: string; name: string; model?: string; firmware?: string; bus?: string; media?: string; size?: number; link?: string; trim?: boolean;
  health?: string; healthPct?: number; temp?: number; powerOnHours?: number; powerCycles?: number; written?: number; read?: number;
  unsafeShutdowns?: number; mediaErrors?: number; spare?: number; partitions?: { name: string; size: number; fs?: string; mount?: string }[]; needsAdmin?: boolean;
}
export interface RepairItem { id: string; category: string; title: string; detail: string; target?: string; fixable: boolean; needsAdmin?: boolean; optional?: boolean }
export type BrowserItemId = 'cache' | 'gpu' | 'history' | 'downloads' | 'cookies' | 'sessions' | 'autofill';
export interface BrowserProfile { id: string; browserId: string; browser: string; name: string; path: string; running: boolean; items: { id: BrowserItemId; label: string; detail: string; safe: boolean; size: number; count?: number }[] }
export type AppDataStatus = 'installed' | 'orphan' | 'unknown' | 'system';
export interface AppDataItem { path: string; name: string; root: string; parent?: string; size: number; files: number; mtime: number; safe: number; safePaths: { path: string; size: number; reason: string }[]; status: AppDataStatus; program?: string }
export type DossierGroup = 'about' | 'install' | 'usage' | 'tech' | 'security';
export interface DossierFact { group: DossierGroup; label: string; value: string | number; kind?: 'text' | 'date' | 'size' | 'path' | 'url' | 'mono'; tone?: 'ok' | 'warn' | 'danger'; hint?: string }
export interface DossierFile { path: string; size: number; kind: string }
export interface DossierQuery { name: string; bundleId?: string; adamId?: string; steamId?: string; publisher?: string; kind: 'app' | 'game'; mas?: boolean }
export interface DossierLocal { facts: DossierFact[]; badges: { label: string; tone?: 'ok' | 'warn' | 'danger'; hint?: string }[]; tech: string[]; licenses: DossierFile[]; data: DossierFile[]; folder?: string; running?: boolean; query: DossierQuery }
export interface DossierOnline { summary?: string; summarySource?: { label: string; url: string }; facts: DossierFact[]; sources: { label: string; url: string }[]; latest?: string; error?: string }
export interface StorageCat { id: string; label: string; paths: string[]; size: number; done: boolean; partial?: boolean }
export interface StorageMap { root: string; at: number; done: boolean; cats: StorageCat[] }
export type DossierTarget = { kind: 'app'; app: AppEntry } | { kind: 'game'; game: GameInfo };
export interface GameInfo { id: string; name: string; store: 'steam' | 'epic' | 'gog' | 'app' | 'custom'; dir?: string; size?: number; launch: string }
export interface GameToggle { id: string; label: string; detail: string; on: boolean; needsAdmin?: boolean; needsRestart?: boolean; recommended: boolean }
export interface GameSessionOptions { close: { pids: number[]; name: string }[]; power: boolean; freeMemory: boolean; boostDir?: string }
export interface GameStatus { toggles: GameToggle[]; powerPlan?: string; shaderCache: number; memory: { total: number; free: number }; session: { at: number; options: GameSessionOptions } | null }
export interface GameStep { label: string; ok: boolean; message: string }
export interface ClutterReport { scanned: number; large: ClutterFile[]; old: ClutterFile[]; duplicates: { size: number; files: ClutterFile[] }[]; similar: { files: ClutterFile[] }[]; downloads: ClutterFile[]; roots: string[] }
export interface SpeedProgress { phase: 'ping' | 'download' | 'upload' | 'done' | 'error'; mbps?: number; ping?: number; download?: number; upload?: number; error?: string }

export interface LcdDevice { name: string; width: number; height: number; format: string; index: number }
export interface LcdStatus {
  platform: boolean; helper: boolean; enabled: boolean; library?: string; device?: LcdDevice; error?: string;
  link: 'off' | 'starting' | 'live' | 'busy' | 'error'; fps: number; frameMs: number; sent: number; failed: number; needsSetup: boolean; admin: boolean;
  colorOrder: 'bgr' | 'rgb'; testing: boolean; holder?: string; helperOutdated: boolean;
  screenOn: boolean; brightness: number; refuse?: string;
}
interface CC {
  /** process.platform, disponível já no carregamento (sem IPC) */
  platform: string;
  /** idioma da interface, decidido pelo processo principal (configuração ou idioma do computador) */
  lang: 'pt' | 'en' | 'es';
  /** prévia do popup de mapeamento (só na versão de desenvolvimento): '', 'aviso', 'ok' ou 'falha' */
  previewSensors?: string;
  /** a tela da bomba está liberada neste computador */
  lcdAllowed?: boolean;
  /** versão de teste (fora do instalador) e o botão que mostra a compilação nova */
  isTest?: boolean;
  devState?(): Promise<{ renderer: boolean; main: boolean }>;
  devRefresh?(): Promise<boolean>;
  onDevBuilt?(cb: (d: { renderer: boolean; main: boolean }) => void): () => void;
  /** reinicia o CleanCode */
  relaunch(): Promise<boolean>;
  info(): Promise<AppInfo>;
  drives(): Promise<Drive[]>;
  metricsSnapshot(): Promise<MetricsSnapshot>;
  metricsDetails(kind: 'cpu' | 'memory' | 'battery' | 'storage' | 'network' | 'devices' | 'gpu' | 'power'): Promise<any>;
  metricsEject(root: string): Promise<{ ok: boolean; message: string }>;
  cleanupCategories(): Promise<JunkCategoryInfo[]>;
  cleanupScan(opts?: { aggressive?: boolean }): Promise<JunkResult[]>;
  cleanupCancel(): Promise<boolean>;
  cleanupClean(paths: string[], specials: string[], mode: 'trash' | 'delete'): Promise<{ freed: number; removed: number; failed: { path: string; error: string }[] }>;
  perfStartup(): Promise<StartupItem[]>;
  perfSetStartup(id: string, enabled: boolean): Promise<{ ok: boolean; message: string }>;
  perfTasks(): Promise<MaintenanceTask[]>;
  perfRunTasks(ids: string[]): Promise<{ id: string; ok: boolean; message: string }[]>;
  perfProcesses(): Promise<ProcInfo[]>;
  /** programas abertos para o Monitor de hardware (leitura leve) */
  procStats(): Promise<ProcInfo[]>;
  /** energia gasta por dia (Wh), guardada pelo app; today é a data de hoje (AAAA-MM-DD) */
  energyHistory(): Promise<{ days: Record<string, { wh: number; s: number; peak: number; peakAt: number }>; today: string; now?: number }>;
  perfKill(pids: number[]): Promise<number>;
  perfOpenStartupSettings(): Promise<boolean>;
  protectionScan(): Promise<ProtectionReport>;
  repairsScan(): Promise<RepairItem[]>;
  repairsFix(ids: string[]): Promise<{ results: { id: string; ok: boolean; message: string }[]; backup: string | null }>;
  repairsBackups(): Promise<{ id: string; files: number; at: number }[]>;
  repairsRestore(id: string): Promise<{ ok: boolean; message: string }>;
  repairsErrors(): Promise<{ app: string; message: string; at: number }[]>;
  browsersScan(): Promise<{ profiles: BrowserProfile[]; denied: string[] }>;
  browsersClean(sel: { profileId: string; items: BrowserItemId[] }[]): Promise<{ profileId: string; ok: boolean; freed: number; message: string }[]>;
  browsersOptimize(ids: string[]): Promise<{ profileId: string; ok: boolean; freed: number; message: string }[]>;
  browsersClose(id: string): Promise<boolean>;
  gameStatus(): Promise<GameStatus>;
  gameToggle(id: string, on: boolean): Promise<{ ok: boolean; message: string }>;
  gameGames(): Promise<GameInfo[]>;
  gameDirs(): Promise<string[]>;
  gameAddDir(): Promise<string[]>;
  gameRemoveDir(dir: string): Promise<string[]>;
  freeMemory(deep?: boolean): Promise<{ ok: boolean; freed: number; message: string }>;
  appdataScan(): Promise<AppDataItem[]>;
  appdataCancel(): Promise<boolean>;
  appdataClean(req: { safe: string[]; trash: string[] }): Promise<{ freed: number; removed: number; failed: number }>;
  onAppdataProgress(cb: (d: { type: string; label?: string; name?: string; count?: number; total?: number }) => void): () => void;
  gameStart(o: GameSessionOptions): Promise<{ steps: GameStep[] }>;
  gameStop(): Promise<{ steps: GameStep[] }>;
  gameShaders(): Promise<{ freed: number; message: string }>;
  gameLaunch(target: string): Promise<boolean>;
  whatsNew(): Promise<{ show: boolean; version: string; previous?: string }>;
  hardwareInfo(): Promise<HardwareInfo>;
  hardwareLive(): Promise<HardwareLive>;
  lcdStatus(): Promise<LcdStatus>;
  lcdProbe(): Promise<LcdStatus>;
  lcdSetColorOrder(order: 'bgr' | 'rgb'): Promise<LcdStatus>;
  lcdTestColors(): Promise<{ ok: boolean; message: string }>;
  lcdFonts(): Promise<string[]>;
  lcdSensorRate(ms: number): void;
  lcdSetEnabled(on: boolean): Promise<{ ok: boolean; message: string }>;
  lcdRemove(): Promise<{ ok: boolean; message: string }>;
  lcdRestart(endAsus: boolean): Promise<{ ok: boolean; message: string }>;
  /** liga ou desliga o visor da bomba (com o envio ligado) e muda o brilho do visor (5 a 100) */
  lcdSetScreen(on: boolean): Promise<LcdStatus>;
  lcdSetBrightness(pct: number): Promise<LcdStatus>;
  lcdUpdateHelper(): Promise<{ ok: boolean; message: string }>;
  lcdGetLayout(): Promise<unknown>;
  lcdSaveLayout(layout: unknown): Promise<boolean>;
  /** projetos salvos em Documentos\\CleanCode\\Projetos da tela da bomba */
  lcdProjList(): Promise<{ id: string; name: string; savedAt: number; scenes: number; thumb: string }[]>;
  lcdProjSave(id: string | null, data: { name: string; thumb: string; project: unknown; media: Record<string, string> }): Promise<{ id: string; name: string } | { error: string }>;
  lcdProjLoad(id: string): Promise<any>;
  lcdProjDelete(id: string): Promise<boolean>;
  lcdProjRename(id: string, name: string): Promise<boolean>;
  lcdProjFolder(): Promise<string>;
  lcdProjDirGet(): Promise<string>;
  lcdProjDirPick(move: boolean): Promise<{ dir: string; moved: number } | null>;
  lcdAddMedia(name: string, data: ArrayBuffer): Promise<{ id: string } | { error: string }>;
  lcdMedia(id: string): Promise<ArrayBuffer | null>;
  lcdFrame(w: number, h: number, rgba: Uint8Array): void;
  onLcdLayout(cb: (layout: unknown) => void): () => void;
  lcdFocus(sceneId: string | null): void;
  lcdGetFocus(): Promise<string | null>;
  onLcdFocus(cb: (sceneId: string | null) => void): () => void;
  hardwareDisks(): Promise<DiskDetail[]>;
  hardwareAdvanced(on: boolean): Promise<{ ok: boolean; message: string; checks?: HwCheck[] }>;
  /** Abre uma issue no GitHub com o relatório dos sensores e copia o relatório completo. */
  hardwareReport(checks?: HwCheck[]): Promise<{ ok: boolean; truncated: boolean }>;
  fanState(): Promise<FanState | null>;
  fanTest(id: string, pct: number | null): Promise<boolean>;
  fanTakeover(id: string, on: boolean): Promise<{ ok: boolean }>;
  whatsNewSeen(): Promise<boolean>;
  clutterScan(): Promise<ClutterReport>;
  clutterCancel(): Promise<boolean>;
  clutterTrash(paths: string[]): Promise<{ freed: number; removed: number; failed: { path: string; error: string }[] }>;
  protectionQuickScan(): Promise<{ ok: boolean; message: string }>;
  /** abre uma tela de ajustes do SO (só esquemas de ajustes do sistema) */
  openSystemSettings(url: string): Promise<boolean>;
  activityList(): Promise<ActivityEntry[]>;
  activityClear(): Promise<boolean>;
  speedTest(): Promise<SpeedProgress>;
  panelResize(h: number, w?: number): Promise<boolean>;
  panelReady(): Promise<boolean>;
  panelMouse(ignore: boolean): Promise<boolean>;
  panelHide(): Promise<boolean>;
  panelBlanked(): Promise<boolean>;
  panelToggle(): Promise<boolean>;
  panelOpenMain(page?: string): Promise<boolean>;
  /** macOS: tem "Acesso Total ao Disco"? null no Windows */
  fullDiskAccess(): Promise<boolean | null>;
  fdaStart(): Promise<boolean>;
  fdaStop(): Promise<boolean>;
  fdaIcon(): Promise<string | null>;
  fdaRelaunch(): Promise<void>;
  fdaCopyPath(): Promise<string | null>;
  onFdaGranted(cb: () => void): () => void;
  openFullDiskAccess(): Promise<boolean>;
  drivesHardware(force?: boolean): Promise<DriveHardware[]>;
  pickFolder(): Promise<string | null>;
  scanStart(root: string): Promise<number>;
  scanQuery<T = any>(id: number, method: string, ...args: any[]): Promise<T>;
  scanClose(id: number): Promise<boolean>;
  scanList(): Promise<{ id: number; root: string; done: boolean; last: Progress | null }[]>;
  open(p: string): Promise<string>;
  showInFolder(p: string): Promise<boolean>;
  copyText(t: string): Promise<boolean>;
  trash(paths: string[]): Promise<{ path: string; ok: boolean; error?: string }[]>;
  deletePermanent(paths: string[]): Promise<{ path: string; ok: boolean; error?: string }[]>;
  move(paths: string[]): Promise<{ dest: string; results: { path: string; ok: boolean; error?: string }[] } | null>;
  newFolder(parent: string, name: string): Promise<string>;
  properties(p: string): Promise<boolean>;
  settingsGet(): Promise<Settings>;
  settingsSet(patch: Partial<Settings>): Promise<Settings>;
  restartAdmin(): Promise<boolean>;
  newWindow(): Promise<boolean>;
  titlebar(dark: boolean): Promise<boolean>;
  notifyTest(): Promise<boolean>;
  fanTestDone(title: string, detail: string): Promise<boolean>;
  setThrottle(on: boolean): Promise<boolean>;
  updateState(): Promise<UpdateState>;
  updateCheck(): Promise<UpdateState>;
  updatePickSource(): Promise<string | null>;
  updateInstall(): Promise<boolean>;
  updateStart(): Promise<boolean>;
  loginItemStatus(): Promise<{ packaged: boolean; openAtLogin: boolean }>;
  contextMenuStatus(): Promise<boolean>;
  contextMenu(enable: boolean): Promise<boolean>;
  historyList(): Promise<any[]>;
  historySave(scanId: number): Promise<string>;
  historyDelete(id: string): Promise<boolean>;
  historyCompare(scanId: number, id: string | null): Promise<boolean>;
  historyExport(scanId: number): Promise<string | null>;
  historyImport(): Promise<string | null>;
  appsList(refresh: boolean): Promise<AppEntry[]>;
  appIcon(p: string): Promise<string | null>;
  /** macOS: restos em ~/Library de cada app (por id) */
  appLeftovers(ids: string[]): Promise<Record<string, { path: string; size: number; kind: string }[]>>;
  appsUninstall(ids: string[], silent: boolean): Promise<{ id: string; ok: boolean; code?: number; message: string }[]>;
  openLocation(p: string): Promise<string>;
  appRemoveEntry(id: string): Promise<{ ok: boolean; message: string }>;
  openLink(url: string): Promise<boolean>;
  dossierLocal(t: DossierTarget, refresh?: boolean): Promise<DossierLocal>;
  dossierSizes(paths: string[]): Promise<Record<string, number>>;
  storageMap(refresh?: boolean): Promise<StorageMap>;
  dossierGatekeeper(p: string): Promise<{ fact: DossierFact; badge: { label: string; tone?: 'ok' | 'warn' | 'danger'; hint?: string } } | null>;
  dossierOnline(q: DossierQuery, refresh?: boolean): Promise<DossierOnline>;
  exportRun(scanId: number, nodeId: number, format: string, opts?: any): Promise<string | null>;
  exportList(rows: any[], format: string, name: string, cols?: { key: string; label: string }[]): Promise<string | null>;
  on: {
    progress(cb: (d: Progress) => void): () => void;
    done(cb: (d: { scanId: number; stopped: boolean }) => void): () => void;
    scanError(cb: (d: any) => void): () => void;
    task(cb: (d: { scanId: number; method: string; progress: { phase: string; done: number; total: number } }) => void): () => void;
    openPath(cb: (p: string) => void): () => void;
    /** pastas para abrir em abas internas do Explorador (clique no aviso de disco) */
    openPaths(cb: (p: string[]) => void): () => void;
    navigate(cb: (page: string) => void): () => void;
    nav(cb: (d: 'back' | 'forward') => void): () => void;
    storageProgress(cb: (m: StorageMap) => void): () => void;
    openDossier(cb: (app: AppEntry) => void): () => void;
    cleanupProgress(cb: (d: { type: 'start' | 'category' | 'done' | 'error'; id?: string; error?: string } & Partial<JunkResult>) => void): () => void;
    clutterProgress(cb: (d: { phase: string; scanned?: number; done?: number; total?: number; current?: string; error?: string }) => void): () => void;
    cleanProgress(cb: (d: { done: number; total: number; freed: number; current: string }) => void): () => void;
    speedProgress(cb: (p: SpeedProgress) => void): () => void;
    panelShown(cb: () => void): () => void;
    panelHiding(cb: () => void): () => void;
    settingsChanged(cb: (s: Settings) => void): () => void;
    updateState(cb: (s: UpdateState) => void): () => void;
    advancedStep(cb: (d: { step: number; driverPresent?: boolean }) => void): () => void;
    appSize(cb: (d: { id: string; size: number }) => void): () => void;
    /** a busca de jogos em todos os discos terminou */
    gamesFound(cb: () => void): () => void;
    uninstallProgress(cb: (d: { id: string; status: string; message?: string }) => void): () => void;
  };
}

declare global { interface Window { cc: CC } }
export const cc = window.cc;
export const isMac = cc.platform === 'darwin';
/** nome do SO e do gerenciador de arquivos, para textos da interface */
export const OS_NAME = isMac ? 'macOS' : 'Windows';
export const FILE_MANAGER = isMac ? 'Finder' : 'Explorer';
/** separador de caminho do SO */
export const SEP = isMac ? '/' : '\\';
export const joinPath = (dir: string, name: string) => (dir.endsWith(SEP) ? dir + name : dir + SEP + name);
