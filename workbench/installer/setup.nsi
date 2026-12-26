; Setup and uninstaller of EightMax Workbench (SPEC.md section 8). tools/build.sh compiles this file and passes
;   PROGRAM  the finished program folder
;   LISTS    the folder with files.nsh, app.ico and panel.bmp, made by tools/release.js
;   OUT      the Setup program to write
; Every file named here must have a fixed time, because NSIS stores it.

Unicode true
Target amd64-unicode          ; the app is 64-bit, and this is the variant the tests run
SetCompressor /SOLID lzma
RequestExecutionLevel user
ManifestDPIAware true

!include MUI2.nsh
!include LogicLib.nsh
!include WinVer.nsh
!include WordFunc.nsh
!include FileFunc.nsh
!include "${LISTS}/files.nsh"

!define APP "EightMax Workbench"
!define EXE "EightMax Workbench.exe"
!define UNINSTALLER "Uninstall.exe"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\EightMaxWorkbench"
!define NL "$\r$\n"

; Exit codes, also of a silent run: 0 done, 1 cancelled, 2 stopped while copying, and
!define EXIT_NOT_HERE 3       ; this PC or folder cannot take the app; nothing was changed
!define EXIT_STILL_OPEN 4     ; the app or one of its files is in use; nothing was changed

Name "${APP}"
Caption "${APP} Setup"
UninstallCaption "Remove ${APP}"
OutFile "${OUT}"
BrandingText "${APP} ${APP_VERSION}"
AllowSkipFiles off
ShowInstDetails nevershow
ShowUninstDetails nevershow
FileErrorText "-" "This file could not be written:${NL}${NL}$0${NL}${NL}Another program may be using it, or your virus protection is stopping Setup. Close other programs, then click Retry.${NL}${NL}If you click Cancel, ${APP} is not complete. Run Setup again later to finish."

Var WelcomeText
Var FinishText
Var Busy                      ; a program file that something still uses, or nothing
Var DeleteData                ; the check box in the uninstaller
Var DeleteDataBox
Var PanelPicture

; ---- pages ----

!define MUI_ICON "${LISTS}/app.ico"
!define MUI_UNICON "${LISTS}/app.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${LISTS}/panel.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "${LISTS}/panel.bmp"
!define MUI_CUSTOMFUNCTION_GUIINIT WindowReady
!define MUI_CUSTOMFUNCTION_UNGUIINIT un.WindowReady

!define MUI_WELCOMEPAGE_TITLE "Install ${APP}"
!define MUI_WELCOMEPAGE_TEXT "$WelcomeText"
!define MUI_PAGE_CUSTOMFUNCTION_SHOW WelcomeShow
!insertmacro MUI_PAGE_WELCOME

!define MUI_PAGE_HEADER_TEXT "Installing"
!define MUI_PAGE_HEADER_SUBTEXT "This takes less than a minute."
!define MUI_INSTFILESPAGE_ABORTHEADER_TEXT "Setup was stopped"
!define MUI_INSTFILESPAGE_ABORTHEADER_SUBTEXT "${APP} is not complete. Run Setup again to finish."
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE CopyLeave
!insertmacro MUI_PAGE_INSTFILES

!define MUI_FINISHPAGE_TITLE "${APP} is ready"
!define MUI_FINISHPAGE_TEXT "$FinishText"
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "&Start ${APP} now"
!define MUI_FINISHPAGE_RUN_FUNCTION StartApp
!define MUI_FINISHPAGE_NOREBOOTSUPPORT
!define MUI_PAGE_CUSTOMFUNCTION_SHOW FinishShow
!insertmacro MUI_PAGE_FINISH

!define MUI_WELCOMEPAGE_TITLE "Remove ${APP}"
!define MUI_WELCOMEPAGE_TEXT "$WelcomeText"
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.WelcomeShow
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE un.WelcomeLeave
!insertmacro MUI_UNPAGE_WELCOME

!define MUI_PAGE_HEADER_TEXT "Removing"
!define MUI_PAGE_HEADER_SUBTEXT "This takes only a moment."
!insertmacro MUI_UNPAGE_INSTFILES

