#!/bin/bash
# ==============================================================================
# g16_batch.sh - 通用批量提交（自动分独立子文件夹，杜绝多任务互踩）
# 用法: bash g16_batch.sh [核数] [内存G] [auto|节点名] [--dry-run]
# ==============================================================================

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "${SCRIPT_DIR}/hpc_common.sh"
hpc_load_profile "$SCRIPT_DIR"
hpc_check_workdir

SUB_SCRIPT="${SCRIPT_DIR}/g16_sub.sh"
NCORES="${1:-$G16_DEFAULT_CORES}"
MEM_GB="${2:-$G16_DEFAULT_MEM_GB}"
TARGET_NODE="${3:-auto}"
DRY_RUN="${4:-}"

shopt -s nullglob
gjf_list=(*.gjf)
shopt -u nullglob

if (( ${#gjf_list[@]} == 0 )); then
    echo "[INFO] 当前目录 ($(pwd)) 下未发现 *.gjf 文件。"
    exit 0
fi

echo "发现 ${#gjf_list[@]} 个 .gjf 文件 -> Cluster=${CLUSTER_NAME}, ${NCORES}C/${MEM_GB}G, node=${TARGET_NODE} ${DRY_RUN}"

for gjf in "${gjf_list[@]}"; do
    base="${gjf%.gjf}"
    mkdir -p "$base"
    mv -f "$gjf" "$base/"
    [[ -f "${base}.chk" ]] && mv -f "${base}.chk" "$base/"
    (
        cd "$base"
        bash "$SUB_SCRIPT" "$gjf" "$NCORES" "$MEM_GB" "$TARGET_NODE" "$DRY_RUN"
    )
done
echo "批量处理完成。"
