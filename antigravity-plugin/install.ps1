[CmdletBinding()]
param(
  [switch]$Uninstall,
  [string]$PluginDir = ""
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $ScriptDir
$SourcePlugin = Join-Path $ScriptDir 'agy-hpc-copilot'

if ([string]::IsNullOrWhiteSpace($PluginDir)) {
  $PluginDir = Join-Path (Join-Path (Join-Path (Join-Path $HOME '.gemini') 'config') 'plugins') 'agy-hpc-copilot'
}

if ($Uninstall) {
  if (Test-Path -LiteralPath $PluginDir) {
    Remove-Item -LiteralPath $PluginDir -Recurse -Force
    Write-Host "[OK] Removed Antigravity plugin: $PluginDir"
  } else {
    Write-Host "[SKIP] Plugin not installed: $PluginDir"
  }
  exit 0
}

if (-not (Test-Path -LiteralPath (Join-Path $SourcePlugin 'plugin.json'))) {
  throw "Plugin source not found: $SourcePlugin"
}

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if ($null -eq $nodeCmd) {
  Write-Warning "Node.js (>=18.18) was not found on PATH. Antigravity Sidecar requires Node.js."
} else {
  $prevPref = $ErrorActionPreference
  try {
    $ErrorActionPreference = 'Continue'
    $nodeVer = (& $nodeCmd.Source --version 2>$null | Select-Object -First 1)
    if ($nodeVer) {
      Write-Host "[INFO] Detected Node.js: $nodeVer"
    }
  } finally {
    $ErrorActionPreference = $prevPref
  }
}

$parentDir = Split-Path -Parent $PluginDir
if (-not (Test-Path -LiteralPath $parentDir)) {
  New-Item -ItemType Directory -Path $parentDir -Force | Out-Null
}

if (-not (Test-Path -LiteralPath $PluginDir)) {
  New-Item -ItemType Directory -Path $PluginDir -Force | Out-Null
}

# Copy contents in-place so live upgrades succeed on Windows even when a running
# sidecar process holds a CWD handle on sidecars/hpc_copilot_hub (triggers self-reload).
Get-ChildItem -LiteralPath $SourcePlugin -Force | ForEach-Object {
  Copy-Item -LiteralPath $_.FullName -Destination $PluginDir -Recurse -Force
}

$skillDest = Join-Path (Join-Path $PluginDir 'skills') 'hpc-web-copilot'
if (-not (Test-Path -LiteralPath $skillDest)) {
  New-Item -ItemType Directory -Path $skillDest -Force | Out-Null
}

foreach ($asset in @('scripts', 'profiles', 'references', 'LICENSE')) {
  $srcPath = Join-Path $RepoRoot $asset
  if (Test-Path -LiteralPath $srcPath) {
    $dstPath = Join-Path $skillDest $asset
    if (Test-Path -LiteralPath $dstPath) {
      Remove-Item -LiteralPath $dstPath -Recurse -Force
    }
    Copy-Item -LiteralPath $srcPath -Destination $dstPath -Recurse -Force
  }
}

$pycacheDir = Join-Path (Join-Path $skillDest 'scripts') '__pycache__'
if (Test-Path -LiteralPath $pycacheDir) {
  Remove-Item -LiteralPath $pycacheDir -Recurse -Force
}

Write-Host "[OK] Installed agy-hpc-copilot -> $PluginDir"
Write-Host "[NEXT] Restart Antigravity (or reload plugins) and open the 'HPC Copilot' Aux Pane."
