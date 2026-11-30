// Compila o helper da tela da bomba (native/windows/cc-lcd) com o compilador do .NET Framework que já vem no Windows.
// Serve para testar no PC sem o kit do .NET. Na publicação, o GitHub compila pelo cc-lcd.csproj.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'native', 'windows', 'cc-lcd', 'bin', 'Release', 'net472');
const csc = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe');
if (!fs.existsSync(csc)) { console.error('O compilador do .NET Framework não foi encontrado em ' + csc); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
const src = path.join(root, 'native', 'windows', 'cc-lcd', 'Program.cs');
const exe = path.join(out, 'cc-lcd.exe'), next = path.join(out, 'cc-lcd.next.exe');

/** Troca o programa pela versão nova. Se o programa estiver rodando, o Windows não deixa: a versão nova fica esperando. */
function swap() {
  try { fs.renameSync(next, exe); return true; } catch {
    try { fs.unlinkSync(exe); fs.renameSync(next, exe); return true; } catch { return false; }
  }
}
// uma compilação anterior ficou esperando: tenta trocar agora
if (fs.existsSync(next) && fs.statSync(next).mtimeMs >= fs.statSync(src).mtimeMs) {
  if (swap()) console.log('cc-lcd.exe atualizado com a versão que estava esperando.');
  else console.log('O cc-lcd.exe está em uso. A versão nova continua esperando em cc-lcd.next.exe.');
  process.exit(0);
}
// cada compilação gera um arquivo diferente, e o app compara o arquivo com a cópia da tarefa de administrador.
// Por isso, sem mudança no código, o programa não é compilado de novo (use --force para compilar assim mesmo).
if (!process.argv.includes('--force') && fs.existsSync(exe) && fs.statSync(exe).mtimeMs >= fs.statSync(src).mtimeMs) {
  console.log('cc-lcd.exe já está atualizado em ' + out);
  process.exit(0);
}
execFileSync(csc, ['-nologo', '-platform:x64', '-target:winexe', '-optimize+', '-out:' + next, src], { stdio: 'inherit' });
if (swap()) console.log('cc-lcd.exe compilado em ' + out);
else console.log('Compilado, mas o cc-lcd.exe está em uso. A versão nova fica em cc-lcd.next.exe e entra na próxima compilação.');
