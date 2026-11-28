<#
.SYNOPSIS
    通用 Windows CDP 持久化浏览器启动脚本（支持 Edge / Chrome，零硬编码路径）。
.DESCRIPTION
    绕过 Chromium/Edge 136+ 禁止在默认用户数据目录开启 --remote-debugging-port 的限制，
    自动创建独立的持久化配置目录 (%USERPROFILE%\.dsh\cdp-<channel>-profile)，不影响日常浏览器。
.EXAMPLE
    pwsh -NoProfile -ExecutionPolicy Bypass -File .\launch_cdp_browser.ps1 -Channel edge -StartUrl "https://hpc.example.edu.cn"
.EXAMPLE
    pwsh -NoProfile -ExecutionPolicy Bypass -File .\launch_cdp_browser.ps1 -Channel edge -StartUrl "https://hpc.example.edu.cn" -CreateShortcut -ShortcutName "AI协同 Edge"
#>
param(
    [ValidateSet("edge", "chrome")]
    [string]$Channel = "edge",

    [int]$Port = 9222,

    [string]$ProfileDir = "",

    [string]$StartUrl = "about:blank",

    [switch]$ForceSwitch,

    [switch]$CreateShortcut,

    [string]$ShortcutName = ""
)

$ErrorActionPreference = "Stop"

# 自动探测已安装浏览器路径（零硬编码用户名）
function Find-BrowserExe([string]$ch) {
    $candidates = if ($ch -eq "edge") {
        @(
            "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
            "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
            "$env:LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe"
        )
    } else {
        @(
            "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
            "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
            "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
        )
    }
    foreach ($p in $candidates) {
        if ($p -and (Test-Path $p)) { return $p }
    }
    throw "未在本机找到 $ch 浏览器，请确认已安装。"
}

$browserExe = Find-BrowserExe $Channel
if ([string]::IsNullOrWhiteSpace($ProfileDir)) {
    $ProfileDir = Join-Path $env:USERPROFILE ".dsh\cdp-$Channel-profile"
}
if (-not (Test-Path $ProfileDir)) {
    New-Item -ItemType Directory -Path $ProfileDir -Force | Out-Null
}

$argsStr = "--remote-debugging-port=$Port --user-data-dir=`"$ProfileDir`" --no-first-run `"$StartUrl`""

if ($CreateShortcut) {
    $desktop = [Environment]::GetFolderPath("Desktop")
    if ([string]::IsNullOrWhiteSpace($ShortcutName)) {
        $ShortcutName = if ($Channel -eq "edge") { "AI协同 Edge" } else { "AI协同 Chrome" }
    }
    $lnkPath = Join-Path $desktop "$ShortcutName.lnk"
    $shell = New-Object -ComObject WScript.Shell
    $sc = $shell.CreateShortcut($lnkPath)
    $sc.TargetPath = $browserExe
    $sc.Arguments = $argsStr
    $sc.WorkingDirectory = Split-Path $browserExe
    $sc.IconLocation = "$browserExe,0"
    $sc.Description = "启动带 CDP $Port 调试端口的 AI 协同专用 $Channel（独立持久化配置目录）"
    $sc.Save()
    Write-Output "[OK] 已创建桌面快捷方式: $lnkPath"
}

$expectedPattern = if ($Channel -eq "edge") { "^Edg/" } else { "^Chrome/" }

try {
    $ver = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/json/version" -TimeoutSec 2
    if ($ver.Browser -match $expectedPattern) {
        Write-Output "[OK] CDP 浏览器已在线: $($ver.Browser) on 127.0.0.1:$Port"
        exit 0
    } elseif ($ForceSwitch) {
        Write-Output "[INFO] 端口 $Port 当前被 $($ver.Browser) 占用，正在释放并切换为 $Channel..."
        $line = netstat -ano | Select-String "127\.0\.0\.1:$Port\s+.*LISTENING" | Select-Object -First 1
        if ($line) {
            $ownerPid = ($line.ToString().Trim() -split '\s+')[-1]
            if ($ownerPid -match '^\d+$') {
                Stop-Process -Id ([int]$ownerPid) -Force -ErrorAction SilentlyContinue
                Start-Sleep -Milliseconds 800
            }
        }
    } else {
        Write-Output "[WARN] 端口 $Port 当前被 $($ver.Browser) 占用。如需强制切换，请追加 -ForceSwitch。"
        exit 1
    }
} catch {
    # 端口空闲，继续启动
}

Start-Process -FilePath $browserExe -ArgumentList $argsStr

for ($i = 0; $i -lt 16; $i++) {
    Start-Sleep -Milliseconds 500
    try {
        $ver = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/json/version" -TimeoutSec 2
        Write-Output "[OK] CDP 浏览器启动成功: $($ver.Browser) on 127.0.0.1:$Port"
        exit 0
    } catch {}
}

throw "等待 8 秒后 127.0.0.1:$Port 仍未响应，请检查浏览器启动状态。"
