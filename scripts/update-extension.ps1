param(
    [string]$ExtensionDirectory = ''
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$apiUrl = 'https://api.github.com/repos/ravanERROR/keel/releases/latest'
$headers = @{ 'User-Agent' = 'Keel-Assist-Updater'; Accept = 'application/vnd.github+json' }
$rememberFile = Join-Path $env:LOCALAPPDATA 'Keel\extension-install.json'
$chromeUserData = Join-Path $env:LOCALAPPDATA 'Google\Chrome\User Data'

Add-Type -AssemblyName System.Web.Extensions
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Read-JsonFile([string]$Path) {
    $lastError = $null
    for ($attempt = 0; $attempt -lt 5; $attempt++) {
        try {
            $serializer = New-Object System.Web.Script.Serialization.JavaScriptSerializer
            $serializer.MaxJsonLength = [int]::MaxValue
            $serializer.RecursionLimit = 1024
            return $serializer.DeserializeObject([System.IO.File]::ReadAllText($Path))
        } catch {
            $lastError = $_
            Start-Sleep -Milliseconds 200
        }
    }
    throw "Could not read $Path. $($lastError.Exception.Message)"
}

function Get-DictValue($Object, [string]$Key) {
    if ($null -eq $Object) { return $null }
    if ($Object -is [System.Collections.IDictionary]) { return $Object[$Key] }
    $property = $Object.PSObject.Properties[$Key]
    if ($property) { return $property.Value }
    return $null
}

function ConvertTo-ExtensionVersion([string]$Value) {
    $clean = ([string]$Value).Trim() -replace '^v', ''
    $clean = ($clean -split '-', 2)[0]
    if ($clean -notmatch '^\d+(\.\d+){0,3}$') {
        throw "Unrecognized extension version '$Value'."
    }
    return [version]$clean
}

function Test-SamePath([string]$Left, [string]$Right) {
    if (-not $Left -or -not $Right) { return $false }
    $leftFull = [System.IO.Path]::GetFullPath($Left).TrimEnd('\')
    $rightFull = [System.IO.Path]::GetFullPath($Right).TrimEnd('\')
    return [string]::Equals($leftFull, $rightFull, [StringComparison]::OrdinalIgnoreCase)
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

function Get-KeelInstalls {
    if (-not (Test-Path $chromeUserData)) { return @() }
    $installs = @()
    $profiles = Get-ChildItem $chromeUserData -Directory -ErrorAction SilentlyContinue
    foreach ($profile in $profiles) {
        $secure = Join-Path $profile.FullName 'Secure Preferences'
        if (-not (Test-Path $secure)) { continue }
        try {
            $data = Read-JsonFile $secure
        } catch {
            continue
        }
        $settings = Get-DictValue (Get-DictValue $data 'extensions') 'settings'
        if (-not $settings) { continue }
        foreach ($id in @($settings.Keys)) {
            $entry = $settings[$id]
            $extensionPath = [string](Get-DictValue $entry 'path')
            if (-not $extensionPath) { continue }
            $manifestPath = Join-Path $extensionPath 'manifest.json'
            if (-not (Test-Path $manifestPath)) { continue }
            $manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
            if ($manifest.name -ne 'Keel Assist') { continue }
            $worker = Get-DictValue $entry 'service_worker_registration_info'
            $installs += [pscustomobject]@{
                Id             = [string]$id
                Path           = [System.IO.Path]::GetFullPath($extensionPath)
                Profile        = $profile.Name
                UserData       = $chromeUserData
                SwVersion      = [string](Get-DictValue $worker 'version')
                LastUpdateTime = [string](Get-DictValue $entry 'last_update_time')
                Location       = Get-DictValue $entry 'location'
            }
        }
    }
    return ,$installs
}

function Read-RememberedInstall {
    if (-not (Test-Path $rememberFile)) { return $null }
    try {
        return Get-Content $rememberFile -Raw | ConvertFrom-Json
    } catch {
        return $null
    }
}

function Save-RememberedInstall($Install) {
    $directory = Split-Path $rememberFile -Parent
    New-Item -ItemType Directory -Force -Path $directory | Out-Null
    $state = [pscustomobject]@{
        path     = $Install.Path
        id       = $Install.Id
        profile  = $Install.Profile
        userData = $Install.UserData
    }
    [System.IO.File]::WriteAllText($rememberFile, ($state | ConvertTo-Json))
}

function Resolve-InstallLocation([string]$RequestedPath, $Installs) {
    $unpacked = @($Installs | Where-Object { $_.Location -eq 4 })
    if ($unpacked.Count -gt 0) { $Installs = $unpacked }

    if ($RequestedPath) {
        $requestedFull = [System.IO.Path]::GetFullPath($RequestedPath)
        $match = @($Installs | Where-Object { Test-SamePath $_.Path $requestedFull } | Select-Object -First 1)
        if ($match.Count -eq 1) { return $match[0] }
        $manifestPath = Join-Path $requestedFull 'manifest.json'
        if (-not (Test-Path $manifestPath)) {
            throw "Extension folder not found: $requestedFull"
        }
        $manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
        if ($manifest.name -ne 'Keel Assist') {
            throw "The folder is not Keel Assist: $requestedFull"
        }
        return [pscustomobject]@{
            Id             = ''
            Path           = $requestedFull
            Profile        = ''
            UserData       = $chromeUserData
            SwVersion      = ''
            LastUpdateTime = ''
            Location       = $null
        }
    }

    $remembered = Read-RememberedInstall
    if ($remembered -and $remembered.path) {
        $match = @($Installs | Where-Object { Test-SamePath $_.Path $remembered.path } | Select-Object -First 1)
        if ($match.Count -eq 1) { return $match[0] }
    }

    if ($Installs.Count -eq 1) { return $Installs[0] }
    if ($Installs.Count -gt 1) {
        return $Installs | Sort-Object LastUpdateTime -Descending | Select-Object -First 1
    }

    throw 'Could not find the Keel Assist folder Chrome has loaded. Turn on Developer mode, load the unpacked extension once, then run this again.'
}

function Read-ZipManifest($ZipPath) {
    $archive = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)
    try {
        $entry = $archive.Entries | Where-Object {
            ($_.FullName.Replace('\', '/')) -eq 'manifest.json'
        } | Select-Object -First 1
        if (-not $entry) { throw 'The extension zip does not contain manifest.json at its root.' }
        $reader = New-Object System.IO.StreamReader($entry.Open())
        try {
            return ($reader.ReadToEnd() | ConvertFrom-Json)
        } finally {
            $reader.Dispose()
        }
    } finally {
        $archive.Dispose()
    }
}

function Expand-ExtensionZip([string]$ZipPath, [string]$Destination) {
    $root = [System.IO.Path]::GetFullPath($Destination)
    $archive = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)
    try {
        foreach ($entry in $archive.Entries) {
            if ([string]::IsNullOrEmpty($entry.Name)) { continue }
            $relative = $entry.FullName.Replace('\', '/')
            if ($relative.StartsWith('/') -or $relative.Contains('../')) {
                throw "The extension zip contains an unsafe path: $($entry.FullName)"
            }
            $dest = [System.IO.Path]::GetFullPath((Join-Path $root ($relative.Replace('/', [System.IO.Path]::DirectorySeparatorChar))))
            $prefix = $root.TrimEnd('\') + '\'
            if (-not $dest.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
                throw "The extension zip contains an unsafe path: $($entry.FullName)"
            }
            $parent = Split-Path $dest -Parent
            if (-not (Test-Path $parent)) {
                New-Item -ItemType Directory -Force -Path $parent | Out-Null
            }
            [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $dest, $true)
        }
    } finally {
        $archive.Dispose()
    }
}

function Get-RunningInstall($Install) {
    if (-not $Install.Profile) { return $null }
    $fresh = @(Get-KeelInstalls | Where-Object { $_.Id -eq $Install.Id } | Select-Object -First 1)
    if ($fresh.Count -eq 1) { return $fresh[0] }
    return $null
}

function Wait-ExtensionReload($Install, [version]$TargetVersion) {
    $deadline = (Get-Date).AddSeconds(20)
    do {
        $fresh = Get-RunningInstall $Install
        if ($fresh -and $fresh.SwVersion) {
            $running = ConvertTo-ExtensionVersion $fresh.SwVersion
            if ($running -ge $TargetVersion) { return $fresh }
        }
        Start-Sleep -Milliseconds 500
    } while ((Get-Date) -lt $deadline)
    return $null
}

$install = Resolve-InstallLocation $ExtensionDirectory (Get-KeelInstalls)
Save-RememberedInstall $install

$manifestPath = Join-Path $install.Path 'manifest.json'
$diskVersion = ConvertTo-ExtensionVersion (Get-Content $manifestPath -Raw | ConvertFrom-Json).version
$release = Invoke-RestMethod -Uri $apiUrl -Headers $headers
$latestVersion = ConvertTo-ExtensionVersion ($release.tag_name)
if (-not $latestVersion) { $latestVersion = ConvertTo-ExtensionVersion ($release.name) }

$runningVersion = $null
if ($install.SwVersion) { $runningVersion = ConvertTo-ExtensionVersion $install.SwVersion }

if ($latestVersion -le $diskVersion -and (-not $runningVersion -or $runningVersion -ge $diskVersion)) {
    Write-Output "Keel Assist is already at $diskVersion in $($install.Path)."
    exit 0
}

$targetVersion = $diskVersion
$zipPath = Join-Path ([System.IO.Path]::GetTempPath()) ("keel-assist-{0}.zip" -f $latestVersion)
$extracted = $false

if ($latestVersion -gt $diskVersion) {
    $zipAsset = $release.assets | Where-Object { $_.name -like 'keel-assist-*.zip' } | Select-Object -First 1
    if (-not $zipAsset) {
        throw 'The latest GitHub release does not contain a keel-assist ZIP asset.'
    }

    $partial = "$zipPath.partial"
    if (Test-Path $partial) { Remove-Item $partial -Force }
    Invoke-WebRequest -Uri $zipAsset.browser_download_url -Headers $headers -OutFile $partial
    Move-Item -Path $partial -Destination $zipPath -Force

    $zipManifest = Read-ZipManifest $zipPath
    if ($zipManifest.name -ne 'Keel Assist') {
        throw "The downloaded zip is not Keel Assist. It is still at $zipPath."
    }
    $zipVersion = ConvertTo-ExtensionVersion $zipManifest.version
    if ($zipVersion -ne $latestVersion) {
        throw "The zip version is $zipVersion, expected $latestVersion. It is still at $zipPath."
    }

    Expand-ExtensionZip $zipPath $install.Path
    $diskVersion = ConvertTo-ExtensionVersion (Get-Content $manifestPath -Raw | ConvertFrom-Json).version
    if ($diskVersion -ne $latestVersion) {
        throw "Extract finished, but $($install.Path) is version $diskVersion. The zip is still at $zipPath."
    }
    $extracted = $true
    $targetVersion = $latestVersion
    Write-Output "Extracted Keel Assist $latestVersion into $($install.Path)."
}

$chromeVersion = $runningVersion
$freshBeforeReload = Get-RunningInstall $install
if ($freshBeforeReload -and $freshBeforeReload.SwVersion) {
    $chromeVersion = ConvertTo-ExtensionVersion $freshBeforeReload.SwVersion
}

if ($chromeVersion -and $chromeVersion -ge $targetVersion) {
    if ($extracted -and (Test-Path $zipPath)) { Remove-Item $zipPath -Force }
    Write-Output "Keel Assist $targetVersion is loaded from $($install.Path)."
    exit 0
}

if (-not $install.Id) {
    $zipNote = ''
    if ($extracted) { $zipNote = " The zip is still at $zipPath." }
    Write-Output "Keel Assist $targetVersion is in $($install.Path), but Chrome has no loaded copy to reload. Load that folder in chrome://extensions.$zipNote"
    exit 1
}

$chrome = Get-ChromeExecutable
if (-not $chrome) {
    $zipNote = ''
    if ($extracted) { $zipNote = " The zip is still at $zipPath." }
    Write-Output "Keel Assist $targetVersion is in $($install.Path), but chrome.exe was not found. Reload Keel Assist in chrome://extensions.$zipNote"
    exit 1
}

Write-Output "Reloading Keel Assist from $($install.Path)."
Start-Process -FilePath $chrome -ArgumentList ("chrome-extension://{0}/reload.html" -f $install.Id)
$reloaded = Wait-ExtensionReload $install $targetVersion
if (-not $reloaded) {
    $zipNote = ''
    if ($extracted) { $zipNote = " The zip is still at $zipPath." }
    Write-Output "Keel Assist $targetVersion is in $($install.Path), but Chrome did not finish reloading. Click Reload for Keel Assist on chrome://extensions once. After that, this script can reload it.$zipNote"
    exit 1
}

if ($extracted -and (Test-Path $zipPath)) { Remove-Item $zipPath -Force }
Write-Output "Updated Keel Assist to $targetVersion in $($install.Path) and reloaded it."
exit 0