!define MUI_FINISHPAGE_TITLE "${APP} was removed"
!define MUI_FINISHPAGE_TEXT "$FinishText"
!define MUI_FINISHPAGE_BUTTON "&Close"
!define MUI_FINISHPAGE_NOREBOOTSUPPORT
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.FinishShow
!insertmacro MUI_UNPAGE_FINISH

!insertmacro MUI_LANGUAGE "English"
SetFont /LANG=${LANG_ENGLISH} "Segoe UI" 9

VIProductVersion "${APP_VERSION_FOUR}"
VIFileVersion "${APP_VERSION_FOUR}"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "FileDescription" "${APP} Setup"
VIAddVersionKey "CompanyName" "EightMax"
VIAddVersionKey "LegalCopyright" "EightMax"
VIAddVersionKey "Comments" "Milestone ${APP_MILESTONE}, build ${APP_BUILD}"

; ---- used by Setup and by the uninstaller ----

!macro CHECK_BUSY file
  ${If} $Busy == ""
  ${AndIf} ${FileExists} "$INSTDIR\${file}"
    SetFileAttributes "$INSTDIR\${file}" NORMAL
    ClearErrors
    FileOpen $2 "$INSTDIR\${file}" a
    ${If} ${Errors}
      StrCpy $Busy "${file}"
    ${Else}
      FileClose $2
    ${EndIf}
  ${EndIf}
!macroend

!macro DELETE_HALF_FILES folder
  Delete "$INSTDIR\${folder}\*.emw-new"
!macroend

