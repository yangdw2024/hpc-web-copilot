#!/bin/bash
# ==============================================================================
# cp2k_sub.sh - 通用 Profile 驱动 CP2K 提交脚本（支持 /tmp 高速暂存与 trap 回收）
# 用法: bash cp2k_sub.sh <input.inp> [核数] [内存G] [auto|节点名] [--dry-run]
# ==============================================================================

set -euo pipefail

if [[ $# -lt 1 || "$1" == "-h" || "$1" == "--help" ]]; then
    grep '^# ' "$0" | sed 's/^# //'
    exit 0
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "${SCRIPT_DIR}/hpc_common.sh"
hpc_load_profile "$SCRIPT_DIR"
hpc_check_workdir

INP_FILE="$1"
NCORES="${2:-$CP2K_DEFAULT_CORES}"
MEM_GB="${3:-$CP2K_DEFAULT_MEM_GB}"
TARGET_NODE="${4:-auto}"
DRY_RUN="${5:-}"

[[ ! -f "$INP_FILE" ]] && { echo "[ERROR] 找不到 CP2K 输入文件: $INP_FILE" >&2; exit 1; }
sed -i 's/\r$//' "$INP_FILE"

hpc_check_limits "$NCORES" "$MEM_GB"
NODE_DIRECTIVES="$(hpc_build_node_directives "$TARGET_NODE")"

JOB_BASE="${INP_FILE%.*}"
SLURM_FILE="${JOB_BASE}_cp2k.slurm"
JOB_NAME="${JOB_PREFIX}_cp2k_${JOB_BASE}"

{
cat << EOF
#!/bin/bash
#SBATCH -J "${JOB_NAME}"
#SBATCH -p ${DEFAULT_PARTITION}
#SBATCH --nodes=1
#SBATCH --ntasks-per-node=${NCORES}
#SBATCH --cpus-per-task=1
#SBATCH --mem=${MEM_GB}G
#SBATCH --time=${DEFAULT_WALLTIME}
EOF
[[ -n "$NODE_DIRECTIVES" ]] && printf '%s\n' "$NODE_DIRECTIVES"
cat << EOF
#SBATCH -o %j.out
#SBATCH -e %j.err

export FullNameInputFile="${INP_FILE}"
JOB_BASE="${JOB_BASE}"

ulimit -d unlimited
ulimit -s unlimited
ulimit -t unlimited
ulimit -v unlimited

export SLURM_EXPORT_ENV=ALL
export OMP_NUM_THREADS=\${SLURM_CPUS_PER_TASK:-1}
${CP2K_ENV_CMD}

cd "\$SLURM_SUBMIT_DIR" || exit 1
EOF

if [[ "$SCRATCH_MODE" == "tmp" ]]; then
cat << EOF
APP_RUNDIR="${SCRATCH_ROOT}/\$(whoami).\${SLURM_JOB_ID}"
mkdir -p "\$APP_RUNDIR"

cleanup() {
    cp -fr "\$APP_RUNDIR"/* "\$SLURM_SUBMIT_DIR/" 2>/dev/null || true
    rm -rf "\$APP_RUNDIR"
}
trap cleanup EXIT

cp -r "\$SLURM_SUBMIT_DIR"/* "\$APP_RUNDIR/"
cd "\$APP_RUNDIR" || exit 1
EOF
fi

cat << EOF
echo "Starting CP2K at \$(hostname) on: \$(date)" >> "\${SLURM_JOB_ID}.log"
${CP2K_RUNNER} "\${FullNameInputFile}" 1>"\${JOB_BASE}.out" 2>"\${JOB_BASE}.err"
CP2K_EXIT=\$?
echo "Finished CP2K (exit=\$CP2K_EXIT) at \$(hostname) on: \$(date)" >> "\${SLURM_JOB_ID}.log"
exit \$CP2K_EXIT
EOF
} > "$SLURM_FILE"

chmod +x "$SLURM_FILE"
if [[ "$DRY_RUN" == "--dry-run" ]]; then
    echo "[DRY-RUN] 已生成 CP2K 脚本 $SLURM_FILE（未提交）。"
else
    echo "[SUBMIT] 提交 CP2K: $SLURM_FILE (${NCORES}C/${MEM_GB}G, node=${TARGET_NODE})"
    sbatch "$SLURM_FILE"
fi
