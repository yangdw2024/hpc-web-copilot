#!/bin/bash
# ==============================================================================
# lammps_sub.sh - 通用 Profile 驱动 LAMMPS 提交脚本
# 用法: bash lammps_sub.sh <in.xxx> [核数] [内存G] [auto|节点名] [--dry-run]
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

IN_FILE="$1"
NCORES="${2:-$LAMMPS_DEFAULT_CORES}"
MEM_GB="${3:-$LAMMPS_DEFAULT_MEM_GB}"
TARGET_NODE="${4:-auto}"
DRY_RUN="${5:-}"

[[ ! -f "$IN_FILE" ]] && { echo "[ERROR] 找不到 LAMMPS 输入文件: $IN_FILE" >&2; exit 1; }
sed -i 's/\r$//' "$IN_FILE"

hpc_check_limits "$NCORES" "$MEM_GB"
NODE_DIRECTIVES="$(hpc_build_node_directives "$TARGET_NODE")"

TAG="${IN_FILE//./_}"
SLURM_FILE="${TAG}_lmp.slurm"
JOB_NAME="${JOB_PREFIX}_lmp_${TAG}"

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

${LAMMPS_ENV_CMD}
export OMP_NUM_THREADS=\${SLURM_CPUS_PER_TASK:-1}

cd "\$SLURM_SUBMIT_DIR" || exit 1
echo "Starting LAMMPS on \$(hostname) at \$(date)" >> "\${SLURM_JOB_ID}.log"
${LAMMPS_MPI_LAUNCHER} ${LAMMPS_BIN} < "${IN_FILE}" >lmp.out 2>lmp.err
LMP_EXIT=\$?
echo "Finished LAMMPS (exit=\$LMP_EXIT) on \$(hostname) at \$(date)" >> "\${SLURM_JOB_ID}.log"
exit \$LMP_EXIT
EOF
} > "$SLURM_FILE"

chmod +x "$SLURM_FILE"
if [[ "$DRY_RUN" == "--dry-run" ]]; then
    echo "[DRY-RUN] 已生成 LAMMPS 脚本 $SLURM_FILE（未提交）。"
else
    echo "[SUBMIT] 提交 LAMMPS: $SLURM_FILE (${NCORES}C/${MEM_GB}G, node=${TARGET_NODE})"
    sbatch "$SLURM_FILE"
fi
