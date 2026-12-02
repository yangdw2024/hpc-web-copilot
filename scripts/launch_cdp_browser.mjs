#!/usr/bin/env node
/**
 * Cross-platform (Windows / macOS / Linux) persistent CDP browser launcher.
 * Zero third-party dependencies.
 *
 * Bypasses Chromium/Edge 136+ restriction that blocks --remote-debugging-port
 * on the default user-data-dir by isolating state in ~/.dsh/cdp-<channel>-profile.
 */

import { existsSync, mkdirSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { join, posix, win32 } from 'node:path'
import { pathToFileURL } from 'node:url'

const CHANNELS = ['edge', 'chrome', 'chromium', 'brave']

export function resolveProfileDir(channel, explicitDir = '', home = homedir()) {
  if (explicitDir && explicitDir.trim()) return explicitDir.trim()
  return join(home, '.dsh', `cdp-${channel}-profile`)
}

export function getCandidateExecutables(channel, platform = process.platform, env = process.env) {
  if (platform === 'win32') {
    const pf = env.ProgramFiles || 'C:\\Program Files'
    const pfx86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
    const local = env.LOCALAPPDATA || ''
    const map = {
      edge: [
        win32.join(pfx86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        win32.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        local ? win32.join(local, 'Microsoft', 'Edge', 'Application', 'msedge.exe') : '',
      ],
      chrome: [
        win32.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        win32.join(pfx86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        local ? win32.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe') : '',
      ],
      brave: [
        win32.join(pf, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
        local ? win32.join(local, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe') : '',
      ],
      chromium: [
        local ? win32.join(local, 'Chromium', 'Application', 'chrome.exe') : '',
      ],
    }
    return (map[channel] || []).filter(Boolean)
  }

  if (platform === 'darwin') {
    const home = env.HOME || homedir()
    const map = {
      edge: [
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        posix.join(home, 'Applications', 'Microsoft Edge.app', 'Contents', 'MacOS', 'Microsoft Edge'),
      ],
      chrome: [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        posix.join(home, 'Applications', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome'),
      ],
      brave: [
        '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      ],
      chromium: [
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
      ],
    }
    return map[channel] || []
  }

  // Linux / BSD
  const binNames = {
    edge: ['microsoft-edge', 'microsoft-edge-stable', 'microsoft-edge-beta'],
    chrome: ['google-chrome', 'google-chrome-stable', 'google-chrome-beta'],
    chromium: ['chromium', 'chromium-browser', '/snap/bin/chromium'],
    brave: ['brave-browser', 'brave'],
  }
  return binNames[channel] || []
}

function whichBinary(name) {
  if (name.includes('/') || name.includes('\\')) {
    return existsSync(name) ? name : null
  }
  const cmd = process.platform === 'win32' ? 'where' : 'which'
  const res = spawnSync(cmd, [name], { encoding: 'utf8' })
  if (res.status === 0 && res.stdout) {
    const first = res.stdout.split(/\r?\n/).find(Boolean)
    if (first && existsSync(first.trim())) return first.trim()
  }
  return null
}

export function findBrowserExecutable(channel = 'auto', platform = process.platform, env = process.env, existsFn = existsSync) {
  const order = channel === 'auto' ? CHANNELS : [channel]
  for (const ch of order) {
    for (const cand of getCandidateExecutables(ch, platform, env)) {
      if (cand.includes('/') || cand.includes('\\')) {
        if (existsFn(cand)) return { channel: ch, executable: cand }
      } else if (platform !== 'win32' && platform !== 'darwin') {
        const resolved = whichBinary(cand)
        if (resolved) return { channel: ch, executable: resolved }
      }
    }
  }
  return null
}

export function buildLaunchArgs({ port = 9222, profileDir, startUrl = 'about:blank', headless = false }) {
  const args = [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
  ]
  if (headless) {
    args.push('--headless=new')
  }
  if (startUrl) {
    args.push(startUrl)
  }
  return args
}

export function parseCliArgs(argv) {
  const opts = {
    channel: 'auto',
    port: 9222,
    profileDir: '',
    startUrl: 'about:blank',
    forceSwitch: false,
    headless: false,
    dryRun: false,
    json: false,
    help: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '-h' || a === '--help') opts.help = true
    else if (a === '--channel' && argv[i + 1]) opts.channel = argv[++i].toLowerCase()
    else if (a === '--port' && argv[i + 1]) opts.port = Number.parseInt(argv[++i], 10)
    else if (a === '--profile-dir' && argv[i + 1]) opts.profileDir = argv[++i]
    else if ((a === '--url' || a === '--start-url') && argv[i + 1]) opts.startUrl = argv[++i]
    else if (a === '--force-switch') opts.forceSwitch = true
    else if (a === '--headless') opts.headless = true
    else if (a === '--dry-run') opts.dryRun = true
    else if (a === '--json') opts.json = true
    else throw new Error(`Unknown argument: ${a}`)
  }
  if (!['auto', ...CHANNELS].includes(opts.channel)) {
    throw new Error(`Unsupported channel '${opts.channel}'. Use auto|${CHANNELS.join('|')}`)
  }
  if (!Number.isInteger(opts.port) || opts.port < 1 || opts.port > 65535) {
    throw new Error(`Invalid port: ${opts.port}`)
  }
  return opts
}

function printHelp(log = console.log) {
  log(`Usage: node launch_cdp_browser.mjs [options]

Options:
  --channel <name>      auto | edge | chrome | chromium | brave (default: auto)
  --port <num>          CDP port (default: 9222)
  --profile-dir <path>  Isolated user-data-dir (default: ~/.dsh/cdp-<channel>-profile)
  --url <url>           Initial URL (default: about:blank)
  --force-switch        Terminate conflicting CDP listener on --port before launch
  --headless            Launch headless browser
  --dry-run             Print resolved executable & args without launching
  --json                Output JSON result
  -h, --help            Show help`)
}

async function fetchCdpVersion(port) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 1500)
  try {
    const resp = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: controller.signal })
    if (!resp.ok) return null
    return await resp.json()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

function browserMatchesChannel(browserStr, channel) {
  if (channel === 'auto') return true
  if (channel === 'edge') return /^Edg\//i.test(browserStr || '')
  return /^Chrome\//i.test(browserStr || '') && !/^Edg\//i.test(browserStr || '')
}

function killPortListener(port) {
  if (process.platform === 'win32') {
    const ps = spawnSync(
      'pwsh',
      [
        '-NoProfile',
        '-Command',
        `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }`,
      ],
      { encoding: 'utf8' },
    )
    return ps.status === 0
  }
  const lsof = spawnSync('lsof', ['-t', `-iTCP:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' })
  if (lsof.status === 0 && lsof.stdout.trim()) {
    for (const pidStr of lsof.stdout.trim().split(/\s+/)) {
      const pid = Number.parseInt(pidStr, 10)
      if (Number.isInteger(pid) && pid > 0) {
        try {
          process.kill(pid, 'SIGTERM')
        } catch {
          // ignore
        }
      }
    }
    return true
  }
  return false
}

export async function runLauncher(argv = process.argv.slice(2), deps = {}) {
  const log = deps.log || console.log
  const errLog = deps.error || console.error
  const findExe = deps.findBrowserExecutable || findBrowserExecutable

  const opts = parseCliArgs(argv)
  if (opts.help) {
    printHelp(log)
    return 0
  }

  const found = findExe(opts.channel)
  if (!found) {
    const msg = `No supported browser (${opts.channel}) found on ${process.platform}.`
    if (opts.json) log(JSON.stringify({ ok: false, error: msg }))
    else errLog(`[ERROR] ${msg}`)
    return 1
  }

  const profileDir = resolveProfileDir(found.channel, opts.profileDir)
  const args = buildLaunchArgs({
    port: opts.port,
    profileDir,
    startUrl: opts.startUrl,
    headless: opts.headless,
  })

  if (opts.dryRun) {
    const payload = {
      ok: true,
      dryRun: true,
      platform: process.platform,
      channel: found.channel,
      executable: found.executable,
      profileDir,
      port: opts.port,
      args,
    }
    if (opts.json) log(JSON.stringify(payload, null, 2))
    else log(`[DRY-RUN] ${found.executable} ${args.join(' ')}`)
    return 0
  }

  mkdirSync(profileDir, { recursive: true })

  const existing = await fetchCdpVersion(opts.port)
  if (existing) {
    if (browserMatchesChannel(existing.Browser, opts.channel)) {
      const payload = { ok: true, alreadyRunning: true, port: opts.port, browser: existing.Browser, profileDir }
      if (opts.json) log(JSON.stringify(payload, null, 2))
      else log(`[OK] CDP browser already online: ${existing.Browser} on 127.0.0.1:${opts.port}`)
      return 0
    }
    if (!opts.forceSwitch) {
      const msg = `Port ${opts.port} is occupied by ${existing.Browser}. Pass --force-switch to replace it.`
      if (opts.json) log(JSON.stringify({ ok: false, error: msg }))
      else errLog(`[WARN] ${msg}`)
      return 1
    }
    killPortListener(opts.port)
    await new Promise(r => setTimeout(r, 800))
  }

  const child = spawn(found.executable, args, {
    detached: true,
    stdio: 'ignore',
  })
  child.unref()

  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 400))
    const ver = await fetchCdpVersion(opts.port)
    if (ver) {
      const payload = { ok: true, launched: true, channel: found.channel, port: opts.port, browser: ver.Browser, profileDir }
      if (opts.json) log(JSON.stringify(payload, null, 2))
      else log(`[OK] CDP browser started: ${ver.Browser} on 127.0.0.1:${opts.port}`)
      return 0
    }
  }

  const errMsg = `Timed out waiting for CDP endpoint on 127.0.0.1:${opts.port}`
  if (opts.json) log(JSON.stringify({ ok: false, error: errMsg }))
  else errLog(`[ERROR] ${errMsg}`)
  return 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runLauncher()
    .then(code => process.exit(code))
    .catch(err => {
      console.error(`[ERROR] ${err.message}`)
      process.exit(1)
    })
}
