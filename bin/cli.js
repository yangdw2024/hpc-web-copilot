#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_PROFILE,
  generateJobScript,
  listProfiles,
  probeCdp,
  probeSshCluster,
  resolveProfilesDir,
  validatePort,
  validatePortalUrl,
  validateProfileId,
} from '../antigravity-plugin/agy-hpc-copilot/sidecars/hpc_copilot_hub/hpc_service.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PKG_ROOT = resolve(__dirname, '..')
const SKILL_SRC = resolve(PKG_ROOT, '.')
const AGY_PLUGIN_SRC = resolve(PKG_ROOT, 'antigravity-plugin', 'agy-hpc-copilot')
const COPY_ITEMS = ['SKILL.md', 'profiles', 'references', 'scripts', 'LICENSE']
const PLUGIN_ASSET_ITEMS = ['profiles', 'references', 'scripts', 'LICENSE']
const PKG_JSON = JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8'))
const SKILL_NAME = 'hpc-web-copilot'
const AGY_PLUGIN_NAME = 'agy-hpc-copilot'
const PKG_NAME = '@yangdw2024/hpc-web-copilot'
const REPO_SLUG = 'yangdw2024/hpc-web-copilot'

const HOME = homedir()
const TARGETS = [
  { id: 'agy-plugin', kind: 'agy-plugin', label: 'Antigravity 2.0 Plugin (Sidecar + Skill)', root: join(HOME, '.gemini', 'config'), dir: join(HOME, '.gemini', 'config', 'plugins', AGY_PLUGIN_NAME) },
  { id: 'dsh', kind: 'skill', label: 'DeepSeek Harness (DSH)', root: join(HOME, '.dsh'), dir: join(HOME, '.dsh', 'skills', SKILL_NAME) },
  { id: 'claude', kind: 'skill', label: 'Claude Code', root: join(HOME, '.claude'), dir: join(HOME, '.claude', 'skills', SKILL_NAME) },
  { id: 'codex', kind: 'skill', label: 'OpenAI Codex', root: join(HOME, '.codex'), dir: join(HOME, '.codex', 'skills', SKILL_NAME) },
  { id: 'cursor', kind: 'skill', label: 'Cursor', root: join(HOME, '.cursor'), dir: join(HOME, '.cursor', 'skills', SKILL_NAME) },
  { id: 'agents', kind: 'skill', label: 'Generic ~/.agents (OpenCode/Shared)', root: join(HOME, '.agents'), dir: join(HOME, '.agents', 'skills', SKILL_NAME) },
  { id: 'antigravity', kind: 'skill', label: 'Antigravity Skill (~/.gemini/config/skills)', root: join(HOME, '.gemini', 'config'), dir: join(HOME, '.gemini', 'config', 'skills', SKILL_NAME) },
]

function emitJsonOk(data) {
  console.log(JSON.stringify({ ok: true, data }, null, 2))
}

function emitJsonErr(code, message, hint = '') {
  console.log(JSON.stringify({ ok: false, error: { code, message, hint } }, null, 2))
}

function printHelp() {
  console.log(`${PKG_JSON.name} v${PKG_JSON.version} — Agent-First HPC CLI & Installer for ${SKILL_NAME} & ${AGY_PLUGIN_NAME}

Usage:
  hpc-web-copilot [install] [--all] [--targets ...] [--dir <path>] [--dry-run]
  hpc-web-copilot status [--json]
  hpc-web-copilot profiles [--dir <path>] [--json]
  hpc-web-copilot probe [--id <profile>] [--port 9222] [--dir <path>] [--dry-run] [--json]
  hpc-web-copilot gen-job [--id <profile>] [--software gaussian|orca|gromacs|vasp|cp2k|lammps]
                          [--scheduler slurm|sge|pbs] [--cores N] [--mem-gb N] [--job-name NAME]
                          [--input-file FILE] [--workdir DIR] [--node auto|NODE]
                          [--partition PART] [--walltime TIME] [--out FILE] [--dry-run] [--write] [--json]
  hpc-web-copilot qr-handoff [--begin|--complete] [--url <portal>] [--port 9222]
                             [--qr-selector <css>] [--url-contains <sub>] [--ttl-sec 180] [--out FILE] [--json]
  hpc-web-copilot uninstall [--all] [--targets ...] [--dir <path>]
  hpc-web-copilot path

Options:
  --all              Install/uninstall across all supported AI agent directories
  --targets <list>   Comma-separated target ids (agy-plugin,dsh,claude,codex,cursor,agents,antigravity)
  --dir <path>       Custom destination skill/profiles directory
  --dry-run          Preview actions without writing files or touching remote clusters
  --write            Persist generated job script to --out (for gen-job; preview by default)
  --json             Output strict {ok, data, error} JSON envelope to stdout
  -h, --help         Show this help message

Repository: https://github.com/${REPO_SLUG}
`)
}

