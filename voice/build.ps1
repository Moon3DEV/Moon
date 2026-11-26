param([Parameter(Mandatory=$true)][string]$Output)
$ErrorActionPreference='Stop'
$refs=Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Reference Assemblies\Microsoft\Framework\.NETFramework'
$sdk=Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\UnionMetadata\10*\Windows.winmd' | Sort-Object FullName -Descending | Select-Object -First 1
$speech=Get-ChildItem "$env:windir\Microsoft.NET\assembly\GAC_MSIL\System.Speech\*\System.Speech.dll" | Select-Object -First 1
$winrt=Get-ChildItem "$env:windir\Microsoft.NET\assembly\GAC_MSIL\System.Runtime.WindowsRuntime\*\System.Runtime.WindowsRuntime.dll" | Select-Object -First 1
$facade=Get-ChildItem "$env:windir\Microsoft.NET\assembly\GAC_MSIL\System.Runtime\*\System.Runtime.dll" | Select-Object -First 1
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /platform:x64 /target:exe "/out:$Output" "/r:$(Join-Path (Split-Path $Output) NAudio.dll)" "/r:$($sdk.FullName)" "/r:$($winrt.FullName)" "/r:$($facade.FullName)" "/r:$($speech.FullName)" /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll "$PSScriptRoot\English.cs" "$PSScriptRoot\Parakeet.cs" "$PSScriptRoot\Desktop.cs" "$PSScriptRoot\SophiaVoice.cs"
if($LASTEXITCODE){throw "Voice helper build failed"}

