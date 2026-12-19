; ToAS工具箱 自定义安装脚本
; 目标：
; 1. 全新安装只允许安装到空文件夹（或尚不存在的文件夹）
; 2. 覆盖安装、卸载时只删除 ToAS 自身安装的已知程序文件，绝不误删其他项目或用户文件

!include "LogicLib.nsh"

; 覆盖 electron-builder 默认进程检查，静默更新时不再弹出任何隐藏对话框
!macro customCheckAppRunning
  ${If} ${Silent}
    nsExec::ExecToLog 'cmd /c taskkill /F /IM "${APP_EXECUTABLE_FILENAME}" >nul 2>nul'
    Sleep 800
  ${Else}
    nsExec::ExecToLog 'cmd /c tasklist /FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}" /NH | find /I "${APP_EXECUTABLE_FILENAME}" >nul'
    Pop $0
    ${If} $0 == 0
      MessageBox MB_OK|MB_ICONEXCLAMATION "检测到 ToAS工具箱 正在运行，请先完全退出后再继续安装。" /SD IDOK
      Quit
    ${EndIf}
  ${EndIf}
!macroend

; 旧版本（1.0.0 ~ 1.0.6a）使用 appId com.toas.app，对应的 NSIS 安装注册表 GUID 与当前不同
!define TOAS_LEGACY_INSTALL_KEY "Software\6bb6a92f-b054-54fc-8b50-986b91e1b997"
!define TOAS_LEGACY_UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\6bb6a92f-b054-54fc-8b50-986b91e1b997"

!ifndef BUILD_UNINSTALLER
  Var toasOldDirHklm
  Var toasOldDirHkcu
  Var toasBackupHklm
  Var toasBackupHkcu
  Var toasLegacyDirHklm
  Var toasLegacyDirHkcu
!endif

; 判断根目录下的文件是否属于 ToAS 程序本体
!macro toasMarkAppRootFile NAME RESULT
  StrCpy ${RESULT} "0"
  ${If} "${NAME}" == "toas.exe"
  ${OrIf} "${NAME}" == "chrome_100_percent.pak"
  ${OrIf} "${NAME}" == "chrome_200_percent.pak"
  ${OrIf} "${NAME}" == "d3dcompiler_47.dll"
  ${OrIf} "${NAME}" == "ffmpeg.dll"
  ${OrIf} "${NAME}" == "icudtl.dat"
  ${OrIf} "${NAME}" == "libEGL.dll"
  ${OrIf} "${NAME}" == "libGLESv2.dll"
  ${OrIf} "${NAME}" == "LICENSE.electron.txt"
  ${OrIf} "${NAME}" == "LICENSES.chromium.html"
  ${OrIf} "${NAME}" == "resources.pak"
  ${OrIf} "${NAME}" == "snapshot_blob.bin"
  ${OrIf} "${NAME}" == "v8_context_snapshot.bin"
  ${OrIf} "${NAME}" == "vk_swiftshader.dll"
  ${OrIf} "${NAME}" == "vk_swiftshader_icd.json"
  ${OrIf} "${NAME}" == "vulkan-1.dll"
  ${OrIf} "${NAME}" == "uninstallerIcon.ico"
  ${OrIf} "${NAME}" == "${UNINSTALL_FILENAME}"
    StrCpy ${RESULT} "1"
  ${EndIf}
!macroend