function selectTargets(args) {
  if (args.dir) {
    return [{ id: 'custom', kind: 'skill', label: 'Custom directory', root: dirname(resolve(args.dir)), dir: resolve(args.dir) }]
  }
  if (args.targets) {
    const wanted = new Set(args.targets.split(',').map(s => s.trim().toLowerCase()).filter(Boolean))
    const picked = TARGETS.filter(t => wanted.has(t.id))
    if (picked.length === 0) {
      throw new Error(`No valid target matched: ${args.targets}`)
    }
    return picked
  }
  if (args.all) return TARGETS
  const detected = TARGETS.filter(t => t.id !== 'antigravity' && existsSync(t.root))
  return detected.length > 0 ? detected : [TARGETS[0], TARGETS[1]]
}

function installTarget(target, dryRun) {
  if (target.kind === 'agy-plugin') {
    if (!existsSync(join(AGY_PLUGIN_SRC, 'plugin.json'))) {
      throw new Error(`Antigravity plugin source not found: ${AGY_PLUGIN_SRC}`)
    }
    if (dryRun) {
      console.log(`[dry-run] Would install ${AGY_PLUGIN_NAME} -> ${target.dir}`)
      return
    }
    mkdirSync(target.dir, { recursive: true })
    cpSync(AGY_PLUGIN_SRC, target.dir, { recursive: true, force: true })
    const skillDest = join(target.dir, 'skills', SKILL_NAME)
    mkdirSync(skillDest, { recursive: true })
    for (const item of PLUGIN_ASSET_ITEMS) {
      const src = join(SKILL_SRC, item)
      if (!existsSync(src)) continue
      cpSync(src, join(skillDest, item), { recursive: true, force: true })
    }
    rmSync(join(skillDest, 'scripts', '__pycache__'), { recursive: true, force: true })
    console.log(`[ok] Installed ${AGY_PLUGIN_NAME} (Antigravity 2.0 Plugin) -> ${target.dir}`)
    return
  }

  if (dryRun) {
    console.log(`[dry-run] Would install ${SKILL_NAME} -> ${target.dir}`)
    return
  }
  rmSync(target.dir, { recursive: true, force: true })
  mkdirSync(target.dir, { recursive: true })
  for (const item of COPY_ITEMS) {
    const src = join(SKILL_SRC, item)
    if (!existsSync(src)) continue
    cpSync(src, join(target.dir, item), { recursive: true, force: true })
  }
  console.log(`[ok] Installed ${SKILL_NAME} -> ${target.dir}`)
}

function uninstallFrom(dest, dryRun) {
  if (!existsSync(dest)) {
    console.log(`[skip] Not installed: ${dest}`)
    return
  }
  if (dryRun) {
    console.log(`[dry-run] Would remove ${dest}`)
    return
  }
  rmSync(dest, { recursive: true, force: true })
  console.log(`[ok] Removed ${dest}`)
}

