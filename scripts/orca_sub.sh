#!/bin/bash
# ==============================================================================
# orca_sub.sh - 通用 Profile 驱动 ORCA 提交脚本（/tmp 高速 + 自动导出 .molden.input）
# 用法: bash orca_sub.sh <input.inp> [核数] [内存G] [auto|节点名] [--dry-run]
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
NCORES="${POS_ARGS[1]:-$ORCA_DEFAULT_CORES}"
MEM_RAW="${POS_ARGS[2]:-$ORCA_DEFAULT_MEM_GB}"
TARGET_NODE="${POS_ARGS[3]:-auto}"

[[ -z "$INP_FILE" || ! -f "$INP_FILE" ]] && { echo "[ERROR] 找不到输入文件: $INP_FILE" >&2; exit 1; }
hpc_validate_pos_int "核数" "$NCORES"
MEM_GB="$(hpc_parse_mem_gb "$MEM_RAW")"
[[ "$DRY_RUN" != "--dry-run" ]] && hpc_strip_crlf "$INP_FILE"

pal_n=$(grep -iEo 'nprocs[[:space:]]+[0-9]+' "$INP_FILE" | head -n1 | awk '{print $2}' || true)
if [[ -n "$pal_n" && "$pal_n" -gt "$NCORES" ]]; then
    echo "[ERROR] $INP_FILE 中 %pal nprocs=$pal_n 大于申请核数 $NCORES！" >&2
    exit 1
fi

hpc_check_limits "$NCORES" "$MEM_GB"
NODE_DIRECTIVES="$(hpc_build_node_directives "$TARGET_NODE")"

INP_DIR="$(cd "$(dirname "$INP_FILE")" && pwd -P)"
INP_NAME="$(basename "$INP_FILE")"
JOB_BASE="${INP_NAME%.*}"
SAFE_TAG="$(hpc_sanitize_job_name "$JOB_BASE")"
SLURM_FILE="${INP_DIR}/${JOB_BASE}_orca.slurm"
JOB_NAME="$(hpc_sanitize_job_name "${JOB_PREFIX}_orca_${SAFE_TAG}")"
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

INPUT_INP="${INP_NAME}"
JOB_BASE="${JOB_BASE}"

export RSH_COMMAND="/usr/bin/ssh -x"
${ORCA_ENV_CMD}
export EXE="${ORCA_EXE}"
export ORCA_2MKL="${ORCA_2MKL_EXE}"

ulimit -d unlimited
ulimit -s unlimited
ulimit -t unlimited
ulimit -v unlimited

cd "\${SLURM_SUBMIT_DIR:-${INP_DIR}}" || exit 1
SUBMIT_DIR="\$(pwd -P)"
ORCA_SCRDIR="${SCRATCH_ROOT}/\$(whoami).\${SLURM_JOB_ID}"
mkdir -p "\$ORCA_SCRDIR"
export ORCA_SCRDIR

cleanup() {
    for ext in out gbw engrad xyz loc qro uno unso uco hess cis dat mp2nat nat scfp_fod scfp scfr nbo molden molden.input; do
        cp -f "\$ORCA_SCRDIR"/*."\${ext}" "\$SUBMIT_DIR/" 2>/dev/null || true
    done
    cp -f "\$ORCA_SCRDIR"/FILE.47 "\$ORCA_SCRDIR"/*_property.txt "\$ORCA_SCRDIR"/*spin* "\$SUBMIT_DIR/" 2>/dev/null || true
    rm -rf "\$ORCA_SCRDIR"
}
trap cleanup EXIT

cp -f "\$SUBMIT_DIR/\${JOB_BASE}"* "\$ORCA_SCRDIR/" 2>/dev/null || true
cp -f "\$SUBMIT_DIR"/*.xyz "\$ORCA_SCRDIR/" 2>/dev/null || true
cd "\$ORCA_SCRDIR" || exit 1

echo "Starting ORCA at \$(hostname) on: \$(date)" > "\${JOB_BASE}.time.txt"
"\$EXE" "\$INPUT_INP" > "\${JOB_BASE}.out" 2>&1
ORCA_EXIT=\$?

if [ \$ORCA_EXIT -eq 0 ] && [ -f "\${JOB_BASE}.gbw" ] && command -v "\$ORCA_2MKL" >/dev/null 2>&1; then
    "\$ORCA_2MKL" "\${JOB_BASE}" -molden >/dev/null 2>&1 || true
fi

echo "Finished ORCA (exit=\$ORCA_EXIT) at \$(hostname) on: \$(date)" >> "\${JOB_BASE}.time.txt"
cat "\${JOB_BASE}.time.txt" >> "\${JOB_BASE}.out"
exit \$ORCA_EXIT
EOF
} > "$SLURM_FILE"

chmod +x "$SLURM_FILE"
if [[ "$DRY_RUN" == "--dry-run" ]]; then
    echo "[DRY-RUN] 已生成 ORCA 脚本 $SLURM_FILE（未提交）。"
else
    echo "[SUBMIT] 提交 ORCA: $SLURM_FILE (${NCORES}C/${MEM_GB}G, node=${TARGET_NODE})"
    (cd "$INP_DIR" && sbatch "$(basename "$SLURM_FILE")")
fi
