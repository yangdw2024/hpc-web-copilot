#!/bin/bash
# ==============================================================================
# probe_cluster.sh - 通用高校 HPC 集群 100% 只读指纹探针
# 特点:
#   - 纯只读：绝不新建、修改、删除任何文件，绝不提交任何作业
#   - 自动识别：操作系统、登录节点、存储挂载、调度器、分区/节点拓扑、配额、已装软件
#   - 末尾自动打印一份可直接改写使用的 hpc_profile.env 初稿
# 用法: bash probe_cluster.sh
# ==============================================================================

set -uo pipefail

echo "========================================================================"
echo "  HPC Cluster Read-Only Fingerprint Probe"
echo "  Time: $(date '+%Y-%m-%d %H:%M:%S %Z') | Host: $(hostname) | User: $(whoami)"
echo "========================================================================"

echo ""
echo "=== [1] LOGIN NODE & OS ==="
uname -a
grep -E '^(NAME|VERSION|PRETTY_NAME)=' /etc/os-release 2>/dev/null || true
lscpu 2>/dev/null | grep -E 'Model name|Architecture|CPU\(s\):|Socket|Core\(s\)' || true
free -h 2>/dev/null || true

echo ""
echo "=== [2] USER & WORKSPACE ==="
id
echo "HOME=${HOME} | PWD=$(pwd)"

echo ""
echo "=== [3] STORAGE & FILESYSTEMS ==="
df -hT 2>/dev/null | grep -vE 'tmpfs|devtmpfs|overlay|squashfs' || df -h

echo ""
echo "=== [4] SCHEDULER DETECTION ==="
SCHED="unknown"
if command -v sinfo >/dev/null 2>&1; then
    SCHED="slurm"
    echo "Detected: Slurm ($(sinfo --version 2>/dev/null || true))"
    echo "--- Partitions ---"
    sinfo -o "%16P %6a %12l %5D %8t %16C %8m %10G %N" || true
    echo "--- User Associations / Quotas ---"
    sacctmgr show assoc where user="$(whoami)" format=Account,User,Partition,GrpTRES,MaxTRES,MaxJobs,QOS -P 2>/dev/null || echo "(sacctmgr unavailable)"
    echo "--- Queue Privacy Check ---"
    visible_jobs=$(squeue -h 2>/dev/null | wc -l || echo 0)
    my_jobs=$(squeue -u "$(whoami)" -h 2>/dev/null | wc -l || echo 0)
    echo "Visible jobs in squeue: $visible_jobs (mine: $my_jobs)"
elif command -v qstat >/dev/null 2>&1; then
    SCHED="pbs_or_sge"
    echo "Detected: PBS/Torque or SGE (qstat present)"
    qstat -Q 2>/dev/null || qstat -g c 2>/dev/null || true
elif command -v bqueues >/dev/null 2>&1; then
    SCHED="lsf"
    echo "Detected: IBM LSF"
    bqueues 2>/dev/null || true
else
    echo "No Slurm/PBS/SGE/LSF command detected in PATH."
fi

echo ""
echo "=== [5] SOFTWARE DISCOVERY ==="
for dir in /public/software/apps /opt/apps /opt/software /apps /software /usr/local/apps; do
    if [[ -d "$dir" ]]; then
        echo "--- Directory: $dir ---"
        find "$dir" -maxdepth 1 -mindepth 1 -printf '%f\n' 2>/dev/null | head -n 60 || true
    fi
done
if command -v module >/dev/null 2>&1 || declare -F module >/dev/null 2>&1; then
    echo "--- module avail (first 40 lines) ---"
    module avail 2>&1 | head -n 40 || true
fi
for bin in g16 g09 orca gmx_mpi gmx vasp_std cp2k.psmp lmp python3 conda; do
    p=$(command -v "$bin" 2>/dev/null || true)
    [[ -n "$p" ]] && echo "PATH binary: $bin -> $p"
done

echo ""
echo "=== [6] SUGGESTED STARTER hpc_profile.env (REVIEW BEFORE SAVING) ==="
DEF_PART=""
if [[ "$SCHED" == "slurm" ]]; then
    DEF_PART=$(sinfo -h -o "%P" 2>/dev/null | grep '\*' | tr -d '*' | head -n1 || true)
    [[ -z "$DEF_PART" ]] && DEF_PART=$(sinfo -h -o "%P" 2>/dev/null | head -n1 || true)
fi
cat << EOF
CLUSTER_NAME="$(hostname)_hpc"
JOB_PREFIX="$(whoami)"
ALLOWED_WORKDIR="$(pwd)"
DEFAULT_PARTITION="${DEF_PART:-normal}"
ALLOWED_NODES=""
EXCLUDE_NODES=""
DEFAULT_WALLTIME="720:00:00"
MAX_CPUS_SAFE=64
MAX_MEM_GB_SAFE=240
SCRATCH_MODE="tmp"
SCRATCH_ROOT="/tmp"
EOF
echo "========================================================================"