!macro SHARED un doing
  ; The icon and the name on the dark panel at the left. $PanelPicture is the stretched one-colour picture of the page.
  Function ${un}Panel
    System::Store S
    StrCpy $R0 $PanelPicture
    StrCpy $R1 "$PLUGINSDIR\app.ico"
    System::Call '*(i, i, i, i) p .r1'
    System::Call 'user32::GetClientRect(p R0, p r1)'
    System::Call '*$1(i, i, i .r2, i .r3)'
    System::Free $1
    System::Call 'user32::GetDC(p 0) p .r4'
    System::Call 'gdi32::GetDeviceCaps(p r4, i 88) i .r5'
    System::Call 'user32::ReleaseDC(p 0, p r4)'
    IntOp $6 $5 * 2
    IntOp $6 $6 / 3                       ; 64 pixels at a scaling of 100 %, and the icon has 96 and 128 for 150 and 200 %
    IntOp $7 $2 - $6
    IntOp $7 $7 / 2
    IntOp $8 $3 / 5
    ${NSD_CreateIcon} $7 $8 $6 $6 ""
    Pop $9
    SetCtlColors $9 "" "${PANEL_COLOR}"
    System::Call 'user32::LoadImageW(p 0, t R1, i 1, i r6, i r6, i 0x10) p .R2'
    SendMessage $9 ${STM_SETIMAGE} 1 $R2
    System::Call 'user32::SetWindowPos(p r9, p 0, i 0, i 0, i 0, i 0, i 0x13)'

    IntOp $8 $8 + $6
    IntOp $R3 $5 / 6
    IntOp $8 $8 + $R3
    IntOp $R4 $5 / 5
    ${NSD_CreateLabel} 0 $8 $2 $R4 "EightMax"
    Call ${un}PanelLabel
    IntOp $8 $8 + $R4
    ${NSD_CreateLabel} 0 $8 $2 $R4 "Workbench"
    Call ${un}PanelLabel
    System::Store L
  FunctionEnd

  Function ${un}PanelLabel
    Exch $0
    ${NSD_AddStyle} $0 ${SS_CENTER}
    SetCtlColors $0 "E8EDF6" "${PANEL_COLOR}"
    CreateFont $1 "$(^Font)" "10" "600"
    SendMessage $0 ${WM_SETFONT} $1 0
    System::Call 'user32::SetWindowPos(p r0, p 0, i 0, i 0, i 0, i 0, i 0x13)'
    Pop $0
  FunctionEnd

  ; The last page has nothing to go back to and nothing to cancel: its one button takes the place at the right.
  Function ${un}OneButton
    GetDlgItem $0 $HWNDPARENT 3
    ShowWindow $0 ${SW_HIDE}
    GetDlgItem $0 $HWNDPARENT 2
    ShowWindow $0 ${SW_HIDE}
    System::Call '*(i, i, i, i) p .r1'
    System::Call 'user32::GetWindowRect(p r0, p r1)'
    System::Call 'user32::MapWindowPoints(p 0, p $HWNDPARENT, p r1, i 2)'
    System::Call '*$1(i .r2, i .r3)'
    System::Free $1
    GetDlgItem $0 $HWNDPARENT 1
    System::Call 'user32::SetWindowPos(p r0, p 0, i r2, i r3, i 0, i 0, i 0x15)'
  FunctionEnd

  Function ${un}FindBusyFile
    StrCpy $Busy ""
    !insertmacro EACH_FILE CHECK_BUSY
  FunctionEnd

  ; The launcher writes a file it restores under such a name first. One stays when the PC is switched off at that moment.
  Function ${un}DeleteHalfFiles
    Delete "$INSTDIR\*.emw-new"
    !insertmacro EACH_FOLDER DELETE_HALF_FILES
  FunctionEnd

  ; Ends the running app. Comes back only when nothing uses the program files any more.
  Function ${un}CloseApp
    ${IfNot} ${FileExists} "$INSTDIR\${EXE}"
      StrCpy $0 0
      Call ${un}FindBusyFile
      ${If} $Busy == ""
        Return
      ${EndIf}
    ${EndIf}
    DetailPrint "Closing ${APP}, if it is open..."
    ${Do}
      StrCpy $0 0
      ${If} ${FileExists} "$INSTDIR\${EXE}"
        nsExec::Exec /TIMEOUT=30000 '"$INSTDIR\${EXE}" --quit'
        Pop $0
      ${EndIf}
      ; Windows keeps the files of a program locked for a moment after it has ended. When the app says that it goes on (1),
      ; waiting does not help.
      ${For} $1 1 20
        Call ${un}FindBusyFile
        ${If} $Busy == ""
        ${OrIf} $0 == "1"
          ${Break}
        ${EndIf}
        Sleep 250
      ${Next}
      ${If} $Busy == ""
        ${If} $0 == "0"
        ${OrIf} $0 == "error"             ; the installed program does not start or does not answer, and none of its files
        ${OrIf} $0 == "timeout"           ; is in use: there is nothing to close
          Return
        ${EndIf}
      ${EndIf}
      StrCpy $1 $Busy "" -4
      ${If} $Busy == ""
      ${OrIf} $1 == ".exe"
        StrCpy $1 "${APP} is still open and did not close by itself.${NL}${NL}Click Exit in its window, then click Retry here. If you cannot find the window, restart the PC and try again."
      ${Else}
        StrCpy $1 "Another program is using this file:${NL}${NL}$INSTDIR\$Busy${NL}${NL}Close that program, then click Retry. If that does not help, restart the PC and try again."
      ${EndIf}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$1${NL}${NL}Nothing has been ${doing} so far." /SD IDCANCEL IDRETRY again
        SetErrorLevel ${EXIT_STILL_OPEN}
        Quit
      again:
    ${Loop}
  FunctionEnd
!macroend
!insertmacro SHARED "" "changed"
!insertmacro SHARED "un." "removed"

; ---- Setup ----

