#!/bin/bash
# ==============================================================================
# chk2fchk.sh - 通用安全批量 .chk 转 .fchk 作业生成与提交脚本
# 用法: bash chk2fchk.sh [auto|节点名] [--dry-run]
# ==============================================================================

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "${SCRIPT_DIR}/hpc_common.sh"
hpc_load_profile "$SCRIPT_DIR"
hpc_check_workdir

TARGET_NODE="${1:-auto}"
DRY_RUN="${2:-}"
NODE_DIRECTIVES="$(hpc_build_node_directives "$TARGET_NODE")"
SLURM_FILE="chk2fchk_batch.slurm"

{
cat << EOF
#!/bin/bash
#SBATCH -J "${JOB_PREFIX}_chk2fchk"
#SBATCH -p ${DEFAULT_PARTITION}
#SBATCH --nodes=1
#SBATCH --ntasks-per-node=${CHK_DEFAULT_CORES}
#SBATCH --cpus-per-task=1
#SBATCH --mem=${CHK_DEFAULT_MEM_GB}G
#SBATCH --time=24:00:00
EOF
[[ -n "$NODE_DIRECTIVES" ]] && printf '%s\n' "$NODE_DIRECTIVES"
cat << EOF
#SBATCH -o chk2fchk-%j.out
#SBATCH -e chk2fchk-%j.err

ulimit -d unlimited
ulimit -s unlimited
ulimit -t unlimited
ulimit -v unlimited

export SLURM_EXPORT_ENV=ALL
export OMP_NUM_THREADS=1
${G16_ENV_CMD}
export GAUSS_MEMDEF=$(( CHK_DEFAULT_MEM_GB * 80 / 100 ))GB

cd "\$SLURM_SUBMIT_DIR" || exit 1
shopt -s nullglob
chk_files=(*.chk)
shopt -u nullglob

if (( \${#chk_files[@]} == 0 )); then
    echo "[INFO] 当前目录无 .chk 文件。"
    exit 0
fi

for f in "\${chk_files[@]}"; do
    out="\${f%.chk}.fchk"
    if [[ -f "\$out" ]]; then
        echo "[SKIP] \$out 已存在。"
        continue
    fi
    echo "[RUN] formchk ${G16_FORMCHK_FLAGS} \$f -> \$out"
    formchk ${G16_FORMCHK_FLAGS} "\$f" "\$out"
done
echo "[DONE] 全部转换完成。"
EOF
} > "$SLURM_FILE"

chmod +x "$SLURM_FILE"
if [[ "$DRY_RUN" == "--dry-run" ]]; then
    echo "[DRY-RUN] 已生成 $SLURM_FILE（未提交）。"
else
    sbatch "$SLURM_FILE"
fi
