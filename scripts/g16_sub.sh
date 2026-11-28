#!/bin/bash
# ==============================================================================
# g16_sub.sh - 通用 Profile 驱动 Gaussian 16 安全提交脚本
# 用法:
#   bash g16_sub.sh <input.gjf> [核数] [内存G] [auto|节点名] [--dry-run]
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

GJF_FILE="$1"
NCORES="${2:-$G16_DEFAULT_CORES}"
MEM_GB="${3:-$G16_DEFAULT_MEM_GB}"
TARGET_NODE="${4:-auto}"
DRY_RUN="${5:-}"

if [[ ! -f "$GJF_FILE" ]]; then
    echo "[ERROR] 找不到输入文件: $GJF_FILE" >&2
    exit 1
fi
if [[ "$GJF_FILE" != *.gjf && "$GJF_FILE" != *.com ]]; then
    echo "[ERROR] 输入文件扩展名应为 .gjf 或 .com: $GJF_FILE" >&2
    exit 1
fi

hpc_check_limits "$NCORES" "$MEM_GB"
NODE_DIRECTIVES="$(hpc_build_node_directives "$TARGET_NODE")"

# 自动清理 Windows \r 并补齐末尾空行
sed -i 's/\r$//' "$GJF_FILE"
if [[ -n "$(tail -n 1 "$GJF_FILE")" ]]; then
    printf '\n\n' >> "$GJF_FILE"
    echo "[INFO] 已自动为 $GJF_FILE 补齐末尾空行。"
fi

# 校对 .gjf 内部 %nprocshared 与 %mem
gjf_nproc=$(grep -iE '^%nprocshared=' "$GJF_FILE" | head -n1 | cut -d= -f2 | tr -d '[:space:]' || true)
gjf_mem=$(grep -iE '^%mem=' "$GJF_FILE" | head -n1 | cut -d= -f2 | tr -d '[:space:]' || true)
if [[ -n "$gjf_nproc" && "$gjf_nproc" != "$NCORES" ]]; then
    echo "[WARN] $GJF_FILE 中 %nprocshared=$gjf_nproc 与申请核数 $NCORES 不一致！"
fi
if [[ -n "$gjf_mem" ]]; then
    echo "[INFO] 输入文件设置: %nprocshared=${gjf_nproc:-未指定}, %mem=$gjf_mem (Slurm --mem=${MEM_GB}G，建议 %mem 约为 --mem 的 80%)"
fi

JOB_BASE="${GJF_FILE%.*}"
SLURM_FILE="${JOB_BASE}.slurm"
JOB_NAME="${JOB_PREFIX}_${JOB_BASE}"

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

INPUT_GJF="${GJF_FILE}"
JOB_BASE="${JOB_BASE}"

ulimit -d unlimited
ulimit -s unlimited
ulimit -t unlimited
ulimit -v unlimited

export SLURM_EXPORT_ENV=ALL
export OMP_NUM_THREADS=\${SLURM_CPUS_PER_TASK:-1}
${G16_ENV_CMD}

cd "\$SLURM_SUBMIT_DIR" || exit 1
EOF

if [[ "$SCRATCH_MODE" == "tmp" ]]; then
cat << EOF
APP_RUNDIR="${SCRATCH_ROOT}/\$(whoami).\${SLURM_JOB_ID}"
mkdir -p "\$APP_RUNDIR"
export GAUSS_SCRDIR="\$APP_RUNDIR"

cleanup() {
    cp -f "\$APP_RUNDIR/\${JOB_BASE}.log" "\$SLURM_SUBMIT_DIR/" 2>/dev/null || true
    cp -f "\$APP_RUNDIR"/*.chk "\$SLURM_SUBMIT_DIR/" 2>/dev/null || true
    cp -f "\$APP_RUNDIR"/*.fchk "\$SLURM_SUBMIT_DIR/" 2>/dev/null || true
    cp -f "\$APP_RUNDIR/\${SLURM_JOB_ID}.log" "\$SLURM_SUBMIT_DIR/" 2>/dev/null || true
    rm -rf "\$APP_RUNDIR"
}
trap cleanup EXIT

cp -f "\$SLURM_SUBMIT_DIR/\$INPUT_GJF" "\$APP_RUNDIR/"
cp -f "\$SLURM_SUBMIT_DIR"/*.chk "\$APP_RUNDIR/" 2>/dev/null || true
cd "\$APP_RUNDIR" || exit 1
EOF
else
cat << EOF
export GAUSS_SCRDIR="${SCRATCH_ROOT}/\$(whoami).\${SLURM_JOB_ID}"
mkdir -p "\$GAUSS_SCRDIR"
trap 'rm -rf "\$GAUSS_SCRDIR"' EXIT
EOF
fi

cat << EOF

echo "Starting ${G16_CMD} at \$(hostname) on: \$(date)" >> "\${SLURM_JOB_ID}.log"
${G16_CMD} < "\$INPUT_GJF" > "\${JOB_BASE}.log" 2>&1
G16_EXIT=\$?

if [ \$G16_EXIT -eq 0 ] && [ -f "\${JOB_BASE}.chk" ] && command -v formchk >/dev/null 2>&1; then
    formchk ${G16_FORMCHK_FLAGS} "\${JOB_BASE}.chk" "\${JOB_BASE}.fchk"
fi

echo "Finished ${G16_CMD} (exit=\$G16_EXIT) at \$(hostname) on: \$(date)" >> "\${SLURM_JOB_ID}.log"
exit \$G16_EXIT
EOF
} > "$SLURM_FILE"

chmod +x "$SLURM_FILE"

if [[ "$DRY_RUN" == "--dry-run" ]]; then
    echo "[DRY-RUN] 已生成 $SLURM_FILE (Cluster=${CLUSTER_NAME}, Part=${DEFAULT_PARTITION}, ${NCORES}C/${MEM_GB}G, node=${TARGET_NODE})"
else
    echo "[SUBMIT] 提交 $SLURM_FILE (Job=${JOB_NAME}, Part=${DEFAULT_PARTITION}, ${NCORES}C/${MEM_GB}G, node=${TARGET_NODE})"
    sbatch "$SLURM_FILE"
fi
