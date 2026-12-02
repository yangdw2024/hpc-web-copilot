#!/bin/bash
# ==============================================================================
# vasp_sub.sh - 通用 Profile 驱动 VASP 提交脚本（支持多版本与 std/gam/ncl）
# 用法: bash vasp_sub.sh [核数] [内存G] [版本名] [vasp_std|vasp_gam|vasp_ncl] [auto|节点名] [--dry-run]
# ==============================================================================

set -euo pipefail

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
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

NCORES="${POS_ARGS[0]:-$VASP_DEFAULT_CORES}"
MEM_RAW="${POS_ARGS[1]:-$VASP_DEFAULT_MEM_GB}"
VASP_VER="${POS_ARGS[2]:-$VASP_DEFAULT_VER}"
VASP_BIN="${POS_ARGS[3]:-vasp_std}"
TARGET_NODE="${POS_ARGS[4]:-auto}"

hpc_validate_pos_int "核数" "$NCORES"
MEM_GB="$(hpc_parse_mem_gb "$MEM_RAW")"

for req in INCAR POSCAR POTCAR; do
    [[ ! -f "$req" ]] && { echo "[ERROR] 当前目录缺少必需文件: $req" >&2; exit 1; }
done
[[ ! -f "KPOINTS" ]] && echo "[WARN] 未找到 KPOINTS（若使用 KSPACING 可忽略）。"

case "$VASP_BIN" in
    vasp_std|vasp_gam|vasp_ncl) ;;
    *) echo "[ERROR] 程序名仅支持 vasp_std / vasp_gam / vasp_ncl" >&2; exit 1 ;;
esac

hpc_check_limits "$NCORES" "$MEM_GB"
NODE_DIRECTIVES="$(hpc_build_node_directives "$TARGET_NODE")"

ENV_LINE="$VASP_ENV_CMD"
if [[ -z "$ENV_LINE" && -n "$VASP_APPS_ROOT" ]]; then
    ENV_LINE="source \"${VASP_APPS_ROOT%/}/${VASP_VER}/setup.sh\""
fi

DIR_TAG="$(basename "$(pwd)")"
SLURM_FILE="run_vasp.slurm"
JOB_NAME="$(hpc_sanitize_job_name "${JOB_PREFIX}_vasp_${DIR_TAG}")"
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

ulimit -d unlimited
ulimit -s unlimited
ulimit -t unlimited
ulimit -v unlimited

${ENV_LINE}
export OMP_NUM_THREADS=\${SLURM_CPUS_PER_TASK:-1}

cd "\$SLURM_SUBMIT_DIR" || exit 1
echo "Starting VASP (${VASP_VER}/${VASP_BIN}) on \$(hostname) at \$(date)" >> "\${SLURM_JOB_ID}.log"
${VASP_MPI_LAUNCHER} ${VASP_BIN} 1>vasp.out 2>vasp.err
VASP_EXIT=\$?
echo "Finished VASP (exit=\$VASP_EXIT) on \$(hostname) at \$(date)" >> "\${SLURM_JOB_ID}.log"
exit \$VASP_EXIT
EOF
} > "$SLURM_FILE"

chmod +x "$SLURM_FILE"
if [[ "$DRY_RUN" == "--dry-run" ]]; then
    echo "[DRY-RUN] 已生成 VASP 脚本 $SLURM_FILE（未提交）。"
else
    echo "[SUBMIT] 提交 VASP (${VASP_VER}/${VASP_BIN}): ${NCORES}C/${MEM_GB}G, node=${TARGET_NODE}"
    sbatch "$SLURM_FILE"
fi
