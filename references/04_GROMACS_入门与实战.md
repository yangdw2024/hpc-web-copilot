# 04｜GROMACS 通用入门与实战（6 步全流程）

## 一、核心文件后缀
- `.gro` / `.pdb`：结构与盒子尺寸
- `.top` / `.itp`：力场拓扑（有机小分子推荐本地用 **Sobtop** 或 **ACPYPE** 从优化构型一键生成）
- `.mdp`：模拟控制参数（EM / NVT / NPT / MD）
- `.tpr`：`grompp` 打包好的二进制输入，供 `mdrun` 运行
- `.xtc`：压缩轨迹（下载给 VMD 看动画）；`.edr`：能量/温度/压强曲线；`.cpt`：断点续算文件

## 二、标准 6 步流程（前处理在登录节点，`mdrun` 全部交 `gmxsub`）
1. 临时激活集群 GROMACS 环境（详见 `hpc_profile.env` 中的 `GMX_ENV_CMD`）。
2. 建盒与加溶剂：`gmx_mpi editconf -f mol.gro -o box.gro -c -d 1.2 -bt cubic` → `gmx_mpi solvate -cp box.gro -cs spc216.gro -o solv.gro -p topol.top`（多组分有机体系用 Packmol 装盒）。
3. **EM 能量最小化**（`integrator = steep`, `emtol = 1000.0`）：
   ```bash
   gmx_mpi grompp -f em.mdp -c solv.gro -p topol.top -o em.tpr
   gmxsub em 16 32 auto
   ```
4. **NVT 恒温预平衡**（`tcoupl = V-rescale`, `ref_t = 300`, `pcoupl = no`, `dt = 0.002`）：
   ```bash
   gmx_mpi grompp -f nvt.mdp -c em.gro -p topol.top -o nvt.tpr
   gmxsub nvt 32 64 auto
   ```
5. **NPT 恒温恒压预平衡**（`pcoupl = C-rescale`, `ref_p = 1.0`, `gen_vel = no`）：
   ```bash
   gmx_mpi grompp -f npt.mdp -c nvt.gro -t nvt.cpt -p topol.top -o npt.tpr
   gmxsub npt 32 64 auto
   ```
6. **Production MD 成品模拟**：
   ```bash
   gmx_mpi grompp -f md.mdp -c npt.gro -t npt.cpt -p topol.top -o md.tpr
   gmxsub md 32 64 auto
   ```
   - **断点续算**：重敲一次 `gmxsub md 32 64 auto`，脚本自动检测 `md.cpt` 并加 `-cpi` 续跑。

## 三、常用后处理命令
```bash
gmx_mpi energy -f md.edr -o energy.xvg                                    # 温度/压强/能量曲线
gmx_mpi trjconv -s md.tpr -f md.xtc -o md_noPBC.xtc -pbc mol -center      # 消除周期边界穿模
gmx_mpi trjconv -s md.tpr -f md_noPBC.xtc -o last_frame.pdb -dump 20000   # 导出单帧 PDB
gmx_mpi rdf -s md.tpr -f md_noPBC.xtc -o rdf.xvg                          # 径向分布函数 RDF
```