Function .onInit
  SetShellVarContext current
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "${APP} needs Windows 10 or Windows 11.${NL}${NL}This PC has an older version of Windows, so the program cannot be installed here. Nothing has been changed." /SD IDOK
    SetErrorLevel ${EXIT_NOT_HERE}
    Quit
  ${EndIf}
  System::Call 'kernel32::CreateMutexW(p 0, i 0, t "EightMaxWorkbenchSetup") p .r0 ?e'
  Pop $1
  ${If} $1 = 183
    ; Somebody clicked twice: the window that is already open comes to the front. NSIS ends some of its titles with a blank.
    FindWindow $0 "#32770" "${APP} Setup"
    ${If} $0 = 0
      FindWindow $0 "#32770" "${APP} Setup "
    ${EndIf}
    ${If} $0 = 0
      MessageBox MB_OK|MB_ICONINFORMATION "Setup is already open. Look for its window or its icon in the taskbar." /SD IDOK
    ${ElseIfNot} ${Silent}
      System::Call 'user32::ShowWindow(p r0, i ${SW_RESTORE})'
      System::Call 'user32::SetForegroundWindow(p r0)'
    ${EndIf}
    SetErrorLevel ${EXIT_NOT_HERE}
    Quit
  ${EndIf}

  ; Empty unless /D= names a folder. The folder of the installed version is used again if it still exists.
  ${If} $INSTDIR == ""
    ReadRegStr $INSTDIR HKCU "${KEY}" "InstallLocation"
    ${If} $INSTDIR == ""
    ${OrIfNot} ${FileExists} "$INSTDIR\*.*"
      StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${APP}"
    ${EndIf}
  ${EndIf}

  ReadRegStr $0 HKCU "${KEY}" "DisplayVersion"
  ${If} $0 == ""
    StrCpy $WelcomeText "Click Install to put the program on this PC. There is nothing else to choose."
  ${Else}
    ${VersionCompare} "$0" "${APP_VERSION}" $1
    ${If} $1 = 0
      StrCpy $WelcomeText "Version $0 is already on this PC. Click Install to install it again."
    ${ElseIf} $1 = 1
      StrCpy $WelcomeText "This PC already has a newer version ($0). Click Cancel to keep it, or Install to go back to version ${APP_VERSION}."
    ${Else}
      StrCpy $WelcomeText "Version $0 is on this PC. Click Install to replace it with version ${APP_VERSION}."
    ${EndIf}
    StrCpy $WelcomeText "$WelcomeText${NL}${NL}Your settings and your history are kept. If the program is open, Setup closes it first."
  ${EndIf}
  IntOp $1 ${APP_KB} / 1024
  StrCpy $WelcomeText "$WelcomeText${NL}${NL}Version ${APP_VERSION}, about $1 MB. It goes into your own user folder, so Windows does not ask for an administrator password.${NL}${NL}To remove it later, open the Windows Settings and choose Apps."
FunctionEnd

Function WindowReady
  InitPluginsDir
  File "/oname=$PLUGINSDIR\app.ico" "${LISTS}/app.ico"
FunctionEnd

; The texts can hold the path of a folder. A path with a long user name has no space where Windows could begin a new line: with this style it breaks the line anywhere, like in a text box.
Function WelcomeShow
  ${NSD_AddStyle} $mui.WelcomePage.Text ${SS_EDITCONTROL}
  StrCpy $PanelPicture $mui.WelcomePage.Image
  Call Panel
FunctionEnd

Function FinishShow
  ${NSD_AddStyle} $mui.FinishPage.Text ${SS_EDITCONTROL}
  StrCpy $PanelPicture $mui.FinishPage.Image
  Call Panel
  Call OneButton
FunctionEnd

; After a file could not be written and the user gave up.
Function CopyLeave
  IfAbort 0 done
    SetDetailsPrint both
    DetailPrint "Some files were not copied."
  done:
FunctionEnd

Function StartApp
  UserInfo::GetAccountType
  Pop $0
  ${If} $0 == "Admin"
    ; Somebody used "Run as administrator". The desktop starts the app with the normal rights of this person instead.
    Exec '"$WINDIR\explorer.exe" "$INSTDIR\${EXE}"'
  ${Else}
    Exec '"$INSTDIR\${EXE}"'
  ${EndIf}
FunctionEnd

