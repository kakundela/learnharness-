<#
.SYNOPSIS
  Start LearnHarness on this Windows PC so phones and tablets can use it.

.DESCRIPTION
  Mobile port (2026-12-07). Runs the production server on all network
  interfaces with remote access on (LH_REMOTE_TOKEN). On first run it creates
  a random access token in .env.local, installs dependencies and builds.
  Prints the addresses to enter in the phone app or browser.

  See docs/mobile.md.

.PARAMETER UseDesktopData
  Use the same learning records and keys as the LearnHarness desktop app
  (%APPDATA%\LearnHarness). Quit the desktop app first: two servers must
  never write the same records.

.PARAMETER Rebuild
  Rebuild even if a build exists (after pulling updates).

.PARAMETER Port
  Port to listen on. Default 3000.
#>
param(
	[switch]$UseDesktopData,
	[switch]$Rebuild,
	[int]$Port = 3000
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Write-Step($text) { Write-Host "==> $text" -ForegroundColor Cyan }

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
	throw "Node.js is not installed. Install the LTS version from https://nodejs.org and run this again."
}

# 1. Access token in .env.local (UTF-8 without BOM: a BOM would corrupt the first key).
$envFile = Join-Path $root ".env.local"
$envText = if (Test-Path $envFile) { [IO.File]::ReadAllText($envFile) } else { "" }
if ($envText -notmatch "(?m)^\s*LH_REMOTE_TOKEN\s*=\s*\S{24,}") {
	Write-Step "Creating an access token in .env.local"
	$bytes = New-Object byte[] 24
	[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
	$token = [Convert]::ToBase64String($bytes).TrimEnd("=").Replace("+", "-").Replace("/", "_")
	$line = "LH_REMOTE_TOKEN=$token"
	if ($envText.Length -gt 0 -and -not $envText.EndsWith("`n")) { $line = "`n$line" }
	[IO.File]::AppendAllText($envFile, "$line`n", (New-Object Text.UTF8Encoding($false)))
	$envText = [IO.File]::ReadAllText($envFile)
}
$token = ([regex]::Match($envText, "(?m)^\s*LH_REMOTE_TOKEN\s*=\s*(\S+)")).Groups[1].Value

# 2. Optional: share the desktop app's records and keys.
if ($UseDesktopData) {
	$desktop = Join-Path $env:APPDATA "LearnHarness"
	if (-not (Test-Path $desktop)) { throw "No desktop app data at $desktop." }
	if (Get-Process -Name "LearnHarness" -ErrorAction SilentlyContinue) {
		throw "The LearnHarness desktop app is running. Quit it first (two servers must not write the same records)."
	}
	$env:LH_DATA_DIR = Join-Path $desktop "data"
	$env:LH_AUTH_FILE = Join-Path $desktop "auth.json"
	Write-Step "Using the desktop app's records: $desktop"
}

# 3. Install and build when needed.
if (-not (Test-Path (Join-Path $root "node_modules"))) {
	Write-Step "Installing dependencies (first run, a few minutes)"
	npm ci
	if ($LASTEXITCODE -ne 0) { throw "npm ci failed." }
	npm run plugins:setup
	if ($LASTEXITCODE -ne 0) { throw "plugin setup failed." }
	$Rebuild = $true
}
if ($Rebuild -or -not (Test-Path (Join-Path $root ".next\BUILD_ID"))) {
	Write-Step "Building (a few minutes)"
	npm run build
	if ($LASTEXITCODE -ne 0) { throw "Build failed." }
}

# 4. Addresses to type on the phone.
Write-Host ""
Write-Host "LearnHarness is starting. On your phone or tablet, open one of:" -ForegroundColor Green
$tailscale = Get-Command tailscale -ErrorAction SilentlyContinue
if ($tailscale) {
	$tsIp = (& tailscale ip -4 2>$null | Select-Object -First 1)
	if ($tsIp) { Write-Host "  Tailscale (anywhere):   http://${tsIp}:$Port" }
	Write-Host "  Tailscale HTTPS (needed for dictation): run 'tailscale serve --bg $Port' once,"
	Write-Host "    then add the shown *.ts.net name to LH_ALLOWED_HOSTS in .env.local and restart."
}
Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
	Where-Object { $_.IPAddress -match '^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)' } |
	ForEach-Object { Write-Host "  Same Wi-Fi:             http://$($_.IPAddress):$Port" }
Write-Host ""
Write-Host "Access token (enter it once on each device): $token" -ForegroundColor Yellow
Write-Host "Keep this window open. Press Ctrl+C to stop." -ForegroundColor DarkGray
Write-Host "(Next.js may warn that 'next start' does not work with output: standalone. That build setting is for the desktop app; this server works anyway.)" -ForegroundColor DarkGray
Write-Host ""

# 5. Serve on all interfaces (Windows may ask to allow Node.js through the firewall: allow Private networks).
$env:PORT = "$Port"
npx next start -H 0.0.0.0 -p $Port
