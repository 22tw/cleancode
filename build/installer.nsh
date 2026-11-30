; Antes de instalar/atualizar: encerra o helper de sensores da tarefa agendada (CleanCodeSensors).
; Na 1.4.0 ele rodava direto da pasta do app e ficava aberto, travando cc-lhm.exe na atualização.
!macro customInit
  nsExec::Exec 'schtasks.exe /End /TN CleanCodeSensors'
  Pop $0
  Sleep 1500
!macroend

; Integração com o menu de contexto do Explorer (por usuário)
!macro customInstall
  WriteRegStr HKCU "Software\Classes\Directory\shell\CleanCode" "" "Analisar com CleanCode"
  WriteRegStr HKCU "Software\Classes\Directory\shell\CleanCode" "Icon" '"$INSTDIR\CleanCode.exe",0'
  WriteRegStr HKCU "Software\Classes\Directory\shell\CleanCode\command" "" '"$INSTDIR\CleanCode.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\Drive\shell\CleanCode" "" "Analisar com CleanCode"
  WriteRegStr HKCU "Software\Classes\Drive\shell\CleanCode" "Icon" '"$INSTDIR\CleanCode.exe",0'
  WriteRegStr HKCU "Software\Classes\Drive\shell\CleanCode\command" "" '"$INSTDIR\CleanCode.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\CleanCode" "" "Analisar com CleanCode"
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\CleanCode" "Icon" '"$INSTDIR\CleanCode.exe",0'
  WriteRegStr HKCU "Software\Classes\Directory\Background\shell\CleanCode\command" "" '"$INSTDIR\CleanCode.exe" "%V"'
!macroend

!macro customUnInstall
  nsExec::Exec 'schtasks.exe /End /TN CleanCodeSensors'
  Pop $0
  ; desinstalação de verdade (não uma atualização): apaga as tarefas e as cópias dos programas auxiliares
  ${ifNot} ${isUpdated}
    nsExec::Exec 'schtasks.exe /End /TN CleanCodeLcd'
    Pop $0
    nsExec::Exec 'schtasks.exe /Delete /TN CleanCodeSensors /F'
    Pop $0
    nsExec::Exec 'schtasks.exe /Delete /TN CleanCodeLcd /F'
    Pop $0
    ; tarefa que abre o CleanCode no login (uma por usuário, ver electron/platform/win32/loginTask.ts)
    ReadEnvStr $1 USERNAME
    nsExec::Exec 'schtasks.exe /Delete /TN "CleanCodeLogin-$1" /F'
    Pop $0
    RMDir /r "$PROGRAMFILES64\CleanCode Helpers"
  ${endIf}
  DeleteRegKey HKCU "Software\Classes\Directory\shell\CleanCode"
  DeleteRegKey HKCU "Software\Classes\Drive\shell\CleanCode"
  DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\CleanCode"
!macroend