; Puts a sentence into $1 when the folder $0 has fewer than $4 MB of free space. $7 is its drive, written like "C:\".
Function CheckDrive
  System::Call 'kernel32::GetDiskFreeSpaceExW(t r0, *l .r5, p 0, p 0) i .r6'
  System::Int64Op $5 / 1048576
  Pop $5
  ${If} $6 <> 0
  ${AndIf} $5 < $4
    StrCpy $6 $7 -1
    StrCpy $1 "There is not enough free space on drive $6.${NL}${NL}Setup needs $4 MB there while it works, and only $5 MB are free.${NL}${NL}Delete some files you no longer need, then run Setup again."
  ${EndIf}
FunctionEnd

; Stops before anything is changed when the folder cannot take the program.
Function CheckFolder
  StrCpy $1 ""
  StrCpy $3 0
  StrLen $0 "$INSTDIR"
  ${If} $0 > 180
    StrCpy $1 "The name of the folder is too long for Windows:${NL}${NL}$INSTDIR"
  ${Else}
    ${IfNot} ${FileExists} "$INSTDIR\*.*"
      StrCpy $3 1
    ${EndIf}
    CreateDirectory "$INSTDIR"
    ClearErrors
    GetTempFileName $2 "$INSTDIR"
    ${If} ${Errors}
      StrCpy $1 "Setup cannot write into this folder:${NL}${NL}$INSTDIR"
    ${Else}
      Delete "$2"
      ; Setup is one packed block, and NSIS unpacks all of it into a file in $TEMP first, also for an update: $8 MB.
      IntOp $8 ${APP_KB} / 1024
      IntOp $8 $8 + 20
      ; An older version is replaced file by file: its folder needs room for what this version has more, and 60 MB for the work.
      StrCpy $4 $8
      ${If} ${FileExists} "$INSTDIR\repair.dat"
        ReadRegStr $5 HKCU "${KEY}" "InstallLocation"
        ${If} $5 == $INSTDIR
          ReadRegDWORD $5 HKCU "${KEY}" "EstimatedSize"
          IntOp $5 $5 / 1024
          IntOp $4 $8 - $5
          IntOp $4 $4 + 40
        ${EndIf}
        ${If} $4 < 60
          StrCpy $4 60
        ${EndIf}
      ${EndIf}
      StrCpy $0 "$TEMP"
      System::Call 'kernel32::GetVolumePathNameW(t r0, t .r9, i ${NSIS_MAX_STRLEN})'
      StrCpy $0 "$INSTDIR"
      System::Call 'kernel32::GetVolumePathNameW(t r0, t .r7, i ${NSIS_MAX_STRLEN})'
      ${If} $7 == $9
        IntOp $4 $4 + $8
      ${EndIf}
      Call CheckDrive
      ${If} $1 == ""
      ${AndIf} $7 != $9
        StrCpy $0 "$TEMP"
        StrCpy $4 $8
        StrCpy $7 $9
        Call CheckDrive
      ${EndIf}
    ${EndIf}
  ${EndIf}
  ${If} $1 != ""
    ${If} $3 = 1
      RMDir "$INSTDIR"
    ${EndIf}
    MessageBox MB_OK|MB_ICONSTOP "$1${NL}${NL}Nothing has been changed." /SD IDOK
    SetErrorLevel ${EXIT_NOT_HERE}
    Quit
  ${EndIf}
FunctionEnd

; There is one installed copy per person. When Setup is told to use another folder (/D=), the old copy goes away.
Function RemoveMovedCopy
  ReadRegStr $R2 HKCU "${KEY}" "InstallLocation"
  ${If} $R2 == ""
  ${OrIf} $R2 == $INSTDIR
  ${OrIfNot} ${FileExists} "$R2\${UNINSTALLER}"
    Return
  ${EndIf}
  DetailPrint "Removing the copy in the old folder..."
  ExecWait '"$R2\${UNINSTALLER}" /S _?=$R2' $0
  ${If} $0 <> 0
    MessageBox MB_OK|MB_ICONSTOP "The copy of ${APP} in the old folder could not be removed:${NL}${NL}$R2${NL}${NL}Close the program, then run Setup again. Nothing has been changed." /SD IDOK
    SetErrorLevel ${EXIT_STILL_OPEN}
    Quit
  ${EndIf}
  Delete "$R2\${UNINSTALLER}"
  RMDir "$R2"