; 准备阶段：校验安装目录并备份旧安装目录中的非程序文件（防旧卸载器误删）
; 该宏展开时 StrContains / LogicLib 已可用
!macro toasPrepareInstall
  ; 计算实际安装目录（与 electron-builder 的 instFilesPre 规则保持一致）
  StrCpy $R7 "$INSTDIR"
  ${StrContains} $R8 "${APP_FILENAME}" $INSTDIR
  ${If} $R8 == ""
    StrCpy $R7 "$INSTDIR\${APP_FILENAME}"
  ${EndIf}

  ; 判断目标目录是否已经存在 ToAS 安装（覆盖安装 / 修复安装）
  StrCpy $R6 "0"
  ${If} ${FileExists} "$R7\toas.exe"
  ${AndIf} ${FileExists} "$R7\resources\app.asar"
    StrCpy $R6 "1"
  ${EndIf}
  ${If} $R6 == "0"
    ${If} ${FileExists} "$INSTDIR\toas.exe"
    ${AndIf} ${FileExists} "$INSTDIR\resources\app.asar"
      StrCpy $R6 "1"
    ${EndIf}
  ${EndIf}

  ; 全新安装：所选文件夹或实际安装目录存在任意文件/子目录时拒绝安装
  ${If} $R6 == "0"
    StrCpy $R5 "0"
    FindFirst $9 $8 "$INSTDIR\*.*"
    ${DoWhile} $8 != ""
      ${If} $8 != "."
      ${AndIf} $8 != ".."
        StrCpy $R5 "1"
        ${ExitDo}
      ${EndIf}
      FindNext $9 $8
    ${Loop}
    FindClose $9
    ${If} $R5 == "0"
    ${AndIf} $R7 != $INSTDIR
      FindFirst $9 $8 "$R7\*.*"
      ${DoWhile} $8 != ""
        ${If} $8 != "."
        ${AndIf} $8 != ".."
          StrCpy $R5 "1"
          ${ExitDo}
        ${EndIf}
        FindNext $9 $8
      ${Loop}
      FindClose $9
    ${EndIf}
    ${If} $R5 != "0"
      MessageBox MB_OK|MB_ICONSTOP "目标文件夹不为空，无法进行全新安装。$\r$\n请选择一个空文件夹，或清空该文件夹后重试。" /SD IDOK
      SetErrorLevel 2
      Quit
    ${EndIf}
  ${EndIf}

  ; 覆盖安装保护：旧版本卸载程序可能删除非程序文件，安装前先备份旧目录中的非程序文件
  ReadRegStr $toasOldDirHklm HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
  ReadRegStr $toasOldDirHkcu HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${If} $toasOldDirHklm == ""
    StrCpy $toasOldDirHklm $toasLegacyDirHklm
  ${EndIf}
  ${If} $toasOldDirHkcu == ""
    StrCpy $toasOldDirHkcu $toasLegacyDirHkcu
  ${EndIf}
  InitPluginsDir
  StrCpy $toasBackupHklm "$PLUGINSDIR\toas-backup-allusers"
  StrCpy $toasBackupHkcu "$PLUGINSDIR\toas-backup-currentuser"
  RMDir /r "$toasBackupHklm"
  RMDir /r "$toasBackupHkcu"
  ${If} $toasOldDirHklm != ""
    Push "$toasOldDirHklm"
    Push "$toasBackupHklm"
    Call toasBackupNonAppFiles
  ${EndIf}
  ${If} $toasOldDirHkcu != ""
  ${AndIf} $toasOldDirHkcu != $toasOldDirHklm
    Push "$toasOldDirHkcu"
    Push "$toasBackupHkcu"
    Call toasBackupNonAppFiles
  ${EndIf}
!macroend