function parseCliArgs(rawArgv) {
  const known = new Set(['install', 'status', 'uninstall', 'path', 'profiles', 'probe', 'gen-job', 'qr-handoff'])
  const boolFlags = new Set(['--all', '--dry-run', '--write', '--json', '--begin', '--complete'])
  const valueFlags = new Map([
    ['--targets', 'targets'],
    ['--dir', 'dir'],
    ['--id', 'id'],
    ['--port', 'port'],
    ['--software', 'software'],
    ['--scheduler', 'scheduler'],
    ['--cores', 'cores'],
    ['--mem-gb', 'memGb'],
    ['--job-name', 'jobName'],
    ['--input-file', 'inputFile'],
    ['--workdir', 'workdir'],
    ['--node', 'node'],
    ['--partition', 'partition'],
    ['--walltime', 'walltime'],
    ['--out', 'out'],
    ['--url', 'url'],
    ['--qr-selector', 'qrSelector'],
    ['--url-contains', 'urlContains'],
    ['--ttl-sec', 'ttlSec'],
  ])
  const argv = [...rawArgv]
  let cmd = 'install'
  const opts = {
    all: false,
    dryRun: false,
    write: false,
    json: false,
    begin: false,
    complete: false,
    targets: '',
    dir: '',
    id: '',
    port: '',
    software: '',
    scheduler: '',
    cores: '',
    memGb: '',
    jobName: '',
    inputFile: '',
    workdir: '',
    node: '',
    partition: '',
    walltime: '',
    out: '',
    url: '',
    qrSelector: '',
    urlContains: '',
    ttlSec: '',
  }
  let cmdPicked = false
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('-') && !cmdPicked && known.has(a)) {
      cmd = a
      cmdPicked = true
      continue
    }
    if (boolFlags.has(a)) {
      if (a === '--all') opts.all = true
      else if (a === '--dry-run') opts.dryRun = true
      else if (a === '--write') opts.write = true
      else if (a === '--json') opts.json = true
      else if (a === '--begin') opts.begin = true
      else if (a === '--complete') opts.complete = true
      continue
    }
    const eq = a.indexOf('=')
    if (eq !== -1) {
      const flag = a.slice(0, eq)
      const val = a.slice(eq + 1)
      const prop = valueFlags.get(flag)
      if (prop) {
        opts[prop] = val
        continue
      }
    }
    const prop = valueFlags.get(a)
    if (prop) {
      if (i + 1 >= argv.length) {
        throw new Error(`Missing value for ${a}`)
      }
      opts[prop] = argv[++i]
      continue
    }
    throw new Error(`Unknown argument: ${a}`)
  }
  return { cmd, opts }
}

function loadProfileById(profilesDir, id) {
  if (!id) return null
  const safeId = validateProfileId(id)
  const found = listProfiles(profilesDir).find(p => p.id === safeId)
  if (!found) {
    throw new Error(`Profile "${safeId}" not found under ${profilesDir}`)
  }
  return found
}

