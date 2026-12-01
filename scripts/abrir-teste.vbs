' Abre a versão de teste do CleanCode sem mostrar a janela do PowerShell (usado pelo atalho "CleanCode (teste)").
' O trabalho fica em abrir-teste.ps1: ele compila o código atual e abre o app de teste.
Set sh = CreateObject("WScript.Shell")
dir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & dir & "\abrir-teste.ps1""", 0, False