; 修改安装目录后、开始写入前执行校验与备份；校验页面本身不显示
!macro customPageAfterChangeDir
  Page custom toasValidateDirPageEnter toasValidateDirPageLeave

  Function toasValidateDirPageEnter
    !insertmacro toasPrepareInstall
    Abort
  FunctionEnd

  Function toasValidateDirPageLeave
  FunctionEnd

  ; 备份旧安装目录中所有非 ToAS 程序文件（包括用户数据、其他项目文件与目录）
  Function toasBackupNonAppFiles
    Pop $0
    Pop $1
    ${If} "$1" == ""
      Return
    ${EndIf}
    ${IfNot} ${FileExists} "$1\*.*"
      Return
    ${EndIf}
    CreateDirectory "$0"
    FindFirst $9 $8 "$1\*.*"
    ${DoWhile} $8 != ""
      ${If} $8 != "."
      ${AndIf} $8 != ".."
        StrCpy $2 "0"
        !insertmacro toasMarkAppRootFile $8 $2
        ${If} $2 == "0"
          ${If} ${FileExists} "$1\$8\*.*"
            ${If} $8 == "resources"
              ; resources 目录内只排除 ToAS 自身的 app.asar / elevate.exe / app.asar.unpacked
              nsExec::ExecToLog 'robocopy "$1\resources" "$0\resources" /E /XF app.asar elevate.exe /XD app.asar.unpacked /R:2 /W:1 /NFL /NDL /NJH /NJS /NC /NS /NP'
              Pop $3
            ${ElseIf} $8 == "locales"
              ; locales 目录内只排除 Chromium 语言包 *.pak
              nsExec::ExecToLog 'robocopy "$1\locales" "$0\locales" /E /XF *.pak /R:2 /W:1 /NFL /NDL /NJH /NJS /NC /NS /NP'
              Pop $3
            ${Else}
              nsExec::ExecToLog 'robocopy "$1\$8" "$0\$8" /E /R:2 /W:1 /NFL /NDL /NJH /NJS /NC /NS /NP'
              Pop $3
            ${EndIf}
          ${Else}
            CopyFiles /SILENT "$1\$8" "$0"
          ${EndIf}
        ${EndIf}
      ${EndIf}
      ClearErrors
      FindNext $9 $8
    ${Loop}
    FindClose $9
  FunctionEnd

  ; 安装完成后把备份的非程序文件还原到原位置
  Function toasRestorePreservedFiles
    Pop $0
    Pop $1
    ${If} "$0" == ""
      Return
    ${EndIf}
    ${If} "$1" == ""
      Return
    ${EndIf}
    ${IfNot} ${FileExists} "$0\*.*"
      Return
    ${EndIf}
    CreateDirectory "$1"
    nsExec::ExecToLog 'robocopy "$0" "$1" /E /R:2 /W:1 /NFL /NDL /NJH /NJS /NC /NS /NP'
    Pop $2
  FunctionEnd
!macroend

!macro customInit
  ; 读取旧版 appId 注册表中的安装目录，兼容旧版覆盖安装
  ReadRegStr $toasLegacyDirHklm HKLM "${TOAS_LEGACY_INSTALL_KEY}" InstallLocation
  ReadRegStr $toasLegacyDirHkcu HKCU "${TOAS_LEGACY_INSTALL_KEY}" InstallLocation

  ; 新注册表项不存在时，自动沿用旧版注册表中的安装目录；/D 指定目录时不覆盖
  ${StdUtils.GetParameter} $R0 "D" ""
  ${If} $R0 == ""
    ReadRegStr $R7 HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
    ReadRegStr $R8 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${If} $R7 == ""
    ${AndIf} $R8 == ""
      ${If} $toasLegacyDirHklm != ""
      ${AndIf} ${FileExists} "$toasLegacyDirHklm\toas.exe"
        StrCpy $INSTDIR $toasLegacyDirHklm
      ${Else}
        ${If} $toasLegacyDirHkcu != ""
        ${AndIf} ${FileExists} "$toasLegacyDirHkcu\toas.exe"
          StrCpy $INSTDIR $toasLegacyDirHkcu
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${EndIf}

  ${If} ${Silent}
    ; 静默更新时不能弹出隐藏的对话框，等待旧进程退出，超时后强制结束
    StrCpy $R9 0
    ${Do}
      nsExec::ExecToLog 'cmd /c tasklist /FI "IMAGENAME eq toas.exe" /NH | find /I "toas.exe" >nul'
      Pop $0
      ${If} $0 != 0
        ${ExitDo}
      ${EndIf}
      IntOp $R9 $R9 + 1
      ${If} $R9 >= 24
        nsExec::ExecToLog 'cmd /c taskkill /F /IM toas.exe >nul 2>nul'
        Sleep 800
        ${ExitDo}
      ${EndIf}
      Sleep 250
    ${Loop}
  ${Else}
    ${Do}
      nsExec::ExecToLog 'cmd /c tasklist /FI "IMAGENAME eq toas.exe" /NH | find /I "toas.exe" >nul'
      Pop $0
      ${If} $0 != 0
        ${ExitDo}
      ${EndIf}

      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "检测到 ToAS工具箱 正在运行。$\r$\n请先完全退出 ToAS工具箱 再继续安装。$\r$\n$\r$\n提示：如果关闭窗口后程序仍在后台运行，请右键点击系统托盘中的 ToAS 图标并选择「退出」，然后点击「重试」。" IDRETRY toas_running_retry IDCANCEL toas_running_cancel

      toas_running_retry:
        Sleep 800
        Goto toas_running_check_end

      toas_running_cancel:
        Quit

      toas_running_check_end:
    ${Loop}
  ${EndIf}

  ; 静默安装不会经过目录选择页面，这里单独执行目录校验与备份
  ${If} ${Silent}
    !insertmacro toasPrepareInstall
  ${EndIf}
