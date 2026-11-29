# Abre a versão de teste do CleanCode sempre atualizada (usado pelo atalho "CleanCode (teste)" da Área de Trabalho).
# 1. Fecha a versão de teste aberta desta pasta (o Electron de node_modules). O CleanCode instalado não é fechado.
# 2. Compila o código atual (processo principal e telas) e, se der, o programa da tela da bomba.
# 3. Abre o app de teste.
$ErrorActionPreference = 'Continue'
$root = Split-Path $PSScriptRoot
Set-Location $root
$Host.UI.RawUI.WindowTitle = 'CleanCode (teste): atualizando'

Write-Host 'Fechando a versão de teste que estava aberta...'
Get-CimInstance Win32_Process -Filter "Name='electron.exe'" |
  Where-Object { $_.ExecutablePath -like "$root\node_modules\*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

Write-Host 'Compilando a versão mais nova...'
npm run build
if ($LASTEXITCODE -ne 0) {
  Write-Host ''
  Write-Host 'A compilação falhou, então o app não foi aberto. Veja a mensagem acima.' -ForegroundColor Red
  Read-Host 'Aperte Enter para fechar esta janela'
  exit 1
}
# o programa da tela da bomba só muda de vez em quando; se ele estiver em uso, a cópia anterior continua valendo
npm run -s build:lcd 2>$null | Out-Null

Write-Host 'Abrindo o CleanCode (teste)...'
Start-Process -FilePath "$root\node_modules\electron\dist\electron.exe" -ArgumentList '.' -WorkingDirectory $root
