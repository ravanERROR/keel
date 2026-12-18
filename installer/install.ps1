param(
    [string]$Destination = '',
    [switch]$NoLaunch
)

$ErrorActionPreference = 'Stop'

function Find-LocalExtension {
    $candidates = @()
    if ($PSScriptRoot) {
        $candidates += (Join-Path $PSScriptRoot 'extension')
        $parent = Split-Path $PSScriptRoot -Parent
        if ($parent) { $candidates += (Join-Path $parent 'extension') }
    }
    foreach ($candidate in $candidates) {
        if (Test-Path (Join-Path $candidate 'manifest.json')) { return $candidate }
    }
    return $null
}

function Get-GitHubExtension {
    Write-Host "Downloading Keel Assist from GitHub..."
    $temp = Join-Path ([System.IO.Path]::GetTempPath()) ("keel-assist-src-" + [guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Force -Path $temp | Out-Null
    $zip = Join-Path $temp "main.zip"
    Invoke-WebRequest -UseBasicParsing -Headers @{ "User-Agent" = "Keel-Assist-Installer" } -Uri "https://codeload.github.com/ravanERROR/keel/zip/refs/heads/main" -OutFile $zip
    Expand-Archive -Path $zip -DestinationPath (Join-Path $temp "src")
    $manifest = Get-ChildItem (Join-Path $temp "src") -Recurse -Filter manifest.json | Where-Object {
        $_.Directory.Name -eq "extension"
    } | Select-Object -First 1
    if (-not $manifest) { throw "The GitHub download did not include Keel Assist." }
    return $manifest.Directory.FullName
}

$source = Find-LocalExtension
if (-not $source) { $source = Get-GitHubExtension }
$manifestPath = Join-Path $source "manifest.json"
if (-not (Test-Path $manifestPath)) {
    throw "Keel Assist files were not found."
}

$manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
if ($manifest.name -ne 'Keel Assist') {
    throw "The installer folder is not Keel Assist."
}

if (-not $Destination) {
    $Destination = Join-Path $env:LOCALAPPDATA 'Keel\Assist'
}
$Destination = [System.IO.Path]::GetFullPath($Destination)

if (-not ([string]::Equals(
    [System.IO.Path]::GetFullPath($source).TrimEnd('\'),
    $Destination.TrimEnd('\'),
    [StringComparison]::OrdinalIgnoreCase
))) {
    New-Item -ItemType Directory -Force -Path $Destination | Out-Null
    Copy-Item -Path (Join-Path $source '*') -Destination $Destination -Recurse -Force
}

$installedManifest = Join-Path $Destination 'manifest.json'
$installed = Get-Content $installedManifest -Raw | ConvertFrom-Json
if ($installed.name -ne 'Keel Assist' -or $installed.version -ne $manifest.version) {
    throw "Keel Assist did not copy into $Destination."
}

$defaultDestination = [System.IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'Keel\Assist'))
if ([string]::Equals($Destination.TrimEnd('\'), $defaultDestination.TrimEnd('\'), [StringComparison]::OrdinalIgnoreCase)) {
    $rememberDirectory = Join-Path $env:LOCALAPPDATA 'Keel'
    New-Item -ItemType Directory -Force -Path $rememberDirectory | Out-Null
    $state = [pscustomobject]@{
        path     = $Destination
        id       = ''
        profile  = ''
        userData = (Join-Path $env:LOCALAPPDATA 'Google\Chrome\User Data')
    }
    [System.IO.File]::WriteAllText((Join-Path $rememberDirectory 'extension-install.json'), ($state | ConvertTo-Json))
}

if ($NoLaunch) {
    Write-Output "Installed Keel Assist $($installed.version) to $Destination"
    exit 0
}

function Get-ChromeExecutable {
    $candidates = @(
        (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe'),
        (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe')
    )
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path $candidate)) { return $candidate }
    }
    return $null
}

try { Set-Clipboard -Value $Destination } catch { }

$chrome = Get-ChromeExecutable
Add-Type -AssemblyName System.Windows.Forms
$steps = @"
Keel Assist $($installed.version) was copied to:

$Destination

That folder path is on the clipboard.

"@
if ($chrome) {
    $steps += @"
Click OK. Chrome will open the Extensions page.
1. Turn on Developer mode (top right).
2. Click Load unpacked.
3. Paste the path into the folder picker and choose Select Folder.

If Keel Assist is already listed, click Reload on its card.
"@
} else {
    $steps += "Chrome is not installed. Install Google Chrome, then load this folder from chrome://extensions."
}

[System.Windows.Forms.MessageBox]::Show($steps, 'Install Keel Assist', 'OK', 'Information') | Out-Null

Start-Process explorer.exe $Destination
if ($chrome) {
    Start-Process -FilePath $chrome -ArgumentList 'chrome://extensions'
}

Write-Output "Installed Keel Assist $($installed.version) to $Destination"
exit 0