FunctionEnd

!macro CHECK_CURRENT file
  StrCmp $5 "${file}" current
!macroend

; Deletes files that the installed version has and this one has not. The installed version's own list of files is the start
; of its repair.dat (SPEC.md section 7), so a file somebody else put into the folder is never touched.
Function RemoveObsoleteFiles
  ClearErrors
  FileOpen $R0 "$INSTDIR\repair.dat" r
  ${If} ${Errors}
    Return
  ${EndIf}
  FileRead $R0 $0
  ${If} $0 == "EMWREP1$\n"
    FileRead $R0 $R1
    IntOp $R1 $R1 + 0                     ; length of the list in bytes
    ${While} $R1 > 0
      ClearErrors
      FileRead $R0 $0
      ${If} ${Errors}
        ${Break}
      ${EndIf}
      StrLen $1 $0
      IntOp $R1 $R1 - $1
      ; "<sha256> <size> <offset> <packed size> <path>": the path starts after the fourth space.
      StrCpy $2 0
      StrCpy $3 0
      ${Do}
        StrCpy $4 $0 1 $2
        ${If} $4 == ""
          ${Break}
        ${ElseIf} $4 == " "
          IntOp $3 $3 + 1
        ${EndIf}
        IntOp $2 $2 + 1
      ${LoopUntil} $3 = 4
      StrCpy $0 $0 "" $2
      StrCpy $0 $0 -1
      ; Only a plain path below the program folder counts; anything else in a damaged list is ignored.
      StrCpy $5 ""
      StrCpy $2 0
      StrCpy $6 "\"
      ${Do}
        StrCpy $4 $0 1 $2
        ${If} $4 == ""
          ${Break}
        ${ElseIf} $4 == "/"
          StrCpy $4 "\"
        ${ElseIf} $4 == "\"
        ${OrIf} $4 == ":"
        ${OrIf} $4 == "*"
        ${OrIf} $4 == "?"
          StrCpy $5 ""
          ${Break}
        ${EndIf}
        ${If} "$6$4" == ".."
        ${OrIf} "$6$4" == "\\"
          StrCpy $5 ""
          ${Break}
        ${EndIf}
        StrCpy $5 "$5$4"
        StrCpy $6 $4
        IntOp $2 $2 + 1
      ${Loop}
      ${If} $5 != ""
        !insertmacro EACH_FILE CHECK_CURRENT
        Delete "$INSTDIR\$5"
        ; Its folder goes too when nothing is left in it.
        ${Do}
          StrCpy $2 $5 1 -1
          StrCpy $5 $5 -1
          ${If} $5 == ""
            ${Break}
          ${ElseIf} $2 == "\"
            RMDir "$INSTDIR\$5"
          ${EndIf}
        ${Loop}
        current:
      ${EndIf}
    ${EndWhile}
  ${EndIf}
  FileClose $R0
FunctionEnd

Section
  SetShellVarContext current
  SetDetailsPrint none                   ; "Remove folder ..." does not go with "Nothing has been changed"
  Call CheckFolder
  SetDetailsPrint both
  Call CloseApp
  Call RemoveMovedCopy
  DetailPrint "Copying the program..."
  SetDetailsPrint none
  Call RemoveObsoleteFiles
  Call DeleteHalfFiles
  !insertmacro COPY_FILES
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\${UNINSTALLER}"
  SetDetailsPrint both

  DetailPrint "Creating the shortcuts..."
  SetDetailsPrint none
  CreateShortcut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\${EXE}" "" "" "" "" "" "Start ${APP}"
  CreateShortcut "$DESKTOP\${APP}.lnk" "$INSTDIR\${EXE}" "" "" "" "" "" "Start ${APP}"
  WriteRegStr HKCU "${KEY}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${KEY}" "Publisher" "EightMax"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\${UNINSTALLER}"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '"$INSTDIR\${UNINSTALLER}" /S'
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" ${APP_KB}
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  SetDetailsPrint both

  ; Windows can refuse a new icon on the desktop (a rule of a company, or its protection against ransomware).
  StrCpy $FinishText "in the Start menu"
  ${If} ${FileExists} "$DESKTOP\${APP}.lnk"
    StrCpy $FinishText "on your desktop and $FinishText"
  ${EndIf}
  StrCpy $FinishText "You find it $FinishText. Start it there whenever you want to use it."
