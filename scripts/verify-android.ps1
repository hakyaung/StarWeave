param([string]$Sdk = $env:ANDROID_HOME)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$android = Join-Path $root 'apps\mobile\android'
$build = Join-Path $android 'app\build'
if (!$Sdk) {
    $entry = Get-Content -LiteralPath (Join-Path $android 'local.properties') |
        Where-Object { $_ -match '^sdk\.dir=' } | Select-Object -First 1
    if (!$entry) { throw 'Specify -Sdk or configure ANDROID_HOME or sdk.dir' }
    $Sdk = $entry.Substring(8).Replace('\:', ':').Replace('\\', '\')
}
$tools = Join-Path $Sdk 'build-tools\36.0.0'
$debug = Join-Path $build 'outputs\apk\debug\app-debug.apk'
$release = Join-Path $build 'outputs\apk\release\app-release-unsigned.apk'
$bundle = Join-Path $build 'outputs\bundle\release\app-release.aab'
foreach ($variant in 'debug', 'release') {
    $report = Join-Path $build "reports\lint-results-$variant.xml"
    [xml]$lint = Get-Content -Raw -LiteralPath $report -Encoding UTF8
    if ($lint.DocumentElement.Name -ne 'issues') { throw "Invalid lint report: $report" }
    $findings = $lint.SelectNodes('//issue[@severity="Fatal" or @severity="Error" or @severity="Warning"]')
    if ($findings.Count) { throw "Review $($findings.Count) issues in $report" }
    Write-Output "Lint $variant OK"
}
& (Join-Path $tools 'apksigner.bat') verify --verbose $debug
if ($LASTEXITCODE) { throw 'Debug APK signature check failed' }
foreach ($apk in $debug, $release) {
    & (Join-Path $tools 'zipalign.exe') -c -P 16 4 $apk
    if ($LASTEXITCODE) { throw "Unaligned APK: $apk" }
    $info = & (Join-Path $tools 'aapt.exe') dump badging $apk
    if ($LASTEXITCODE) { throw "Unreadable APK: $apk" }
    foreach ($line in "^package: name='app\.starweave\.sky'","^sdkVersion:'24'","^targetSdkVersion:'36'",
        "^launchable-activity: name='app\.starweave\.sky\.MainActivity'","^application-label:'StarWeave'",
        "^\s*uses-feature-not-required: name='android\.hardware\.camera'",
        "^\s*uses-feature-not-required: name='android\.hardware\.location'") {
        if (!($info -match $line)) { throw "Unexpected manifest in $apk for $line" }
    }
    if ($apk -eq $release) {
        if ($info -match '^application-debuggable') { throw 'Debuggable release APK' }
        # Only debug builds may reach the API on the PC that runs the emulator.
        $manifest = & (Join-Path $tools 'aapt.exe') dump xmltree $apk AndroidManifest.xml
        if ($LASTEXITCODE) { throw "Unreadable manifest: $apk" }
        if ($manifest -match 'networkSecurityConfig|usesCleartextTraffic') { throw 'Release APK allows plain HTTP' }
    }
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$web = Join-Path $root 'apps\web\dist'
$files = Get-ChildItem -LiteralPath $web -Recurse -File
if (!$files -or !($files.Name -contains 'index.html')) { throw 'Build the web app first' }
if (Select-String -Path (Join-Path $web 'assets\*.js') -SimpleMatch '//10.0.2.2' -Quiet) {
    throw 'These files use the emulator address. Run npm run mobile and build again for a release.'
}
foreach ($archive in $debug, $release, $bundle) {
    $prefix = if ($archive -eq $bundle) { 'base/assets/public/' } else { 'assets/public/' }
    $zip = [IO.Compression.ZipFile]::OpenRead($archive)
    try {
        foreach ($file in $files) {
            $path = $prefix + $file.FullName.Substring($web.Length + 1).Replace('\', '/')
            $entry = $zip.GetEntry($path)
            if (!$entry) { throw "Missing $path" }
            $stream = $entry.Open()
            try {
                $actual = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash
                $expected = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
                if ($actual -ne $expected) { throw "Mismatched $path" }
            } finally { $stream.Dispose() }
        }
    } finally { $zip.Dispose() }
    Write-Output "$archive matched $($files.Count) web assets"
}
