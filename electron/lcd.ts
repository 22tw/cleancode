// Tela da bomba do water cooler (Windows): o CleanCode desenha o layout e envia cada quadro para a tela.
//
// Como funciona:
// - Uma janela escondida (#lcd-render) desenha o layout salvo em 320 x 240 (ou no tamanho da tela) com os sensores ao vivo,
//   e manda cada quadro para cá pelo canal 'lcd:frame'.
// - Este módulo abre o canal \\.\pipe\CleanCode-LCD-<usuário> e espera o helper cc-lcd (64 bits) conectar. O helper carrega a
//   biblioteca da ASUS (ROGAIOSDK.dll) e entrega cada quadro à bomba. O próximo quadro só sai depois da confirmação do
//   anterior, então a tela nunca acumula atraso.
// - A biblioteca da ASUS exige permissão de administrador. Se o app já roda como administrador, ele abre o helper direto.
//   Senão, o app cria uma vez a tarefa agendada "CleanCodeLcd" (com a sua permissão) e depois só pede para o Windows
//   rodar essa tarefa, sem perguntar de novo. Mesmo com o app como administrador, o CleanCode prefere a tarefa: ela roda fora
//   do app, então o programa da tela continua vivo quando o app fecha ou cai e consegue apagar a bomba aos poucos.
// - A tela sempre acende e apaga aos poucos: ao ligar o envio, ao abrir o app, ao desligar o envio, ao reiniciar a tela, ao
//   fechar o app e antes de instalar uma atualização. Ao fechar e ao atualizar, um aviso "Desligando o display da bomba"
//   aparece enquanto a tela apaga.
import { app, BrowserWindow, ipcMain, shell, dialog, screen, nativeTheme } from 'electron';
import { execFile, execFileSync, spawn, ChildProcess } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import net from 'net';
import os from 'os';
import path from 'path';
import { isAdmin } from './platform';
import { t } from './i18n';

