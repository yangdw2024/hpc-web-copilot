#!/bin/bash
# ==============================================================================
# hpc_common.sh - 通用 Profile 加载器与安全护栏公共库（由各 *_sub.sh source）
# ==============================================================================
# shellcheck disable=SC2034

hpc_load_profile() {
    local caller_dir="$1"
    local prof=""
    if [[ -n "${HPC_PROFILE:-}" && -f "${HPC_PROFILE}" ]]; then
        prof="${HPC_PROFILE}"
    elif [[ -f "${caller_dir}/hpc_profile.env" ]]; then
        prof="${caller_dir}/hpc_profile.env"
    elif [[ -f "${HOME}/.hpc_profile.env" ]]; then
        prof="${HOME}/.hpc_profile.env"
    fi

    if [[ -n "$prof" ]]; then
        # shellcheck disable=SC1090
        source "$prof"
        HPC_PROFILE_LOADED="$prof"
    else
        echo "[WARN] 未找到 hpc_profile.env（可放脚本同目录、~/.hpc_profile.env 或通过 HPC_PROFILE 指定），将使用通用默认值。" >&2
        HPC_PROFILE_LOADED="(builtin-defaults)"
    fi

    # 通用兜底默认值（零特定学校硬编码）
    CLUSTER_NAME="${CLUSTER_NAME:-generic_slurm_hpc}"
    JOB_PREFIX="${JOB_PREFIX:-$(whoami)}"
    ALLOWED_WORKDIR="${ALLOWED_WORKDIR:-}"
    DEFAULT_PARTITION="${DEFAULT_PARTITION:-normal}"
    ALLOWED_NODES="${ALLOWED_NODES:-}"
    EXCLUDE_NODES="${EXCLUDE_NODES:-}"
    DEFAULT_WALLTIME="${DEFAULT_WALLTIME:-720:00:00}"
    MAX_CPUS_SAFE="${MAX_CPUS_SAFE:-64}"
    MAX_MEM_GB_SAFE="${MAX_MEM_GB_SAFE:-240}"
    EXTRA_SBATCH_OPTS="${EXTRA_SBATCH_OPTS:-}"
    SCRATCH_MODE="${SCRATCH_MODE:-tmp}"
    SCRATCH_ROOT="${SCRATCH_ROOT:-/tmp}"

    G16_ENV_CMD="${G16_ENV_CMD:-}"
    G16_CMD="${G16_CMD:-g16}"
    G16_FORMCHK_FLAGS="${G16_FORMCHK_FLAGS:--MS}"
    G16_DEFAULT_CORES="${G16_DEFAULT_CORES:-32}"
    G16_DEFAULT_MEM_GB="${G16_DEFAULT_MEM_GB:-120}"
    CHK_DEFAULT_CORES="${CHK_DEFAULT_CORES:-2}"
    CHK_DEFAULT_MEM_GB="${CHK_DEFAULT_MEM_GB:-60}"

    ORCA_ENV_CMD="${ORCA_ENV_CMD:-}"
    ORCA_EXE="${ORCA_EXE:-orca}"
    ORCA_2MKL_EXE="${ORCA_2MKL_EXE:-orca_2mkl}"
    ORCA_DEFAULT_CORES="${ORCA_DEFAULT_CORES:-24}"
    ORCA_DEFAULT_MEM_GB="${ORCA_DEFAULT_MEM_GB:-96}"

    GMX_ENV_CMD="${GMX_ENV_CMD:-}"
    GMX_BIN="${GMX_BIN:-gmx_mpi}"
    GMX_MPI_LAUNCHER="${GMX_MPI_LAUNCHER:-srun --mpi=pmi2}"
    GMX_DEFAULT_CORES="${GMX_DEFAULT_CORES:-32}"
    GMX_DEFAULT_MEM_GB="${GMX_DEFAULT_MEM_GB:-64}"

    VASP_APPS_ROOT="${VASP_APPS_ROOT:-}"
    VASP_DEFAULT_VER="${VASP_DEFAULT_VER:-vasp}"
    VASP_ENV_CMD="${VASP_ENV_CMD:-}"
    VASP_MPI_LAUNCHER="${VASP_MPI_LAUNCHER:-srun --mpi=pmi2}"
    VASP_DEFAULT_CORES="${VASP_DEFAULT_CORES:-48}"
    VASP_DEFAULT_MEM_GB="${VASP_DEFAULT_MEM_GB:-180}"

    CP2K_ENV_CMD="${CP2K_ENV_CMD:-}"
    CP2K_RUNNER="${CP2K_RUNNER:-srun --mpi=pmi2 cp2k.psmp}"
    CP2K_DEFAULT_CORES="${CP2K_DEFAULT_CORES:-48}"
    CP2K_DEFAULT_MEM_GB="${CP2K_DEFAULT_MEM_GB:-180}"

    LAMMPS_ENV_CMD="${LAMMPS_ENV_CMD:-}"
    LAMMPS_BIN="${LAMMPS_BIN:-lmp}"
    LAMMPS_MPI_LAUNCHER="${LAMMPS_MPI_LAUNCHER:-srun --mpi=pmi2}"
    LAMMPS_DEFAULT_CORES="${LAMMPS_DEFAULT_CORES:-32}"
    LAMMPS_DEFAULT_MEM_GB="${LAMMPS_DEFAULT_MEM_GB:-64}"
}

