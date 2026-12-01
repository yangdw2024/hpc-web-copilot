# End-to-End Sanitized Replay Case Study (`hpc-web-copilot`)

> **Disclaimer**: All portal URLs (`https://hpc.example.edu.cn/console`), hostnames (`login01`, `node01`), user folders (`/public/home/shared/alice`), and Slurm job IDs below are sanitized replay examples matching `tests/fixtures/`.

---

## Stage 1 · Cross-Platform CDP Browser Launch & SSO Login

On Windows, macOS, or Linux, launch an isolated persistent browser session (never touching the user's daily browser profile):

```bash
node scripts/launch_cdp_browser.mjs --channel auto --port 9222 --url "https://hpc.example.edu.cn/console"
# [OK] CDP browser started: Chrome/136.0.0.0 on 127.0.0.1:9222
```

After one-time manual university SSO login, the AI agent attaches via CDP + `scripts/xterm_bridge.mjs`, locating the KKVIEW / AC Console / Open OnDemand `xterm.js` instance and injecting chunked commands with exit-code sentinel capture.

---

## Stage 2 · 100% Read-Only Cluster Fingerprinting

Run `probe_cluster.sh` inside WebShell (zero file writes, zero job submissions):

```text
$ bash probe_cluster.sh
========================================================================
  HPC Cluster Read-Only Fingerprint Probe
  Time: 2026-11-10 09:00:12 CST | Host: login01 | User: shared_user
========================================================================

=== [4] SCHEDULER DETECTION ===
Detected: Slurm (slurm 23.02.7)
--- Partitions ---
normal*          up   30-00:00:00    12      mix     ...   node[01-12]
--- Queue Privacy Check ---
Visible jobs in squeue: 2 (mine: 2)   # PrivateData=jobs is enabled!

=== [6] SUGGESTED STARTER hpc_profile.env (REVIEW BEFORE SAVING) ===
CLUSTER_NAME="example_uni_hpc"
JOB_PREFIX="ALICE"
ALLOWED_WORKDIR="/public/home/shared/alice"
DEFAULT_PARTITION="normal"
EXCLUDE_NODES="node20"
SCRATCH_MODE="tmp"
SCRATCH_ROOT="/tmp"
```

---

## Stage 3 · Public-Account Isolation Guardrail & Node Check

Notice what happens if a script is accidentally invoked in a teammate's directory or targets a blacklisted node:

```text
$ cd /public/home/shared/bob && bash ~/alice_bin/g16_sub.sh mol.gjf --dry-run
[SAFETY BLOCK] 当前目录 (/public/home/shared/bob) 不在允许的工作根目录 (/public/home/shared/alice) 内！
               为防止污染公用账号根目录，已拒绝提交。请先 cd 到允许目录的子文件夹。
```

Now switch to an isolated task directory and probe real node availability (bypassing `PrivateData=jobs` via `scontrol show node`):

```text
$ cd /public/home/shared/alice/opv_proj/donor_a_opt
$ bash ~/alice_bin/node_check.sh node01 node02
================================================================================
  Cluster: example_uni_hpc | Partition: normal | Safe Limit: 64C / 240G | Exclude: node20
================================================================================
NODE         STATE       CPU_TOT  CPU_USE CPU_FREE  CPULOAD  MEM_TOT_G  MEM_USE_G MEM_FREE_G
--------------------------------------------------------------------------------
node01       MIXED            64       16       48    15.50       256G        64G       192G
node02       ALLOCATED        64       64        0    63.80       256G       240G        16G
```

---

## Stage 4 · `/tmp` Scratch Submission, Live Inspection & Retry

Preview and submit on `node01`:

```text
$ bash ~/alice_bin/g16_sub.sh "donor_a opt.gjf" 32 120G node01 --dry-run
[DRY-RUN] 已生成 /public/home/shared/alice/opv_proj/donor_a_opt/donor_a opt.slurm (Cluster=example_uni_hpc, Part=normal, 32C/120G, node=node01)

$ bash ~/alice_bin/g16_sub.sh "donor_a opt.gjf" 32 120G node01
[SUBMIT] 提交 donor_a opt.slurm (Job=ALICE_donor_a_opt, Part=normal, 32C/120G, node=node01)
Submitted batch job 482210
```

Because `SCRATCH_MODE="tmp"` runs inside `/tmp/shared_user.482210` on `node01`, `watch_job.sh` penetrates `node01` (under `pam_slurm_adopt`) to inspect live SCF convergence:

```text
$ bash ~/alice_bin/watch_job.sh 482210
========================================================================
  JobID: 482210 | Node: node01 | Remote Scratch: /tmp/shared_user.482210
========================================================================
[2] 关键收敛/状态行 (最近 10 条):
 Convergence failure -- run terminated.
 Error termination via Lnk1e in /opt/soft/g16/l502.exe
```

Notice `trap cleanup EXIT` automatically copied the failed `.log` and `.chk` back to `$SLURM_SUBMIT_DIR` and removed `/tmp/shared_user.482210`!

**Retry**: Add `scf=(xqc,maxcycle=256)` to the route card and resubmit:

```text
$ bash ~/alice_bin/g16_sub.sh "donor_a opt.gjf" 32 120G node01
Submitted batch job 482215
# ... completes with:
# Normal termination of Gaussian 16
# formchk -MS "donor_a opt.chk" "donor_a opt.fchk"
```

---

## Stage 5 · Cross-Repo Analysis & Cross-Platform ESP Post-Processing

Delegate `.fchk` and Marcus kinetics analysis to `hpc-quantchem-workflow` (zero duplicate parsing code), and package ESP cubes cross-platform:

```bash
# 1. Delegate Gaussian/Marcus post-processing to hpc-quantchem-workflow
python3 scripts/qc_workflow_bridge.py fchk "donor_a opt.fchk"
python3 scripts/qc_workflow_bridge.py calc optfreq "donor_a opt.log"
python3 scripts/qc_workflow_bridge.py calc marcus --V 15.2 --lam-in 0.2449 --lam-out 0.30 --dG -0.45

# 2. Generate VMD ESP surface trio on Windows / macOS / Linux
python3 scripts/multiwfn_esp_pack.py "donor_a opt.fchk" --prefix donor_a --rho-iso 0.001 --nproc 8
```
