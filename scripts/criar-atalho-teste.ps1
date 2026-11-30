# Cria o atalho "CleanCode (teste)" na Área de Trabalho, apontando para esta pasta do código.
# O atalho roda scripts\abrir-teste.ps1, que compila a versão mais nova e abre o app de teste (com o ícone cinza).
# Uso: powershell -ExecutionPolicy Bypass -File scripts\criar-atalho-teste.ps1
$root = Split-Path $PSScriptRoot
$lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'CleanCode (teste).lnk'
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
$s.TargetPath = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
$s.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$root\scripts\abrir-teste.ps1`""
$s.WorkingDirectory = $root
$s.IconLocation = "$root\build\icon-test.ico,0"
$s.Save()
Write-Host "Atalho criado: $lnk"