// ---------- liberação por computador ----------
// A tela da bomba ainda é um recurso pessoal: ela só aparece nos computadores desta lista. Cada item é o SHA-256 de
// "cleancode-lcd:" mais o MachineGuid do Windows (HKLM\SOFTWARE\Microsoft\Cryptography) em letras minúsculas. O resumo não
// revela o identificador. Se o Windows for reinstalado, o MachineGuid muda, e o resumo precisa ser calculado de novo.
const ALLOWED = new Set(['0164c28597b727a80e39395350b0a26e41563018f0c8ea15096bbe54b0d6f4c5']);
// identificador da placa-mãe (o UUID do SMBIOS, que o Windows guarda em HardwareConfig). Ele continua igual quando o
// Windows é reinstalado, ao contrário do MachineGuid. No código fica só o resumo (SHA-256), nunca o valor.
const ALLOWED_HW = new Set(['ded63d401c3296f73ae278107865df07539e2e365e23d56e21c752629f166b7c']);
let allowed: boolean | null = null;
/** A tela da bomba está liberada neste computador? No desenvolvimento, CLEANCODE_LCD=1 também libera. */
export function lcdAllowed(): boolean {
  if (allowed !== null) return allowed;
  allowed = false;
  if (process.platform !== 'win32') return allowed;
  if (!app.isPackaged && process.env.CLEANCODE_LCD === '1') return (allowed = true);
  try {
    const out = execFileSync('reg.exe', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
    const guid = /MachineGuid\s+REG_SZ\s+(\S+)/.exec(out)?.[1];
    if (guid) allowed = ALLOWED.has(crypto.createHash('sha256').update('cleancode-lcd:' + guid.toLowerCase()).digest('hex'));
  } catch { /* sem leitura: tenta a placa-mãe */ }
  if (!allowed) {
    try {
      const out = execFileSync('reg.exe', ['query', 'HKLM\\SYSTEM\\HardwareConfig', '/v', 'LastConfig'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
      const uuid = /LastConfig\s+REG_SZ\s+\{?([0-9a-f-]{36})\}?/i.exec(out)?.[1];
      if (uuid) allowed = ALLOWED_HW.has(crypto.createHash('sha256').update('cleancode-lcd-hw:' + uuid.toLowerCase()).digest('hex'));
    } catch { /* sem leitura: continua desligado */ }
  }
  return allowed;
}

const TASK = 'CleanCodeLcd';
// fora da pasta do app, pelo mesmo motivo da cópia do leitor de sensores (a atualização apaga a pasta de instalação)
const LCD_DIR = path.join(process.env.ProgramW6432 || process.env.ProgramFiles || 'C:\\Program Files', 'CleanCode Helpers', 'Lcd');
// no desenvolvimento, CLEANCODE_LCD_PIPE troca o canal (para testar o app com um programa da tela de mentira, sem a bomba)
const PIPE = (!app.isPackaged && process.env.CLEANCODE_LCD_PIPE) || 'CleanCode-LCD-' + crypto.createHash('sha1').update(os.userInfo().username.toLowerCase()).digest('hex').slice(0, 8);
const MAX_MEDIA = 40 * 1024 * 1024;

export interface LcdDevice { name: string; width: number; height: number; format: string; index: number }
export interface LcdStatus {
  platform: boolean; helper: boolean; enabled: boolean;
  /** probe: o que o helper encontrou sem permissão de administrador (biblioteca e tela) */
  library?: string; device?: LcdDevice; error?: string;
  /** link: estado do envio — 'off' desligado, 'starting' abrindo o helper, 'live' enviando, 'busy' outro programa usa a tela, 'error' */
  link: 'off' | 'starting' | 'live' | 'busy' | 'error'; fps: number; frameMs: number; sent: number; failed: number;
  needsSetup: boolean; admin: boolean;
  /** quem segura a tela quando a bomba recusa os quadros (por exemplo, "asus_framework (PID 1234)") */
  holder?: string;
  /** a tarefa de administrador ainda roda uma versão anterior do programa da tela */
  helperOutdated: boolean;
  /** ordem dos bytes de cada pixel. A Ryujin III espera azul, verde e vermelho (BGR), apesar de a biblioteca dizer "RGB888". */
  colorOrder: 'bgr' | 'rgb'; testing: boolean;
  /** visor ligado (com o envio ligado, desligar o visor deixa a tela preta) e brilho do visor (5 a 100) */
  screenOn: boolean; brightness: number;
  /** motivo da última recusa de quadro, informado pelo programa da tela */
  refuse?: string;
}

const dataDir = () => path.join(app.getPath('userData'), 'lcd');
const mediaDir = () => path.join(dataDir(), 'media');
const layoutFile = () => path.join(dataDir(), 'layout.json');
const settingsFile = () => path.join(dataDir(), 'settings.json');

function run(cmd: string, args: string[], timeout = 60000): Promise<{ ok: boolean; out: string; err: string }> {
  return new Promise((resolve) => execFile(cmd, args, { encoding: 'utf8', timeout, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (e, out, err) => resolve({ ok: !e, out: out || '', err: String(err || e?.message || '') })));
}
const psq = (s: string) => "'" + s.replace(/'/g, "''") + "'";
function psAdmin(script: string, timeout = 5 * 60000) {
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', `$p = Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-EncodedCommand','${encoded}'; exit $p.ExitCode`], timeout);
}
const sha = (f: string) => { try { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); } catch { return ''; } };

export function helperPath(): string | null {
  if (process.platform !== 'win32') return null;
  const candidates = app.isPackaged
    ? [path.join(process.resourcesPath, 'cc-lcd', 'cc-lcd.exe')]
    : [path.join(app.getAppPath(), 'native', 'windows', 'cc-lcd', 'bin', 'Release', 'net472', 'cc-lcd.exe')];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

/** Arquivo que a atualização copia para a tarefa de administrador. No desenvolvimento, a versão nova pode estar esperando em
 *  cc-lcd.next.exe (o cc-lcd.exe estava em uso quando ela foi compilada; ver scripts/build-lcd.cjs). */
function helperSource(): string | null {
  const exe = helperPath(); if (!exe) return null;
  const next = path.join(path.dirname(exe), 'cc-lcd.next.exe');
  try { if (!app.isPackaged && fs.statSync(next).mtimeMs > fs.statSync(exe).mtimeMs) return next; } catch { /* sem versão esperando */ }
  return exe;
}

// ---------- configuração (ligado ou desligado) ----------
let enabled = false;
let colorOrder: 'bgr' | 'rgb' = 'bgr';
/** Visor ligado e brilho (5 a 100). O brilho multiplica cada quadro, junto com o acender e o apagar aos poucos. */
let screenOn = true, brightness = 100;
let refuse = '';
function saveSettings() {
  try { fs.mkdirSync(dataDir(), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify({ enabled, colorOrder, projFolder, screenOn, brightness })); } catch { /* */ }
}
const bright = () => brightness / 100;

// ---------- probe (sem administrador: a biblioteca abre e informa a tela, só o envio exige a permissão) ----------
let probed: { at: number; library?: string; device?: LcdDevice; error?: string } | null = null;
let probing: Promise<void> | null = null;
function parseCap(xml: string): LcdDevice | undefined {
  const m = /<device\s+key="([^"]*)"[\s\S]*?<Index>(\d+)<\/Index>[\s\S]*?<format>([^<]*)<\/format>[\s\S]*?<width>(\d+)<\/width>[\s\S]*?<height>(\d+)<\/height>/i.exec(xml || '');
  if (!m) return undefined;
  return { name: m[1], index: +m[2], format: m[3], width: +m[4], height: +m[5] };
}
function applyStatusLine(j: any) {
  probed = { at: Date.now(), library: j.dll || undefined, device: parseCap(j.cap), error: j.error ? t(String(j.error)) : undefined };
  if (probed.device && !probed.device.width) probed.device = undefined;
}
async function probe(force = false) {
  // a consulta abre a biblioteca da ASUS num processo separado, e esse processo disputa a bomba com o programa que envia
  // as imagens. Por isso ela só roda quando o programa da tela não está conectado (conectado, ele mesmo informa a tela).
  if (sock || child) return;
  if (!force && probed && (enabled ? !!probed.device : Date.now() - probed.at < 60000)) return;
  if (probing) return probing;
  probing = (async () => {
    const exe = helperPath();
    if (!exe) { probed = { at: Date.now(), error: t("O componente da tela da bomba não foi encontrado nesta instalação.") }; return; }
    const r = await run(exe, ['--probe'], 20000);
    try { applyStatusLine(JSON.parse(r.out.trim().split(/\r?\n/).pop() || '{}')); }
    catch { probed = { at: Date.now(), error: t("O componente da tela da bomba não respondeu.") }; }
  })().finally(() => { probing = null; });
  return probing;
}

// ---------- canal com o helper ----------
let server: net.Server | null = null;
let pipeBusy = false;
let sock: net.Socket | null = null;
let child: ChildProcess | null = null;
let link: LcdStatus['link'] = 'off';
let waitingAck = false;
let pending: { w: number; h: number; rgb: Buffer } | null = null;
let sent = 0, failed = 0, frameMs = 0, startedAt = 0, kickAt = 0;
const recent: number[] = [];
let lineBuf = '';

// ---------- acender e apagar aos poucos ----------
// Os quadros passam pelo processo principal. Para acender, cada quadro sai mais escuro no começo e chega ao brilho normal
// em FADE_IN_MS. Para apagar, o último quadro do desenho é repetido cada vez mais escuro durante FADE_OUT_MS, e a tela
// termina preta. Como são quadros comuns, funciona com qualquer versão do programa da tela.
const FADE_IN_MS = 2000, FADE_OUT_MS = 2400;
/** Último quadro do desenho, com o brilho normal (na ordem de cores da bomba). */
let lastRgb: Buffer | null = null, lastW = 320, lastH = 240;
/** fadeArmed: o próximo quadro começa o acendimento; fadeInAt: quando o acendimento começou (0: sem acendimento). */
let fadeArmed = true, fadeInAt = 0;
/** dark: a tela foi apagada (ou está apagando) e não recebe quadros do desenho; offRun: o apagamento em andamento. */
let dark = false, offRun: Promise<void> | null = null;
/** O app está fechando ou instalando uma atualização: a tela não acende de novo. */
let shuttingDown = false;
/** offDone: o apagamento terminou; held: quem pediu o apagamento (a instalação da atualização) fecha o app depois. */
let offDone = false, held = false;

/** Brilho do acendimento agora (0 a 1), com uma curva suave. */
function fadeLevel(): number {
  if (!fadeInAt) return 1;
  const e = (Date.now() - fadeInAt) / FADE_IN_MS;
  if (e >= 1) { fadeInAt = 0; return 1; }
  return e * e * (3 - 2 * e);
}
function scaled(src: Buffer, k: number, dst = Buffer.allocUnsafe(src.length)): Buffer {
  const m = Math.max(0, Math.min(256, Math.round(k * 256)));
  for (let i = 0; i < src.length; i++) dst[i] = (src[i] * m) >> 8;
  return dst;
}
/** O quadro tem alguma parte acesa? (um quadro todo preto não precisa de apagamento) */
function lit(b: Buffer) { for (let i = 0; i < b.length; i += 7) if (b[i] > 6) return true; return false; }
/** Arma o acendimento para o próximo quadro (quando um programa da tela conecta). */
function powerOn() {
  if (shuttingDown || !screenOn) return;
  // um quadro guardado de antes da conexão sairia com o brilho errado: o acendimento começa do zero
  dark = false; offRun = null; offDone = false; fadeArmed = true; fadeInAt = 0; pending = null;
}

/** Espera o quadro que está a caminho ser confirmado (no máximo ms). */
async function waitIdle(ms: number) {
  const until = Date.now() + ms;
  while (sock && waitingAck && Date.now() < until) await new Promise((r) => setTimeout(r, 30));
}
let ackCb: ((ok: boolean) => void) | null = null;
/** Envia um quadro e espera a confirmação dele (false: sem confirmação a tempo ou sem programa da tela). */
function sendWait(w: number, h: number, rgb: Buffer, timeout = 1500): Promise<boolean> {
  return new Promise((resolve) => {
    if (!sock) { resolve(false); return; }
    let done = false;
    const fin = (ok: boolean) => { if (done) return; done = true; clearTimeout(tm); if (ackCb === fin) ackCb = null; resolve(ok); };
    const tm = setTimeout(() => fin(false), timeout);
    ackCb = fin;
    pending = { w, h, rgb };
    sendNext();
  });
}

/**
 * Apaga a tela da bomba aos poucos e deixa a tela preta. Enquanto isso, nenhum quadro do desenho entra. Chamar de novo
 * durante o apagamento devolve o mesmo apagamento. Ao fechar e ao atualizar, o aviso "Desligando o display da bomba" aparece.
 */
function powerOff(reason: 'quit' | 'update' | 'disable' | 'restart', ms = FADE_OUT_MS): Promise<void> {
  if (offRun) return offRun;
  // brilho de partida: o da tela agora (se ela ainda não começou a acender, ela está preta e só recebe o preto)
  const startLevel = (fadeArmed ? 0 : fadeLevel()) * bright();
  dark = true; fadeInAt = 0; pending = null;
  offRun = (async () => {
    let notice: { close: () => void } | null = null;
    try {
      if (!sock) return;
      if (reason === 'quit' || reason === 'update') notice = await showNotice(reason, ms);
      await waitIdle(1500);
      const base = lastRgb, w = lastW, h = lastH;
      if (base && lit(base) && startLevel > 0.02 && sock) {
        const t0 = Date.now(), buf = Buffer.allocUnsafe(base.length);
        while (sock) {
          const e = (Date.now() - t0) / ms;
          if (e >= 1) break;
          // a luz cai mais devagar no fim, como o fade de um vídeo
          if (!(await sendWait(w, h, scaled(base, startLevel * (1 - e) * (1 - e), buf)))) break;
        }
      }
      if (sock) { await waitIdle(1000); await sendWait(w, h, Buffer.alloc(w * h * 3)); }
    } finally { notice?.close(); offDone = true; }
  })().catch(() => {});
  return offRun;
}

// ---------- aviso "Desligando o display da bomba" ----------
let look: () => { dark: boolean; accent: string } = () => ({ dark: nativeTheme.shouldUseDarkColors, accent: '#38bdf8' });
const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
/** Mostra um aviso pequeno no canto da tela, acima do relógio, com uma barra que acompanha o apagamento. */
async function showNotice(reason: 'quit' | 'update', ms: number): Promise<{ close: () => void } | null> {
  try {
    const { dark: dk, accent } = look();
    const W = 360, H = 96, M = 10, area = screen.getPrimaryDisplay().workArea;
    const win = new BrowserWindow({
      width: W, height: H, x: area.x + area.width - W - M, y: area.y + area.height - H - M,
      frame: false, transparent: true, resizable: false, movable: false, minimizable: false, maximizable: false,
      skipTaskbar: true, alwaysOnTop: true, focusable: false, show: false, hasShadow: false,
      webPreferences: { sandbox: true, contextIsolation: true },
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    const fg = dk ? '#ededed' : '#1c1c1e', sub = dk ? '#a1a1aa' : '#52525b', bg = dk ? 'rgba(24,24,27,0.96)' : 'rgba(255,255,255,0.97)', line = dk ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    const title = t("Desligando o display da bomba");
    const text = reason === 'update' ? t("A imagem da bomba apaga aos poucos. Depois, o CleanCode instala a atualização.") : t("A imagem da bomba apaga aos poucos. Depois, o CleanCode fecha.");
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;height:100%;background:transparent;font-family:"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;overflow:hidden}
.card{box-sizing:border-box;margin:6px;height:calc(100% - 12px);border-radius:14px;background:${bg};border:1px solid ${line};box-shadow:0 8px 24px rgba(0,0,0,.35);padding:14px 16px;display:flex;gap:14px;align-items:center;animation:in .35s ease-out}
@keyframes in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.ic{width:38px;height:38px;border-radius:10px;flex:none;background:${accent}22;display:grid;place-items:center}
.scr{width:22px;height:16px;border-radius:3px;border:2px solid ${accent};box-sizing:border-box;background:${accent};animation:dim ${ms}ms ease-in forwards}
@keyframes dim{from{background:${accent}}to{background:transparent}}
.tx{flex:1;min-width:0}.t{color:${fg};font-size:13.5px;font-weight:600;line-height:1.25}.s{color:${sub};font-size:12px;line-height:1.35;margin-top:3px}
.bar{height:3px;border-radius:2px;background:${line};margin-top:9px;overflow:hidden}.fill{height:100%;width:100%;background:${accent};transform-origin:left;animation:go ${ms}ms linear forwards}
@keyframes go{from{transform:scaleX(1)}to{transform:scaleX(0)}}
</style></head><body><div class="card"><div class="ic"><div class="scr"></div></div><div class="tx"><div class="t">${esc(title)}</div><div class="s">${esc(text)}</div><div class="bar"><div class="fill"></div></div></div></div></body></html>`;
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    win.showInactive();
    // o aviso aparece primeiro; o apagamento começa logo depois
    await new Promise((r) => setTimeout(r, 350));
    return { close: () => { try { if (!win.isDestroyed()) win.destroy(); } catch { /* */ } } };
  } catch { return null; }
}

let sentAt = 0;
function sendNext() {
  if (!sock || waitingAck || !pending) return;
  const f = pending; pending = null;
  const head = Buffer.alloc(12);
  head.write('CCLF', 0, 'ascii'); head.writeUInt16LE(f.w, 4); head.writeUInt16LE(f.h, 6); head.writeUInt32LE(f.rgb.length, 8);
  waitingAck = true; sentAt = Date.now();
  sock.write(Buffer.concat([head, f.rgb]));
}
function onLine(line: string) {
  let j: any; try { j = JSON.parse(line); } catch { return; }
  if ('holder' in j) {
    holder = String(j.holder || '');
    if ('restart' in j) { restartNote = j.ended ? t("O CleanCode encerrou o asus_framework, que segurava a tela, e reabriu o programa da tela.") : ''; }
  }
  if ('restart' in j) return;
  if ('ready' in j) {
    applyStatusLine(j);
    link = j.ready ? 'live' : 'error';
    waitingAck = false;
    // programa da tela novo (ao abrir o app, ao ligar o envio ou depois de reiniciar): a tela acende aos poucos.
    // Com o visor desligado, a tela recebe só o preto.
    taskMisses = 0; refuse = '';
    if (enabled && screenOn) powerOn();
    else if (enabled) { dark = true; const w = probed?.device?.width || 320, h = probed?.device?.height || 240; setTimeout(() => { if (sock && !screenOn) sendWait(w, h, Buffer.alloc(w * h * 3)); }, 50); }
    sendNext();
    return;
  }
  if ('ack' in j) {
    waitingAck = false;
    const cb = ackCb; ackCb = null; cb?.(!!j.ok);
    frameMs = +j.ms || 0;
    if (j.ok) refuse = ''; else if (j.err) refuse = String(j.err);
    if (j.ok) { sent++; link = 'live'; recent.push(Date.now()); while (recent.length && Date.now() - recent[0] > 3000) recent.shift(); }
    else { failed++; link = 'busy'; }
    sendNext();
  }
}
function startServer() {
  if (server) return;
  server = net.createServer((s) => {
    // um helper por vez: uma segunda conexão substitui a primeira
    sock?.destroy();
    sock = s; waitingAck = true; lineBuf = '';
    s.setEncoding('utf8');
    s.on('data', (d: string) => { lineBuf += d; let i: number; while ((i = lineBuf.indexOf('\n')) >= 0) { const l = lineBuf.slice(0, i).trim(); lineBuf = lineBuf.slice(i + 1); if (l) onLine(l); } });
    const gone = () => {
      if (sock !== s) return;
      sock = null; waitingAck = false;
      const cb = ackCb; ackCb = null; cb?.(false);
      // o programa da tela fechou (reinício, vigia de travamento ou erro): abre outro sozinho, mesmo com o editor fechado
      if (enabled && !shuttingDown) { link = 'starting'; restarting = false; scheduleKick(1200); }
    };
    s.on('close', gone); s.on('error', gone);
  });
  // canal ocupado: outra cópia do CleanCode (por exemplo, a versão de teste) já fala com a bomba. A cada 8 segundos,
  // o app tenta de novo (ver o temporizador em setupLcd) e volta a enviar sozinho quando a outra cópia fechar.
  server.on('error', (e: NodeJS.ErrnoException) => { server = null; link = 'error'; pipeBusy = e?.code === 'EADDRINUSE'; });
  server.on('listening', () => { pipeBusy = false; });
  server.listen('\\\\.\\pipe\\' + PIPE);
}
let kickTimer: ReturnType<typeof setTimeout> | null = null;
/** Quantas vezes seguidas a tarefa agendada rodou e o programa da tela não conectou. */
let taskMisses = 0;
/** Abre o programa da tela daqui a ms (sem esperar os 8 segundos entre tentativas). */
function scheduleKick(ms: number) {
  if (kickTimer) clearTimeout(kickTimer);
  kickTimer = setTimeout(() => { kickTimer = null; if (enabled && !sock && !shuttingDown) { kickAt = 0; kick().catch(() => {}); } }, ms);
}
/** Encerra à força os programas da tela (um programa travado não responde ao pedido de reinício). */
async function killHelpers() {
  try { child?.kill(); } catch { /* */ }
  child = null;
  if (isAdmin()) await run('taskkill.exe', ['/F', '/IM', 'cc-lcd.exe'], 10000);
  else await run('schtasks.exe', ['/End', '/TN', TASK], 10000);
  sock?.destroy(); sock = null; waitingAck = false;
}
function stopServer() {
  if (kickTimer) { clearTimeout(kickTimer); kickTimer = null; }
  sock?.destroy(); sock = null;
  server?.close(); server = null;
  child?.kill(); child = null;
  waitingAck = false; pending = null;
}

let holder = '', holderAskedAt = 0, restarting = false, restartNote = '';
/** Envia um comando de 12 bytes ao programa da tela (CCRS: reiniciar; CCWH: quem segura a tela). */
function sendCommand(code: 'CCRS' | 'CCWH', flag = 0) {
  if (!sock) return false;
  const head = Buffer.alloc(12);
  head.write(code, 0, 'ascii'); head[4] = flag;
  sock.write(head);
  return true;
}
/**
 * Reinicia a tela: o programa da tela informa quem segurava a tela, encerra o asus_framework se você pediu (e só se ele for
 * o dono do bloqueio) e fecha. Em seguida, o CleanCode abre o programa da tela de novo, com a biblioteca começando do zero.
 */
async function restartScreen(endAsus: boolean): Promise<{ ok: boolean; message: string }> {
  if (!enabled) return { ok: false, message: t("Ligue o envio para a bomba antes de reiniciar a tela.") };
  restartNote = '';
  const wasConnected = !!sock;
  // a tela apaga aos poucos antes de o programa da tela fechar, e acende aos poucos quando o programa novo conecta
  if (sock) await powerOff('restart', 1500);
  let answered = false;
  if (sendCommand('CCRS', endAsus ? 1 : 0)) {
    restarting = true;
    for (let i = 0; i < 30 && !restartNote && sock; i++) await new Promise((r) => setTimeout(r, 100));
    answered = !!restartNote || !sock;
  }
  // o programa da tela não respondeu (travado) ou nem estava conectado: encerra à força e abre outro
  if (!answered) await killHelpers();
  taskMisses = 0;
  scheduleKick(1200);
  if (!wasConnected) return { ok: true, message: t("O programa da tela não estava conectado. O CleanCode fechou as cópias antigas e abriu outro. A bomba volta a mostrar o CleanCode em alguns segundos.") };
  if (!answered) return { ok: true, message: t("O programa da tela estava travado. O CleanCode encerrou esse programa e abriu outro. A bomba volta a mostrar o CleanCode em alguns segundos.") };
  return { ok: true, message: restartNote || t("O programa da tela foi reaberto. A bomba volta a mostrar o CleanCode em alguns segundos.") };
}

async function taskExists(): Promise<boolean> {
  return (await run('schtasks.exe', ['/Query', '/TN', TASK], 15000)).ok;
}
async function taskReady(): Promise<boolean> {
  const exe = helperSource(); if (!exe) return false;
  if (!(await run('schtasks.exe', ['/Query', '/TN', TASK], 15000)).ok) return false;
  const a = sha(exe); return !!a && a === sha(path.join(LCD_DIR, 'cc-lcd.exe'));
}
/** Abre o helper: direto (app já é administrador) ou pela tarefa agendada. Não pede permissão: isso só acontece em setup(). */
async function kick() {
  if (Date.now() - kickAt < 8000) return;
  kickAt = Date.now();
  const exe = helperPath(); if (!exe) { link = 'error'; return; }
  // a tarefa roda fora do app: se o app fechar ou cair, o programa da tela continua vivo e apaga a bomba aos poucos.
  // Um programa aberto pelo app, ao contrário, é encerrado junto com ele, e a bomba ficava parada no último quadro.
  // (no desenvolvimento, o programa da tela compilado na hora é aberto direto, porque a tarefa usa o do app instalado)
  // Se a tarefa não conectar duas vezes seguidas, o app como administrador volta a abrir o programa direto.
  if (app.isPackaged && (!isAdmin() || taskMisses < 2) && await taskExists()) {
    // como administrador, o app troca sozinho a cópia da tarefa quando ela é diferente da do app instalado. Uma cópia
    // corrompida no disco não chegava nem a abrir, e por isso não conseguia se atualizar sozinha.
    if (isAdmin() && !(await taskReady())) repairTaskCopy();
    await run('schtasks.exe', ['/Run', '/TN', TASK], 15000);
    if (isAdmin()) setTimeout(() => { if (enabled && !sock) taskMisses++; }, 7000);
    return;
  }
  if (isAdmin()) {
    if (child) return;
    // já existe um programa da tela rodando (por exemplo, aberto pela tarefa): não abre outro
    const list = await run('tasklist.exe', ['/FI', 'IMAGENAME eq cc-lcd.exe', '/NH'], 10000);
    if (/cc-lcd\.exe/i.test(list.out)) return;
    child = spawn(exe, ['--pipe', PIPE, '--serve'], { windowsHide: true, stdio: 'ignore' });
    child.on('exit', () => { child = null; });
    return;
  }
  // a tarefa roda mesmo com o programa da tela desatualizado: a versão anterior funciona, e o editor avisa para atualizar
  if (await taskExists()) await run('schtasks.exe', ['/Run', '/TN', TASK], 15000);
}

/** Copia o programa da tela do app instalado para a pasta da tarefa (só com o app como administrador). */
function repairTaskCopy() {
  const src = helperSource(); if (!src) return;
  const dst = path.join(LCD_DIR, 'cc-lcd.exe');
  try {
    fs.mkdirSync(LCD_DIR, { recursive: true });
    // um arquivo em uso não pode ser trocado, mas pode ser renomeado; a sobra é apagada pelo próprio programa depois
    if (fs.existsSync(dst)) { try { fs.unlinkSync(dst); } catch { fs.renameSync(dst, dst + '.old-' + Date.now().toString(36)); } }
    fs.copyFileSync(src, dst);
  } catch { /* fica para a próxima tentativa */ }
}

/** Cria a tarefa de administrador (pede a sua permissão uma vez). */
async function setup(): Promise<{ ok: boolean; message: string }> {
  const exe = helperSource();
  if (!exe) return { ok: false, message: t("O componente da tela da bomba não foi encontrado nesta instalação.") };
  const script = [
    "$ErrorActionPreference='Stop'",
    `Stop-ScheduledTask -TaskName ${psq(TASK)} -ErrorAction SilentlyContinue`,
    "Get-Process cc-lcd -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue",
    `New-Item -ItemType Directory -Force -Path ${psq(LCD_DIR)} | Out-Null`,
    `Copy-Item -Path ${psq(exe)} -Destination ${psq(path.join(LCD_DIR, 'cc-lcd.exe'))} -Force`,
    `$a = New-ScheduledTaskAction -Execute ${psq(path.join(LCD_DIR, 'cc-lcd.exe'))} -Argument ${psq(`--pipe ${PIPE} --serve`)}`,
    "$t = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME",
    "$p = New-ScheduledTaskPrincipal -UserId $env:USERNAME -RunLevel Highest -LogonType Interactive",
    "$s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew",
    `Register-ScheduledTask -TaskName ${psq(TASK)} -Action $a -Trigger $t -Principal $p -Settings $s -Force | Out-Null`,
    `Start-ScheduledTask -TaskName ${psq(TASK)}`,
  ].join('; ');
  const r = await psAdmin(script);
  kickAt = Date.now();
  if (!r.ok) return { ok: false, message: /cancel/i.test(r.err) ? t("Cancelado") : t("Sem permissão de administrador") };
  return { ok: true, message: t("A tela da bomba está ligada.") };
}

async function remove(): Promise<{ ok: boolean; message: string }> {
  const r = await psAdmin(`Stop-ScheduledTask -TaskName ${psq(TASK)} -ErrorAction SilentlyContinue; Get-Process cc-lcd -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue; Unregister-ScheduledTask -TaskName ${psq(TASK)} -Confirm:$false -ErrorAction SilentlyContinue; Remove-Item -Recurse -Force -ErrorAction SilentlyContinue -Path ${psq(LCD_DIR)}`);
  return { ok: r.ok, message: r.ok ? t("A tarefa da tela da bomba foi removida.") : t("Cancelado") };
}

// ---------- janela que desenha os quadros ----------
let renderWin: BrowserWindow | null = null;
let focus: string | null = null;
let rendererUrl: (hash: string) => { url?: string; file?: string; hash?: string } = () => ({});
function openRenderer() {
  if (renderWin && !renderWin.isDestroyed()) return;
  renderWin = new BrowserWindow({
    width: 360, height: 280, show: false, skipTaskbar: true, focusable: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, offscreen: false },
  });
  const u = rendererUrl('lcd-render');
  if (u.url) renderWin.loadURL(u.url); else if (u.file) renderWin.loadFile(u.file, { hash: u.hash });
  renderWin.on('closed', () => { renderWin = null; });
}
function closeRenderer() { if (renderWin && !renderWin.isDestroyed()) renderWin.destroy(); renderWin = null; }

async function apply() {
  if (process.platform === 'win32' && !enabled && sock) await powerOff('disable');
  if (process.platform !== 'win32') return;
  if (enabled) {
    startServer();
    openRenderer();
    if (!sock) { link = 'starting'; startedAt = startedAt || Date.now(); await kick(); }
  } else {
    closeRenderer(); stopServer(); link = 'off'; startedAt = 0;
  }
}

/** Apaga a tela da bomba aos poucos antes de instalar uma atualização (o app chama antes de abrir o instalador). */
export async function lcdShutdown(reason: 'update' | 'quit' = 'update'): Promise<void> {
  if (process.platform !== 'win32' || !enabled || !sock) return;
  shuttingDown = true; held = true;
  await powerOff(reason);
}
/** A atualização não aconteceu: a tela volta a acender aos poucos. */
export function lcdResume() {
  if (!shuttingDown) return;
  shuttingDown = false; held = false;
  powerOn();
}

let selfUpdateAt = 0;
async function status(): Promise<LcdStatus> {
  await probe();
  // o helper não conectou: tenta abrir de novo (a cada 8 segundos, no máximo)
  if (enabled && !sock) kick().catch(() => {});
  while (recent.length && Date.now() - recent[0] > 3000) recent.shift();
  const exists = isAdmin() ? true : await taskExists();
  const needsSetup = enabled && !sock && !exists;
  let helperOutdated = !isAdmin() && exists && !(await taskReady());
  // a cópia da tarefa se atualiza sozinha quando abre: pede para o programa da tela fechar, e o CleanCode abre de novo
  if (helperOutdated && enabled && Date.now() - selfUpdateAt > 60000) {
    selfUpdateAt = Date.now();
    // a tela apaga aos poucos antes de o programa fechar para se atualizar, e acende aos poucos quando ele volta.
    // Se o programa não fechar em 4 segundos, a tela acende de novo, para não ficar apagada.
    if (sock) powerOff('restart', 1500).then(() => { if (!sendCommand('CCRS')) return; setTimeout(() => { if (sock && dark && !shuttingDown) powerOn(); }, 4000); });
    else kick().catch(() => {});
  }
  // a bomba recusa os quadros: pergunta ao programa da tela quem segura a tela (no máximo a cada 5 segundos)
  if (sock && link === 'busy' && Date.now() - holderAskedAt > 5000) { holderAskedAt = Date.now(); sendCommand('CCWH'); }
  if (link === 'live') holder = '';
  return {
    platform: process.platform === 'win32', helper: !!helperPath(), enabled, admin: isAdmin(),
    library: probed?.library, device: probed?.device,
    error: pipeBusy ? t("Outra cópia do CleanCode está usando a tela da bomba, por exemplo a versão de teste. Feche essa cópia, e esta volta a enviar sozinha em alguns segundos.") : probed?.error,
    link: enabled ? link : 'off', fps: recent.length / 3, frameMs, sent, failed, needsSetup, colorOrder, testing: Date.now() < testUntil,
    holder: holder || undefined, helperOutdated, screenOn, brightness, refuse: refuse || undefined,
  };
}

// ---------- projetos salvos (aba Projetos do editor) ----------
// Ficam em Documentos\CleanCode\Projetos da tela da bomba, um arquivo .cclcd.json por projeto, no mesmo formato do botão
// de exportar (com as imagens e os GIFs dentro). Assim, a pessoa pode copiar, levar para outro PC ou importar.
// a pasta pode ser trocada na aba Projetos (por exemplo, para um disco fora do OneDrive); vazio usa a pasta padrão
let projFolder = '';
const projDir = () => projFolder || path.join(app.getPath('documents'), 'CleanCode', 'Projetos da tela da bomba');
/** Nome de arquivo seguro: sem pastas e sem caracteres especiais. */
const projFile = (id: string) => (/^[\w\- ().]{1,120}$/u.test(id) && !id.includes('..') ? path.join(projDir(), id + '.cclcd.json') : null);
function projList() {
  let names: string[] = [];
  try { names = fs.readdirSync(projDir()).filter((f) => f.toLowerCase().endsWith('.cclcd.json')); } catch { return []; }
  const out: { id: string; name: string; savedAt: number; scenes: number; thumb: string }[] = [];
  for (const f of names) {
    const id = f.slice(0, -'.cclcd.json'.length), file = path.join(projDir(), f);
    try {
      const j = JSON.parse(fs.readFileSync(file, 'utf8'));
      const p = j.project || j.layout || j;
      out.push({ id, name: String(j.name || p?.name || id), savedAt: +j.savedAt || fs.statSync(file).mtimeMs, scenes: Array.isArray(p?.scenes) ? p.scenes.length : 1, thumb: typeof j.thumb === 'string' && j.thumb.startsWith('data:image/') ? j.thumb : '' });
    } catch { /* arquivo estragado ou de outro programa: fica de fora */ }
  }
  return out.sort((a, b) => b.savedAt - a.savedAt);
}
function projSave(id: string | null, data: { name: string; thumb: string; project: unknown; media: Record<string, string> }) {
  fs.mkdirSync(projDir(), { recursive: true });
  const name = String(data.name || '').trim().slice(0, 80) || t("Projeto sem nome");
  let file = id ? projFile(id) : null;
  if (!file) {
    // arquivo novo: o nome do projeto, sem caracteres que o Windows não aceita, e um número se já existir
    const base = name.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'projeto';
    let n = 1; id = base;
    while (fs.existsSync(path.join(projDir(), id + '.cclcd.json'))) id = `${base} (${++n})`;
    file = projFile(id)!;
  }
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ cleancodeLcd: 2, name, savedAt: Date.now(), thumb: data.thumb || '', project: data.project, media: data.media || {} }));
  fs.renameSync(tmp, file);
  return { id: id!, name };
}

