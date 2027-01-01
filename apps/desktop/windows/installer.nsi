Unicode true
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "Sections.nsh"
!include "x64.nsh"
!define REGUN "Software\Microsoft\Windows\CurrentVersion\Uninstall\NoxVault"
!define OLDUN "Software\Microsoft\Windows\CurrentVersion\Uninstall\AgentArmory"
!define REGLOGIN "Software\Microsoft\Windows\CurrentVersion\Run"
!define STARTOK "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run"
!define MUI_ICON "${ASSETS}\armory.ico"
!define MUI_UNICON "${ASSETS}\armory.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${ASSETS}\welcome.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "${ASSETS}\welcome.bmp"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "$(WelcomeTitle)"
!define MUI_WELCOMEPAGE_TEXT "$(Welcome)"
!define MUI_FINISHPAGE_TITLE "$(FinishTitle)"
!define MUI_FINISHPAGE_TEXT "$(Finish)"
!define MUI_FINISHPAGE_RUN "$INSTDIR\NoxVault.exe"
!define MUI_FINISHPAGE_RUN_TEXT "$(Launch)"
!define MUI_UNCONFIRMPAGE_TEXT_TOP "$(UninstallText)"

Name "Nox Vault"
Caption "Nox Vault ${VERSION}"
UninstallCaption "$(UninstallTitle)"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\Nox Vault"
BrandingText "Nox Vault  ${VERSION}   /   Windows x64"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=2052 "ProductName" "Nox Vault"
VIAddVersionKey /LANG=2052 "FileDescription" "Nox Vault Desktop Setup"
VIAddVersionKey /LANG=2052 "CompanyName" "Nox Vault"
VIAddVersionKey /LANG=2052 "FileVersion" "${VERSION}.0"
VIAddVersionKey /LANG=2052 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=2052 "LegalCopyright" "${COPYRIGHT}"

Var Legacy
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_RESERVEFILE_LANGDLL

LangString WelcomeTitle ${LANG_SIMPCHINESE} "欢迎安装 Nox Vault"
LangString WelcomeTitle ${LANG_ENGLISH} "Welcome to Nox Vault"
LangString Welcome ${LANG_SIMPCHINESE} "把链接和截图交给黑猫 Nox。下一次开始任务时，让 Agent 从本地工具库找回它们。$\r$\n$\r$\n安装后单击 Nox 即可投喂，也可以直接把链接或图片拖给它。$\r$\n$\r$\n仅为当前用户安装，无需管理员权限。升级前请退出旧版应用，并关闭使用该目录的 MCP 连接。"
LangString Welcome ${LANG_ENGLISH} "Drop links and screenshots on Nox. Bring the tools you saved into your next task with a local vault.$\r$\n$\r$\nThis installation is just for you. Close any previous version and its MCP connections before upgrading."
LangString FinishTitle ${LANG_SIMPCHINESE} "Nox 准备好了"
LangString FinishTitle ${LANG_ENGLISH} "Nox is ready"
LangString Finish ${LANG_SIMPCHINESE} "右键 Nox 或托盘图标即可查看快捷键。关闭看板后仍可投喂。$\r$\n$\r$\n看板右上角的 EN 按钮可以切换为英文。"
LangString Finish ${LANG_ENGLISH} "Right-click Nox or the tray icon for your shortcuts. The vault stays available after closing the dashboard.$\r$\n$\r$\nSelect EN in the top bar to switch to English."
LangString Launch ${LANG_SIMPCHINESE} "打开 Nox Vault"
LangString Launch ${LANG_ENGLISH} "Open Nox Vault"
LangString UninstallTitle ${LANG_SIMPCHINESE} "卸载 Nox Vault"
LangString UninstallTitle ${LANG_ENGLISH} "Uninstall Nox Vault"
LangString UninstallText ${LANG_SIMPCHINESE} "请退出 Nox Vault，并关闭使用此安装目录的 MCP 服务。$\r$\n$\r$\n卸载会移除程序和登录启动项。武器库、个人设置和已安装的 Agent 配置会保留。"
LangString UninstallText ${LANG_ENGLISH} "Quit Nox Vault and close MCP connections that use this installation.$\r$\n$\r$\nThe app and login entry will be removed. Your vault, preferences and agent configuration will be kept."
LangString BusyText ${LANG_SIMPCHINESE} "程序文件正在使用。请从托盘退出 Nox Vault 或 AgentArmory，并关闭使用此安装目录的 MCP 服务，再点击重试。"
LangString BusyText ${LANG_ENGLISH} "Quit the app from the tray and close MCP connections using this installation. Then select Retry."
LangString AppLabel ${LANG_SIMPCHINESE} "Nox Vault 与桌面猫咪"
LangString AppLabel ${LANG_ENGLISH} "Nox Vault and desktop cat"
LangString AppHint ${LANG_SIMPCHINESE} "主程序、内置 Node.js、MCP、托盘、黑猫 Nox 和本机截图识别。"
LangString AppHint ${LANG_ENGLISH} "Includes Nox, local OCR, the tray, Node.js and MCP."
LangString LoginLabel ${LANG_SIMPCHINESE} "登录 Windows 后静默启动"
LangString LoginLabel ${LANG_ENGLISH} "Start quietly at sign-in"
LangString LoginHint ${LANG_SIMPCHINESE} "仅为当前账户开启。登录后进入托盘，不弹出看板或命令行。可在应用内关闭。"
LangString LoginHint ${LANG_ENGLISH} "Start in the tray for this user without opening the dashboard or a terminal."
LangString LinkLabel ${LANG_SIMPCHINESE} "创建桌面快捷方式"
LangString LinkLabel ${LANG_ENGLISH} "Create desktop shortcut"
LangString LinkHint ${LANG_SIMPCHINESE} "在当前用户的桌面添加快捷方式。也可以从开始菜单打开。"
LangString LinkHint ${LANG_ENGLISH} "Add a desktop shortcut. The app also appears in Start."

