---
name: hpc-web-copilot
slug: hpc-web-copilot
version: 1.2.1
displayName: 通用高校 Web & SSH 超算平台（Slurm / SGE / PBS / E-Shell）全流程协同技能
summary: "Zero-hardcoding, profile-driven universal copilot for Web-portal HPC clusters (KKVIEW / Sugon AC Console / Open OnDemand / Donau / LiCO) and SSH clusters (Slurm / SGE / PBS). Includes an Antigravity 2.0 Sidecar Aux Pane console, persistent CDP Edge/Chrome + xterm.js bridging, 100% read-only cluster auto-discovery, shared-account guardrails, local /tmp scratch staging, and unified submitters for Gaussian 16, ORCA, GROMACS, VASP, CP2K, and LAMMPS."
description: "零硬编码、面向全国高校/科研院所 Web 超算平台（中科可控 KKVIEW、曙光 AC Console、Open OnDemand、华为 Donau、联想 LiCO 等禁止直连 22 端口 SSH 的 Slurm 集群）与直连 SSH 集群（Slurm / SGE / PBS）的通用全流程协同技能（附 Antigravity 2.0 侧边控制台）。核心能力包括：① 独立配置目录的持久化 CDP Edge/Chrome 与网页终端 xterm.js 内核直连（毫秒级零误点，替代截图模拟点击）；② SSH 免密只读节点空位与队列透视；③ 100% 只读集群指纹探针（probe_cluster.sh）自动生成可插拔 profile.env；④ 公用账号目录隔离、节点白名单/黑名单防误占、本地 /tmp 高速暂存与 trap 异常回收护栏；⑤ 参数化支持 Gaussian 16、ORCA、GROMACS、VASP、CP2K、LAMMPS 提交、实时监控与本地 Multiwfn/VMD 后处理。当用户提到“学校超算”“高校 HPC”“Web 超算门户”“KKVIEW”“E-Shell”“Open OnDemand”“Slurm/SGE/PBS 提交/查空位”“在超算跑 Gaussian/ORCA/GROMACS/VASP/CP2K/LAMMPS”或“连接超算浏览器/SSH 集群”时使用。"
tags: [hpc, slurm, sge, pbs, web-hpc, ssh-hpc, kkview, open-ondemand, gaussian16, orca, gromacs, vasp, cp2k, lammps, multiwfn, vmd, cdp]
license: MIT
---

# 通用高校 Web & SSH 超算平台协同技能（`hpc-web-copilot`）

本技能采用 **“通用内核 + 可插拔外部 Profile”** 架构：**技能与插件本身零硬编码**（不含任何特定学校网址、账号、节点名或本机路径），可开箱适配任意高校/科研院所的 Web 超算门户（KKVIEW / 曙光 AC / Open OnDemand / Donau / LiCO）与直连 SSH 集群（Slurm / SGE / PBS）。

> **Antigravity 2.0 侧边控制台**：安装 `agy-hpc-copilot` 插件后，右侧 Aux Pane 提供 **HPC Copilot** 可视化控制台，可直接管理本地 `~/.hpc-web-copilot/profiles/*.profile.env`、一键拉起持久化 CDP 浏览器、只读刷新 SSH 节点空位与作业队列，并按安全护栏生成 6 大计算软件的 Slurm / SGE / PBS 脚本。

---

## 一、运行前第 0 步：自动加载用户本地 Profile（解耦核心）