hpc_sanitize_job_name() {
    local raw="$1"
    local clean
    clean="$(printf '%s' "$raw" | tr -c 'A-Za-z0-9._-' '_')"
    clean="${clean#_}"
    clean="${clean%_}"
    if [[ -z "$clean" ]]; then
        clean="job"
    elif [[ "$clean" =~ ^[0-9] ]]; then
        clean="j_${clean}"
    fi
    printf '%s' "${clean:0:64}"
}

hpc_parse_mem_gb() {
    local val="${1:-}"
    val="${val%[Gg][Bb]}"
    val="${val%[Gg]}"
    if ! [[ "$val" =~ ^[0-9]+$ ]] || (( val < 1 )); then
        echo "[ERROR] 内存参数必须为正整数 (GB)，例如 64 或 64G，当前: '${1:-}'" >&2
        exit 1
    fi
    printf '%s' "$val"
}

hpc_validate_pos_int() {
    local name="$1"
    local val="${2:-}"
    if ! [[ "$val" =~ ^[0-9]+$ ]] || (( val < 1 )); then
        echo "[ERROR] 参数 ${name} 必须为正整数，当前: '${val}'" >&2
        exit 1
    fi
}

hpc_strip_crlf() {
    local target="$1"
    local tmp_file
    tmp_file="${target}.lf.tmp.$$"
    tr -d '\r' < "$target" > "$tmp_file"
    mv -f "$tmp_file" "$target"
}

# 安全边界检查：若配置了 ALLOWED_WORKDIR，拒绝在越界目录（如公用账号根目录）提交
hpc_check_workdir() {
    if [[ -n "${ALLOWED_WORKDIR:-}" ]]; then
        local cur_dir allow_norm
        cur_dir="$(pwd -P)"
        if [[ -d "${ALLOWED_WORKDIR}" ]]; then
            allow_norm="$(cd "${ALLOWED_WORKDIR}" && pwd -P)"
        else
            allow_norm="${ALLOWED_WORKDIR%/}"
        fi
        if [[ "$cur_dir" != "$allow_norm" && "$cur_dir" != "$allow_norm/"* ]]; then
            echo "[SAFETY BLOCK] 当前目录 ($cur_dir) 不在允许的工作根目录 ($allow_norm) 内！" >&2
            echo "               为防止污染公用账号根目录，已拒绝提交。请先 cd 到允许目录的子文件夹。" >&2
            exit 1
        fi
        if [[ "$cur_dir" == "$allow_norm" ]]; then
            echo "[WARN] 建议在 ${allow_norm}/<具体任务子文件夹> 中提交，避免多任务文件互相覆盖。" >&2
        fi
    fi
}

# 资源限额检查
hpc_check_limits() {
    local cores="$1"
    local mem_gb="$2"
    if (( cores > MAX_CPUS_SAFE )); then
        echo "[WARN] 申请核数 (${cores}) 超过 Profile 建议上限 (${MAX_CPUS_SAFE} 核)，请注意共享节点排队风险！" >&2
    fi
    if (( mem_gb > MAX_MEM_GB_SAFE )); then
        echo "[WARN] 申请内存 (${mem_gb}G) 超过 Profile 建议上限 (${MAX_MEM_GB_SAFE}G)，请注意共享节点排队风险！" >&2
    fi
}

# 构造节点白名单/黑名单 SBATCH 指令（硬性禁止目标落入 EXCLUDE_NODES）
hpc_build_node_directives() {
    local target="${1:-auto}"
    local lines=""

    if [[ "$target" != "auto" && -n "$target" ]]; then
        # 检查目标节点是否在黑名单中
        if [[ -n "$EXCLUDE_NODES" ]]; then
            local IFS=','
            local ex_clean=""
            for ex in $EXCLUDE_NODES; do
                ex_clean="${ex#"${ex%%[![:space:]]*}"}"
                ex_clean="${ex_clean%"${ex_clean##*[![:space:]]}"}"
                if [[ "$target" == "$ex_clean" ]]; then
                    echo "[SAFETY BLOCK] 目标节点 '$target' 位于 EXCLUDE_NODES ($EXCLUDE_NODES) 中，严禁提交！" >&2
                    exit 1
                fi
            done
        fi
        lines="#SBATCH --nodelist=${target}"
    fi

    if [[ -n "$EXCLUDE_NODES" ]]; then
        local ex_joined
        ex_joined="$(printf '%s' "$EXCLUDE_NODES" | tr -d '[:space:]')"
        if [[ -n "$lines" ]]; then
            lines="${lines}"$'\n'"#SBATCH --exclude=${ex_joined}"
        else
            lines="#SBATCH --exclude=${ex_joined}"
        fi
    fi

    if [[ -n "$EXTRA_SBATCH_OPTS" ]]; then
        if [[ -n "$lines" ]]; then
            lines="${lines}"$'\n'"#SBATCH ${EXTRA_SBATCH_OPTS}"
        else
            lines="#SBATCH ${EXTRA_SBATCH_OPTS}"
        fi
    fi

    printf '%s' "$lines"
}

hpc_login_node_guard_snippet() {
    cat << 'GUARD'
if [ -z "${SLURM_JOB_ID:-}" ] && [ "${HPC_ALLOW_LOCAL:-0}" != "1" ]; then
    echo "[SAFETY BLOCK] 严禁在登录节点直接执行 .slurm 脚本！请使用 sbatch 提交，或仅在计算节点中设置 HPC_ALLOW_LOCAL=1。" >&2
    exit 1
fi
GUARD
}
