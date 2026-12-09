---
name: hpc-web-copilot
slug: hpc-web-copilot
version: 1.2.1
displayName: 通用高校 Web 超算平台（Slurm / E-Shell）全流程协同技能
summary: "Zero-hardcoding, profile-driven universal copilot for Web-portal HPC clusters (KKVIEW / Sugon AC Console / Open OnDemand / Donau / LiCO / Slurm) where direct SSH is firewalled. Uses persistent CDP Edge/Chrome + WebShell xterm.js kernel bridging, 100% read-only cluster auto-discovery, shared-account safety guardrails, local /tmp scratch acceleration, and unified submitters for Gaussian 16, ORCA, GROMACS, VASP, CP2K, LAMMPS, plus local Multiwfn/VMD post-processing."
description: "零硬编码、面向全国高校/科研院所 Web 超算平台（中科可控 KKVIEW、曙光 AC Console、Open OnDemand、华为 Donau、联想 LiCO 等禁止直连 22 端口 SSH 的 Slurm 集群）的通用全流程协同技能。核心能力包括：① 自动拉起独立配置目录的持久化 CDP Edge/Chrome 并直连网页终端 xterm.js 内核（毫秒级零误点，替代低速桌面截图模拟点击）；② 100% 只读集群指纹探针（probe_cluster.sh）自动识别硬件拓扑、分区、节点限额、PrivateData/pam_slurm_adopt 机制与软件栈并生成可插拔 hpc_profile.env；③ 公用账号目录隔离、节点白名单/黑名单防误占、本地 /tmp 高速暂存与 trap 异常回收护栏；④ 参数化一键支持 Gaussian 16、ORCA、GROMACS、VASP、CP2K、LAMMPS 提交、实时进度透视与本地 Multiwfn/VMD 后处理。当用户提到“学校超算”“高校 HPC”“Web 超算门户”“KKVIEW”“E-Shell”“Open OnDemand”“Slurm 提交/查空位”“在超算跑 Gaussian/ORCA/GROMACS/VASP/CP2K/LAMMPS”或“连接本地 AI协同 Edge/Chrome 操控超算”时使用。"
tags: [hpc, slurm, web-hpc, kkview, open-ondemand, gaussian16, orca, gromacs, vasp, cp2k, lammps, multiwfn, vmd, cdp]
license: MIT
---

# 通用高校 Web 超算平台协同技能（`hpc-web-copilot`）

本技能采用 **“通用内核 + 可插拔外部 Profile”** 架构：**技能本身零硬编码**（不含任何特定学校网址、账号、节点名或本机用户名），可开箱适配任意高校/院所的 Web 超算门户与 Slurm 集群。

---

## 一、运行前第 0 步：自动加载用户本地 Profile（解耦核心）

