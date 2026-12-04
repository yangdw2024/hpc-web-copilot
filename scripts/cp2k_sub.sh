#!/bin/bash
# ==============================================================================
# cp2k_sub.sh - 通用 Profile 驱动 CP2K 提交脚本（支持 /tmp 高速暂存与 trap 回收）
# 用法: bash cp2k_sub.sh <input.inp> [核数] [内存G] [auto|节点名] [--dry-run]
# ==============================================================================

set -euo pipefail

if [[ $# -lt 1 || "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
    grep '^# ' "$0" | sed 's/^# //'
    exit 0
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=hpc_common.sh
source "${SCRIPT_DIR}/hpc_common.sh"
hpc_load_profile "$SCRIPT_DIR"
hpc_check_workdir

DRY_RUN=""
POS_ARGS=()
for arg in "$@"; do
    if [[ "$arg" == "--dry-run" ]]; then
        DRY_RUN="--dry-run"
    else
        POS_ARGS+=("$arg")
    fi
done

INP_FILE="${POS_ARGS[0]:-}"
NCORES="${POS_ARGS[1]:-$CP2K_DEFAULT_CORES}"
MEM_RAW="${POS_ARGS[2]:-$CP2K_DEFAULT_MEM_GB}"
TARGET_NODE="${POS_ARGS[3]:-auto}"

[[ -z "$INP_FILE" || ! -f "$INP_FILE" ]] && { echo "[ERROR] 找不到 CP2K 输入文件: $INP_FILE" >&2; exit 1; }
hpc_validate_pos_int "核数" "$NCORES"
MEM_GB="$(hpc_parse_mem_gb "$MEM_RAW")"
[[ "$DRY_RUN" != "--dry-run" ]] && hpc_strip_crlf "$INP_FILE"

hpc_check_limits "$NCORES" "$MEM_GB"
NODE_DIRECTIVES="$(hpc_build_node_directives "$TARGET_NODE")"

INP_DIR="$(cd "$(dirname "$INP_FILE")" && pwd -P)"
INP_NAME="$(basename "$INP_FILE")"
JOB_BASE="${INP_NAME%.*}"
SAFE_TAG="$(hpc_sanitize_job_name "$JOB_BASE")"
SLURM_FILE="${INP_DIR}/${JOB_BASE}_cp2k.slurm"
JOB_NAME="$(hpc_sanitize_job_name "${JOB_PREFIX}_cp2k_${SAFE_TAG}")"
LOGIN_GUARD="$(hpc_login_node_guard_snippet)"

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

${LOGIN_GUARD}

export FullNameInputFile="${INP_NAME}"
JOB_BASE="${JOB_BASE}"

ulimit -d unlimited
ulimit -s unlimited
ulimit -t unlimited
ulimit -v unlimited

export SLURM_EXPORT_ENV=ALL
export OMP_NUM_THREADS=\${SLURM_CPUS_PER_TASK:-1}
${CP2K_ENV_CMD}

cd "\${SLURM_SUBMIT_DIR:-${INP_DIR}}" || exit 1
SUBMIT_DIR="\$(pwd -P)"
EOF

if [[ "$SCRATCH_MODE" == "tmp" ]]; then
cat << EOF
APP_RUNDIR="${SCRATCH_ROOT}/\$(whoami).\${SLURM_JOB_ID}"
mkdir -p "\$APP_RUNDIR"

cleanup() {
    cp -fr "\$APP_RUNDIR"/* "\$SUBMIT_DIR/" 2>/dev/null || true
    rm -rf "\$APP_RUNDIR"
}
trap cleanup EXIT

cp -r "\$SUBMIT_DIR"/* "\$APP_RUNDIR/"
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
    (cd "$INP_DIR" && sbatch "$(basename "$SLURM_FILE")")
fi