// ---------- layout e mídias ----------
function readLayout(): any {
  try { return JSON.parse(fs.readFileSync(layoutFile(), 'utf8')); } catch { return null; }
}
function writeLayout(layout: any) {
  fs.mkdirSync(dataDir(), { recursive: true });
  const tmp = layoutFile() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(layout));
  fs.renameSync(tmp, layoutFile());
  renderWin?.webContents.send('lcd:layout', layout);
}
const safeId = (id: string) => /^[a-f0-9]{16}\.(gif|png|jpe?g|webp|bmp|apng|ttf|otf|woff2?)$/i.test(id) ? id : null;
function addMedia(name: string, data: ArrayBuffer): { id: string } | { error: string } {
  const buf = Buffer.from(data);
  if (buf.length > MAX_MEDIA) return { error: t("O arquivo passa de 40 MB. Escolha um arquivo menor.") };
  const ext = (path.extname(name).slice(1) || 'png').toLowerCase();
  if (!/^(gif|png|jpe?g|webp|bmp|apng|ttf|otf|woff2?)$/.test(ext)) return { error: t("Use uma imagem GIF, PNG, JPG, WEBP ou BMP, ou uma fonte TTF, OTF ou WOFF.") };
  const id = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16) + '.' + ext;
  fs.mkdirSync(mediaDir(), { recursive: true });
  const f = path.join(mediaDir(), id);
  if (!fs.existsSync(f)) fs.writeFileSync(f, buf);
  return { id };
}
function readMedia(id: string): ArrayBuffer | null {
  const ok = safeId(String(id)); if (!ok) return null;
  try { const b = fs.readFileSync(path.join(mediaDir(), ok)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; } catch { return null; }
}

/** Fontes instaladas no Windows (para todos os usuários e só para você), lidas do registro. Serve de reserva quando
 *  a lista de fontes do Chromium (queryLocalFonts) não está disponível. Devolve os nomes das famílias, sem repetir. */
let fontCache: string[] | null = null;
async function systemFonts(): Promise<string[]> {
  if (fontCache) return fontCache;
  if (process.platform !== 'win32') return (fontCache = []);
  const names = new Set<string>();
  for (const key of ['HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts', 'HKCU\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts']) {
    const r = await run('reg.exe', ['query', key], 15000);
    for (const line of r.out.split(/\r?\n/)) {
      const m = /^\s{4}(.+?)\s+REG_SZ\s+/.exec(line); if (!m) continue;
      // "Segoe UI Semibold Italic (TrueType)" vira "Segoe UI"; "Cambria & Cambria Math (TrueType)" vira "Cambria"
      let n = m[1].replace(/\s*\((TrueType|OpenType|All res|VGA res)[^)]*\)\s*$/i, '').split(' & ')[0];
      n = n.replace(/\s+(Thin|ExtraLight|Extra Light|UltraLight|Light|SemiLight|Semilight|Regular|Book|Medium|SemiBold|Semibold|Demibold|Bold|ExtraBold|Extra Bold|Black|Heavy|Italic|Oblique)\b/gi, '').trim();
      if (n && !n.startsWith('@') && n.length < 60) names.add(n);
    }
  }
  return (fontCache = [...names].sort((a, b) => a.localeCompare(b)));
}

