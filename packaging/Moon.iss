; ISCC /DMoonBinary=... /DRuntimeInstaller=... /O... Moon.iss
#define YtDlpPinnedVersion "2026.11.23"
; The release build passes the real version with /DMoonVersion.
#ifndef MoonVersion
  #define MoonVersion "0.45.0"
#endif
[Setup]
AppId={{BFE76142-3601-4CE6-BE29-5A8B235B59AA}
AppName=Moon
AppVersion={#MoonVersion}
AppPublisher=Moon
DefaultDirName={localappdata}\Programs\Moon
DefaultGroupName=Moon
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
WizardStyle=modern
DisableProgramGroupPage=yes
AllowNoIcons=yes
UninstallDisplayIcon={app}\Moon.exe
SetupIconFile=..\src-tauri\icons\icon.ico
OutputBaseFilename=Moon-x64-Setup
Compression=lzma2/ultra64
SolidCompression=yes
LZMAUseSeparateProcess=yes
CloseApplications=yes
RestartApplications=no

[Files]
; Microsoft's small WebView2 installer. Setup unpacks it on its own, so it comes first.
Source: "{#RuntimeInstaller}"; DestName: "MoonWebView2Setup.exe"; Flags: dontcopy nocompression
Source: "..\skills\CheckUpReport\*"; DestDir: "{app}\skills\CheckUpReport"; Flags: ignoreversion
Source: "..\skills\ComponentsReport\*"; DestDir: "{app}\skills\ComponentsReport"; Flags: ignoreversion
Source: "{#DesktopBinary}"; DestDir: "{app}"; DestName: "MoonDesktop.exe"; Flags: ignoreversion
Source: "{#MoonBinary}"; DestDir: "{app}"; DestName: "Moon.exe"; Flags: ignoreversion
Source: "..\third_party\yt-dlp\{#YtDlpPinnedVersion}\yt-dlp.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\ui\fonts\OFL.txt"; DestDir: "{app}\licenses"; DestName: "Figtree.txt"
Source: "..\third_party\yt-dlp\{#YtDlpPinnedVersion}\LICENSE"; DestDir: "{app}\licenses\yt-dlp"; DestName: "LICENSE"; Flags: ignoreversion
Source: "..\third_party\yt-dlp\{#YtDlpPinnedVersion}\THIRD_PARTY_LICENSES.txt"; DestDir: "{app}\licenses\yt-dlp"; Flags: ignoreversion

Source: "{#SpeechDir}\NAudio.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SpeechDir}\libvosk.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SpeechDir}\libstdc++-6.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SpeechDir}\libgcc_s_seh-1.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SpeechDir}\libwinpthread-1.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SpeechDir}\english-model\*"; DestDir: "{app}\english-model"; Flags: ignoreversion recursesubdirs
Source: "..\voice\licenses\*"; DestDir: "{app}\licenses"; Flags: ignoreversion

[InstallDelete]
Type: files; Name: "{app}\Sophia.exe"
Type: files; Name: "{app}\SophiaDesktop.exe"
Type: files; Name: "{app}\SophiaVoice.exe"
[Icons]
Name: "{autoprograms}\Moon"; Filename: "{app}\Moon.exe"

[Run]
Filename: "{app}\Moon.exe"; Description: "Open Moon"; Flags: postinstall nowait skipifsilent

[Code]
function HasWebViewAt(Root: Integer): Boolean;
var
  Version: String;
begin
  Result := RegQueryStringValue(Root,
    'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}',
    'pv', Version) and (Version <> '') and (Version <> '0.0.0.0');
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Code: Integer;
begin
  Result := '';
  if HasWebViewAt(HKLM32) or HasWebViewAt(HKCU32) or HasWebViewAt(HKLM64) or HasWebViewAt(HKCU64) then
    Exit;
  ExtractTemporaryFile('MoonWebView2Setup.exe');
  if not Exec(ExpandConstant('{tmp}\MoonWebView2Setup.exe'), '/silent /install', '',
    SW_HIDE, ewWaitUntilTerminated, Code) then begin
    Result := 'Windows could not start the WebView2 installer. ' + SysErrorMessage(Code);
    Exit;
  end;
  if Code = 3010 then NeedsRestart := True
  else if Code <> 0 then Result := Format('Moon needs Microsoft WebView2, and it could not be installed (code %d). Connect to the internet and run setup again.', [Code]);
end;
