; 覆盖安装前：检测旧客户端是否在运行，并备份用户数据
!macro customInit
  ${Do}
    nsExec::ExecToLog 'cmd /c tasklist /FI "IMAGENAME eq toas.exe" /NH | find /I "toas.exe" >nul'
    Pop $0
    ${If} $0 != 0
      ${ExitDo}
    ${EndIf}

    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "检测到 ToAS工具箱 正在运行。$\r$\n请先关闭 ToAS工具箱 再继续安装。" IDRETRY toas_running_retry IDCANCEL toas_running_cancel

    toas_running_retry:
      Goto toas_running_check_end

    toas_running_cancel:
      Quit

    toas_running_check_end:
  ${Loop}

  ; 备份用户数据（ryiod/iolyt 文件、数据目录、布局目录及自定义目录），
  ; 避免旧版本卸载程序在覆盖安装时误删。
  ; 注意：只备份用户数据，绝不能把旧程序文件一并备份并在安装后还原，否则会覆盖新版本。
  InitPluginsDir
  CreateDirectory "$PLUGINSDIR\toas-backup"
  FindFirst $R1 $R2 "$INSTDIR\*.*"
  ${DoWhile} $R2 != ""
    ; 跳过当前目录与上级目录，否则会整目录递归备份到程序文件
    ${If} $R2 == "."
    ${OrIf} $R2 == ".."
      Goto toas_backup_next
    ${EndIf}
    StrCpy $R3 ""
    FindFirst $R4 $R3 "$INSTDIR\$R2\*.*"
    FindClose $R4
    ${If} $R3 != ""
      ; 目录：resources/locales 为程序目录，其余目录均视为用户数据（含嵌套布局/数据目录）
      ${If} $R2 != "resources"
      ${AndIf} $R2 != "locales"
        nsExec::ExecToLog 'robocopy "$INSTDIR\$R2" "$PLUGINSDIR\toas-backup\$R2" /E /NFL /NDL /NJH /NJS /NC /NS /NP'
        Pop $R0
      ${EndIf}
    ${Else}
      ; 文件：只保留根部 ryiod/iolyt 数据文件
      StrCpy $R3 $R2 6 -6
      ${If} $R3 == ".ryiod"
      ${OrIf} $R3 == ".iolyt"
        CopyFiles /SILENT "$INSTDIR\$R2" "$PLUGINSDIR\toas-backup"
      ${EndIf}
    ${EndIf}
    toas_backup_next:
    FindNext $R1 $R2
  ${Loop}
  FindClose $R1
!macroend

; 安装完成后把备份的用户数据还原回安装目录
!macro customInstall
  nsExec::ExecToLog 'robocopy "$PLUGINSDIR\toas-backup" "$INSTDIR" /E /NFL /NDL /NJH /NJS /NC /NS /NP'
  Pop $R0
!macroend

; 卸载时只清理程序文件与程序目录，保留所有用户数据（ryiod/iolyt、data、layouts、diy-default 及自定义目录）
!macro customRemoveFiles
  FindFirst $0 $1 "$INSTDIR\*.*"
  ${DoWhile} $1 != ""
    ${If} $1 == "."
    ${OrIf} $1 == ".."
      Goto toas_remove_next
    ${EndIf}
    IfFileExists "$INSTDIR\$1\*.*" 0 toas_remove_file

    ; 目录：只删除程序目录，其余一律保留
    ${If} $1 == "resources"
    ${OrIf} $1 == "locales"
      RMDir /r "$INSTDIR\$1"
    ${EndIf}
    Goto toas_remove_next

    toas_remove_file:
      ; 根部 ryiod/iolyt 数据文件保留
      StrCpy $2 $1 6 -6
      ${If} $2 == ".ryiod"
      ${OrIf} $2 == ".iolyt"
        Goto toas_remove_next
      ${EndIf}
      Delete "$INSTDIR\$1"
      Goto toas_remove_next

    toas_remove_next:
    FindNext $0 $1
  ${Loop}
  FindClose $0
!macroend
