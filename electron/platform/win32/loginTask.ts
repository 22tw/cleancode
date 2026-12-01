// Abrir o CleanCode junto com o Windows por uma tarefa agendada, e não pela lista comum de inicialização (chave Run).
//
// Por quê: o Windows abre a lista comum depois da Área de Trabalho, junto com todos os outros apps e às vezes com alguns
// segundos de espera. A tarefa agendada roda logo no login, então o CleanCode abre antes dos outros apps.
//
// A tarefa é só do usuário atual. Normalmente, ela roda sem permissão de administrador (LeastPrivilege), e por isso o
// Windows deixa o próprio app criar a tarefa sem pedir permissão. Com "Sempre abrir como administrador" ligado, ela roda
// como administrador (HighestAvailable): assim, o app já abre elevado no login, sem a janela de permissão do Windows, que
// antes atrasava a abertura até a pessoa aceitar. Só um processo de administrador consegue criar a tarefa assim; por isso,
// o app faz isso quando já está aberto como administrador. Se não der, a tarefa comum continua valendo. A prioridade é a normal (4): a prioridade padrão das tarefas (7) deixaria
// o CleanCode mais lento o tempo todo. O app sempre abre minimizado na bandeja, porque a tarefa passa --hidden.
//
// Se a tarefa não puder ser criada, o app volta para a chave Run, que é a forma usada até a 1.4.47.
import { app } from 'electron';
import { execFile, execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const ARGS = ['--hidden'];

/** Nome da tarefa. Cada usuário do Windows tem a sua, porque os nomes das tarefas valem para o computador inteiro.
 *  O app de teste (o Electron da pasta do projeto) tem uma tarefa separada, que nunca abre o app instalado. */
function taskName(): string {
  const user = (process.env.USERNAME || os.userInfo().username || 'usuario').replace(/[^A-Za-z0-9._-]/g, '_');
  return app.isPackaged ? `CleanCodeLogin-${user}` : `CleanCodeTeste-${user}`;
}

const xmlEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function taskXml(elevated: boolean, test = false): string {
  const user = xmlEsc(`${process.env.USERDOMAIN || os.hostname()}\\${process.env.USERNAME || os.userInfo().username}`);
  // a tarefa do app de teste não roda no login: ela só existe para abrir o teste como administrador sem a pergunta do Windows
  const triggers = test ? '<Triggers/>' : `<Triggers><LogonTrigger><Enabled>true</Enabled><UserId>${user}</UserId></LogonTrigger></Triggers>`;
  const args = test ? `"${app.getAppPath()}"` : ARGS.join(' ');
  const workdir = test ? `<WorkingDirectory>${xmlEsc(app.getAppPath())}</WorkingDirectory>` : '';
  return `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Abre o CleanCode minimizado na bandeja quando você entra no Windows.</Description></RegistrationInfo>
  ${triggers}
  <Principals><Principal id="Author"><UserId>${user}</UserId><LogonType>InteractiveToken</LogonType><RunLevel>${elevated ? 'HighestAvailable' : 'LeastPrivilege'}</RunLevel></Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <AllowHardTerminate>false</AllowHardTerminate>
    <StartWhenAvailable>false</StartWhenAvailable>
    <IdleSettings><StopOnIdleEnd>false</StopOnIdleEnd><RestartOnIdle>false</RestartOnIdle></IdleSettings>
    <AllowStartOnDemand>true</AllowStartOnDemand>
    <Enabled>true</Enabled>
    <Hidden>false</Hidden>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <Priority>4</Priority>
  </Settings>
  <Actions Context="Author"><Exec><Command>${xmlEsc(process.execPath)}</Command><Arguments>${xmlEsc(args)}</Arguments>${workdir}</Exec></Actions>
</Task>
`;
}

const runKey = (open: boolean) => app.setLoginItemSettings({ openAtLogin: open, path: process.execPath, args: ARGS });

/** A tarefa existe? Consulta rápida ao Agendador de Tarefas. */
function taskExists(): boolean {
  try { execFileSync('schtasks.exe', ['/Query', '/TN', taskName()], { windowsHide: true, stdio: 'ignore', timeout: 5000 }); return true; } catch { return false; }
}

function schtasks(args: string[]): Promise<boolean> {
  return new Promise((resolve) => execFile('schtasks.exe', args, { windowsHide: true, timeout: 15000 }, (err) => resolve(!err)));
}

let pending: Promise<void> = Promise.resolve();

/** Liga ou desliga a abertura com o Windows. As chamadas rodam uma depois da outra. */
export function setLoginTask(open: boolean, elevated = false): void {
  pending = pending.then(async () => {
    if (!open) {
      await schtasks(['/Delete', '/TN', taskName(), '/F']);
      runKey(false);
      return;
    }
    const file = path.join(os.tmpdir(), `cleancode-login-${process.pid}.xml`);
    let ok = false;
    try {
      // o Agendador de Tarefas espera o arquivo em UTF-16 com a marca de começo (BOM)
      fs.writeFileSync(file, '﻿' + taskXml(elevated), 'utf16le');
      ok = await schtasks(['/Create', '/TN', taskName(), '/XML', file, '/F']);
      // sem permissão para a tarefa de administrador: cria a tarefa comum
      if (!ok && elevated) { fs.writeFileSync(file, '﻿' + taskXml(false), 'utf16le'); ok = await schtasks(['/Create', '/TN', taskName(), '/XML', file, '/F']); }
    } catch { ok = false; }
    finally { try { fs.unlinkSync(file); } catch { /* */ } }
    // com a tarefa criada, a chave Run sai, para o app não abrir duas vezes; sem a tarefa, a chave Run continua valendo
    runKey(!ok);
  }).catch(() => { /* */ });
}

export function getLoginTask(): boolean {
  return taskExists() || app.getLoginItemSettings({ path: process.execPath, args: ARGS }).openAtLogin;
}

/** A tarefa do login existe e roda como administrador? */
export function elevatedTaskExists(): boolean {
  try {
    const xml = execFileSync('schtasks.exe', ['/Query', '/TN', taskName(), '/XML'], { windowsHide: true, timeout: 5000, encoding: 'utf8' });
    return /HighestAvailable/.test(xml);
  } catch { return false; }
}

/** Arquivo que diz ao app aberto pela tarefa como ele foi pedido (os argumentos e a hora). Fica na pasta de dados do app. */
export const launchFile = () => path.join(app.getPath('userData'), 'abrir-elevado.json');

/** Abre o CleanCode como administrador pela tarefa do login, sem a janela de permissão do Windows. A tarefa sempre passa
 *  --hidden; por isso, o arquivo launchFile leva os argumentos desta abertura, e o app aberto pela tarefa mostra a janela.
 *  Devolve false se a tarefa de administrador não existir ou não rodar; nesse caso, quem chamou pede a permissão. */
export function runElevatedTask(args: string[]): boolean {
  if (!elevatedTaskExists()) return false;
  try {
    fs.writeFileSync(launchFile(), JSON.stringify({ at: Date.now(), args }));
    execFileSync('schtasks.exe', ['/Run', '/TN', taskName()], { windowsHide: true, timeout: 8000, stdio: 'ignore' });
    return true;
  } catch {
    try { fs.unlinkSync(launchFile()); } catch { /* */ }
    return false;
  }
}

/** App de teste aberto como administrador: cria (ou atualiza) a tarefa de administrador dele. Assim, nas próximas vezes, o
 *  teste abre como administrador direto, sem a pergunta do Windows, como o app instalado. */
export function ensureTestAdminTask(): void {
  if (app.isPackaged) return;
  const file = path.join(os.tmpdir(), `cleancode-teste-${process.pid}.xml`);
  try {
    fs.writeFileSync(file, '\ufeff' + taskXml(true, true), 'utf16le');
    execFile('schtasks.exe', ['/Create', '/TN', taskName(), '/XML', file, '/F'], { windowsHide: true, timeout: 15000 }, () => { try { fs.unlinkSync(file); } catch { /* */ } });
  } catch { try { fs.unlinkSync(file); } catch { /* */ } }
}

/** Esta conta do Windows é de administrador? (mesmo com o app aberto sem a permissão, o grupo aparece na lista) */
export function isAdminAccount(): boolean {
  try {
    const out = execFileSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'whoami.exe'), ['/groups', '/fo', 'csv', '/nh'], { windowsHide: true, timeout: 5000, encoding: 'utf8' });
    return out.includes('S-1-5-32-544');
  } catch { return false; }
}