SectionEnd

; ---- uninstaller ----

Function un.onInit
  SetShellVarContext current
  StrCpy $DeleteData ${BST_UNCHECKED}
  StrCpy $WelcomeText "Click Uninstall to remove the program from this PC. If it is open, it is closed first."
FunctionEnd

Function un.WindowReady
  InitPluginsDir
  File "/oname=$PLUGINSDIR\app.ico" "${LISTS}/app.ico"
FunctionEnd

Function un.WelcomeShow
  ${NSD_AddStyle} $mui.WelcomePage.Text ${SS_EDITCONTROL}
  StrCpy $PanelPicture $mui.WelcomePage.Image
  Call un.Panel
  StrCpy $DeleteDataBox ""
  ${If} ${FileExists} "$LOCALAPPDATA\${APP}\*.*"
    ; The text of the page is made as short as it is, so that the check box below it can be clicked.
    StrCpy $0 $mui.WelcomePage.Text
    System::Call '*(i, i, i, i) p .r1'
    System::Call 'user32::GetClientRect(p r0, p r1)'
    System::Call '*$1(i, i, i .r2, i .r3)'
    System::Free $1
    IntOp $3 $3 / 5
    System::Call 'user32::SetWindowPos(p r0, p 0, i 0, i 0, i r2, i r3, i 0x16)'
    ${NSD_CreateCheckbox} 120u 78u 195u 18u "&Also delete my settings, saved games, study library, history, reports and logs"
    Pop $DeleteDataBox
    SetCtlColors $DeleteDataBox "${MUI_TEXTCOLOR}" "${MUI_BGCOLOR}"
    ${NSD_SetState} $DeleteDataBox $DeleteData
    ${NSD_CreateLabel} 131u 99u 184u 92u "The study library holds your hands with their notes and reviews, your ranges and your training. What is deleted cannot be brought back.${NL}${NL}Leave this empty if you may install the program again. What it has saved is then still there.${NL}${NL}Studies saved in Solver study stay in Documents\EightMax."
    Pop $0
    SetCtlColors $0 "505050" "${MUI_BGCOLOR}"
  ${EndIf}
FunctionEnd

Function un.WelcomeLeave
  ${If} $DeleteDataBox != ""
    ${NSD_GetState} $DeleteDataBox $DeleteData
  ${EndIf}
FunctionEnd

Function un.FinishShow
  ${NSD_AddStyle} $mui.FinishPage.Text ${SS_EDITCONTROL}
  StrCpy $PanelPicture $mui.FinishPage.Image
  Call un.Panel
  Call un.OneButton
FunctionEnd

!macro DELETE_FILE file
  Delete "$INSTDIR\${file}"
!macroend

!macro REMOVE_FOLDER folder
  RMDir "$INSTDIR\${folder}"
!macroend

!macro DELETE_DATA_FOLDER folder
  ${If} ${FileExists} "$LOCALAPPDATA\${APP}\${folder}"
    ; When somebody has replaced the folder by a link to another place, only the link goes.
    ${GetFileAttributes} "$LOCALAPPDATA\${APP}\${folder}" "REPARSE_POINT" $2
    ${If} $2 = 1
      RMDir "$LOCALAPPDATA\${APP}\${folder}"
    ${Else}
      RMDir /r "$LOCALAPPDATA\${APP}\${folder}"
    ${EndIf}
  ${EndIf}
!macroend

