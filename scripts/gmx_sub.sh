#!/bin/bash
# ==============================================================================
# gmx_sub.sh - 通用 Profile 驱动 GROMACS 提交脚本（自动断点续算 -cpi）
# 用法: bash gmx_sub.sh <deffnm前缀(不含.tpr)> [核数] [内存G] [auto|节点名] [--dry-run]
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

DEFFNM="${1%.tpr}"
NCORES="${2:-$GMX_DEFAULT_CORES}"
MEM_GB="${3:-$GMX_DEFAULT_MEM_GB}"
TARGET_NODE="${4:-auto}"
DRY_RUN="${5:-}"

[[ ! -f "${DEFFNM}.tpr" ]] && { echo "[ERROR] 找不到 ${DEFFNM}.tpr，请先用 grompp 生成。" >&2; exit 1; }

hpc_check_limits "$NCORES" "$MEM_GB"
NODE_DIRECTIVES="$(hpc_build_node_directives "$TARGET_NODE")"

SLURM_FILE="${DEFFNM}_gmx.slurm"
JOB_NAME="${JOB_PREFIX}_gmx_${DEFFNM}"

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

ulimit -d unlimited
ulimit -s unlimited
ulimit -t unlimited
ulimit -v unlimited

export SLURM_EXPORT_ENV=ALL
export OMP_NUM_THREADS=\${SLURM_CPUS_PER_TASK:-1}
${GMX_ENV_CMD}

cd "\$SLURM_SUBMIT_DIR" || exit 1
DEFFNM="${DEFFNM}"

echo "Starting GROMACS on \$(hostname) at \$(date)" >> "\${SLURM_JOB_ID}.log"
if [ -f "\${DEFFNM}.cpt" ]; then
    echo "[INFO] 检测到 \${DEFFNM}.cpt，执行断点续算 (-cpi)..." >> "\${SLURM_JOB_ID}.log"
    ${GMX_MPI_LAUNCHER} ${GMX_BIN} mdrun -v -deffnm "\${DEFFNM}" -cpi "\${DEFFNM}.cpt"
else
    ${GMX_MPI_LAUNCHER} ${GMX_BIN} mdrun -v -deffnm "\${DEFFNM}"
fi
GMX_EXIT=\$?
echo "Finished GROMACS (exit=\$GMX_EXIT) on \$(hostname) at \$(date)" >> "\${SLURM_JOB_ID}.log"
exit \$GMX_EXIT
EOF
} > "$SLURM_FILE"

chmod +x "$SLURM_FILE"
if [[ "$DRY_RUN" == "--dry-run" ]]; then
    echo "[DRY-RUN] 已生成 GROMACS 脚本 $SLURM_FILE（未提交）。"
else
    echo "[SUBMIT] 提交 GROMACS: $SLURM_FILE (${NCORES}C/${MEM_GB}G, node=${TARGET_NODE})"
    sbatch "$SLURM_FILE"
fi