所有学校专属配置均存放在**技能目录之外**的用户主目录下：
- **Windows**：`%USERPROFILE%\.hpc-web-copilot\profiles\`
- **macOS / Linux**：`~/.hpc-web-copilot/profiles/`

执行任何集群操作前：
1. 检查 `~/.hpc-web-copilot/profiles/` 下是否已有 `*.profile.env` / `*-cluster-facts.md`：
   - **若存在唯一或匹配的 Profile**：读取其中声明的 `TRANSPORT`（`web-cdp` 或 `ssh`）、`SCHEDULER`（`slurm` / `sge` / `pbs`）、`ALLOWED_WORKDIR`、`DEFAULT_PARTITION`、`EXCLUDE_NODES`、`MAX_CPUS_SAFE`、`MAX_MEM_GB_SAFE` 等红线，严格遵守。
   - **若是全新未知集群**：先执行 **100% 只读集群探针（`scripts/probe_cluster.sh`）**，摸清软硬件并生成 `<cluster>.profile.env` 草案，经用户确认后再执行写操作。
2. 远程提交脚本（`scripts/*.sh`）按优先级读取：`$HPC_PROFILE` → 脚本同目录 `hpc_profile.env` → `~/.hpc_profile.env`。

---

## 二、通用安全铁律（所有集群强制执行）

1. **只读优先**：首次接入未知集群或仅查询状态时，严禁新建/修改/覆盖/删除任何远程文件或提交作业。
2. **零明文密码**：SSH 模式仅使用 `~/.ssh/config` 别名与 SSH Key 免密认证（`BatchMode=yes`），严禁在任何 Profile 或脚本中保存明文密码。
3. **公用账号目录隔离**：当 `ALLOWED_WORKDIR` 非空时，所有上传、脚本、计算与备份严格限定在 `ALLOWED_WORKDIR` 的独立子目录内（一任务一子目录）。
4. **节点与内存护栏**：
   - 严格遵守 `EXCLUDE_NODES` 与 `ALLOWED_NODES`，不超过 `MAX_CPUS_SAFE` / `MAX_MEM_GB_SAFE`；
   - Gaussian `.gjf` `%mem` 保持在作业 `--mem` 的 80%~85%；ORCA `%maxcore` 满足 `nprocs × maxcore × 1.3 ≤ --mem`。
5. **弱共享存储 `/tmp` 暂存原则**：若 `SCRATCH_MODE="tmp"`，Gaussian / ORCA / CP2K 在计算节点本地 `$SCRATCH_ROOT/$USER.$JOBID` 运行，并内置 `trap cleanup EXIT` 确保异常退出也回收结果并清理临时目录。
6. **严禁在登录节点跑计算**：登录节点仅用于文件管理、脚本准备、`sbatch`/`qsub`、`grompp` 与轻量后处理。

---

## 三、双通道极速接入：Web 门户 CDP + xterm.js 与直连 SSH

### 通道 A：Web 超算门户（无 22 端口直连）
1. 优先使用跨平台启动器拉起独立配置目录的持久化 CDP 浏览器（绕过 Chromium/Edge 136+ 默认目录限制，不影响日常浏览器）：
   ```bash
   node "<skill_dir>/scripts/launch_cdp_browser.mjs" --channel auto --port 9222 --url "<PORTAL_URL>"
   ```
2. 通过 `scripts/xterm_bridge.mjs` 的 `findTerminalInstance()` + `pasteChunkedCommand()` 直连 `xterm.js` / `hterm` 内核发送分片命令并回收退出码哨兵，严禁降级为低速整屏截图模拟打字。
3. **WebVPN 两段式扫码接管**：遇到高校 WebVPN 二维码或人机验证弹窗时，执行 `hpc-web-copilot qr-handoff --begin --port 9222 --ttl-sec 180 --json`（衔接 `local-browser-mcp wait-for-human --begin`）截取干净二维码图并返回 TTL，用户扫码后执行 `hpc-web-copilot qr-handoff --complete --json` 校验放行。

### 通道 B：直连 SSH 集群（Slurm / SGE / PBS）
1. 使用只读免密探测（`ssh -o BatchMode=yes -o ConnectTimeout=6 -- <SSH_HOST> ...`）查询：
   - Slurm：`sinfo -N -h -o "%N|%P|%t|%C|%m|%e|%O"` 与 `squeue --me`
   - SGE：`qhost` 与 `qstat`
   - PBS：`pbsnodes -aS` 与 `qstat -u "$USER"`
2. 也可直接在右侧 **HPC Copilot** Sidecar 面板的「连接与节点」页签一键刷新节点空位和个人队列。

---

## 四、端到端标准科研工作流

1. **只读摸底**：首次接入运行 `scripts/probe_cluster.sh`；日常探空运行 `scripts/node_check.sh`（绕过 `PrivateData=jobs`）。
2. **安全脚本与提交**：
   - Gaussian 16：`g16_sub.sh` / `g16_batch.sh` / `chk2fchk.sh`
   - ORCA：`orca_sub.sh`（`/tmp` 暂存 + 自动导出 `.molden.input`）
   - GROMACS：`gmx_sub.sh`（自动检测 `.cpt` 断点续算）
   - VASP / CP2K / LAMMPS：`vasp_sub.sh` / `cp2k_sub.sh` / `lammps_sub.sh`
3. **实时监控与验收**：`watch_job.sh [JobID] [-f]`；核查收敛与虚频后再清理临时文件。
4. **本地可视化后处理**：跨平台 `scripts/multiwfn_esp_pack.py` 批量生成 VMD ESP cube 与定量指标；高级量化分析通过 `scripts/qc_workflow_bridge.py` 联动 `hpc-quantchem-workflow` 与 `multiwfn-toolkit`。

---

## 五、Agent-First 纯 CLI 表面（零 Schema 税，v1.2.0）

- `hpc-web-copilot status --json`：检查本地安装状态与外部 Profile 数量
- `hpc-web-copilot profiles --json`：列出 `~/.hpc-web-copilot/profiles/`（零硬编码）
- `hpc-web-copilot probe [--id <profile>] [--dry-run] --json`：只读探测 CDP 或 SSH 节点/队列
- `hpc-web-copilot gen-job [--id <profile>] --software gaussian|orca|gromacs|vasp|cp2k|lammps [--write --out run.sh] --json`：受 `ALLOWED_WORKDIR`、`EXCLUDE_NODES`、`MAX_CPUS_SAFE`、`MAX_MEM_GB_SAFE` 与 `/tmp` 护栏保护（默认预览，需 `--write` 落盘）
- `hpc-web-copilot qr-handoff [--begin|--complete] --json`：衔接 `local-browser-mcp` 两段式 WebVPN 扫码接管