async function run() {
  const rawArgv = process.argv.slice(2)
  if (rawArgv.includes('-h') || rawArgv.includes('--help')) {
    printHelp()
    return 0
  }
  if (rawArgv.includes('-v') || rawArgv.includes('--version')) {
    console.log(PKG_JSON.version)
    return 0
  }

  let parsed
  try {
    parsed = parseCliArgs(rawArgv)
  } catch (err) {
    if (rawArgv.includes('--json')) emitJsonErr('invalid_args', err.message, 'Run hpc-web-copilot --help.')
    else {
      console.error(err.message)
      printHelp()
    }
    return 2
  }

  const { cmd, opts } = parsed
  const profilesDir = opts.dir ? resolve(opts.dir) : resolveProfilesDir(process.env)

  try {
    if (cmd === 'path') {
      if (opts.json) emitJsonOk({ path: SKILL_SRC })
      else console.log(SKILL_SRC)
      return 0
    }

    if (cmd === 'profiles') {
      const profiles = listProfiles(profilesDir)
      const data = { profilesDir, count: profiles.length, profiles }
      if (opts.json) emitJsonOk(data)
      else console.log(JSON.stringify(data, null, 2))
      return 0
    }

    if (cmd === 'probe') {
      const found = opts.id ? loadProfileById(profilesDir, opts.id) : null
      const profile = found?.data || null
      const cdpPort = validatePort(opts.port || profile?.CDP_PORT || 9222, 9222)
      const transport = profile?.TRANSPORT || 'web-cdp'

      if (opts.dryRun) {
        const plan = {
          dryRun: true,
          profileId: found?.id || null,
          profilesDir,
          transport,
          scheduler: profile?.SCHEDULER || 'slurm',
          cdpPort,
          sshHost: profile?.SSH_HOST || null,
          portalUrl: profile?.PORTAL_URL || null,
          readOnly: true,
        }
        if (opts.json) emitJsonOk(plan)
        else console.log(JSON.stringify(plan, null, 2))
        return 0
      }

      if (transport === 'ssh' && profile?.SSH_HOST) {
        const sshRes = await probeSshCluster(profile)
        if (opts.json) emitJsonOk({ mode: 'ssh', profileId: found.id, ...sshRes })
        else console.log(JSON.stringify(sshRes, null, 2))
        return 0
      }

      const cdpRes = await probeCdp(cdpPort)
      const payload = { mode: 'web-cdp', profileId: found?.id || null, ...cdpRes }
      if (opts.json) emitJsonOk(payload)
      else console.log(JSON.stringify(payload, null, 2))
      return 0
    }

    if (cmd === 'gen-job') {
      const found = opts.id ? loadProfileById(profilesDir, opts.id) : null
      const profile = found?.data || DEFAULT_PROFILE
      const res = generateJobScript(profile, {
        software: opts.software || 'gaussian',
        scheduler: opts.scheduler || profile.SCHEDULER || 'slurm',
        cores: opts.cores || undefined,
        memGb: opts.memGb || undefined,
        jobName: opts.jobName || undefined,
        inputFile: opts.inputFile || undefined,
        workdir: opts.workdir || undefined,
        node: opts.node || 'auto',
        partition: opts.partition || undefined,
        walltime: opts.walltime || undefined,
      })

      if (res.guardrails?.level === 'block') {
        const blocked = res.guardrails.checks.filter(c => c.severity === 'block').map(c => c.message).join('; ')
        if (opts.json) emitJsonErr('guardrail_blocked', blocked || 'Blocked by cluster guardrails', 'Check ALLOWED_WORKDIR and EXCLUDE_NODES in profile.')
        else console.error(`[BLOCKED] ${blocked}`)
        return 1
      }

      const shouldWrite = Boolean(opts.write && !opts.dryRun && opts.out)
      let writtenPath = null
      if (shouldWrite) {
        writtenPath = resolve(opts.out)
        mkdirSync(dirname(writtenPath), { recursive: true })
        writeFileSync(writtenPath, res.script, 'utf8')
      }

      const payload = {
        ...res,
        profileId: found?.id || null,
        dryRun: !shouldWrite,
        writtenPath,
      }
      if (opts.json) emitJsonOk(payload)
      else console.log(shouldWrite ? `[ok] Wrote ${writtenPath}` : res.script)
      return 0
    }

    if (cmd === 'qr-handoff') {
      const stage = opts.complete ? 'complete' : 'begin'
      const cdpPort = validatePort(opts.port || 9222, 9222)
      if (opts.url) validatePortalUrl(opts.url)
      for (const [k, v] of [['url', opts.url], ['qrSelector', opts.qrSelector], ['urlContains', opts.urlContains]]) {
        if (v && /[\r\n\0"`%|^<>]/.test(v)) throw new Error(`Invalid unsafe shell character in ${k}`)
      }
      const cdpUrl = `http://127.0.0.1:${cdpPort}`
      const lbmBin = process.platform === 'win32' ? 'local-browser-mcp.cmd' : 'local-browser-mcp'
      const cliArgs = ['wait-for-human', `--${stage}`, '--cdp-url', cdpUrl, '--no-auto-launch', '--json']
      if (opts.qrSelector) cliArgs.push('--qr-selector', opts.qrSelector)
      if (opts.urlContains) cliArgs.push('--url-contains', opts.urlContains)
      if (opts.ttlSec) cliArgs.push('--ttl-sec', opts.ttlSec)
      if (opts.out) cliArgs.push('--out', resolve(opts.out))

      if (opts.dryRun) {
        const preview = {
          dryRun: true,
          stage,
          cdpUrl,
          portalUrl: opts.url || null,
          delegatedCmd: [
            ...(stage === 'begin' && opts.url ? [['local-browser-mcp', 'open', opts.url, '--cdp-url', cdpUrl, '--no-auto-launch', '--json']] : []),
            ['local-browser-mcp', ...cliArgs],
          ],
        }
        if (opts.json) emitJsonOk(preview)
        else console.log(JSON.stringify(preview, null, 2))
        return 0
      }

      const probe = await probeCdp(cdpPort)
      if (!probe.online) {
        if (opts.json) emitJsonErr('cdp_offline', `No CDP browser listening on ${cdpUrl}`, 'Run launch_cdp_browser.mjs first or pass --dry-run.')
        else console.error(`No CDP browser listening on ${cdpUrl}`)
        return 1
      }

      if (stage === 'begin' && opts.url) {
        const openRes = spawnSync(lbmBin, ['open', opts.url, '--cdp-url', cdpUrl, '--no-auto-launch', '--json'], {
          encoding: 'utf8',
          shell: process.platform === 'win32',
          windowsHide: true,
        })
        if (openRes.error || openRes.status !== 0) {
          if (opts.json) {
            if (openRes.stdout?.trim()) console.log(openRes.stdout.trim())
            else emitJsonErr('qr_open_failed', openRes.error?.message || openRes.stderr?.trim() || `Failed to open ${opts.url}`)
          } else {
            console.error(openRes.error?.message || openRes.stderr?.trim() || `Failed to open ${opts.url}`)
          }
          return openRes.status || 1
        }
      }

      const res = spawnSync(lbmBin, cliArgs, {
        encoding: 'utf8',
        shell: process.platform === 'win32',
        windowsHide: true,
      })
      if (res.error) {
        const msg = `local-browser-mcp CLI unavailable (${res.error.message}). Install local-browser-mcp >= 0.12.0 for two-stage QR capture.`
        if (opts.json) emitJsonErr('local_browser_missing', msg, 'Run: npm i -g local-browser-mcp')
        else console.error(msg)
        return 1
      }
      if (res.stdout?.trim()) {
        console.log(res.stdout.trim())
      } else if (res.status !== 0) {
        const errMsg = res.stderr?.trim() || `local-browser-mcp exited with status ${res.status}`
        if (opts.json) emitJsonErr('qr_handoff_failed', errMsg, 'Verify CDP browser and target tab.')
        else console.error(errMsg)
      }
      return res.status ?? 0
    }

    if (cmd === 'status') {
      const profiles = listProfiles(profilesDir)
      const targetStates = TARGETS.map(t => {
        const marker = t.kind === 'agy-plugin' ? 'plugin.json' : 'SKILL.md'
        const installed = existsSync(join(t.dir, marker))
        const detected = existsSync(t.root)
        return {
          id: t.id,
          kind: t.kind,
          installed,
          detected,
          dir: t.dir,
        }
      })
      if (opts.json) {
        emitJsonOk({
          name: PKG_JSON.name,
          version: PKG_JSON.version,
          skill: SKILL_NAME,
          plugin: AGY_PLUGIN_NAME,
          profilesDir,
          profileCount: profiles.length,
          targets: targetStates,
        })
        return 0
      }
      console.log(`${PKG_JSON.name} v${PKG_JSON.version} (skill: ${SKILL_NAME}, plugin: ${AGY_PLUGIN_NAME})`)
      for (const t of targetStates) {
        const state = t.installed ? 'INSTALLED' : t.detected ? 'detected (not installed)' : 'not detected'
        console.log(`  - ${t.id.padEnd(12)} ${state.padEnd(26)} ${t.dir}`)
      }
      return 0
    }

    if (cmd === 'uninstall') {
      const list = selectTargets(opts)
      for (const t of list) uninstallFrom(t.dir, opts.dryRun)
      return 0
    }

    const list = selectTargets(opts)
    console.log(`Installing ${SKILL_NAME} / ${AGY_PLUGIN_NAME} v${PKG_JSON.version}...`)
    for (const t of list) installTarget(t, opts.dryRun)
    console.log(`\nDone! Restart or reload your AI agent to use ${AGY_PLUGIN_NAME} / /${SKILL_NAME}.`)
    return 0
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (opts.json) emitJsonErr('cli_error', msg, 'Run hpc-web-copilot --help for usage.')
    else console.error(`[error] ${msg}`)
    return 1
  }
}

run()
  .then(code => process.exit(code))
  .catch(err => {
    console.error(`[fatal] ${err instanceof Error ? err.message : String(err)}`)
    process.exit(1)
  })