/** RGBA (canvas) para os 3 bytes por pixel da tela, na ordem que a bomba espera (BGR na Ryujin III). */
function toDevice(rgba: Uint8Array): Buffer {
  const out = Buffer.allocUnsafe((rgba.length / 4) * 3);
  const r = colorOrder === 'bgr' ? 2 : 0, b = colorOrder === 'bgr' ? 0 : 2;
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) { out[j + r] = rgba[i]; out[j + 1] = rgba[i + 1]; out[j + b] = rgba[i + 2]; }
  return out;
}

// ---------- teste de cores ----------
// Durante 10 segundos, a bomba mostra quatro faixas: vermelha, verde, azul e branca, da esquerda para a direita.
// Se a faixa da esquerda aparecer azul, a ordem das cores está trocada.
let testUntil = 0;
let testTimer: ReturnType<typeof setInterval> | null = null;
function testFrame(w: number, h: number): Uint8Array {
  const px = new Uint8Array(w * h * 4);
  const bars = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = bars[Math.min(3, Math.floor((x * 4) / w))];
    const i = (y * w + x) * 4; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
  }
  return px;
}
function startColorTest() {
  const d = probed?.device; const w = d?.width || 320, h = d?.height || 240;
  testUntil = Date.now() + 10000;
  const push = () => {
    if (Date.now() > testUntil || dark) { if (testTimer) clearInterval(testTimer); testTimer = null; return; }
    pending = { w, h, rgb: toDevice(testFrame(w, h)) }; sendNext();
  };
  if (testTimer) clearInterval(testTimer);
  testTimer = setInterval(push, 150); push();
}

