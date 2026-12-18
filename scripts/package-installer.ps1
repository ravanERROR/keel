param(
    [string]$OutputDirectory = (Join-Path $PSScriptRoot '..\dist')
)

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$extensionDirectory = Join-Path $repoRoot 'extension'
$installerDirectory = Join-Path $repoRoot 'installer'
$manifest = Get-Content (Join-Path $extensionDirectory 'manifest.json') -Raw | ConvertFrom-Json
$packageName = "Keel-Assist-$($manifest.version)-Setup.zip"

New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
$staging = Join-Path $OutputDirectory 'Keel-Assist-Setup'
if (Test-Path $staging) { Remove-Item $staging -Recurse -Force }
New-Item -ItemType Directory -Force -Path (Join-Path $staging 'extension') | Out-Null

Copy-Item -Path (Join-Path $installerDirectory '*') -Destination $staging -Force
Copy-Item -Path (Join-Path $extensionDirectory '*') -Destination (Join-Path $staging 'extension') -Recurse -Force

$outputPath = Join-Path $OutputDirectory $packageName
if (Test-Path $outputPath) { Remove-Item $outputPath -Force }
Compress-Archive -Path (Join-Path $staging '*') -DestinationPath $outputPath -CompressionLevel Optimal
Write-Output $outputPath
