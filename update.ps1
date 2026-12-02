param([switch]$LocalOnly)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
# Match only the active listener whose --dataRoot is this exact installation.
$listener = Get-NetTCPConnection -State Listen -LocalPort 18771 -ErrorAction SilentlyContinue | Select-Object -First 1
$running = $false
if ($listener) {
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
    $dataPath = [regex]::Escape((Join-Path $PSScriptRoot 'state\data'))
    $running = $proc.Name -eq 'node.exe' -and $proc.CommandLine -match ('--dataRoot\s+"?'+$dataPath+'(?:"|\s|$)')
    if (!$running) { throw '18771 is in use by a different installation.' }
}
if (!$env:HTTPS_PROXY) {
    $inet = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings'
    if ($inet.ProxyEnable -and $inet.ProxyServer -match '^(127\.0\.0\.1|localhost):\d+$') {
        $env:HTTPS_PROXY = 'http://' + $inet.ProxyServer
        $env:HTTP_PROXY = $env:HTTPS_PROXY
        $env:NO_PROXY = 'localhost,127.0.0.1,::1'
    }
}
if (!$LocalOnly) {
    git pull --ff-only
    if ($LASTEXITCODE) { throw 'Git update failed; resolve the reported error first.' }
}
if ($running) {
    Stop-Process -Id $proc.ProcessId
    Wait-Process -Id $proc.ProcessId -Timeout 12 -ErrorAction SilentlyContinue
}
if ($LocalOnly) { npm.cmd run setup -- --refresh } else { npm.cmd run setup }
if ($LASTEXITCODE) { throw 'Setup failed. Your state directory is retained.' }
if ($running) {
    node --input-type=module -e "import {ensureService} from './plugin/service.mjs';await ensureService()"
    if ($LASTEXITCODE) { throw 'Service restart failed. See state/logs.' }
}
