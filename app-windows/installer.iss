#ifndef PublishDir
#define PublishDir "publish"
#endif

[Setup]
AppId={{8C2F4E30-6C4A-4A5B-9A2D-1E7B64C50911}
AppName=Mauerkrone
AppVersion={#MyAppVersion}
AppPublisher=Mauerkrone
DefaultDirName={autopf}\Mauerkrone
DefaultGroupName=Mauerkrone
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=dist
OutputBaseFilename=Mauerkrone-Windows-x64-Setup
SetupIconFile=Mauerkrone.ico
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
DisableProgramGroupPage=yes

[Languages]
Name: "german"; MessagesFile: "compiler:Languages\German.isl"

[Tasks]
Name: "desktopicon"; Description: "Verknüpfung auf dem Desktop anlegen"; GroupDescription: "Zusätzliche Symbole:"

[Files]
Source: "{#PublishDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\Mauerkrone"; Filename: "{app}\Mauerkrone.exe"
Name: "{autodesktop}\Mauerkrone"; Filename: "{app}\Mauerkrone.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Mauerkrone.exe"; Description: "Mauerkrone jetzt starten"; Flags: nowait postinstall skipifsilent
