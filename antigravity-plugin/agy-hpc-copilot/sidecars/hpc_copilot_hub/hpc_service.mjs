import { execFile, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = resolve(__dirname, '../..');
const REPO_ROOT = resolve(PLUGIN_ROOT, '../..');

export const PROFILE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const SSH_HOST_RE = /^[A-Za-z0-9][A-Za-z0-9._@-]{0,127}$/;
export const SAFE_TOKEN_RE = /^[A-Za-z0-9._:/+-]{1,128}$/;
export const SAFE_NODE_LIST_RE = /^[A-Za-z0-9._,\s-]{0,512}$/;
export const SUPPORTED_TRANSPORTS = ['web-cdp', 'ssh'];
export const SUPPORTED_SCHEDULERS = ['slurm', 'sge', 'pbs'];
export const SUPPORTED_SOFTWARES = ['gaussian', 'orca', 'gromacs', 'vasp', 'cp2k', 'lammps'];
export const SUPPORTED_CHANNELS = ['auto', 'edge', 'chrome', 'chromium', 'brave'];

export const DEFAULT_PROFILE = Object.freeze({
  CLUSTER_NAME: 'my_university_hpc',
  TRANSPORT: 'web-cdp',
  SCHEDULER: 'slurm',
  PORTAL_URL: 'https://hpc.example.edu.cn/console',
  CDP_PORT: '9222',
  CDP_CHANNEL: 'auto',
  SSH_HOST: '',
  SSH_PORT: '22',
  JOB_PREFIX: 'USER',
  ALLOWED_WORKDIR: '',
  DEFAULT_PARTITION: 'normal',
  ALLOWED_NODES: '',
  EXCLUDE_NODES: '',
  DEFAULT_WALLTIME: '720:00:00',
  MAX_CPUS_SAFE: '64',
  MAX_MEM_GB_SAFE: '240',
  EXTRA_SBATCH_OPTS: '',
  SCRATCH_MODE: 'tmp',
  SCRATCH_ROOT: '/tmp',
  G16_ENV_CMD: 'module load gaussian/16',
  G16_CMD: 'g16',
  G16_FORMCHK_FLAGS: '-MS',
  G16_DEFAULT_CORES: '32',
  G16_DEFAULT_MEM_GB: '120',
  ORCA_ENV_CMD: 'module load orca/6.0.1',
  ORCA_EXE: 'orca',
  ORCA_2MKL_EXE: 'orca_2mkl',
  ORCA_DEFAULT_CORES: '24',
  ORCA_DEFAULT_MEM_GB: '96',
  GMX_ENV_CMD: 'module load gromacs',
  GMX_BIN: 'gmx_mpi',
  GMX_MPI_LAUNCHER: 'srun --mpi=pmi2',
  GMX_DEFAULT_CORES: '32',
  GMX_DEFAULT_MEM_GB: '64',
  VASP_ENV_CMD: 'module load vasp',
  VASP_MPI_LAUNCHER: 'srun --mpi=pmi2',
  VASP_DEFAULT_CORES: '48',
  VASP_DEFAULT_MEM_GB: '180',
  CP2K_ENV_CMD: 'module load cp2k',
  CP2K_RUNNER: 'srun --mpi=pmi2 cp2k.psmp',
  CP2K_DEFAULT_CORES: '48',
  CP2K_DEFAULT_MEM_GB: '180',
  LAMMPS_ENV_CMD: 'module load lammps',
  LAMMPS_BIN: 'lmp',
  LAMMPS_MPI_LAUNCHER: 'srun --mpi=pmi2',
  LAMMPS_DEFAULT_CORES: '32',
  LAMMPS_DEFAULT_MEM_GB: '64',
});

export function resolveProfilesDir(env = process.env) {
  if (env.HPC_COPILOT_PROFILES_DIR?.trim()) {
    return resolve(env.HPC_COPILOT_PROFILES_DIR.trim());
  }
  return join(homedir(), '.hpc-web-copilot', 'profiles');
}

export function resolveScriptPath(scriptName) {
  const candidates = [
    join(PLUGIN_ROOT, 'skills', 'hpc-web-copilot', 'scripts', scriptName),
    join(REPO_ROOT, 'scripts', scriptName),
  ];
  for (const cand of candidates) {
    if (existsSync(cand)) return cand;
  }
  return candidates[0];
}

export function validateProfileId(id) {
  const raw = String(id || '').trim();
  if (!PROFILE_ID_RE.test(raw)) {
    throw new Error('Invalid profile id: use 1-64 characters [A-Za-z0-9_-]');
  }
  return raw;
}

export function validatePort(port, fallback = 9222) {
  if (port === undefined || port === null || port === '') return fallback;
  const num = Number.parseInt(String(port), 10);
  if (!Number.isInteger(num) || num < 1 || num > 65535) {
    throw new Error(`Invalid port: ${port}`);
  }
  return num;
}

export function validatePortalUrl(url) {
  const raw = String(url || '').trim();
  if (!raw || raw === 'about:blank') return raw || 'about:blank';
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`Invalid portal URL: ${raw}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Portal URL must use http:// or https:// (got ${parsed.protocol})`);
  }
  return parsed.toString();
}

