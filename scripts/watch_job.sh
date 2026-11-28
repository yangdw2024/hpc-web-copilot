#!/bin/bash
# ==============================================================================
# watch_job.sh - 通用计算节点 /tmp 暂存日志实时透视脚本（兼容 pam_slurm_adopt）
# 用法:
#   bash watch_job.sh             # 自动查看第一个 RUNNING 作业的最新进度快照
#   bash watch_job.sh <JobID>     # 查看指定 JobID 的快照
#   bash watch_job.sh <JobID> -f  # 实时 tail -f 滚动追踪（Ctrl+C 退出，不中断计算）
# ==============================================================================

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "${SCRIPT_DIR}/hpc_common.sh"
hpc_load_profile "$SCRIPT_DIR"

USER_NAME="$(whoami)"
JOB_ID="${1:-}"
FOLLOW_MODE="${2:-}"

if [[ "$JOB_ID" == "-f" ]]; then
    FOLLOW_MODE="-f"
    JOB_ID=""
fi

if [[ -z "$JOB_ID" ]]; then
    JOB_ID=$(squeue -u "$USER_NAME" -t RUNNING -h -o "%i" | head -n1 | tr -d '[:space:]')
    if [[ -z "$JOB_ID" ]]; then
        echo "[INFO] 当前账号 ($USER_NAME) 没有处于 RUNNING 状态的作业。"
        squeue -u "$USER_NAME" -o "%.10i %.20j %.12T %.4C %.8m %.9M %.12R"
        exit 0
    fi
fi

NODE=$(squeue -j "$JOB_ID" -h -o "%N" 2>/dev/null | head -n1 | tr -d '[:space:]')
STATE=$(squeue -j "$JOB_ID" -h -o "%T" 2>/dev/null | head -n1 | tr -d '[:space:]')

if [[ "$STATE" != "RUNNING" || -z "$NODE" ]]; then
    echo "[INFO] Job $JOB_ID 当前状态为 ${STATE:-不存在}，尚未进入 RUNNING（pam_slurm_adopt 仅允许登录运行中的节点）。"
    exit 0
fi

TMP_DIR="${SCRATCH_ROOT}/${USER_NAME}.${JOB_ID}"
echo "========================================================================"
echo "  JobID: $JOB_ID | Node: $NODE | Remote Scratch: $TMP_DIR"
echo "========================================================================"

if [[ "$FOLLOW_MODE" == "-f" ]]; then
    echo "[LIVE] 正在实时追踪日志（按 Ctrl+C 退出查看，绝不会中断计算）..."
    ssh -t "$NODE" "ls -lh '$TMP_DIR'; LOG=\$(ls -t '$TMP_DIR'/*.log '$TMP_DIR'/*.out 2>/dev/null | grep -v '/${JOB_ID}\.log$' | head -n1); echo '--- Tailing:' \$LOG; tail -f \"\$LOG\""
else
    ssh "$NODE" "
        echo '[1] 暂存目录文件:'
        ls -lh '$TMP_DIR' 2>/dev/null || { echo '暂存目录不存在（作业可能使用直写模式）'; exit 0; }
        LOG=\$(ls -t '$TMP_DIR'/*.log '$TMP_DIR'/*.out 2>/dev/null | grep -v '/${JOB_ID}\.log\$' | head -n1)
        if [[ -n \"\$LOG\" ]]; then
            echo ''
            echo '[2] 关键收敛/状态行 (最近 10 条):'
            grep -E 'SCF Done|Maximum Force|RMS     Force|Maximum Displacement|Converged|Stationary point|Normal termination|Error termination|ORCA TERMINATED|FINAL SINGLE POINT ENERGY' \"\$LOG\" | tail -n 10
            echo ''
            echo '[3] 日志末尾 20 行:'
            tail -n 20 \"\$LOG\"
        else
            echo '[INFO] 暂未发现主 .log / .out 文件。'
        fi
    "
fi