!macro CheckBusy filename
  ${If} ${FileExists} "$INSTDIR\${filename}"
    System::Call 'kernel32::CreateFileW(w "$INSTDIR\${filename}", i 0xC0000000, i 0, p 0, i 3, i 128, p 0)p.r0'
    ${If} $0 == -1
      MessageBox MB_ICONEXCLAMATION|MB_RETRYCANCEL "$(BusyText)" /SD IDCANCEL IDRETRY retry
      SetErrorLevel 2
      Abort
    ${Else}
      System::Call 'kernel32::CloseHandle(p r0)'
    ${EndIf}
  ${EndIf}
!macroend
!macro CheckFiles
  retry:
  !insertmacro CheckBusy "NoxVault.exe"
  !insertmacro CheckBusy "AgentArmory.exe"
  !insertmacro CheckBusy "resources\ArmoryCapture.exe"
!macroend

!macro InstallPayload
  !insertmacro CheckFiles
  SetOverwrite on
  ; A live stdio connection can keep using a byte-identical Node runtime.
  ; A difference, comparison failure or timeout still requires an unlocked file.
  StrCpy $1 "new"
  ${If} ${FileExists} "$INSTDIR\resources\runtime\node.exe"
    InitPluginsDir
    File "/oname=$PLUGINSDIR\runtime.bin" "${SOURCE}\resources\runtime\node.exe"
    nsExec::Exec /TIMEOUT=20000 '"$SYSDIR\fc.exe" /B "$INSTDIR\resources\runtime\node.exe" "$PLUGINSDIR\runtime.bin"'
    Pop $1
  ${EndIf}
  ${If} $1 != "0"
    !insertmacro CheckBusy "resources\runtime\node.exe"
    SetOutPath "$INSTDIR\resources\runtime"
    File "${SOURCE}\resources\runtime\node.exe"
  ${EndIf}
  SetOutPath "$INSTDIR"
  File /r /x node.exe "${SOURCE}\*"
!macroend

Section "$(AppLabel)" Core
  SectionIn RO
  !insertmacro InstallPayload
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Nox Vault.lnk" "$INSTDIR\NoxVault.exe" "" "$INSTDIR\NoxVault.exe" 0 SW_SHOWNORMAL "" "Nox Vault"
  ; Retire only the hashed bundles shipped with the detected release.
  ReadRegStr $0 HKCU "${REGUN}" "DisplayVersion"
  ${If} $0 == "1.2.0"
    Delete "$INSTDIR\resources\runtime\apps\web\dist\assets\index-CQenkuxj.js"
    Delete "$INSTDIR\resources\runtime\apps\web\dist\assets\index-DWbHKYD1.css"
  ${ElseIf} $0 == "1.2.1"
    Delete "$INSTDIR\resources\runtime\apps\web\dist\assets\index-B7Uo0Bla.css"
    Delete "$INSTDIR\resources\runtime\apps\web\dist\assets\index-DoyICQep.js"
  ${ElseIf} $0 == "1.3.0"
    Delete "$INSTDIR\resources\runtime\apps\web\dist\assets\index-CPD6EPWA.js"
  ${EndIf}
  WriteRegStr HKCU "${REGUN}" "DisplayName" "Nox Vault"
  WriteRegStr HKCU "${REGUN}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${REGUN}" "DisplayIcon" "$INSTDIR\NoxVault.exe"
  WriteRegStr HKCU "${REGUN}" "Publisher" "Nox Vault"
  WriteRegStr HKCU "${REGUN}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${REGUN}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${REGUN}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegStr HKCU "${REGUN}" "Language" "$LANGUAGE"
  WriteRegDWORD HKCU "${REGUN}" "NoModify" 1
  WriteRegDWORD HKCU "${REGUN}" "NoRepair" 1
  WriteRegDWORD HKCU "${REGUN}" "EstimatedSize" ${SIZE_KB}
SectionEnd
Section "$(LoginLabel)" Login
  WriteRegStr HKCU "${REGLOGIN}" "NoxVault" '"$INSTDIR\NoxVault.exe" --background'