// ---------- leitura rápida dos sensores ----------
// A tela da bomba pode atualizar os valores a cada 0,5 segundo. O programa dos sensores lê o hardware a cada 1 segundo;
// enquanto o pedido estiver valendo, ele lê no intervalo pedido (ver ReadInterval no cc-lhm).
const RATE_FILE = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'CleanCode', 'lhm-rate.txt');
let rateMs = 1000, rateTimer: ReturnType<typeof setInterval> | null = null;
function writeRate() {
  try { fs.mkdirSync(path.dirname(RATE_FILE), { recursive: true }); fs.writeFileSync(RATE_FILE, `${rateMs}\t${Date.now() + 15000}`); } catch { /* */ }
}
function setSensorRate(ms: number) {
  rateMs = Math.max(250, Math.min(10000, Math.round(ms) || 1000));
  if (rateMs < 1000) { writeRate(); if (!rateTimer) rateTimer = setInterval(writeRate, 5000); }
  else { if (rateTimer) clearInterval(rateTimer); rateTimer = null; try { fs.unlinkSync(RATE_FILE); } catch { /* */ } }
}

export function setupLcd(opts: { url: (hash: string) => { url?: string; file?: string; hash?: string }; look?: () => { dark: boolean; accent: string } }) {
  rendererUrl = opts.url;
  if (opts.look) look = opts.look;
  try {
    const j = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); enabled = !!j.enabled; if (j.colorOrder === 'rgb') colorOrder = 'rgb'; if (typeof j.projFolder === 'string') projFolder = j.projFolder;
    if (j.screenOn === false) screenOn = false;
    if (typeof j.brightness === 'number') brightness = Math.max(5, Math.min(100, Math.round(j.brightness)));
  } catch { /* primeira vez */ }
  // visor da bomba: desligar apaga a tela aos poucos (o envio continua ligado); ligar acende aos poucos
  ipcMain.handle('lcd:setScreen', async (_e, on: boolean) => {
    screenOn = !!on; saveSettings();
    if (!screenOn) { if (sock) await powerOff('disable'); else dark = true; }
    else powerOn();
    return status();
  });
  ipcMain.handle('lcd:setBrightness', (_e, pct: number) => { brightness = Math.max(5, Math.min(100, Math.round(+pct || 100))); saveSettings(); return status(); });
  ipcMain.handle('lcd:status', () => status());
  ipcMain.handle('lcd:setEnabled', async (_e, on: boolean) => {
    enabled = !!on; saveSettings();
    if (enabled && process.platform === 'win32' && !isAdmin() && !(await taskReady())) {
      // primeiro tenta a troca sozinha da cópia (sem pedir permissão); só cria a tarefa de novo se ela não der certo
      if (await taskExists()) { kickAt = 0; await kick(); for (let i = 0; i < 20 && !(await taskReady()); i++) await new Promise((r) => setTimeout(r, 500)); }
    }
    if (enabled && process.platform === 'win32' && !isAdmin() && !(await taskReady())) {
      const r = await setup();
      if (!r.ok) { enabled = false; saveSettings(); await apply(); return r; }
    }
    await apply();
    return { ok: true, message: enabled ? t("A tela da bomba está ligada.") : t("O CleanCode parou de enviar imagens, e a tela da bomba foi apagada.") };
  });
  ipcMain.handle('lcd:remove', async () => { enabled = false; saveSettings(); await apply(); return remove(); });
  ipcMain.handle('lcd:restart', (_e, endAsus: boolean) => restartScreen(!!endAsus));
  ipcMain.handle('lcd:updateHelper', async () => { const r = await setup(); await apply(); return r; });
  ipcMain.handle('lcd:probe', async () => { await probe(true); return status(); });
  ipcMain.handle('lcd:setColorOrder', (_e, order: string) => { colorOrder = order === 'rgb' ? 'rgb' : 'bgr'; saveSettings(); if (Date.now() < testUntil) startColorTest(); return status(); });
  ipcMain.handle('lcd:testColors', () => {
    if (!enabled) return { ok: false, message: t("Ligue o envio para a bomba antes de testar as cores.") };
    startColorTest();
    return { ok: true, message: t("A bomba mostra as faixas de teste por 10 segundos.") };
  });
  ipcMain.handle('lcd:fonts', () => systemFonts());
  ipcMain.on('lcd:sensorRate', (_e, ms: number) => setSensorRate(+ms));
  ipcMain.handle('lcd:getLayout', () => readLayout());
  ipcMain.handle('lcd:projList', () => projList());
  ipcMain.handle('lcd:projSave', (_e, id: string | null, data: any) => { try { return projSave(typeof id === 'string' ? id : null, data || {}); } catch (err: any) { return { error: String(err?.message || err) }; } });
  ipcMain.handle('lcd:projLoad', (_e, id: string) => { const f = projFile(String(id)); if (!f) return null; try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } });
  ipcMain.handle('lcd:projDelete', (_e, id: string) => { const f = projFile(String(id)); if (!f) return false; try { fs.unlinkSync(f); return true; } catch { return false; } });
  ipcMain.handle('lcd:projRename', (_e, id: string, name: string) => {
    const f = projFile(String(id)); if (!f) return false;
    try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); j.name = String(name || '').trim().slice(0, 80) || j.name; if (j.project && typeof j.project === 'object') j.project.name = j.name; fs.writeFileSync(f, JSON.stringify(j)); return true; } catch { return false; }
  });
  ipcMain.handle('lcd:projFolder', () => { fs.mkdirSync(projDir(), { recursive: true }); return shell.openPath(projDir()); });
  ipcMain.handle('lcd:projDirGet', () => projDir());
  // troca a pasta dos projetos; com move, leva os projetos da pasta antiga para a nova (e tira da antiga)
  ipcMain.handle('lcd:projDirPick', async (e, move: boolean) => {
    const win = BrowserWindow.fromWebContents(e.sender) || undefined;
    const r = await dialog.showOpenDialog(win!, { title: t("Escolha a pasta dos projetos da tela da bomba"), defaultPath: projDir(), properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    const from = projDir(), to = r.filePaths[0];
    let moved = 0;
    if (move && path.resolve(from) !== path.resolve(to)) {
      try {
        fs.mkdirSync(to, { recursive: true });
        for (const f of fs.readdirSync(from).filter((x) => x.toLowerCase().endsWith('.cclcd.json'))) {
          const dst = path.join(to, f);
          if (fs.existsSync(dst)) continue; // não sobrescreve um projeto que já está na pasta nova
          fs.copyFileSync(path.join(from, f), dst);
          fs.unlinkSync(path.join(from, f));
          moved++;
        }
      } catch { /* o que não deu para mover fica na pasta antiga */ }
    }
    projFolder = to; saveSettings();
    return { dir: to, moved };
  });
  ipcMain.handle('lcd:saveLayout', (_e, layout: any) => { writeLayout(layout); return true; });
  ipcMain.handle('lcd:addMedia', (_e, name: string, data: ArrayBuffer) => addMedia(String(name), data));
  ipcMain.handle('lcd:media', (_e, id: string) => readMedia(id));
  // o editor mostra na bomba a tela que você está editando (null: volta para a rotação de todas as telas)
  // só avisa a janela da bomba quando a tela fixa muda de verdade: repetir o mesmo aviso recomeçava a rotação
  ipcMain.on('lcd:focus', (_e, id: string | null) => { const f = typeof id === 'string' ? id : null; if (f === focus) return; focus = f; renderWin?.webContents.send('lcd:focus', focus); });
  ipcMain.handle('lcd:getFocus', () => focus);
  ipcMain.on('lcd:frame', (_e, w: number, h: number, rgba: Uint8Array) => {
    if (!enabled || dark || !(rgba instanceof Uint8Array) || rgba.length !== w * h * 4 || w > 1024 || h > 1024) return;
    if (Date.now() < testUntil) return; // o teste de cores ocupa a tela
    const rgb = toDevice(rgba);
    lastRgb = rgb; lastW = w; lastH = h;
    // sem programa da tela conectado, o quadro não tem para onde ir (o acendimento começa quando ele conectar)
    if (!sock) return;
    // o primeiro quadro com imagem depois de conectar começa o acendimento (os quadros pretos do começo não contam)
    if (fadeArmed && lit(rgb)) { fadeArmed = false; fadeInAt = Date.now(); }
    const k = (fadeArmed ? 0 : fadeLevel()) * bright();
    pending = { w, h, rgb: k < 1 ? scaled(rgb, k) : rgb };
    sendNext();
  });
  let quitStarted = false, quitDone = false;
  const finishQuit = () => { if (quitDone) return; quitDone = true; closeRenderer(); stopServer(); app.quit(); };
  app.on('before-quit', (ev) => {
    // a instalação da atualização pediu o apagamento e fecha o app quando ele terminar: só espera
    if (held && !quitDone) { if (offRun && !offDone) { ev.preventDefault(); return; } closeRenderer(); stopServer(); return; }
    if (quitDone || !sock || !enabled) { closeRenderer(); stopServer(); return; }
    // segura o fechamento até a tela da bomba apagar aos poucos (no máximo uns 7 segundos) e depois fecha de novo.
    // A janela escondida só fecha depois: fechar antes podia fazer o Electron encerrar o app sem esperar o apagamento.
    ev.preventDefault();
    if (quitStarted) return;
    quitStarted = true; shuttingDown = true;
    powerOff('quit').finally(finishQuit);
    setTimeout(finishQuit, 7000);
  });
  // ligado da última vez: volta a enviar logo que o app abre (antes, o app esperava 4 segundos, e a tela demorava
  // para acender depois de entrar no Windows). O programa da tela já foi aberto pela tarefa no login e espera o canal.
  if (enabled) setTimeout(() => { apply().catch(() => {}); }, 300);
  // a cada 8 segundos, mesmo com o editor fechado: sem programa da tela conectado, abre outro; com um quadro sem
  // confirmação há mais de 9 segundos, o programa da tela travou, e o CleanCode encerra esse programa e abre outro
  setInterval(() => {
    if (process.platform !== 'win32' || !enabled || shuttingDown) return;
    if (!server) { startServer(); return; }
    if (sock && waitingAck && Date.now() - sentAt > 9000) { killHelpers().then(() => scheduleKick(1000)).catch(() => {}); return; }
    if (!sock) kick().catch(() => {});
  }, 8000);
}
