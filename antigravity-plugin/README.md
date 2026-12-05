# `agy-hpc-copilot` — Antigravity 2.0 Native Plugin

Native Antigravity 2.0 plugin (Aux Pane Sidecar + Skill bundle) for university **Web HPC portals** (KKVIEW / Sugon AC Console / Open OnDemand / Huawei Donau / Lenovo LiCO via persistent CDP + `xterm.js`) and **SSH clusters** (Slurm / SGE / PBS).

## Features

- **Cluster Profile Manager (`~/.hpc-web-copilot/profiles/*.profile.env`)**: Zero-hardcoding local profiles supporting both Web-CDP portals and key-authenticated SSH clusters (never stores plaintext passwords).
- **Live Console Tab**:
  - **Web-CDP Mode**: Probes `127.0.0.1:<CDP_PORT>`, lists open portal/WebShell tabs, and launches an isolated persistent CDP browser with one click.
  - **SSH Mode (Read-Only)**: Runs allowlisted, key-only (`BatchMode=yes`) `sinfo`/`squeue`, `qhost`/`qstat`, or `pbsnodes`/`qstat` queries to inspect free node CPUs/RAM and job queues.
- **Job Builder & Safety Guardrails**: Generates Slurm, SGE, or PBS scripts for **Gaussian 16**, **ORCA**, **GROMACS**, **VASP**, **CP2K**, and **LAMMPS** with automatic checks for `ALLOWED_WORKDIR`, `EXCLUDE_NODES`, `MAX_CPUS_SAFE`, `MAX_MEM_GB_SAFE`, `/tmp` scratch + `trap cleanup EXIT`, Gaussian `%mem`, and ORCA `%maxcore`.
- **One-Click Research Workflows**: Sends structured, guardrail-aware prompts straight into Antigravity Chat via `window.sidecar.agent`.

## Security Baseline

- **Fail-closed Sidecar HTTP**: Refuses to start if `ANTIGRAVITY_SIDECAR_UI_TOKEN` is missing; `GET /api/*` returns `405 Method Not Allowed`; all API routes require `POST` + `X-Sidecar-Token`.
- **Zero shell injection**: Uses `execFile(..., { shell: false })`, strict regex validation for profile IDs and SSH hosts (blocking leading `-`), and fixed read-only SSH probe commands.
- **Zero local hardcoding**: No university URLs, hostnames, credentials, or machine-specific paths are embedded anywhere in the repository.

## Installation

### Option 1: One-Click npx Installer (Cross-Platform)

```bash
npx -y @yangdw2024/hpc-web-copilot install --targets agy-plugin
```

### Option 2: From This Repository

**Windows** (double-click `install.bat` or run PowerShell):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\antigravity-plugin\install.ps1
```

**macOS / Linux**:

```bash
bash ./antigravity-plugin/install.sh
```

To uninstall:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\antigravity-plugin\install.ps1 -Uninstall
# or on macOS / Linux:
bash ./antigravity-plugin/install.sh --uninstall
```
