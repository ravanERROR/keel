param(
    [string]$OutputDirectory = (Join-Path $PSScriptRoot '..\dist')
)

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$extensionDirectory = Join-Path $repoRoot 'extension'
$manifest = Get-Content (Join-Path $extensionDirectory 'manifest.json') -Raw | ConvertFrom-Json
$packageName = "keel-assist-$($manifest.version).zip"

New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
$outputPath = Join-Path $OutputDirectory $packageName
if (Test-Path $outputPath) { Remove-Item $outputPath -Force }

Compress-Archive -Path (Join-Path $extensionDirectory '*') -DestinationPath $outputPath -CompressionLevel Optimal
Write-Output $outputPath