SectionEnd
Section "$(LinkLabel)" Shortcut
  CreateShortcut "$DESKTOP\Nox Vault.lnk" "$INSTDIR\NoxVault.exe" "" "$INSTDIR\NoxVault.exe" 0 SW_SHOWNORMAL "" "Nox Vault"
SectionEnd
Section -Finalize
  ${Unless} ${SectionIsSelected} ${Login}
    DeleteRegValue HKCU "${REGLOGIN}" "NoxVault"
  ${EndUnless}
  ${Unless} ${SectionIsSelected} ${Shortcut}
    Delete "$DESKTOP\Nox Vault.lnk"
  ${EndUnless}
  ; Migrate only the previous app's registered files, preserving the MCP path and all user data.
  ${If} $Legacy == 1
    Delete "$INSTDIR\AgentArmory.exe"
    Delete "$SMPROGRAMS\AgentArmory.lnk"
    Delete "$DESKTOP\AgentArmory.lnk"
    DeleteRegValue HKCU "${REGLOGIN}" "AgentArmory"
    DeleteRegValue HKCU "${STARTOK}" "AgentArmory"
    DeleteRegKey HKCU "${OLDUN}"
    Delete "$INSTDIR\resources\runtime\skills\armory-router\SKILL.md"
    RMDir "$INSTDIR\resources\runtime\skills\armory-router"
    Delete "$INSTDIR\resources\runtime\apps\web\dist\assets\index-NS9Fe_dq.js"
    Delete "$INSTDIR\resources\runtime\apps\web\dist\assets\index-F0fK0Ssj.js"
    Delete "$INSTDIR\resources\runtime\apps\web\dist\assets\index-D4JWSuBc.css"
  ${EndIf}
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
 !insertmacro MUI_DESCRIPTION_TEXT ${Core} "$(AppHint)"
 !insertmacro MUI_DESCRIPTION_TEXT ${Login} "$(LoginHint)"
 !insertmacro MUI_DESCRIPTION_TEXT ${Shortcut} "$(LinkHint)"
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Function .onInit
  SetShellVarContext current
  SetRegView 64
  StrCpy $Legacy 0
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Nox Vault"
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Nox Vault requires Windows x64." /SD IDOK
    Abort
  ${EndIf}
  ${IfNot} ${Silent}
    !insertmacro MUI_LANGDLL_DISPLAY
  ${EndIf}
  ReadRegStr $1 HKCU "${REGUN}" "InstallLocation"
  ${If} $1 == "$INSTDIR"
  ${OrIf} $1 == "$LOCALAPPDATA\Programs\AgentArmory"
    StrCpy $INSTDIR $1
    ReadRegStr $1 HKCU "${REGLOGIN}" "NoxVault"
    ${If} $1 == ""
      !insertmacro UnselectSection ${Login}
    ${EndIf}
    ${IfNot} ${FileExists} "$DESKTOP\Nox Vault.lnk"
      !insertmacro UnselectSection ${Shortcut}
    ${EndIf}
  ${Else}
    ReadRegStr $1 HKCU "${OLDUN}" "InstallLocation"
    ReadRegStr $2 HKCU "${OLDUN}" "DisplayName"
    ${If} $1 == "$LOCALAPPDATA\Programs\AgentArmory"
    ${AndIf} $2 == "AgentArmory"
    ${AndIf} ${FileExists} "$1\AgentArmory.exe"
      StrCpy $Legacy 1
      StrCpy $INSTDIR $1
      ReadRegStr $2 HKCU "${REGLOGIN}" "AgentArmory"
      ${If} $2 == ""
        !insertmacro UnselectSection ${Login}
      ${EndIf}
      ${IfNot} ${FileExists} "$DESKTOP\AgentArmory.lnk"
        !insertmacro UnselectSection ${Shortcut}
      ${EndIf}
    ${EndIf}
  ${EndIf}
FunctionEnd
Function un.onInit
  SetShellVarContext current
  SetRegView 64
  ReadRegStr $1 HKCU "${REGUN}" "InstallLocation"
  ${If} $1 != "$INSTDIR"
    SetErrorLevel 3
    Abort
  ${EndIf}
  ${If} $1 != "$LOCALAPPDATA\Programs\Nox Vault"
  ${AndIf} $1 != "$LOCALAPPDATA\Programs\AgentArmory"
    SetErrorLevel 3
    Abort
  ${EndIf}
  ReadRegStr $2 HKCU "${REGUN}" "Language"
  ${If} $2 != ""
    StrCpy $LANGUAGE $2
  ${EndIf}
FunctionEnd
Section "Uninstall"
  !insertmacro CheckFiles
  !insertmacro CheckBusy "resources\runtime\node.exe"
  DeleteRegValue HKCU "${REGLOGIN}" "NoxVault"
  DeleteRegValue HKCU "${STARTOK}" "NoxVault"
  DeleteRegKey HKCU "${REGUN}"
  Delete "$SMPROGRAMS\Nox Vault.lnk"
  Delete "$DESKTOP\Nox Vault.lnk"
  !include "${MANIFEST}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
