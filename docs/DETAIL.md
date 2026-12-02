# HPC Web Copilot (`@yangdw2024/hpc-web-copilot`)

Zero-hardcoding DeepSeek Harness skill bundle and cross-agent script toolkit for university and institutional Web HPC portals (KKVIEW, Sugon AC Console, Open OnDemand, Donau, LiCO, and Slurm clusters without direct SSH port 22).

## What this bundle provides

- Registers the `hpc-web-copilot` skill directly into DSH (`ctx.skills`) with its full bundled `scripts/`, `references/`, and `profiles/` directory.
- Cross-platform (Windows / macOS / Linux) persistent CDP browser launcher (`scripts/launch_cdp_browser.mjs`, plus optional Windows shortcut helper `scripts/launch_cdp_browser.ps1`) and chunked `xterm.js` / `hterm` kernel bridge (`scripts/xterm_bridge.mjs`, `references/portal-cdp-xterm-guide.md`).
- Read-only cluster discovery (`scripts/probe_cluster.sh`) that generates an external `hpc_profile.env` without touching remote files.
- Shared-account guardrails (`scripts/hpc_common.sh`): `ALLOWED_WORKDIR` boundary checks, `EXCLUDE_NODES` protection, login-node guard inside generated `.slurm` scripts, and local `/tmp` scratch staging with `trap cleanup EXIT`.
- Unified Slurm submitters for Gaussian 16, ORCA, GROMACS, VASP, CP2K, and LAMMPS, plus cross-platform Multiwfn/VMD ESP post-processing (`scripts/multiwfn_esp_pack.py`).
- Zero-duplication bridge (`scripts/qc_workflow_bridge.py`) delegating `.fchk`, Opt/Freq, TD-DFT, reorganization energy, and Marcus kinetics analysis to [hpc-quantchem-workflow](https://github.com/yangdw2024/hpc-quantchem-workflow).
- See [REPLAY_CASE_STUDY.md](REPLAY_CASE_STUDY.md) for a full sanitized end-to-end replay.

## Usage

After installing the plugin in DSH, start a new session and invoke `/hpc-web-copilot` or ask the agent to connect to your Web HPC portal, probe a cluster, or submit a Slurm job.

For Claude Code, Codex, Cursor, or Antigravity, run:

```bash
npx -y @yangdw2024/hpc-web-copilot
```
