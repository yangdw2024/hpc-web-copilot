# 05｜VASP + vaspkit 通用入门与实战

## 一、必备四大输入文件
- **`POSCAR`**：晶胞与原子坐标
- **`INCAR`**：计算控制参数（`ENCUT`、`EDIFF`、`EDIFFG`、`IBRION`、`NSW`、`ISIF`、`IVDW`、`NCORE`）
- **`KPOINTS`**：布里渊区采样网格（表面/真空方向设 `1`）
- **`POTCAR`**：元素赝势（顺序必须与 `POSCAR` 完全一致）

## 二、`vaspkit` 快速生成输入
在放好 `POSCAR` 的目录运行 `vaspkit`：
- `102` → 生成 `KPOINTS`（结构优化精度 `0.04`，静态单点 `0.02`）
- `103` → 自动按 `POSCAR` 元素顺序拼接 `POTCAR`
- `101` → 按任务类型生成标准 `INCAR` 模板

## 三、一键提交与验收
```bash
# 默认参数（核数、内存、版本由 hpc_profile.env 决定）
vaspsub 48 180

# 显式指定版本与程序 (vasp_std / vasp_gam / vasp_ncl)
vaspsub 32 120 vasp.v6.4.2-VASPSol vasp_std auto
```
- 实时进度：`tail -f OSZICAR`
- 验证收敛：`grep "reached required accuracy" OUTCAR`
- 续算：`cp CONTCAR POSCAR` 后重新提交。