; Only what the app writes into its data folder; anything else there stays. $0 is 1 when something could not be deleted. tests/package/tools.test.js compares these names with the source of the app.
Function un.DeleteData
  ${For} $1 1 20                          ; the closed dashboard window may still be writing its last files
    ClearErrors
    !insertmacro DELETE_DATA_FOLDER "browser"
    !insertmacro DELETE_DATA_FOLDER "logs"
    !insertmacro DELETE_DATA_FOLDER "history"
    !insertmacro DELETE_DATA_FOLDER "saves"
    !insertmacro DELETE_DATA_FOLDER "library"
    !insertmacro DELETE_DATA_FOLDER "reports"
    Delete "$LOCALAPPDATA\${APP}\settings.json*"
    Delete "$LOCALAPPDATA\${APP}\settings.damaged.json"
    Delete "$LOCALAPPDATA\${APP}\settings.newer-*.json"
    Delete "$LOCALAPPDATA\${APP}\settings.not-opened-*.json"
    Delete "$LOCALAPPDATA\${APP}\write-test.tmp"
    StrCpy $0 0
    ${IfNot} ${Errors}
      ${Break}
    ${EndIf}
    StrCpy $0 1
    Sleep 250
  ${Next}
  RMDir "$LOCALAPPDATA\${APP}"
FunctionEnd

Section Uninstall
  SetShellVarContext current
  Call un.CloseApp
  DetailPrint "Removing the program..."
  SetDetailsPrint none
  SetOutPath "$TEMP"                      ; a folder cannot be removed while a program stands in it
  ClearErrors
  !insertmacro EACH_FILE DELETE_FILE
  StrCpy $R0 0
  ${If} ${Errors}
    StrCpy $R0 1
  ${EndIf}
  Call un.DeleteHalfFiles
  Delete "$INSTDIR\${UNINSTALLER}"
  !insertmacro EACH_FOLDER REMOVE_FOLDER
  RMDir "$INSTDIR"

  ; A newer copy may live in another folder: then the shortcuts and the entry in Windows belong to that one.
  ReadRegStr $0 HKCU "${KEY}" "InstallLocation"
  ${If} $0 == ""
  ${OrIf} $0 == $INSTDIR
    Delete "$SMPROGRAMS\${APP}.lnk"
    Delete "$DESKTOP\${APP}.lnk"
    DeleteRegKey HKCU "${KEY}"
  ${EndIf}

  StrCpy $FinishText "Thank you for trying it."
  ${If} $DeleteData = ${BST_CHECKED}
    Call un.DeleteData
    ${If} $0 = 1
      StrCpy $FinishText "Some of your saved data is still in use and could not be deleted. Restart the PC, then delete this folder:${NL}${NL}$LOCALAPPDATA\${APP}"
    ${Else}
      ${DirState} "$LOCALAPPDATA\${APP}" $0
      ${If} $0 = 1
        StrCpy $FinishText "What the program had saved was deleted. This folder is still there, because it also contains files that the program does not know. If you do not need them, delete it yourself:${NL}${NL}$LOCALAPPDATA\${APP}"
      ${EndIf}
    ${EndIf}
  ${ElseIf} ${FileExists} "$LOCALAPPDATA\${APP}\*.*"
    StrCpy $FinishText "Your settings, saved games, study library and history were kept in this folder:${NL}${NL}$LOCALAPPDATA\${APP}"
  ${EndIf}
  ${If} $R0 = 1
    StrCpy $R0 "Some files of the program are still in use and could not be removed. Restart the PC, then delete this folder:${NL}${NL}$INSTDIR"
    ${If} $FinishText == "Thank you for trying it."
      StrCpy $FinishText $R0
    ${Else}                               ; what is said about the saved data names another folder, so it stays
      StrCpy $FinishText "$FinishText${NL}${NL}$R0"
    ${EndIf}
  ${ElseIf} ${FileExists} "$INSTDIR\*.*"
    StrCpy $FinishText "$FinishText${NL}${NL}This folder was not deleted, because it contains files that do not belong to the program:${NL}${NL}$INSTDIR"
  ${EndIf}
  SetDetailsPrint both
SectionEnd
