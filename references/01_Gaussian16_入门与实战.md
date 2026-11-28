# 01｜Gaussian 16 通用实战速查（Profile 驱动版）

## 一、核心 4 步流程
1. 查空位：`nc`（自动读 `hpc_profile.env` 中的目标节点，绕过 `PrivateData=jobs`）。
2. 建独立任务子目录，上传 `.gjf`。
3. 一键提交：
   ```bash
   gsub mol_opt.gjf 32 120 auto          # 自动选空闲节点（自动避开 EXCLUDE_NODES）
   gsub mol_opt.gjf 32 120 auto --dry-run # 仅生成 .slurm 预览，不提交
   ```
4. 实时监控与验收：`qa` 看状态，`gwatch [JobID] [-f]` 穿透看 `/tmp` 实时 SCF 与收敛力；正常结束脚本会自动调用 `formchk` 导出跨平台 `.fchk`。

## 二、常用 4 套 `.gjf` 模板
> **黄金配比**：`%nprocshared` = Slurm 核数；`%mem` ≈ Slurm `--mem` 的 **80%**（留 15%~20% 给系统防 OOM）。

- **Opt + Freq**：`#p opt freq b3lyp/6-31g(d) em=gd3bj`（验证 `Frequencies --` 全部 > 0 无虚频）
- **高精度 SP（含隐式溶剂）**：`#p b3lyp/6-311++g(d,p) em=gd3bj scrf=(smd,solvent=chloroform)`
- **TD-DFT 激发态**：`#p td=(nstates=20) cam-b3lyp/6-311g(d,p) em=gd3bj scrf=(smd,solvent=chloroform)`
- **从旧 `.chk` 续算**：同目录放旧 `.chk`，头部加 `%oldchk=old.chk`，关键词加 `geom=check guess=read opt=(maxcycles=200)`

## 三、批量提交与常见 Link 报错
- **批量提交（零互踩）**：把多个 `.gjf` 放空目录，执行 `gbatch 32 120 auto`，自动按分子名建子目录分别提交。
- **常见报错**：`l9999` → 加 `opt=(maxcycles=200)` 或 `opt=(calcfc,maxstep=10)`；`l502` → 加 `scf=(xqc,maxcycle=256)`；`l103` → 改 `opt=cartesian`；`l301` → 核对电子数奇偶与自旋多重度。
- **AMD EPYC 注意**：若老版 g16 在 AMD EPYC 上崩溃，确认 `G16_ENV_CMD` 所加载的脚本中设置了 `export PGI_FASTMATH_CPU=sandybridge`。
