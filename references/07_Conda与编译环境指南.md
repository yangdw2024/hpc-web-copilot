# 07｜Conda / 编译器与通用排障指南

## 一、Conda 与编译器使用原则
1. **切勿在公用账号的 `~/.bashrc` 中永久激活计算软件或 Conda**（易导致不同软件动态库冲突）。
2. 需要时临时执行 `source <conda_setup.sh>` + `conda activate <env>`，用完 `conda deactivate`。
3. 如集群自带旧版 `module` 里的 Intel 编译器配置损坏或版本过老，优先使用集群新版 Intel OneAPI（`source .../setvars.sh --force`）。

## 二、高校 Slurm 集群高频问题排障表
| 现象 | 常见原因 | 解决方案 |
| :--- | :--- | :--- |
| `squeue` 看不到别人作业，但自己一直 `PD` | 集群启用了 `PrivateData=jobs` | 用 `nc`（`scontrol show node`）看节点真实 `CPUAlloc` 与 `AllocMem` |
| `ssh <node>` 报 `Access denied by pam_slurm_adopt` | 当前你在该节点上没有 `RUNNING` 作业 | 正常安全策略；等作业进入 `RUNNING` 后用 `gwatch` 即可查看 `/tmp` |
| 作业秒被 Slurm OOM Killed | `.gjf` 的 `%mem` 或 ORCA 的 `nprocs × %maxcore` 超过 Slurm `--mem` | 把输入文件内存调低至 Slurm `--mem` 的 75%~80% |
| 计算极慢或全集群卡顿 | 在低 IOPS 的 NFS 共享存储直接跑重读写 scratch | 在 `hpc_profile.env` 设置 `SCRATCH_MODE="tmp"` 走节点本地 `/tmp` |
| 提交报 `QPErr` / 语法错 | Windows 回车符 `\r\n` 或 `.gjf` 缺末尾空行 | 使用本技能 `*_sub.sh`（已内置 `sed -i 's/\r$//'` 与补空行） |
| 触发 `[SAFETY BLOCK]` 拒绝提交 | 当前目录不在 `ALLOWED_WORKDIR` 内，或目标节点在 `EXCLUDE_NODES` 中 | 先 `cd` 到自己的工作子目录，或改用允许节点/auto |