export function validateSshHost(host) {
  const raw = String(host || '').trim();
  if (!raw) return '';
  if (!SSH_HOST_RE.test(raw)) {
    throw new Error('Invalid SSH host/alias: must start with alphanumeric and match [A-Za-z0-9._@-]');
  }
  return raw;
}

function sanitizeLineValue(value) {
  return String(value ?? '').replace(/[\r\n\0]/g, '').trim();
}

function stripInlineComment(raw) {
  let inSingle = false;
  let inDouble = false;
  let escaped = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inDouble) {
      escaped = true;
      continue;
    }
    if (ch === '\'' && !inDouble) {
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      continue;
    }
    if (ch === '#' && !inSingle && !inDouble) {
      return raw.slice(0, i).trim();
    }
  }
  return raw.trim();
}

export function parseProfileEnv(content) {
  const result = { ...DEFAULT_PROFILE };
  const lines = String(content || '').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    if (!/^[A-Z0-9_]+$/.test(key)) continue;
    let val = stripInlineComment(line.slice(eqIdx + 1));
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith('\'') && val.endsWith('\'') && val.length >= 2)
    ) {
      const quote = val[0];
      val = val.slice(1, -1);
      if (quote === '"') {
        val = val.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
      }
    }
    result[key] = val;
  }
  if (!SUPPORTED_TRANSPORTS.includes(result.TRANSPORT)) {
    result.TRANSPORT = result.SSH_HOST ? 'ssh' : 'web-cdp';
  }
  if (!SUPPORTED_SCHEDULERS.includes(result.SCHEDULER)) {
    result.SCHEDULER = 'slurm';
  }
  return result;
}

function quoteEnvValue(value) {
  const clean = sanitizeLineValue(value);
  const escaped = clean.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `"${escaped}"`;
}

export function serializeProfileEnv(profile) {
  const merged = { ...DEFAULT_PROFILE };
  for (const key of Object.keys(DEFAULT_PROFILE)) {
    if (profile[key] !== undefined && profile[key] !== null) {
      merged[key] = sanitizeLineValue(profile[key]);
    }
  }
  if (!SUPPORTED_TRANSPORTS.includes(merged.TRANSPORT)) {
    throw new Error(`Unsupported transport: ${merged.TRANSPORT}`);
  }
  if (!SUPPORTED_SCHEDULERS.includes(merged.SCHEDULER)) {
    throw new Error(`Unsupported scheduler: ${merged.SCHEDULER}`);
  }
  if (merged.PORTAL_URL) {
    validatePortalUrl(merged.PORTAL_URL);
  }
  if (merged.SSH_HOST) {
    validateSshHost(merged.SSH_HOST);
  }
  validatePort(merged.CDP_PORT, 9222);
  validatePort(merged.SSH_PORT, 22);
  if (!SUPPORTED_CHANNELS.includes(merged.CDP_CHANNEL || 'auto')) {
    throw new Error(`Unsupported CDP channel: ${merged.CDP_CHANNEL}`);
  }
  if (!SAFE_NODE_LIST_RE.test(merged.ALLOWED_NODES || '')) {
    throw new Error('ALLOWED_NODES contains invalid characters');
  }
  if (!SAFE_NODE_LIST_RE.test(merged.EXCLUDE_NODES || '')) {
    throw new Error('EXCLUDE_NODES contains invalid characters');
  }

  const orderedKeys = Object.keys(DEFAULT_PROFILE);
  const out = [
    '# Generated by agy-hpc-copilot (zero-hardcoding local profile)',
    '# Safe for source by scripts/*.sh — never store plaintext passwords here.',
    '',
  ];
  for (const key of orderedKeys) {
    out.push(`${key}=${quoteEnvValue(merged[key])}`);
  }
  return `${out.join('\n')}\n`;
}

