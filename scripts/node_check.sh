#!/bin/bash
# ==============================================================================
# node_check.sh - 通用 Slurm 目标节点真实余量探针（绕过 PrivateData=jobs 限制）
# 用法: bash node_check.sh [节点1 节点2 ...]
#       不传参数时自动读取 hpc_profile.env 中的 ALLOWED_NODES，若为空则扫描默认分区所有节点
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

NODES=()
if (( $# > 0 )); then
    NODES=("$@")
elif [[ -n "$ALLOWED_NODES" ]]; then
    read -r -a NODES <<< "$ALLOWED_NODES"
else
    hostlist="$(sinfo -p "$DEFAULT_PARTITION" -h -o "%N" 2>/dev/null | tr '\n' ',' || true)"
    hostlist="${hostlist%,}"
    if [[ -n "$hostlist" ]]; then
        while IFS= read -r n; do
            [[ -n "$n" ]] && NODES+=("$n")
        done < <(scontrol show hostnames "$hostlist" 2>/dev/null || true)
    fi
fi

echo "================================================================================"
echo "  Cluster: ${CLUSTER_NAME} | Partition: ${DEFAULT_PARTITION} | Profile: ${HPC_PROFILE_LOADED}"
echo "  Time: $(date '+%Y-%m-%d %H:%M:%S') | Safe Limit: ${MAX_CPUS_SAFE}C / ${MAX_MEM_GB_SAFE}G | Exclude: ${EXCLUDE_NODES:-none}"
echo "================================================================================"
printf "%-12s %-10s %8s %8s %8s %8s %10s %10s %10s\n" \
    "NODE" "STATE" "CPU_TOT" "CPU_USE" "CPU_FREE" "CPULOAD" "MEM_TOT_G" "MEM_USE_G" "MEM_FREE_G"
echo "--------------------------------------------------------------------------------"

if (( ${#NODES[@]} == 0 )); then
    echo "(未探测到可用节点，请检查 DEFAULT_PARTITION=${DEFAULT_PARTITION} 或传入节点名)"
else
    for node in "${NODES[@]}"; do
        info=$(scontrol show node "$node" 2>/dev/null || true)
        if [[ -z "$info" ]]; then
            printf "%-12s %-10s\n" "$node" "NOT_FOUND"
            continue
        fi
        state=$(echo "$info" | grep -oE 'State=[^ ]+' | head -n1 | cut -d= -f2 || true)
        cpu_tot=$(echo "$info" | grep -oE 'CPUTot=[0-9]+' | head -n1 | cut -d= -f2 || true)
        cpu_use=$(echo "$info" | grep -oE 'CPUAlloc=[0-9]+' | head -n1 | cut -d= -f2 || true)
        cpu_load=$(echo "$info" | grep -oE 'CPULoad=[0-9.]+' | head -n1 | cut -d= -f2 || true)
        mem_tot_m=$(echo "$info" | grep -oE 'RealMemory=[0-9]+' | head -n1 | cut -d= -f2 || true)
        mem_use_m=$(echo "$info" | grep -oE 'AllocMem=[0-9]+' | head -n1 | cut -d= -f2 || true)

        cpu_tot=${cpu_tot:-0}
        cpu_use=${cpu_use:-0}
        cpu_free=$((cpu_tot - cpu_use))
        mem_tot_g=$(( ${mem_tot_m:-0} / 1024 ))
        mem_use_g=$(( ${mem_use_m:-0} / 1024 ))
        mem_free_g=$(( mem_tot_g - mem_use_g ))

        printf "%-12s %-10s %8d %8d %8d %8s %9dG %9dG %9dG\n" \
            "$node" "${state:-UNKNOWN}" "$cpu_tot" "$cpu_use" "$cpu_free" "${cpu_load:-N/A}" \
            "$mem_tot_g" "$mem_use_g" "$mem_free_g"
    done
fi

echo "--------------------------------------------------------------------------------"
echo "当前账号 ($(whoami)) 排队与运行作业:"
squeue -u "$(whoami)" -o "%.10i %.20j %.12T %.4C %.8m %.9M %.12R" 2>/dev/null || true
echo "================================================================================"
