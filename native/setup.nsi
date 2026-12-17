Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"
Name "SpareLane 0.5.0"
OutFile "..\SpareLane-Setup-0.5.0-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\SpareLane"
RequestExecutionLevel user
SetCompressor /SOLID lzma
Icon "SpareLane.ico"
UninstallIcon "SpareLane.ico"
VIProductVersion "0.5.0.0"
VIAddVersionKey "ProductName" "SpareLane"
VIAddVersionKey "FileDescription" "SpareLane Desktop Installer"
VIAddVersionKey "FileVersion" "0.5.0"
VIAddVersionKey "LegalCopyright" "2026 Zain Haider"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TEXT "Install SpareLane for this Windows account. Close any running SpareLane apps first. Your existing wallet and downloads stay in your profile.$\r$\n$\r$\nThis experimental build includes Node.js and a separate optional Windows traffic utility."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\SpareLane.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Function .onInit
 ${IfNot} ${RunningX64}
   MessageBox MB_ICONSTOP "Requires 64-bit Windows."
   Abort
 ${EndIf}
FunctionEnd
Section
 SetShellVarContext current
 SetOutPath "$INSTDIR"
 File "..\..\stage\SpareLane.exe"
 File "..\..\stage\SpareLaneTraffic.exe"
 File "..\..\stage\node.exe"
 File "..\..\stage\NODE-LICENSE.txt"
 File "..\engine.js"
 File "..\LICENSE"
 File "..\Open-SpareLane.cmd"
 File "..\docs\desktop.md"
 File "..\docs\apps.md"
 File "..\docs\windows-traffic.md"
 SetOutPath "$INSTDIR\desktop"
 File "..\desktop\*.js"
 File "..\desktop\ui.css"
 File "..\desktop\index.html"
 SetOutPath "$INSTDIR"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortcut "$SMPROGRAMS\SpareLane.lnk" "$INSTDIR\SpareLane.exe"
 CreateShortcut "$DESKTOP\SpareLane.lnk" "$INSTDIR\SpareLane.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SpareLane" "DisplayName" "SpareLane"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SpareLane" "DisplayVersion" "0.5.0"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SpareLane" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SpareLane" "DisplayIcon" "$INSTDIR\SpareLane.exe"
SectionEnd
Section "Uninstall"
 SetShellVarContext current
 Delete "$SMPROGRAMS\SpareLane.lnk"
 Delete "$DESKTOP\SpareLane.lnk"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SpareLane"
 Delete "$INSTDIR\SpareLane.exe"
 Delete "$INSTDIR\SpareLaneTraffic.exe"
 Delete "$INSTDIR\node.exe"
 Delete "$INSTDIR\NODE-LICENSE.txt"
 Delete "$INSTDIR\engine.js"
 Delete "$INSTDIR\desktop.md"
 Delete "$INSTDIR\apps.md"
 Delete "$INSTDIR\desktop\bridge.js"
 Delete "$INSTDIR\desktop\check.js"
 Delete "$INSTDIR\windows-traffic.md"
 Delete "$INSTDIR\LICENSE"
 Delete "$INSTDIR\Open-SpareLane.cmd"
 Delete "$INSTDIR\desktop\index.html"
 Delete "$INSTDIR\desktop\ui.css"
 Delete "$INSTDIR\desktop\ui.js"
 Delete "$INSTDIR\desktop\monitor.js"
 Delete "$INSTDIR\desktop\session.js"
 Delete "$INSTDIR\desktop\metrics.js"
 Delete "$INSTDIR\desktop\transfer.js"
 Delete "$INSTDIR\desktop\server.js"
 RMDir "$INSTDIR\desktop"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
SectionEnd
