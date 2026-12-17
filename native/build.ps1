# Build in a reviewed checkout under a standard Windows user account.
$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
$stage = Join-Path (Split-Path -Parent $repo) 'stage'
New-Item -ItemType Directory -Path $stage -Force | Out-Null
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$nsis = (Get-Command makensis.exe -ErrorAction Stop).Source
foreach ($app in @('Tray','Traffic')) {
  $exe = if ($app -eq 'Tray') { 'SpareLane.exe' } else { 'SpareLaneTraffic.exe' }
  $target = Join-Path $stage $exe
  & $compiler /nologo /platform:x64 /target:winexe /optimize+ /r:System.Windows.Forms.dll /r:System.Drawing.dll "/win32icon:$PSScriptRoot\SpareLane.ico" "/out:$target" "$PSScriptRoot\$app.cs"
  if ($LASTEXITCODE -ne 0) {throw "Compiler error in $app"}
}
$node = Join-Path $stage 'node.exe'
Invoke-WebRequest -UseBasicParsing -Uri 'https://nodejs.org/dist/v24.24.0/win-x64/node.exe' -OutFile $node
if ((Get-FileHash -Algorithm SHA256 $node).Hash -ne '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e') {throw 'Runtime digest mismatch'}
Invoke-WebRequest -UseBasicParsing -Uri 'https://raw.githubusercontent.com/nodejs/node/v24.24.0/LICENSE' -OutFile "$stage\NODE-LICENSE.txt"
& $nsis "$PSScriptRoot\setup.nsi"
if ($LASTEXITCODE -ne 0) {throw 'Setup build failed'}
Get-FileHash -Algorithm SHA256 "$repo\SpareLane-Setup-0.5.0-x64.exe"
