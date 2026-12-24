param([Parameter(Mandatory=$true)][string]$Output)
$ErrorActionPreference='Stop'
$sdk=Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\UnionMetadata\10*\Windows.winmd' | Sort-Object FullName -Descending | Select-Object -First 1
$winrt=Get-ChildItem "$env:windir\Microsoft.NET\assembly\GAC_MSIL\System.Runtime.WindowsRuntime\*\System.Runtime.WindowsRuntime.dll" | Select-Object -First 1
$interop=Get-ChildItem "$env:windir\Microsoft.NET\assembly\GAC_MSIL\System.Runtime.InteropServices.WindowsRuntime\*\System.Runtime.InteropServices.WindowsRuntime.dll" | Select-Object -First 1
$facade=Get-ChildItem "$env:windir\Microsoft.NET\assembly\GAC_MSIL\System.Runtime\*\System.Runtime.dll" | Select-Object -First 1
$wpf=Join-Path $env:windir "Microsoft.NET/Framework64/v4.0.30319/WPF"
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /platform:x64 /target:exe "/out:$Output" "/r:$($sdk.FullName)" "/r:$($winrt.FullName)" "/r:$($facade.FullName)" "/r:$($interop.FullName)" "/r:$(Join-Path (Split-Path $Output) NAudio.dll)" "$PSScriptRoot\..\voice\English.cs" "$PSScriptRoot\..\voice\Parakeet.cs" "/r:$wpf\UIAutomationClient.dll" "/r:$wpf\UIAutomationTypes.dll" "/r:$wpf\WindowsBase.dll" "$PSScriptRoot\Netflix.cs" "$PSScriptRoot\SophiaBrowser.cs" "$PSScriptRoot\Guide.cs" "$PSScriptRoot\InputControl.cs" "$PSScriptRoot\AgentInput.cs" "$PSScriptRoot\ScreenItems.cs" "$PSScriptRoot\WindowCapture.cs" "$PSScriptRoot\DisplayControl.cs" "$PSScriptRoot\Inbox.cs" "$PSScriptRoot\ComposerText.cs" "$PSScriptRoot\TeachInput.cs" /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll "$PSScriptRoot\Desktop.cs" "$PSScriptRoot\Destination.cs"
if($LASTEXITCODE){throw "Desktop helper build failed"}





