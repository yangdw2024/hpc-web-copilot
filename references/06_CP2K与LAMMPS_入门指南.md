# 06｜CP2K 与 LAMMPS 通用入门指南

## 一、CP2K（大体系周期性 DFT / AIMD）
- **适用场景**：数百原子的周期性溶液、固液界面、从头算分子动力学（AIMD）。
- **快速建模**：可用本地 Multiwfn 菜单 `100 → 2 → 12` 将 `.xyz`/`.cif` 一键生成 CP2K `.inp` 初稿。
- **一键提交**（建议独立空子目录，NFS 较慢时 `SCRATCH_MODE="tmp"` 自动走节点 `/tmp` 并 `trap` 回收）：
  ```bash
  cp2ksub water.inp 48 180 auto
  ```

## 二、LAMMPS（通用经典与 ReaxFF 反应力场 MD）
- **适用场景**：金属/合金、无机晶体、高分子力学、ReaxFF 反应力场（可模拟大体系成键断键）。
- **核心文件**：控制脚本 `in.xxx` + 拓扑坐标 `system.data`。
- **一键提交**：
  ```bash
  lmpsub in.melt 32 64 auto
  ```
- 监控：`tail -f lmp.out` 或 `tail -f log.lammps`；轨迹下载后用 VMD 或 OVITO 可视化。