所有学校专属配置均存放在**技能目录之外**的用户主目录下，互不污染且便于分享本技能：
- **Windows**：`%USERPROFILE%\.hpc-web-copilot\profiles\`
- **macOS / Linux**：`~/.hpc-web-copilot/profiles/`

执行任何集群操作前：
1. 先检查 `%USERPROFILE%\.hpc-web-copilot\profiles\`（或 `~/.hpc-web-copilot/profiles/`）下是否已有 `*.profile.env` / `*-cluster-facts.md`：
   - **若存在唯一 Profile**（或命中用户提到的学校/集群名）：读取对应 `*.profile.env` 与 `*-cluster-facts.md`，严格遵守其中声明的 `ALLOWED_WORKDIR`、`PARTITION`、`EXCLUDE_NODES`、`MAX_CPUS_SAFE`、`MAX_MEM_GB_SAFE` 等安全红线。
   - **若是全新未知学校/集群**：先走本手册第三节的 **100% 只读集群探针（`probe_cluster.sh`）**，自动摸清该集群软硬件并生成一份新的 `<cluster>.profile.env`，经用户确认后再进行任何写操作。
2. 远程超算端的所有提交脚本（`scripts/*.sh`）在运行时自动按以下优先级查找配置文件：
   1. 环境变量 `$HPC_PROFILE` 指定的路径
   2. 当前脚本所在目录下的 `hpc_profile.env`
   3. 用户家目录下的 `~/.hpc_profile.env`

---

## 二、通用安全铁律（所有集群强制执行）

1. **只读优先**：首次接入未知集群、或用户仅询问状态时，**严禁新建/修改/覆盖/删除任何远程文件或提交作业**。
2. **公用账号目录隔离**：当 `ALLOWED_WORKDIR` 非空时，所有文件上传、脚本、计算与备份**严格限定在 `ALLOWED_WORKDIR` 的独立子目录内**；绝不在 Web 表单默认指向根目录公用脚本时点“保存”；坚持 **一任务一独立子文件夹**。
3. **节点与配额护栏**：
   - 必须遵守 Profile 中的 `EXCLUDE_NODES`（如排除他人专属节点）与 `ALLOWED_NODES`；
   - 申请核数与内存不得超过 `MAX_CPUS_SAFE` / `MAX_MEM_GB_SAFE`（共享节点防死等排队）；
   - Gaussian `.gjf` 中 `%mem` 比 Slurm `--mem` 低 15%~20%；ORCA `.inp` 中 `%maxcore`（单核 MB）需满足 `nprocs × maxcore × 1.3 ≤ Slurm --mem`。
4. **弱共享存储 `/tmp` 暂存原则**：若 Profile 标记 `SCRATCH_MODE="tmp"`（NFS 共享存储 I/O 较慢），Gaussian / ORCA / CP2K 必须在计算节点本地 `$SCRATCH_ROOT/<user>.<jobid>` 中运行，且内置 `trap cleanup EXIT` 保证无论正常结束还是取消/超时都能回收结果并清空临时目录。
5. **软件环境隔离**：切勿在同一个脚本里同时 `source` 多个计算软件，切勿将大型计算软件的 `setup.sh` 写入公用 `~/.bashrc`。
6. **严禁在登录节点跑计算**：登录节点仅用于文件管理、编辑脚本、`sbatch`、`grompp`、轻量后处理。

---

## 三、极速接入协议：CDP 持久化浏览器 + WebShell 内核直连

很多高校超算出于安全策略屏蔽了外部 22 端口 SSH，仅开放 Web 门户（中科可控 KKVIEW / 曙光 AC Console、Open OnDemand、华为 Donau、联想 LiCO 等）。

> **严禁默认降级成桌面整屏截图 + 坐标模拟点击 + 键盘逐字 `type`**（慢且在网页终端里极易发生字符乱序！）。

### 第 1 步：拉起或复连持久化 CDP 浏览器（Windows / macOS / Linux 通用）
1. 先用 `mcp__local_browser__browser_status` 和 `browser_tabs` 检查是否已连上本地 CDP 浏览器（也兼容其他支持 CDP 的浏览器控制工具）。
2. 若未连接、或需要切换到指定浏览器通道（Edge/Chrome/Chromium/Brave），优先运行**跨平台 Node.js 启动器**（自动探测 Windows / macOS / Linux 已装浏览器，使用 `~/.dsh/cdp-<channel>-profile` 独立配置目录以绕过 Edge/Chrome 136+ 限制，不影响日常浏览器）：
   ```bash
   node "<skill_dir>/scripts/launch_cdp_browser.mjs" --channel auto --port 9222 --url "<PORTAL_URL>"
   ```
   - 如需在 Windows 桌面创建一键快捷方式，可使用可选的 Windows PowerShell 辅助脚本 `scripts/launch_cdp_browser.ps1`：
     ```powershell
     pwsh -NoProfile -ExecutionPolicy Bypass -File "<skill_dir>\scripts\launch_cdp_browser.ps1" -Channel edge -StartUrl "<PORTAL_URL>" -CreateShortcut -ShortcutName "AI协同 Edge"
     ```
   - 如端口被其他浏览器占用想强制切换，追加 `--force-switch`（或 `-ForceSwitch`）。
   - **WebVPN / 门户二维码两段式扫码接管（支持手机/Web 端远程扫码）**：若门户弹出校园网 WebVPN 二维码或人机验证，使用 `hpc-web-copilot qr-handoff --begin --port 9222 --ttl-sec 180 --json`（或 `local-browser-mcp wait-for-human --begin`）截取干净二维码并回传 TTL，扫码后执行 `hpc-web-copilot qr-handoff --complete --json` 校验登录态。

### 第 2 步：直连 WebShell `xterm.js` / `hterm` 内核（分片防丢字注入）
- 详见 `references/portal-cdp-xterm-guide.md` 与 `scripts/xterm_bridge.mjs`。核心模式：
  - 使用 `findTerminalInstance()` 自动兼容 KKVIEW（Vue 2）、曙光 AC Console（Vue 3）、Open OnDemand（`hterm` / `iframe .xterm`）与 React 终端；
  - 使用 **`pasteChunkedCommand()`** 将长命令按安全分片（如 256 字符）写入并附带结束哨兵 + 退出码回传（`; printf '\n__HPC_DONE_<id>:%d__\n' $?`），避免 WebSocket 缓冲区丢字或乱序；
  - 使用 `extractTerminalBuffer()` 还原自动折行（`isWrapped`）的完整终端文本；
  - 探查结束后用 `browser_close_tab` 清理临时打开的终端标签页。
- 提示用户手工在 WebShell 复制粘贴时，推荐通用快捷键 **`Ctrl + Shift + C`** / **`Ctrl + Shift + V`**（兼容无 Insert 键笔记本键盘）或点击页面自带的“粘贴文本”按钮。

---

## 四、首次接入任意新集群：100% 只读自动探测

在首次连接一所新学校或新课题组集群时，通过 E-Shell（或 SSH）运行本技能内置的 **`scripts/probe_cluster.sh`**（纯只读，零写入）：
- 自动识别：操作系统、登录节点规格、共享存储容量与挂载点、调度器类型（Slurm/PBS/SGE）、所有可见分区与节点硬件、`PrivateData=jobs` 隐身状态、`pam_slurm_adopt` 登录限制、当前用户配额/QoS、已装计算软件（Gaussian / ORCA / GROMACS / VASP / CP2K / LAMMPS / Conda / OneAPI / `module avail`）；
- 自动在终端打印一份可直接保存的 **`hpc_profile.env` 模板**，用户确认路径与安全上限后保存至本地 `%USERPROFILE%\.hpc-web-copilot\profiles\<集群名>.profile.env` 及超算端脚本目录的 `hpc_profile.env`，后续所有脚本立刻零改动适配！

---

## 五、端到端 7 步标准科研工作流

1. **探空**：`node_check.sh`（别名 `nc`）绕过 `PrivateData=jobs`，直接读取目标节点真实 `CPUAlloc`/`AllocMem`/`CPULoad`。
2. **建独立任务子目录**：在 `$ALLOWED_WORKDIR/<项目>/<分子_任务>/` 下放置输入文件。
3. **一键提交**（全部读取 `hpc_profile.env`，参数顺序统一）：
   - **Gaussian 16**：`g16_sub.sh <input.gjf> [核数] [内存G] [auto|节点名] [--dry-run]`（批量自动分目录：`g16_batch.sh`；批量 `.chk`→`.fchk`：`chk2fchk.sh`）
   - **ORCA**：`orca_sub.sh <input.inp> [核数] [内存G] [auto|节点名] [--dry-run]`（走 `/tmp`，自动导出 `.molden.input`）
   - **GROMACS**：`gmx_sub.sh <deffnm> [核数] [内存G] [auto|节点名] [--dry-run]`（自动检测 `.cpt` 断点续算）
   - **VASP**：`vasp_sub.sh [核数] [内存G] [版本名] [vasp_std|vasp_gam|vasp_ncl] [auto|节点名] [--dry-run]`
   - **CP2K / LAMMPS**：`cp2k_sub.sh <input.inp> ...` / `lammps_sub.sh <in.xxx> ...`
4. **实时透视监控**：`watch_job.sh [JobID] [-f]`（自动定位运行节点并按 `pam_slurm_adopt` 规则抓取 `/tmp` 最新 SCF 与收敛信息）。
5. **验收与清理**：检查收敛与虚频（Gaussian 正常终止、无虚频；ORCA `TERMINATED NORMALLY`；VASP `reached required accuracy`）。
6. **回传波函数/轨迹**：通过 Web 文件管理或 SCP 下载跨平台 `.fchk` / `.molden.input` / `.log` / `.xtc`。
7. **本地可视化后处理与跨技能委托**：
   - 使用跨平台 **`scripts/multiwfn_esp_pack.py`**（Windows/macOS/Linux 通用，另附 Windows PowerShell 辅助脚本 `multiwfn_esp_pack.ps1`）一键生成 VMD ESP 所需的 `<前缀>__density.cub`、`<前缀>__totesp.cub`、`<前缀>__surfanalysis.pdb` 及表面定量指标；
   - Gaussian `.fchk`/OptFreq/TD-DFT/重组能/Marcus 动力学解析统一通过 **`scripts/qc_workflow_bridge.py`** 委托给 **`hpc-quantchem-workflow`**，避免重复维护两套计算解析逻辑；
   - 其他单分子/批量表征（HOMO/LUMO、RDG、电荷、键级、MPP 平面性）可按需联动外部可选技能 `multiwfn-toolkit`。

---

## 六、目录与资源索引（按需加载）

- **`profiles/example.profile.env`** — 零个人信息通用配置模板（分享/新建集群时复制修改）
- **`docs/REPLAY_CASE_STUDY.md`** — 脱敏全链路实机回放案例
- **`scripts/`** — 全套跨平台、参数化、零硬编码脚本（均已通过 `shellcheck`、`ruff`、`pytest` 与 `node --test` 校验）：
  - `launch_cdp_browser.mjs`、`launch_cdp_browser.ps1`、`xterm_bridge.mjs`、`probe_cluster.sh`、`hpc_common.sh`
  - `node_check.sh`、`watch_job.sh`、`g16_sub.sh`、`g16_batch.sh`、`chk2fchk.sh`
  - `orca_sub.sh`、`gmx_sub.sh`、`vasp_sub.sh`、`cp2k_sub.sh`、`lammps_sub.sh`
  - `multiwfn_esp_pack.py`、`multiwfn_esp_pack.ps1`、`qc_workflow_bridge.py`
- **`references/`** — 通用技术指南与零基础分软件手册：
  - `portal-cdp-xterm-guide.md` — Web 超算 CDP + xterm.js/hterm 通用内核桥接协议
  - `00_软件选型总目录.md` ~ `07_Conda与编译环境指南.md` — 7 大计算软件零基础入门与模板

---

## 七、Agent-First 纯 CLI 表面（零 MCP Schema 税，v1.2.0）

无需加载 Sidecar 或 MCP Tool Schema，终端 Agent 可直接调用 `hpc-web-copilot` 读取外部 `~/.hpc-web-copilot/profiles/` 并执行只读探测与安全脚本生成（统一 `{ok, data, error}` JSON 契约，严格保留零硬编码与全部安全护栏）：

```bash
hpc-web-copilot status --json
hpc-web-copilot profiles --json
hpc-web-copilot probe --id <profile_id> --dry-run --json
hpc-web-copilot gen-job --id <profile_id> --software gaussian --cores 32 --mem-gb 120 --workdir "<ALLOWED_WORKDIR>/job1" --json
hpc-web-copilot qr-handoff --begin --port 9222 --ttl-sec 180 --json
```
