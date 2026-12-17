param([Parameter(Mandatory=$true)][string]$OutputDirectory)
$ErrorActionPreference='Stop'
$null=New-Item -Force -ItemType Directory $OutputDirectory
$destination=(Resolve-Path $OutputDirectory).Path
$cache=Join-Path $destination 'voice-build-cache'
function Expand-Verified($name,$url,$sha){
    $dir=Join-Path $cache $name
    $null=New-Item -ItemType Directory -Force $dir
    $zip=Join-Path $dir 'download.zip'
    if(!(Test-Path $zip) -or (Get-FileHash $zip).Hash -ne $sha){curl.exe -fLsS -o $zip $url}
    if((Get-FileHash $zip).Hash -ne $sha){throw "Invalid $name archive"}
    tar.exe -xf $zip -C $dir
    if($LASTEXITCODE){throw "Extraction failed: $name"}
    return $dir
}
$vosk=Expand-Verified 'vosk' 'https://files.pythonhosted.org/packages/c0/4c/deb0861f7da9696f8a255f1731bb73e9412cca29c4b3888a3fcb2a930a59/vosk-0.3.45-py3-none-win_amd64.whl' '6994DDC68556C7E5730C3B6F6BAD13320E3519B13CE3ED2AA25A86724E7C10AC'
$model=Expand-Verified 'english' 'https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip' '30F26242C4EB449F948E42CB302DD7A686CB29A3423A8367F99FF41780942498'
$audio=Expand-Verified 'naudio' 'https://api.nuget.org/v3-flatcontainer/naudio/1.10.0/naudio.1.10.0.nupkg' 'E4A80EED41DAD794695F9C114432DE4667D20BDFA80825AA94D159708CF29217'
Copy-Item "$vosk/vosk/*.dll" $destination
# These libraries ship with about 25 MB of debug data that Moon never uses.
$strip=Get-Command strip.exe -ErrorAction SilentlyContinue | Select-Object -First 1
if($strip){
    foreach($name in 'libstdc++-6.dll','libgcc_s_seh-1.dll','libwinpthread-1.dll'){
        & $strip.Source --strip-unneeded (Join-Path $destination $name)
        if($LASTEXITCODE){throw "Could not remove debug data from $name"}
    }
}else{Write-Warning 'strip.exe was not found. The voice libraries keep their debug data.'}
Copy-Item "$audio/lib/net35/NAudio.dll" $destination
$null=New-Item -Force -ItemType Directory "$destination/english-model"
Copy-Item -Recurse -Force "$model/vosk-model-small-en-us-0.15/*" "$destination/english-model"
& "$PSScriptRoot/build.ps1" -Output "$destination/SophiaVoice.exe"