export function listProfiles(profilesDir) {
  if (!existsSync(profilesDir)) {
    return [];
  }
  const files = readdirSync(profilesDir)
    .filter(name => name.endsWith('.profile.env'))
    .sort();
  const profiles = [];
  for (const file of files) {
    const id = file.slice(0, -'.profile.env'.length);
    if (!PROFILE_ID_RE.test(id)) continue;
    const fullPath = join(profilesDir, file);
    try {
      const parsed = parseProfileEnv(readFileSync(fullPath, 'utf8'));
      profiles.push({
        id,
        file,
        path: fullPath,
        data: parsed,
      });
    } catch {
      // Skip malformed profile files gracefully
    }
  }
  return profiles;
}

export function saveProfile(profilesDir, id, profileData) {
  const safeId = validateProfileId(id);
  mkdirSync(profilesDir, { recursive: true });
  const target = join(profilesDir, `${safeId}.profile.env`);
  const normalized = {
    ...DEFAULT_PROFILE,
    ...profileData,
    CLUSTER_NAME: sanitizeLineValue(profileData?.CLUSTER_NAME || safeId),
  };
  const serialized = serializeProfileEnv(normalized);
  writeFileSync(target, serialized, 'utf8');
  return {
    id: safeId,
    file: `${safeId}.profile.env`,
    path: target,
    data: parseProfileEnv(serialized),
  };
}

export function deleteProfile(profilesDir, id) {
  const safeId = validateProfileId(id);
  const target = join(profilesDir, `${safeId}.profile.env`);
  if (!existsSync(target)) {
    return { deleted: false, id: safeId };
  }
  rmSync(target, { force: true });
  return { deleted: true, id: safeId };
}

