# 03｜ORCA 6 通用入门与实战（Gaussian 用户 10 分钟上手）

## 一、Gaussian → ORCA 关键语法对照
| 项目 | Gaussian `.gjf` | ORCA 6 `.inp` |
| :--- | :--- | :--- |
| 核数 | `%nprocshared=24` | `%pal nprocs 24 end` |
| 内存 | `%mem=96GB`（**总内存**） | `%maxcore 3000`（**单核 MB！** `nprocs × maxcore × 1.3 ≤ Slurm --mem`） |
| 关键词 | `#p opt freq b3lyp/6-311g(d,p) em=gd3bj` | `! Opt Freq B3LYP D3BJ def2-TZVP RIJCOSX def2/J TightSCF` |
| 隐式溶剂 | `scrf=(smd,solvent=chloroform)` | `! CPCM(Chloroform)` 或 `%cpcm smd true smdsolvent "chloroform" end` |
| 坐标 | 电荷多重度后直接写坐标 | `* xyz 0 1` ... `*`（或 `* xyzfile 0 1 mol.xyz` 直接读外部 xyz） |

## 二、常用输入模板与提交
```text
! Opt Freq B3LYP D3BJ def2-SVP RIJCOSX def2/J TightSCF
%pal nprocs 24 end
%maxcore 3000
* xyzfile 0 1 mol.xyz
```
一键提交（自动走 `/tmp` 暂存，算完自动导出 `.molden.input` 给 Multiwfn）：
```bash
orcasub mol.inp 24 96 auto
```
验证成功：`tail -n 20 mol.out` 看到 **`****ORCA TERMINATED NORMALLY****`**。
> 注意：ORCA 6 已移除旧版 `Grid5`/`NoFinalGrid`，使用默认 `DefGrid2` 或更高精度 `DefGrid3` 即可。
