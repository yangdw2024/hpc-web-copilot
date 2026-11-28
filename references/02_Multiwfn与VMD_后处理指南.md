# 02｜Multiwfn + VMD 通用波函数后处理指南

## 一、输入文件来源
- Gaussian：在超算转好的 **`.fchk`**（`gsub` 自动转换，或用 `chk2fchk.sh` 批量转换）。
- ORCA：在超算转好的 **`.molden.input`**（`orcasub` 自动调用 `orca_2mkl` 导出）。

## 二、一键生成 VMD 表面 ESP 三件套（`multiwfn_esp_pack.ps1`）
```powershell
pwsh -ExecutionPolicy Bypass -File "<skill_dir>\scripts\multiwfn_esp_pack.ps1" `
    -InputFile "D:\work\mol.fchk" -Prefix "M1" -RhoIso 0.002
```
自动产出：
- `M1__density.cub`（电子密度等值面网格）
- `M1__totesp.cub`（总静电势映射网格）
- `M1__surfanalysis.pdb`（表面极值点：C=局部极大值，O=局部极小值）
- `M1__surfanalysis.txt` 与 `multiwfn_esp.log`（含体积、面积、MPI、Pi、ν 全套定量数据）

随后在 VMD `Extensions → Tk Console` 中 `cd {目录}` 并 `source <你的ESP脚本.vmd>`，手动旋转缩放后通过 `File → Render...`（推荐 `Tachyon`）导出高清图。

## 三、常用 Multiwfn 3.8 主菜单编号速查
- `5 → 4`：导出 HOMO (`h`) / LUMO (`l`) 轨道 `.cub`
- `7 → 1 / 5 / 11`：Hirshfeld / Mulliken / ADCH 原子电荷（选 1 或 11 后需再选 `1` 内置自由原子密度，否则全 NaN）
- `9 → 1`：Mayer 键级
- `11`：IR / Raman / UV-Vis / ECD 光谱
- `12 → 0`：定量分子表面 ESP 分析（算完 `1` 导 txt、`2` 导极值点 pdb、`-2` 导 `surf.cub`、`13` 导 `mapfunc.cub`）
- `20 → 1`：RDG (NCI) 弱相互作用分析（`func1.cub` = sign(λ2)ρ 着色场，`func2.cub` = RDG 等值面场）
- `26 → 3`：MPP / SDP 分子平面性（`<0.05 Å` 非常平面，`>0.30 Å` 严重扭曲）
