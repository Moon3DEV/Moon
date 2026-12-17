$ErrorActionPreference='Stop'

$speechRoot=Join-Path $env:LOCALAPPDATA 'Moon\speech'
$modelRoot=Join-Path $speechRoot 'parakeet-v3'
$runtimeRoot=Join-Path $speechRoot 'sherpa-onnx-1.13.8'
$modelArchive='sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2'
$runtimeArchive='sherpa-onnx-v1.13.8-win-x64-shared-MD-MinSizeRel-lib.tar.bz2'
$modelUrl='https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/'+$modelArchive
$runtimeUrl='https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.13.8/'+$runtimeArchive
$modelSha='A2BC508667E1016024D4A335627C1F3D866A0B9E70A2279FED299B18E756E3D1'
$runtimeSha='3D3AFA1DA26239D51E9EFCD4831537897D8A6A50CEFA980461BFA93E24B2B0A3'
$requiredModel=@('encoder.int8.onnx','decoder.int8.onnx','joiner.int8.onnx','tokens.txt')
$modelFileHashes=@{
  'encoder.int8.onnx'='269C3819B33395C9A85B68AFA6378D76CB52CCB2F38CB9E657285C23E0A1EBE8'
  'decoder.int8.onnx'='0222A86147299D4DEE90EDF95B6D13827EDB42AD8B7C9CF0B2582F030937C0B5'
  'joiner.int8.onnx'='CBD02F3696E9944970111FB439D9C3FD365A80374565F13F2B9C7007D253FC98'
  'tokens.txt'='D58544679EA4BC6AC563D1F545EB7D474BD6CFA467F0A6E2C1DC1C7D37E3C35D'
}
$requiredRuntime=@('onnxruntime.dll','onnxruntime_providers_shared.dll','sherpa-onnx-c-api.dll')

function Test-Complete($root,$names){foreach($name in $names){if(!(Test-Path -LiteralPath (Join-Path $root $name) -PathType Leaf)){return $false}}return $true}
function Get-VerifiedArchive($url,$name,$expected,$directory){
  $path=Join-Path $directory $name
  Write-Host "Downloading $name..."
  & curl.exe -fL --retry 3 --connect-timeout 20 --output $path $url
  if($LASTEXITCODE -ne 0){throw "Download failed: $name"}
  $actual=(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash
  if($actual -ne $expected){throw "SHA-256 check failed for $name"}
  return $path
}
function Assert-SafeArchive($path,$prefix){
  $entries=@(& tar.exe -tf $path)
  if($LASTEXITCODE -ne 0 -or !$entries.Count){throw "Could not inspect archive $([IO.Path]::GetFileName($path))"}
  foreach($entry in $entries){
    $item=([string]$entry).Replace('\','/')
    if($item.StartsWith('/') -or $item -match '^[A-Za-z]:' -or $item -match '(^|/)\.\.?(/|$)'){throw 'Archive contains an unsafe path.'}
    if(!$item.StartsWith($prefix+'/',[StringComparison]::Ordinal)){throw 'Archive contains a path outside its expected folder.'}
  }
}

if((Test-Complete $modelRoot $requiredModel) -and (Test-Complete $runtimeRoot $requiredRuntime)){
  $notice=Join-Path $PSScriptRoot 'PARAKEET-NOTICE.md'
  if(Test-Path -LiteralPath $notice){Copy-Item -LiteralPath $notice -Destination (Join-Path $modelRoot 'NOTICE.txt') -Force}
  Write-Host 'Parakeet v3 and its pinned runtime are already installed.'
  exit 0
}
New-Item -ItemType Directory -Force $speechRoot | Out-Null
$tempRoot=[IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$taskRoot=[IO.Path]::GetFullPath((Join-Path $tempRoot ('MoonSpeech-'+[guid]::NewGuid().ToString('N'))))
if(!$taskRoot.StartsWith($tempRoot,[StringComparison]::OrdinalIgnoreCase)){throw 'Unsafe temporary directory.'}
New-Item -ItemType Directory -Force $taskRoot | Out-Null
try{
  $modelFile=Get-VerifiedArchive $modelUrl $modelArchive $modelSha $taskRoot
  $runtimeFile=Get-VerifiedArchive $runtimeUrl $runtimeArchive $runtimeSha $taskRoot
  $modelPrefix='sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8'
  $runtimePrefix='sherpa-onnx-v1.13.8-win-x64-shared-MD-MinSizeRel-lib'
  Assert-SafeArchive $modelFile $modelPrefix
  Assert-SafeArchive $runtimeFile $runtimePrefix
  $extractRoot=Join-Path $taskRoot 'extract'
  New-Item -ItemType Directory -Force $extractRoot | Out-Null
  & tar.exe -xf $modelFile -C $extractRoot
  if($LASTEXITCODE -ne 0){throw 'Parakeet model extraction failed.'}
  & tar.exe -xf $runtimeFile -C $extractRoot
  if($LASTEXITCODE -ne 0){throw 'Speech runtime extraction failed.'}

  $modelSource=Join-Path $extractRoot $modelPrefix
  $runtimeSource=Join-Path $extractRoot ($runtimePrefix+'\lib')
  if(!(Test-Complete $modelSource $requiredModel)){throw 'The Parakeet archive is missing required model files.'}
  if(!(Test-Complete $runtimeSource $requiredRuntime)){throw 'The sherpa-onnx archive is missing required runtime files.'}
  foreach($name in $requiredModel){
    $actual=(Get-FileHash -LiteralPath (Join-Path $modelSource $name) -Algorithm SHA256).Hash
    if($actual -ne $modelFileHashes[$name]){throw "Pinned model-file SHA-256 check failed for $name"}
  }
  New-Item -ItemType Directory -Force $modelRoot,$runtimeRoot | Out-Null
  foreach($name in $requiredModel){Copy-Item -LiteralPath (Join-Path $modelSource $name) -Destination (Join-Path $modelRoot $name) -Force}
  foreach($name in $requiredRuntime){Copy-Item -LiteralPath (Join-Path $runtimeSource $name) -Destination (Join-Path $runtimeRoot $name) -Force}
  $notice=Join-Path $PSScriptRoot 'PARAKEET-NOTICE.md'
  if(Test-Path -LiteralPath $notice){Copy-Item -LiteralPath $notice -Destination (Join-Path $modelRoot 'NOTICE.txt') -Force}
  Write-Host 'Installed Parakeet TDT 0.6B v3 locally. Speech is transcribed on this PC.'
  Write-Host 'The one-time model download is about 487 MB. It uses more memory than Vosk.'
  Write-Host 'Restart Sophie before recording benchmark samples.'
}finally{
  if(Test-Path -LiteralPath $taskRoot){
    $resolved=[IO.Path]::GetFullPath((Resolve-Path -LiteralPath $taskRoot).Path)
    if(!$resolved.StartsWith($tempRoot,[StringComparison]::OrdinalIgnoreCase)){throw 'Refusing to remove a path outside the temporary directory.'}
    Remove-Item -LiteralPath $resolved -Recurse -Force
  }
}
