#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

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

function printHelp() {
  console.log(`${PKG_JSON.name} v${PKG_JSON.version} — One-click installer for ${SKILL_NAME} & ${AGY_PLUGIN_NAME}

Usage:
  npx -y ${PKG_NAME} [install] [--all] [--targets agy-plugin,dsh,claude,codex,cursor,agents,antigravity] [--dir <path>] [--dry-run]
  npx -y ${PKG_NAME} status
  npx -y ${PKG_NAME} uninstall [--all] [--targets ...] [--dir <path>]
  npx -y ${PKG_NAME} path

Options:
  --all              Install/uninstall across all supported AI agent directories
  --targets <list>   Comma-separated target ids (agy-plugin,dsh,claude,codex,cursor,agents,antigravity)
  --dir <path>       Custom destination skill directory
  --dry-run          Preview actions without writing files
  -h, --help         Show this help message

Antigravity 2.0 native plugin (Sidecar Aux Pane + Skill):
  npx -y ${PKG_NAME} install --targets agy-plugin

DSH native plugin alternative:
  dsh plugin add ${PKG_NAME}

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
      console.error('No valid target matched:', args.targets)
      process.exit(1)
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
      console.error(`[error] Antigravity plugin source not found: ${AGY_PLUGIN_SRC}`)
      process.exit(1)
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

const argv = process.argv.slice(2)
if (argv.includes('-h') || argv.includes('--help')) {
  printHelp()
  process.exit(0)
}

const cmd = ['install', 'status', 'uninstall', 'path'].includes(argv[0]) ? argv.shift() : 'install'
const opts = { all: false, dryRun: false, targets: '', dir: '' }
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]
  if (a === '--all') opts.all = true
  else if (a === '--dry-run') opts.dryRun = true
  else if (a === '--targets' && argv[i + 1]) opts.targets = argv[++i]
  else if (a === '--dir' && argv[i + 1]) opts.dir = argv[++i]
  else {
    console.error('Unknown argument:', a)
    printHelp()
    process.exit(1)
  }
}

if (cmd === 'path') {
  console.log(SKILL_SRC)
} else if (cmd === 'status') {
  console.log(`${PKG_JSON.name} v${PKG_JSON.version} (skill: ${SKILL_NAME}, plugin: ${AGY_PLUGIN_NAME})`)
  for (const t of TARGETS) {
    const marker = t.kind === 'agy-plugin' ? 'plugin.json' : 'SKILL.md'
    const installed = existsSync(join(t.dir, marker))
    const detected = existsSync(t.root)
    const state = installed ? 'INSTALLED' : detected ? 'detected (not installed)' : 'not detected'
    console.log(`  - ${t.id.padEnd(12)} ${state.padEnd(26)} ${t.dir}`)
  }
} else if (cmd === 'uninstall') {
  const list = selectTargets(opts)
  for (const t of list) uninstallFrom(t.dir, opts.dryRun)
} else {
  const list = selectTargets(opts)
  console.log(`Installing ${SKILL_NAME} / ${AGY_PLUGIN_NAME} v${PKG_JSON.version}...`)
  for (const t of list) installTarget(t, opts.dryRun)
  console.log(`
Done! Restart or reload your AI agent to use ${AGY_PLUGIN_NAME} / /${SKILL_NAME}.`)
}
