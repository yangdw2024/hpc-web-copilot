# hpc-web-copilot

> 面向高校/科研院所 **Web 超算平台**（中科可控 KKVIEW、曙光 AC Console、Open OnDemand、华为 Donau、联想 LiCO 等禁止直连 22 端口 SSH 的 Slurm 集群）的**零硬编码 AI Agent 全流程协同技能**。

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24932721.svg)](https://doi.org/10.5281/zenodo.24932721)
[![Release](https://img.shields.io/github/v/release/yangdw2024/hpc-web-copilot?style=flat-square&color=2563eb&label=Release)](https://github.com/yangdw2024/hpc-web-copilot/releases) [![CI](https://img.shields.io/github/actions/workflow/status/yangdw2024/hpc-web-copilot/ci.yml?branch=main&style=flat-square&logo=githubactions&logoColor=white&label=CI)](https://github.com/yangdw2024/hpc-web-copilot/actions/workflows/ci.yml) [![Website](https://img.shields.io/badge/Website-Live_Portal-2563eb?style=flat-square&logo=githubpages&logoColor=white)](https://yangdw2024.github.io/hpc-web-copilot/) [![Platform](https://img.shields.io/badge/platform-Windows_%7C_macOS_%7C_Linux-475569?style=flat-square)](https://yangdw2024.github.io/hpc-web-copilot/)

![HPC Web & SSH Copilot Antigravity Sidecar Demo](docs/media/demo.gif)


## 一键快速安装 / Quick Install

| 使用场景 | 一行命令（复制即用） |
|---|---|
| **Antigravity 2.0 原生插件（含右侧 HPC Copilot 控制台 + 技能）** | `npx -y @yangdw2024/hpc-web-copilot install --targets agy-plugin`（或运行 `antigravity-plugin/install.bat` / `install.sh`） |
| **DeepSeek Harness (DSH) 原生插件** | `dsh plugin add @yangdw2024/hpc-web-copilot`（或在插件市场搜索 `hpc-web-copilot` 一键安装） |
| **全 AI Agent 一键安装（Antigravity / DSH / Claude Code / Codex / Cursor）** | `npx -y @yangdw2024/hpc-web-copilot`（支持 `--all` / `status` / `uninstall`） |
| **skills.sh 生态** | `npx skills add yangdw2024/hpc-web-copilot` |
| **Windows 无 Node.js 一键脚本** | `irm https://raw.githubusercontent.com/yangdw2024/hpc-web-copilot/main/scripts/install.ps1 \| iex` |
| **macOS / Linux 无 Node.js 一键脚本** | `curl -fsSL https://raw.githubusercontent.com/yangdw2024/hpc-web-copilot/main/scripts/install.sh \| bash` |
| **离线压缩包** | 前往 [GitHub Releases](https://github.com/yangdw2024/hpc-web-copilot/releases/latest) 下载最新版本压缩包解压到对应 Agent 目录 |

---

## 为什么需要 `hpc-web-copilot`？

国内大量高校和科研院所的 HPC 集群出于安全策略，**屏蔽了外网/校园网直连 22 端口 SSH**，科研人员只能通过浏览器登录 Web 门户（如 KKVIEW / AC Console / Open OnDemand）在网页端上传文件、打开 E-Shell 提交 Slurm 作业。

传统 AI Agent 操作此类平台时往往只能靠“整屏截图 + 鼠标坐标点击 + 模拟键盘逐字输入”，不仅极慢，在 `xterm.js` 网页终端里还极易发生字符乱序、漏字、误点公用目录脚本等风险。

**`hpc-web-copilot` 的解法**：
1. **持久化 CDP 浏览器 + `xterm.js` 内核直连**：通过独立配置目录拉起 Edge/Chrome CDP 9222 调试端口（绕过 Chromium/Edge 136+ 限制且不干扰日常浏览器），直接向网页终端实例调用 `term.paste()` 注入命令并读取 `term.buffer.active`，实现**毫秒级、零乱序、不抢鼠标焦点**的交互。
2. **100% 只读集群指纹探针（`probe_cluster.sh`）**：首次接入任意新学校超算时只读探测 OS、调度器、分区、节点规格、`PrivateData` / `pam_slurm_adopt` 机制与已装软件，自动生成可插拔 `hpc_profile.env`。
3. **通用内核 + 外部 Profile 解耦**：技能本身零硬编码，所有学校/账号/节点配置均存放在外部 `~/.hpc-web-copilot/profiles/` 与超算端的 `hpc_profile.env`。
4. **公用账号与共享节点安全护栏（`hpc_common.sh`）**：
   - `ALLOWED_WORKDIR` 越界硬阻断（防止误操作公用账号根目录他人文件）；
   - `EXCLUDE_NODES` 黑名单硬阻断（防止作业误落入禁用节点）；
   - 弱 NFS 共享存储自动切换计算节点本地 `/tmp` 暂存 + `trap cleanup EXIT` 异常回收；
   - 一任务一独立子文件夹批量提交，杜绝 `.chk`/日志互踩。
5. **6 大常用计算软件开箱即用**：覆盖 **Gaussian 16**、**ORCA 6**、**GROMACS**、**VASP**、**CP2K**、**LAMMPS** 一键提交与状态透视，以及本地 **Multiwfn + VMD** 表面 ESP 后处理衔接。

---

## 目录结构

```text
hpc-web-copilot/
├── SKILL.md                          # AI Agent 技能主指令（适配 Antigravity / DSH / Claude Code / Codex）
├── antigravity-plugin/               # Antigravity 2.0 原生插件（右侧 HPC Copilot Sidecar 控制台 + 一键安装器 + 测试）
│   ├── agy-hpc-copilot/              # plugin.json + sidecars/hpc_copilot_hub/ + skills/hpc-web-copilot/
│   ├── install.ps1 / install.bat / install.sh
│   └── test/sidecar.test.mjs         # Fail-Closed 鉴权 / Profile 护栏 / 脚本生成 / UI 编译全量测试
├── .github/workflows/ci.yml          # ShellCheck + Ruff + Pytest + Node.js 离线 Mock CI
├── docs/
│   ├── DETAIL.md                     # DSH 插件详情页
│   └── REPLAY_CASE_STUDY.md          # 脱敏全链路实机回放案例（探空→提交→排错→后处理）
├── profiles/
│   └── example.profile.env           # 零硬编码通用集群配置模板
├── scripts/
│   ├── launch_cdp_browser.mjs        # 跨平台（Win/macOS/Linux）持久化 CDP 浏览器启动器
│   ├── launch_cdp_browser.ps1        # Windows 可选桌面快捷方式辅助启动器
│   ├── xterm_bridge.mjs              # KKVIEW/AC/Open OnDemand xterm.js/hterm 分片粘贴与缓冲区提取
│   ├── probe_cluster.sh              # 100% 只读集群指纹探针（自动生成 profile 初稿）
│   ├── hpc_common.sh                 # Profile 加载器与目录/节点/配额/登录节点安全护栏
│   ├── node_check.sh                 # 绕过 PrivateData=jobs 实时查看目标节点空余核数与内存
│   ├── watch_job.sh                  # 一键穿透计算节点 /tmp 查看运行中作业实时日志
│   ├── g16_sub.sh / g16_batch.sh     # Gaussian 16 单任务/批量自动分目录安全提交 + 自动 formchk
│   ├── chk2fchk.sh                   # 批量安全 .chk -> .fchk 转换作业
│   ├── orca_sub.sh                   # ORCA (/tmp 加速 + 自动 orca_2mkl 导出 .molden.input)
│   ├── gmx_sub.sh                    # GROMACS MPI 提交（自动检测 .cpt 断点续算）
│   ├── vasp_sub.sh                   # VASP 多版本通用提交（支持 vasp_std/gam/ncl）
│   ├── cp2k_sub.sh                   # CP2K (/tmp 加速 + trap 回收)
│   ├── lammps_sub.sh                 # LAMMPS 提交脚本
│   ├── multiwfn_esp_pack.py          # 跨平台（Win/macOS/Linux）Multiwfn -> VMD ESP 三件套生成器
│   ├── multiwfn_esp_pack.ps1         # Windows PowerShell 兼容版 ESP 三件套脚本
│   └── qc_workflow_bridge.py         # 委托调用 hpc-quantchem-workflow 的零重复解析桥接器
├── tests/
│   ├── fixtures/                     # 脱敏 KKVIEW/AC/OOD DOM Mock 与 Slurm 输出样本
│   ├── xterm_bridge.test.mjs         # Node.js 离线 Mock 测试（DOM 发现/折行还原/分片粘贴/CDP）
│   └── test_web_copilot_guardrails.py# Pytest 离线回归测试（目录隔离/黑名单//tmp 回收/ESP）
└── references/
    ├── portal-cdp-xterm-guide.md     # Web 超算 CDP + xterm.js 内核桥接协议
    └── 00_软件选型总目录.md ~ 07_Conda与编译环境指南.md
```

---

## 快速开始

### 1. 安装技能到本地 AI Agent（DSH / Claude Code / Codex）

```bash
git clone https://github.com/yangdw2024/hpc-web-copilot.git ~/.dsh/skills/hpc-web-copilot
# 若使用 Claude Code / Codex，可复制到对应的 ~/.claude/skills/ 或 ~/.codex/skills/
```

### 2. 在新集群完成 3 步初始化

1. **跨平台拉起持久化 CDP 浏览器并手动登录一次学校超算 SSO**（Windows / macOS / Linux 通用）：
   ```bash
   node scripts/launch_cdp_browser.mjs --channel auto --port 9222 --url "https://your-hpc-portal-url"
   ```
   （Windows 用户如需创建桌面快捷方式，也可使用 `scripts/launch_cdp_browser.ps1 -CreateShortcut`。）
2. **只读探测集群环境**：在超算 WebShell 中运行 `bash probe_cluster.sh`，根据输出与 `profiles/example.profile.env` 填写你自己的 `hpc_profile.env`（本地可存放在 `~/.hpc-web-copilot/profiles/<school>.profile.env`）。
3. **部署超算端脚本**：将 `scripts/*.sh` 与你的 `hpc_profile.env` 上传到超算个人脚本目录并 `chmod +x *.sh`，即可使用 `node_check.sh`、`g16_sub.sh`、`orca_sub.sh`、`gmx_sub.sh`、`vasp_sub.sh` 等全部快捷能力。

- 完整脱敏实机运行回放见：[docs/REPLAY_CASE_STUDY.md](docs/REPLAY_CASE_STUDY.md)。

---

## 协同边界：何时使用 `hpc-web-copilot` vs `hpc-quantchem-workflow`

| 场景 / 职责 | `hpc-web-copilot`（本仓库） | [`hpc-quantchem-workflow`](https://github.com/yangdw2024/hpc-quantchem-workflow) |
|---|---|---|
| **集群接入方式** | **禁止直连 22 端口 SSH** 的高校 Web 超算门户（KKVIEW / AC Console / Open OnDemand / Donau / LiCO） | **允许直连 SSH**（含校内网 / VPN / 跳板机）的 SGE / Slurm / PBS 集群及 Linux 工作站 |
| **核心自动化能力** | 跨平台 CDP + `xterm.js` 分片粘贴、`PrivateData=jobs` 探空、公用账号目录隔离与 `/tmp` 暂存 | SSH 免密接入、Multiwfn 11 项跨调度器批处理、登录节点防误跑守卫 |
| **多软件支持** | **Gaussian 16 / ORCA / GROMACS / VASP / CP2K / LAMMPS** Slurm 提交与透视 | 专注 **Gaussian 16 + Multiwfn + Marcus** 全流程计算与定量分析 |
| **公共解析模块复用** | 不重复维护解析公式，通过 `scripts/qc_workflow_bridge.py` 委托调用 `hpc-quantchem-workflow` | **唯一权威解析内核**：维护 `.fchk`、`OptFreq`/`TD-DFT`/`Coupling`、`Multiwfn` 与 `Marcus` 公式 |

---

## 隐私与安全声明

- 本仓库**不包含任何高校内部域名、IP、账号密码、个人路径或个人 Profile**。
- `.gitignore` 默认忽略所有本地 `*.profile.env`（仅保留 `profiles/example.profile.env` 模板），防止误提交个人集群配置。
- 首次接入任何集群时，`probe_cluster.sh` 严格只读，不修改任何远程文件、不提交任何计算任务。

---

## License

[MIT](LICENSE)

---

## Governance & Resources

- **Interactive Website**: [https://yangdw2024.github.io/hpc-web-copilot/](https://yangdw2024.github.io/hpc-web-copilot/)
- **Trust & Policies**: [Security Policy](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Code of Conduct](CODE_OF_CONDUCT.md) · [Changelog](CHANGELOG.md)
