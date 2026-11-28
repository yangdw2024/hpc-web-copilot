<#
.SYNOPSIS
    通用 Multiwfn 3.8 -> VMD 分子表面静电势 (ESP) 三件套一键生成脚本（零硬编码路径）。
.DESCRIPTION
    自动探测本机 Multiwfn.exe（支持环境变量 MULTIWFN_EXE、PATH 或常见安装位置），
    对 .fchk / .fch / .molden / .molden.input 执行 12 号菜单定量表面分析，产出：
      - <Prefix>__density.cub       (由 surf.cub 重命名)
      - <Prefix>__totesp.cub        (由 mapfunc.cub 重命名)
      - <Prefix>__surfanalysis.pdb  (表面极值点，C=极大值，O=极小值)
      - <Prefix>__surfanalysis.txt  (极值点完整数值表)
      - multiwfn_esp.log            (体积、表面积、MPI、Pi、nu 等定量指标)
.EXAMPLE
    pwsh -ExecutionPolicy Bypass -File .\multiwfn_esp_pack.ps1 -InputFile "D:\work\M1.fchk" -Prefix "M1" -RhoIso 0.002
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$InputFile,

    [string]$Prefix = "",

    [string]$OutDir = "",

    [double]$RhoIso = 0.001,

    [string]$Multiwfn = ""
)

$ErrorActionPreference = "Stop"

function Find-Multiwfn([string]$explicit) {
    if ($explicit -and (Test-Path $explicit)) { return $explicit }
    if ($env:MULTIWFN_EXE -and (Test-Path $env:MULTIWFN_EXE)) { return $env:MULTIWFN_EXE }
    $cmd = Get-Command Multiwfn.exe -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $candidates = @(
        "D:\Multiwfn\Multiwfn_3.8_bin_Win64\Multiwfn.exe",
        "C:\Multiwfn\Multiwfn_3.8_bin_Win64\Multiwfn.exe",
        "$env:USERPROFILE\Multiwfn\Multiwfn.exe"
    )
    foreach ($p in $candidates) {
        if (Test-Path $p) { return $p }
    }
    throw "未找到 Multiwfn.exe，请通过 -Multiwfn 参数或环境变量 MULTIWFN_EXE 指定路径。"
}

if (-not (Test-Path $InputFile)) { throw "找不到波函数文件: $InputFile" }
$mwfnExe = Find-Multiwfn $Multiwfn

$absInput = (Resolve-Path $InputFile).Path
if ([string]::IsNullOrWhiteSpace($Prefix)) {
    $Prefix = [System.IO.Path]::GetFileNameWithoutExtension($absInput)
}
if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $OutDir = Join-Path (Split-Path $absInput -Parent) "${Prefix}_ESP"
}
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null

$cmds = @("12")
if ([math]::Abs($RhoIso - 0.001) -gt 1e-6) {
    $cmds += @("1", "1", "$RhoIso")
}
$cmds += @("0", "1", "2", "5", "mol.pdb", "-2", "13", "-1", "q")

$cmdFile = Join-Path $OutDir "mwfn_esp_input.txt"
$logFile = Join-Path $OutDir "multiwfn_esp.log"
Set-Content -Path $cmdFile -Value ($cmds -join "`n") -Encoding ASCII

Write-Host "[1/3] 调用 Multiwfn ($mwfnExe) 计算表面 ESP (rho=$RhoIso)..."
Push-Location $OutDir
try {
    Get-Content $cmdFile -Raw | & $mwfnExe $absInput *> $logFile
} finally {
    Pop-Location
}

Write-Host "[2/3] 校验并重命名产物..."
$map = @{
    "surf.cub"         = "${Prefix}__density.cub"
    "mapfunc.cub"      = "${Prefix}__totesp.cub"
    "surfanalysis.pdb" = "${Prefix}__surfanalysis.pdb"
    "surfanalysis.txt" = "${Prefix}__surfanalysis.txt"
}

foreach ($src in $map.Keys) {
    $srcPath = Join-Path $OutDir $src
    $dstPath = Join-Path $OutDir $map[$src]
    if (Test-Path $srcPath) {
        Move-Item -Path $srcPath -Destination $dstPath -Force
        Write-Host "  [OK] $($map[$src])"
    } else {
        Write-Warning "  [MISS] 未生成 $src，请检查 $logFile"
    }
}

Write-Host "[3/3] 表面 ESP 定量汇总指标:"
if (Test-Path $logFile) {
    Select-String -Path $logFile -Pattern "Volume:|Overall surface area:|Minimal value:|Maximal value:|Overall average value:|Molecular polarity index|Internal charge separation|Balance of charges" |
        ForEach-Object { Write-Host "  $($_.Line.Trim())" }
}
