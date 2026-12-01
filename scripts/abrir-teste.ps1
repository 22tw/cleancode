# Abre a versão de teste do CleanCode sempre atualizada (usado pelo atalho "CleanCode (teste)" da Área de Trabalho, por
# meio de abrir-teste.vbs, que roda este script sem mostrar a janela do PowerShell).
# 1. Mostra um aviso perto do relógio enquanto compila.
# 2. Fecha a versão de teste aberta desta pasta (o Electron de node_modules). O CleanCode instalado não é fechado.
#    Um teste aberto como administrador não pode ser fechado daqui; por isso, o app novo pede para ele reabrir (--cc-restart).
# 3. Compila o código atual (processo principal e telas) e, se der, o programa da tela da bomba.
# 4. Abre o app de teste. Com "Sempre abrir como administrador" ligado no teste, ele reabre como administrador sozinho.
$ErrorActionPreference = 'Continue'
$root = Split-Path $PSScriptRoot
Set-Location $root
$log = Join-Path $env:TEMP 'cleancode-teste-build.log'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing

$tip = New-Object System.Windows.Forms.NotifyIcon
try { $tip.Icon = New-Object System.Drawing.Icon (Join-Path $root 'build\icon-test.ico') } catch { $tip.Icon = [System.Drawing.SystemIcons]::Information }
$tip.Text = 'CleanCode (teste)'
$tip.Visible = $true
$tip.ShowBalloonTip(4000, 'CleanCode (teste)', 'Compilando a versão mais nova. O app abre em alguns segundos.', 'Info')

Get-CimInstance Win32_Process -Filter "Name='electron.exe'" |
  Where-Object { $_.ExecutablePath -like "$root\node_modules\*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

npm run build *> $log
if ($LASTEXITCODE -ne 0) {
  $tip.Visible = $false; $tip.Dispose()
  $tail = (Get-Content $log -Tail 15 -ErrorAction SilentlyContinue) -join "`n"
  [System.Windows.Forms.MessageBox]::Show("A compilação falhou, então o app de teste não foi aberto.`n`nO registro completo está em:`n$log`n`nFim do registro:`n$tail", 'CleanCode (teste)', 'OK', 'Error') | Out-Null
  exit 1
}
# o programa da tela da bomba só muda de vez em quando; se ele estiver em uso, a cópia anterior continua valendo
npm run -s build:lcd *> $null

Start-Process -FilePath "$root\node_modules\electron\dist\electron.exe" -ArgumentList '.', '--cc-restart' -WorkingDirectory $root
Start-Sleep -Seconds 2
$tip.Visible = $false; $tip.Dispose()