!macroend

; 安装完成后还原备份的非程序文件（保留用户数据与其他项目文件）
!macro customInstall
  Push "$toasOldDirHklm"
  Push "$toasBackupHklm"
  Call toasRestorePreservedFiles
  Push "$toasOldDirHkcu"
  Push "$toasBackupHkcu"
  Call toasRestorePreservedFiles

  ; 旧版安装已被当前安装覆盖时，清理旧版 appId 的安装/卸载注册表项，避免重复条目
  ${If} $toasLegacyDirHklm != ""
  ${AndIf} $toasLegacyDirHklm == $INSTDIR
    DeleteRegKey HKLM "${TOAS_LEGACY_INSTALL_KEY}"
    DeleteRegKey HKLM "${TOAS_LEGACY_UNINSTALL_KEY}"
  ${EndIf}
  ${If} $toasLegacyDirHkcu != ""
  ${AndIf} $toasLegacyDirHkcu == $INSTDIR
    DeleteRegKey HKCU "${TOAS_LEGACY_INSTALL_KEY}"
    DeleteRegKey HKCU "${TOAS_LEGACY_UNINSTALL_KEY}"
  ${EndIf}
!macroend

; 卸载时只删除 ToAS 自身安装的已知程序文件，保留用户数据与其他项目文件
!macro customRemoveFiles
  Delete "$INSTDIR\toas.exe"
  Delete "$INSTDIR\chrome_100_percent.pak"
  Delete "$INSTDIR\chrome_200_percent.pak"
  Delete "$INSTDIR\d3dcompiler_47.dll"
  Delete "$INSTDIR\ffmpeg.dll"
  Delete "$INSTDIR\icudtl.dat"
  Delete "$INSTDIR\libEGL.dll"
  Delete "$INSTDIR\libGLESv2.dll"
  Delete "$INSTDIR\LICENSE.electron.txt"
  Delete "$INSTDIR\LICENSES.chromium.html"
  Delete "$INSTDIR\resources.pak"
  Delete "$INSTDIR\snapshot_blob.bin"
  Delete "$INSTDIR\v8_context_snapshot.bin"
  Delete "$INSTDIR\vk_swiftshader.dll"
  Delete "$INSTDIR\vk_swiftshader_icd.json"
  Delete "$INSTDIR\vulkan-1.dll"
  Delete "$INSTDIR\uninstallerIcon.ico"
  Delete "$INSTDIR\${UNINSTALL_FILENAME}"

  Delete "$INSTDIR\resources\app.asar"
  Delete "$INSTDIR\resources\elevate.exe"
  RMDir /r "$INSTDIR\resources\app.asar.unpacked"

  Delete "$INSTDIR\locales\*.pak"

  ; 仅在目录为空时删除，避免误删其他项目目录
  RMDir "$INSTDIR\locales"
  RMDir "$INSTDIR\resources"
  RMDir "$INSTDIR"
!macroend
