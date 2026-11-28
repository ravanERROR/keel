param(
    [string]$ExtensionDirectory = (Join-Path $PSScriptRoot '..\extension')
)

$ErrorActionPreference = 'Stop'
$apiUrl = 'https://api.github.com/repos/ravanERROR/keel/releases/latest'
$headers = @{ 'User-Agent' = 'Keel-Assist-Updater' }
$release = Invoke-RestMethod -Uri $apiUrl -Headers $headers
$manifestPath = Join-Path $ExtensionDirectory 'manifest.json'
$current = (Get-Content $manifestPath -Raw | ConvertFrom-Json).version
$latest = $release.tag_name -replace '^v', ''

if ([version]$latest -le [version]$current) {
    Write-Output "Keel Assist is already at $current."
    exit 0
}

$zipAsset = $release.assets | Where-Object { $_.name -like 'keel-assist-*.zip' } | Select-Object -First 1
if (-not $zipAsset) {
    throw 'The latest GitHub release does not contain a keel-assist ZIP asset.'
}

$tempDirectory = Join-Path ([System.IO.Path]::GetTempPath()) ([guid]::NewGuid())
$zipPath = Join-Path $tempDirectory 'keel-assist.zip'
New-Item -ItemType Directory -Force -Path $tempDirectory | Out-Null
Invoke-WebRequest -Uri $zipAsset.browser_download_url -OutFile $zipPath

$extractDirectory = Join-Path $tempDirectory 'extension'
Expand-Archive -Path $zipPath -DestinationPath $extractDirectory -Force
Copy-Item -Path (Join-Path $extractDirectory '*') -Destination $ExtensionDirectory -Recurse -Force

Remove-Item $tempDirectory -Recurse -Force
Write-Output "Updated Keel Assist to $latest. Reload the unpacked extension in chrome://extensions."