function splitNodeList(raw) {
  return String(raw || '')
    .split(/[\s,]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

export function evaluateGuardrails(profile, req) {
  const checks = [];
  let level = 'ok';
  const raise = next => {
    if (next === 'block') level = 'block';
    else if (next === 'warn' && level === 'ok') level = 'warn';
  };

  const allowedWorkdir = sanitizeLineValue(profile.ALLOWED_WORKDIR);
  const reqWorkdir = sanitizeLineValue(req.workdir);
  if (allowedWorkdir) {
    if (!reqWorkdir) {
      checks.push({
        severity: 'warn',
        code: 'WORKDIR_UNSPECIFIED',
        message: `ALLOWED_WORKDIR is set (${allowedWorkdir}). Specify a dedicated task subfolder inside it before submitting.`,
      });
      raise('warn');
    } else {
      const hasDotDot = /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(reqWorkdir);
      const normAllowed = posix.normalize(allowedWorkdir.replace(/\\/g, '/')).replace(/\/+$/, '');
      const normReq = posix.normalize(reqWorkdir.replace(/\\/g, '/')).replace(/\/+$/, '');
      if (hasDotDot || (normReq !== normAllowed && !normReq.startsWith(`${normAllowed}/`))) {
        checks.push({
          severity: 'block',
          code: 'WORKDIR_OUTSIDE_ALLOWED',
          message: `Workdir "${reqWorkdir}" is outside ALLOWED_WORKDIR "${allowedWorkdir}".`,
        });
        raise('block');
      } else if (normReq === normAllowed) {
        checks.push({
          severity: 'warn',
          code: 'WORKDIR_ROOT_SHARED',
          message: 'Use a dedicated per-task subfolder under ALLOWED_WORKDIR rather than submitting directly in the shared root.',
        });
        raise('warn');
      } else {
        checks.push({
          severity: 'ok',
          code: 'WORKDIR_OK',
          message: `Workdir stays cleanly inside ${allowedWorkdir}.`,
        });
      }
    }
  }

  const excluded = new Set(splitNodeList(profile.EXCLUDE_NODES));
  const allowed = splitNodeList(profile.ALLOWED_NODES);
  const reqNode = sanitizeLineValue(req.node);
  if (reqNode && reqNode !== 'auto') {
    if (excluded.has(reqNode)) {
      checks.push({
        severity: 'block',
        code: 'NODE_EXCLUDED',
        message: `Target node "${reqNode}" is listed in EXCLUDE_NODES (${profile.EXCLUDE_NODES}).`,
      });
      raise('block');
    } else if (allowed.length > 0 && !allowed.includes(reqNode)) {
      checks.push({
        severity: 'warn',
        code: 'NODE_NOT_IN_WHITELIST',
        message: `Target node "${reqNode}" is outside ALLOWED_NODES (${allowed.join(', ')}).`,
      });
      raise('warn');
    } else {
      checks.push({
        severity: 'ok',
        code: 'NODE_OK',
        message: `Target node "${reqNode}" complies with node policy.`,
      });
    }
  }

  const maxCpus = Number.parseInt(String(profile.MAX_CPUS_SAFE || '0'), 10);
  const maxMemGb = Number.parseInt(String(profile.MAX_MEM_GB_SAFE || '0'), 10);
  if (maxCpus > 0 && req.cores > maxCpus) {
    checks.push({
      severity: 'warn',
      code: 'CORES_EXCEED_SAFE',
      message: `Requested ${req.cores} CPUs exceeds MAX_CPUS_SAFE (${maxCpus}); shared queues may pend indefinitely.`,
    });
    raise('warn');
  } else {
    checks.push({
      severity: 'ok',
      code: 'CORES_OK',
      message: `${req.cores} CPUs within safe cap (${maxCpus || 'unlimited'}).`,
    });
  }

  if (maxMemGb > 0 && req.memGb > maxMemGb) {
    checks.push({
      severity: 'warn',
      code: 'MEM_EXCEED_SAFE',
      message: `Requested ${req.memGb} GB exceeds MAX_MEM_GB_SAFE (${maxMemGb} GB).`,
    });
    raise('warn');
  } else {
    checks.push({
      severity: 'ok',
      code: 'MEM_OK',
      message: `${req.memGb} GB RAM within safe cap (${maxMemGb || 'unlimited'} GB).`,
    });
  }

  if (profile.SCRATCH_MODE === 'tmp') {
    checks.push({
      severity: 'ok',
      code: 'SCRATCH_TMP_ENABLED',
      message: `Local node scratch (${profile.SCRATCH_ROOT || '/tmp'}) with trap cleanup EXIT enabled.`,
    });
  }

  if (req.software === 'gaussian') {
    const g16MemGb = Math.max(1, Math.floor(req.memGb * 0.82));
    checks.push({
      severity: 'ok',
      code: 'G16_MEM_HEADROOM',
      message: `Recommended Gaussian %mem=${g16MemGb}GB (~82% of ${req.memGb}GB job memory to prevent OOM kills).`,
    });
  } else if (req.software === 'orca') {
    const maxcoreMb = Math.max(512, Math.floor((req.memGb * 1024) / (req.cores * 1.3)));
    checks.push({
      severity: 'ok',
      code: 'ORCA_MAXCORE_HEADROOM',
      message: `Recommended ORCA %maxcore ${maxcoreMb} MB/core (nprocs × maxcore × 1.3 ≤ ${req.memGb}GB).`,
    });
  }

  return { level, checks };
}

function validateSafeField(val, label, fallback = '') {
  const clean = sanitizeLineValue(val || fallback);
  if (!clean) return '';
  if (/["'`$;|&<>()\\\r\n]/.test(clean)) {
    throw new Error(`${label} contains unsafe shell characters`);
  }
  return clean;
}

export function generateJobScript(profile, rawParams = {}) {
  const software = String(rawParams.software || 'gaussian').toLowerCase();
  if (!SUPPORTED_SOFTWARES.includes(software)) {
    throw new Error(`Unsupported software: ${software}`);
  }
  const scheduler = String(rawParams.scheduler || profile.SCHEDULER || 'slurm').toLowerCase();
  if (!SUPPORTED_SCHEDULERS.includes(scheduler)) {
    throw new Error(`Unsupported scheduler: ${scheduler}`);
  }

  const cores = Number.parseInt(String(rawParams.cores || profile.G16_DEFAULT_CORES || 16), 10);
  const memGb = Number.parseInt(String(rawParams.memGb || profile.G16_DEFAULT_MEM_GB || 64), 10);
  if (!Number.isInteger(cores) || cores < 1 || cores > 2048) {
    throw new Error('cores must be an integer between 1 and 2048');
  }
  if (!Number.isInteger(memGb) || memGb < 1 || memGb > 16384) {
    throw new Error('memGb must be an integer between 1 and 16384');
  }

  const jobPrefix = validateSafeField(profile.JOB_PREFIX || 'USER', 'JOB_PREFIX', 'USER');
  const rawName = validateSafeField(rawParams.jobName || `${software}_job`, 'jobName', `${software}_job`);
  const jobName = rawName.startsWith(`${jobPrefix}_`) ? rawName : `${jobPrefix}_${rawName}`;
  const partition = validateSafeField(rawParams.partition || profile.DEFAULT_PARTITION || 'normal', 'partition', 'normal');
  const walltime = validateSafeField(rawParams.walltime || profile.DEFAULT_WALLTIME || '72:00:00', 'walltime', '72:00:00');
  const node = validateSafeField(rawParams.node || 'auto', 'node', 'auto');
  const workdir = validateSafeField(rawParams.workdir || '', 'workdir', '');
  const defaultInputs = {
    gaussian: 'mol_opt.gjf',
    orca: 'mol_sp.inp',
    gromacs: 'md_prod',
    vasp: 'POSCAR',
    cp2k: 'system.inp',
    lammps: 'in.lammps',
  };
  const inputFile = validateSafeField(rawParams.inputFile || defaultInputs[software], 'inputFile', defaultInputs[software]);

  const guardrails = evaluateGuardrails(profile, {
    software,
    cores,
    memGb,
    node,
    workdir,
  });

  const lines = ['#!/bin/bash'];
  const excludeNodes = sanitizeLineValue(profile.EXCLUDE_NODES);

  if (scheduler === 'slurm') {
    lines.push(`#SBATCH --job-name=${jobName}`);
    lines.push(`#SBATCH --partition=${partition}`);
    lines.push('#SBATCH --nodes=1');
    lines.push(`#SBATCH --ntasks-per-node=${cores}`);
    lines.push(`#SBATCH --mem=${memGb}G`);
    lines.push(`#SBATCH --time=${walltime}`);
    if (node && node !== 'auto') {
      lines.push(`#SBATCH --nodelist=${node}`);
    } else if (excludeNodes) {
      lines.push(`#SBATCH --exclude=${excludeNodes}`);
    }
    if (profile.EXTRA_SBATCH_OPTS?.trim()) {
      const extra = sanitizeLineValue(profile.EXTRA_SBATCH_OPTS);
      if (!/[`$;|&<>()\r\n]/.test(extra)) {
        lines.push(`#SBATCH ${extra}`);
      }
    }
    lines.push('#SBATCH --output=%x_%j.out');
    lines.push('#SBATCH --error=%x_%j.err');
  } else if (scheduler === 'sge') {
    lines.push(`#$ -N ${jobName}`);
    lines.push(`#$ -q ${partition}`);
    lines.push(`#$ -pe smp ${cores}`);
    lines.push(`#$ -l h_vmem=${Math.ceil(memGb / cores)}G`);
    lines.push('#$ -cwd');
    lines.push('#$ -j y');
    lines.push(`#$ -o ${jobName}.$JOB_ID.out`);
  } else if (scheduler === 'pbs') {
    lines.push(`#PBS -N ${jobName}`);
    lines.push(`#PBS -q ${partition}`);
    lines.push(`#PBS -l select=1:ncpus=${cores}:mem=${memGb}gb`);
    lines.push(`#PBS -l walltime=${walltime}`);
    lines.push('#PBS -j oe');
  }

  lines.push('');
  lines.push('set -euo pipefail');
  if (workdir) {
    lines.push(`WORKDIR="${workdir}"`);
    lines.push('cd "$WORKDIR"');
  } else if (scheduler === 'pbs') {
    lines.push('WORKDIR="${PBS_O_WORKDIR:-$PWD}"');
    lines.push('cd "$WORKDIR"');
  } else {
    lines.push('WORKDIR="${SLURM_SUBMIT_DIR:-$PWD}"');
    lines.push('cd "$WORKDIR"');
  }

  const jobIdVar = scheduler === 'slurm' ? '${SLURM_JOB_ID:-$$}' : scheduler === 'sge' ? '${JOB_ID:-$$}' : '${PBS_JOBID:-$$}';
  const useTmpScratch = profile.SCRATCH_MODE === 'tmp' && ['gaussian', 'orca', 'cp2k'].includes(software);
  const scratchRoot = validateSafeField(profile.SCRATCH_ROOT || '/tmp', 'SCRATCH_ROOT', '/tmp');

  if (useTmpScratch) {
    lines.push(`SCRATCH_DIR="${scratchRoot}/\${USER}.${jobIdVar}"`);
    lines.push('mkdir -p "$SCRATCH_DIR"');
    lines.push('cleanup() {');
    lines.push('  set +e');
    if (software === 'gaussian') {
      lines.push('  cp -f "$SCRATCH_DIR"/*.log "$SCRATCH_DIR"/*.chk "$SCRATCH_DIR"/*.fchk "$WORKDIR/" 2>/dev/null');
    } else if (software === 'orca') {
      lines.push('  cp -f "$SCRATCH_DIR"/*.out "$SCRATCH_DIR"/*.gbw "$SCRATCH_DIR"/*.xyz "$SCRATCH_DIR"/*.molden.input "$WORKDIR/" 2>/dev/null');
    } else {
      lines.push('  cp -f "$SCRATCH_DIR"/*.out "$SCRATCH_DIR"/*.xyz "$SCRATCH_DIR"/*.restart* "$WORKDIR/" 2>/dev/null');
    }
    lines.push('  rm -rf "$SCRATCH_DIR"');
    lines.push('}');
    lines.push('trap cleanup EXIT');
  }

  lines.push('');
  if (software === 'gaussian') {
    const g16MemGb = Math.max(1, Math.floor(memGb * 0.82));
    const stem = inputFile.replace(/\.gjf$/i, '');
    lines.push(`# Ensure ${inputFile} sets %nprocshared=${cores} and %mem=${g16MemGb}GB`);
    if (profile.G16_ENV_CMD) lines.push(profile.G16_ENV_CMD);
    if (useTmpScratch) {
      lines.push('export GAUSS_SCRDIR="$SCRATCH_DIR"');
      lines.push(`cp -f "${inputFile}" "$SCRATCH_DIR/"`);
      lines.push('cd "$SCRATCH_DIR"');
    }
    lines.push(`${profile.G16_CMD || 'g16'} < "${inputFile}" > "${stem}.log" 2>&1`);
    lines.push(`if [ -f "${stem}.chk" ]; then formchk ${profile.G16_FORMCHK_FLAGS || '-MS'} "${stem}.chk" "${stem}.fchk"; fi`);
  } else if (software === 'orca') {
    const maxcoreMb = Math.max(512, Math.floor((memGb * 1024) / (cores * 1.3)));
    const stem = inputFile.replace(/\.inp$/i, '');
    lines.push(`# Ensure ${inputFile} sets %pal nprocs ${cores} end and %maxcore ${maxcoreMb}`);
    if (profile.ORCA_ENV_CMD) lines.push(profile.ORCA_ENV_CMD);
    if (useTmpScratch) {
      lines.push(`cp -f "${inputFile}" "$SCRATCH_DIR/"`);
      lines.push('cp -f *.xyz "$SCRATCH_DIR/" 2>/dev/null || true');
      lines.push('cd "$SCRATCH_DIR"');
    }
    lines.push(`${profile.ORCA_EXE || 'orca'} "${inputFile}" > "${stem}.out" 2>&1`);
    lines.push(`if [ -f "${stem}.gbw" ]; then ${profile.ORCA_2MKL_EXE || 'orca_2mkl'} "${stem}" -molden; fi`);
  } else if (software === 'gromacs') {
    if (profile.GMX_ENV_CMD) lines.push(profile.GMX_ENV_CMD);
    const launcher = profile.GMX_MPI_LAUNCHER ? `${profile.GMX_MPI_LAUNCHER} ` : '';
    lines.push(`if [ -f "${inputFile}.cpt" ]; then`);
    lines.push(`  ${launcher}${profile.GMX_BIN || 'gmx_mpi'} mdrun -deffnm "${inputFile}" -cpi "${inputFile}.cpt" -append`);
    lines.push('else');
    lines.push(`  ${launcher}${profile.GMX_BIN || 'gmx_mpi'} mdrun -deffnm "${inputFile}"`);
    lines.push('fi');
  } else if (software === 'vasp') {
    if (profile.VASP_ENV_CMD) lines.push(profile.VASP_ENV_CMD);
    lines.push('export OMP_NUM_THREADS=1');
    lines.push(`${profile.VASP_MPI_LAUNCHER || 'srun --mpi=pmi2'} vasp_std > vasp.out 2>&1`);
  } else if (software === 'cp2k') {
    if (profile.CP2K_ENV_CMD) lines.push(profile.CP2K_ENV_CMD);
    if (useTmpScratch) {
      lines.push(`cp -f "${inputFile}" "$SCRATCH_DIR/"`);
      lines.push('cd "$SCRATCH_DIR"');
    }
    lines.push(`${profile.CP2K_RUNNER || 'srun --mpi=pmi2 cp2k.psmp'} -i "${inputFile}" -o "${inputFile.replace(/\.inp$/i, '')}.out"`);
  } else if (software === 'lammps') {
    if (profile.LAMMPS_ENV_CMD) lines.push(profile.LAMMPS_ENV_CMD);
    const launcher = profile.LAMMPS_MPI_LAUNCHER ? `${profile.LAMMPS_MPI_LAUNCHER} ` : '';
    lines.push(`${launcher}${profile.LAMMPS_BIN || 'lmp'} -in "${inputFile}" > lammps.out 2>&1`);
  }

  return {
    ok: true,
    scheduler,
    software,
    jobName,
    guardrails,
    script: `${lines.join('\n')}\n`,
  };
}

async function fetchJsonLoopback(url, timeoutMs = 1500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function probeCdp(port = 9222, fetchImpl = fetchJsonLoopback) {
  const safePort = validatePort(port, 9222);
  const version = await fetchImpl(`http://127.0.0.1:${safePort}/json/version`);
  if (!version) {
    return {
      ok: true,
      online: false,
      port: safePort,
      browser: null,
      tabs: [],
    };
  }
  const rawTabs = (await fetchImpl(`http://127.0.0.1:${safePort}/json/list`)) || [];
  const tabs = Array.isArray(rawTabs)
    ? rawTabs
      .filter(t => t && t.type === 'page')
      .map(t => ({
        id: t.id || '',
        title: String(t.title || '').slice(0, 120),
        url: String(t.url || '').slice(0, 240),
        looksLikeHpc: /hpc|slurm|kkview|console|shell|ondemand|jupyter|donau|lico/i.test(`${t.title || ''} ${t.url || ''}`),
      }))
    : [];
  return {
    ok: true,
    online: true,
    port: safePort,
    browser: version.Browser || 'Chromium',
    tabs,
  };
}

export async function launchCdpBrowser({
  port = 9222,
  channel = 'auto',
  url = 'about:blank',
  forceSwitch = false,
} = {}, execImpl = execFileAsync) {
  const safePort = validatePort(port, 9222);
  const safeChannel = String(channel || 'auto').toLowerCase();
  if (!SUPPORTED_CHANNELS.includes(safeChannel)) {
    throw new Error(`Unsupported CDP channel: ${safeChannel}`);
  }
  const safeUrl = validatePortalUrl(url);
  const scriptPath = resolveScriptPath('launch_cdp_browser.mjs');
  if (!existsSync(scriptPath)) {
    throw new Error(`CDP launcher script not found: ${scriptPath}`);
  }
  const args = [
    scriptPath,
    '--channel', safeChannel,
    '--port', String(safePort),
    '--url', safeUrl,
    '--json',
  ];
  if (forceSwitch) args.push('--force-switch');

  const { stdout, stderr } = await execImpl(process.execPath, args, {
    timeout: 20000,
    maxBuffer: 1024 * 1024,
    windowsHide: true,
    shell: false,
  });
  const text = String(stdout || '').trim();
  try {
    return JSON.parse(text);
  } catch {
    return { ok: false, error: stderr?.trim() || text || 'Unexpected launcher output' };
  }
}

export function parseSlurmSinfo(raw) {
  const nodes = [];
  for (const line of String(raw || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split('|');
    if (parts.length < 4) continue;
    const [name, partition, state, cpuAllocIdleOtherTotal, memMb, freeMemMb, cpuLoad] = parts;
    const cpuParts = (cpuAllocIdleOtherTotal || '').split('/');
    nodes.push({
      name: name.trim(),
      partition: partition.trim(),
      state: state.trim(),
      cpusAlloc: Number.parseInt(cpuParts[0] || '0', 10) || 0,
      cpusIdle: Number.parseInt(cpuParts[1] || '0', 10) || 0,
      cpusTotal: Number.parseInt(cpuParts[3] || '0', 10) || 0,
      memMb: Number.parseInt(memMb || '0', 10) || 0,
      freeMemMb: Number.parseInt(freeMemMb || '0', 10) || 0,
      load: (cpuLoad || '').trim(),
    });
  }
  return nodes;
}

export function parseSlurmSqueue(raw) {
  const jobs = [];
  for (const line of String(raw || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split('|');
    if (parts.length < 5) continue;
    const [id, name, partition, state, elapsed, nodes, reason] = parts;
    jobs.push({
      id: id.trim(),
      name: name.trim(),
      partition: partition.trim(),
      state: state.trim(),
      elapsed: elapsed.trim(),
      nodes: (nodes || '').trim(),
      reason: (reason || '').trim(),
    });
  }
  return jobs;
}

export async function probeSshCluster(profile, execImpl = execFileAsync) {
  const host = validateSshHost(profile.SSH_HOST);
  if (!host) {
    throw new Error('Profile SSH_HOST is empty. Configure an SSH host/alias first.');
  }
  const sshPort = validatePort(profile.SSH_PORT, 22);
  const scheduler = SUPPORTED_SCHEDULERS.includes(profile.SCHEDULER) ? profile.SCHEDULER : 'slurm';

  // Fixed read-only allowlisted probe commands — no user input is interpolated.
  let remoteCmd;
  if (scheduler === 'slurm') {
    remoteCmd = 'printf "__NODES__\\n"; sinfo -N -h -o "%N|%P|%t|%C|%m|%e|%O" 2>/dev/null | head -n 60; printf "__JOBS__\\n"; squeue --me -h -o "%i|%j|%P|%t|%M|%D|%R" 2>/dev/null | head -n 60';
  } else if (scheduler === 'sge') {
    remoteCmd = 'printf "__NODES__\\n"; qhost 2>/dev/null | head -n 60; printf "__JOBS__\\n"; qstat 2>/dev/null | head -n 60';
  } else {
    remoteCmd = 'printf "__NODES__\\n"; pbsnodes -aS 2>/dev/null | head -n 60; printf "__JOBS__\\n"; qstat -u "$USER" 2>/dev/null | head -n 60';
  }

  const args = [
    '-o', 'BatchMode=yes',
    '-o', 'ConnectTimeout=6',
    '-o', 'StrictHostKeyChecking=accept-new',
    '-p', String(sshPort),
    '--',
    host,
    remoteCmd,
  ];

  const { stdout } = await execImpl('ssh', args, {
    timeout: 15000,
    maxBuffer: 1024 * 1024,
    windowsHide: true,
    shell: false,
  });

  const text = String(stdout || '');
  const jobsIdx = text.indexOf('__JOBS__');
  const rawNodes = (jobsIdx >= 0 ? text.slice(0, jobsIdx) : text).replace(/^__NODES__\r?\n?/, '').trim();
  const rawJobs = (jobsIdx >= 0 ? text.slice(jobsIdx + '__JOBS__'.length) : '').trim();

  const nodes = scheduler === 'slurm' ? parseSlurmSinfo(rawNodes) : [];
  const jobs = scheduler === 'slurm' ? parseSlurmSqueue(rawJobs) : [];

  return {
    ok: true,
    scheduler,
    host,
    nodes,
    jobs,
    rawNodes: rawNodes.slice(0, 6000),
    rawJobs: rawJobs.slice(0, 6000),
  };
}

export function copyToSystemClipboard(text, spawnSyncImpl = spawnSync) {
  const payload = String(text ?? '');
  if (!payload) throw new Error('Clipboard text cannot be empty');
  if (payload.length > 65536) throw new Error('Clipboard text exceeds 64KB limit');
  const attempts = process.platform === 'win32'
    ? [['clip.exe', []]]
    : process.platform === 'darwin'
      ? [['pbcopy', []]]
      : [['wl-copy', []], ['xclip', ['-selection', 'clipboard']], ['xsel', ['--clipboard', '--input']]];
  for (const [bin, args] of attempts) {
    try {
      const res = spawnSyncImpl(bin, args, {
        input: payload,
        encoding: 'utf8',
        timeout: 3000,
        windowsHide: true,
        shell: false,
      });
      if (res.status === 0) return { ok: true, backend: bin };
    } catch {
      // try next utility
    }
  }
  throw new Error('No OS clipboard utility succeeded');
}

export function createHpcService({ env = process.env, fetchImpl = fetchJsonLoopback, execImpl = execFileAsync, spawnSyncImpl = spawnSync } = {}) {
  const profilesDir = resolveProfilesDir(env);
  return {
    profilesDir,
    health() {
      const profiles = listProfiles(profilesDir);
      return {
        ok: true,
        plugin: 'agy-hpc-copilot',
        version: '1.2.1',
        platform: process.platform,
        profilesDir,
        profileCount: profiles.length,
        launcherAvailable: existsSync(resolveScriptPath('launch_cdp_browser.mjs')),
      };
    },
    listProfiles() {
      return {
        ok: true,
        profilesDir,
        defaults: DEFAULT_PROFILE,
        profiles: listProfiles(profilesDir),
      };
    },
    saveProfile(data) {
      const saved = saveProfile(profilesDir, data?.id || data?.CLUSTER_NAME, data?.profile || data);
      return { ok: true, profile: saved };
    },
    deleteProfile(data) {
      const res = deleteProfile(profilesDir, data?.id);
      return { ok: true, ...res };
    },
    cdpStatus(data) {
      return probeCdp(data?.port ?? 9222, fetchImpl);
    },
    cdpLaunch(data) {
      return launchCdpBrowser({
        port: data?.port ?? 9222,
        channel: data?.channel || 'auto',
        url: data?.url || 'about:blank',
        forceSwitch: Boolean(data?.forceSwitch),
      }, execImpl);
    },
    sshStatus(data) {
      let profile = data?.profile;
      if (!profile && data?.id) {
        const found = listProfiles(profilesDir).find(p => p.id === validateProfileId(data.id));
        if (!found) throw new Error(`Profile not found: ${data.id}`);
        profile = found.data;
      }
      if (!profile) throw new Error('Missing profile or id');
      return probeSshCluster(profile, execImpl);
    },
    generateScript(data) {
      let profile = data?.profile;
      if (!profile && data?.id) {
        const found = listProfiles(profilesDir).find(p => p.id === validateProfileId(data.id));
        profile = found ? found.data : DEFAULT_PROFILE;
      }
      return generateJobScript(profile || DEFAULT_PROFILE, data?.params || data);
    },
    clipboardCopy(data = {}) {
      return copyToSystemClipboard(data.text, spawnSyncImpl);
    },
  };
}
