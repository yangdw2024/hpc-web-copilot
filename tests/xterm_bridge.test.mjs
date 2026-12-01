import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildLaunchArgs,
  findBrowserExecutable,
  parseCliArgs,
  resolveProfileDir,
  runLauncher,
} from '../scripts/launch_cdp_browser.mjs'
import {
  chunkText,
  extractTerminalBuffer,
  findTerminalInstance,
  pasteChunkedCommand,
} from '../scripts/xterm_bridge.mjs'
import {
  createAcConsoleVue3Dom,
  createKkviewVue2Dom,
  createMockHterm,
  createMockXterm,
  createOpenOnDemandHtermDom,
  createOpenOnDemandIframeDom,
  createReactFiberDom,
} from './fixtures/portal_mocks.mjs'

test('findTerminalInstance detects KKVIEW Vue2, AC Console Vue3, Open OnDemand iframe & hterm, and React fiber', () => {
  const term = createMockXterm()
  const hterm = createMockHterm()

  const kk = findTerminalInstance(createKkviewVue2Dom(term).doc, {})
  assert.equal(kk?.kind, 'xterm')
  assert.equal(kk?.portalHint, 'vue2-kkview-ac')
  assert.equal(kk?.instance, term)

  const ac = findTerminalInstance(createAcConsoleVue3Dom(term).doc, {})
  assert.equal(ac?.kind, 'xterm')
  assert.equal(ac?.portalHint, 'vue3')
  assert.equal(ac?.instance, term)

  const oodIframe = findTerminalInstance(createOpenOnDemandIframeDom(term).doc, {})
  assert.equal(oodIframe?.kind, 'xterm')
  assert.equal(oodIframe?.portalHint, 'iframe:dom-terminal')
  assert.equal(oodIframe?.instance, term)

  const oodHtermDom = createOpenOnDemandHtermDom(hterm)
  const oodHterm = findTerminalInstance(oodHtermDom.doc, oodHtermDom.win)
  assert.equal(oodHterm?.kind, 'hterm')
  assert.equal(oodHterm?.portalHint, 'open-ondemand-hterm')
  assert.equal(oodHterm?.instance, hterm)

  const react = findTerminalInstance(createReactFiberDom(term).doc, {})
  assert.equal(react?.kind, 'xterm')
  assert.equal(react?.portalHint, 'react')
  assert.equal(react?.instance, term)
})

test('extractTerminalBuffer unwraps isWrapped lines and trims output cleanly', () => {
  const term = createMockXterm({
    initialLines: [
      '[user@login01 ~]$ sinfo -o "%16P %8t %N"   ',
      { text: 'compute*         mix      node[01-04', isWrapped: false },
      { text: ',05-08]                           ', isWrapped: true },
      '                                          ',
    ],
  })
  const text = extractTerminalBuffer({ kind: 'xterm', instance: term })
  assert.equal(
    text,
    '[user@login01 ~]$ sinfo -o "%16P %8t %N"\ncompute*         mix      node[01-04,05-08]',
  )

  const bounded = extractTerminalBuffer({ kind: 'xterm', instance: term }, { maxChars: 20 })
  assert.equal(bounded.length, 20)
  assert.ok(bounded.endsWith('node[01-04,05-08]'))
})

test('extractTerminalBuffer handles Open OnDemand hterm scrollback + screen rows', () => {
  const hterm = createMockHterm({
    scrollback: ['line-1', 'line-2'],
    screen: ['[user@login01 ~]$ whoami', 'researcher01', ''],
  })
  const out = extractTerminalBuffer({ kind: 'hterm', instance: hterm })
  assert.equal(out, 'line-1\nline-2\n[user@login01 ~]$ whoami\nresearcher01')
})

test('pasteChunkedCommand splits long commands cleanly, preserves order, and parses sentinel exit code', async () => {
  let received = ''
  const term = createMockXterm({
    autoRespond: ({ chunk, lines }) => {
      received += chunk
      if (received.endsWith('\n')) {
        lines.push({ text: `[user@login01 ~]$ ${received.trimEnd()}`, isWrapped: false })
        lines.push({ text: 'CLUSTER_NAME="demo_hpc"', isWrapped: false })
        lines.push({ text: '__HPC_DONE_test01:0__', isWrapped: false })
      }
    },
  })

  const longCmd = 'echo ' + 'A'.repeat(900) + ' && bash probe_cluster.sh'
  const res = await pasteChunkedCommand(
    { kind: 'xterm', instance: term },
    longCmd,
    {
      chunkSize: 128,
      chunkDelayMs: 0,
      pollIntervalMs: 0,
      maxPolls: 5,
      markerId: 'test01',
    },
  )

  assert.equal(res.ok, true)
  assert.equal(res.exitCode, 0)
  assert.ok(res.chunksSent > 7)
  for (const c of term._pastedChunks) {
    assert.ok(c.length <= 128)
  }
  assert.equal(term._pastedChunks.join(''), `${longCmd}; printf '\\n__HPC_DONE_test01:%d__\\n' $?\n`)
  assert.ok(res.output.includes('CLUSTER_NAME="demo_hpc"'))
})

test('pasteChunkedCommand captures non-zero exit code and timeout safely', async () => {
  let buf = ''
  const errTerm = createMockXterm({
    autoRespond: ({ chunk, lines }) => {
      buf += chunk
      if (buf.endsWith('\n')) {
        lines.push({ text: '[SAFETY BLOCK] disallowed workdir', isWrapped: false })
        lines.push({ text: '__HPC_DONE_err02:1__', isWrapped: false })
      }
    },
  })
  const errRes = await pasteChunkedCommand(
    { kind: 'xterm', instance: errTerm },
    'bash g16_sub.sh mol.gjf',
    { chunkDelayMs: 0, pollIntervalMs: 0, maxPolls: 3, markerId: 'err02' },
  )
  assert.equal(errRes.ok, true)
  assert.equal(errRes.exitCode, 1)

  const silentTerm = createMockXterm()
  const timeoutRes = await pasteChunkedCommand(
    { kind: 'xterm', instance: silentTerm },
    'sleep 999',
    { chunkDelayMs: 0, pollIntervalMs: 0, maxPolls: 2, markerId: 'tmo03' },
  )
  assert.equal(timeoutRes.ok, false)
  assert.equal(timeoutRes.timeout, true)
})

test('chunkText splits cleanly and rejects invalid chunk sizes', () => {
  assert.deepEqual(chunkText('abcdef', 2), ['ab', 'cd', 'ef'])
  assert.throws(() => chunkText('abc', 0))
})

test('launch_cdp_browser cross-platform discovery, profile isolation, and --dry-run CLI', async () => {
  const macHit = findBrowserExecutable(
    'edge',
    'darwin',
    { HOME: '/Users/alice' },
    (p) => p === '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  )
  assert.equal(macHit?.channel, 'edge')
  assert.match(macHit?.executable || '', /Microsoft Edge/)

  const winHit = findBrowserExecutable(
    'chrome',
    'win32',
    {
      ProgramFiles: 'C:\\Program Files',
      'ProgramFiles(x86)': 'C:\\Program Files (x86)',
      LOCALAPPDATA: 'C:\\Users\\alice\\AppData\\Local',
    },
    (p) => p.endsWith('chrome.exe') && p.includes('Program Files\\Google'),
  )
  assert.equal(winHit?.channel, 'chrome')

  const prof = resolveProfileDir('edge', '', '/home/alice')
  assert.ok(prof.includes('.dsh'))
  assert.ok(prof.includes('cdp-edge-profile'))

  const args = buildLaunchArgs({ port: 9223, profileDir: prof, startUrl: 'https://hpc.example.edu.cn' })
  assert.ok(args.includes('--remote-debugging-port=9223'))
  assert.ok(args.includes(`--user-data-dir=${prof}`))
  assert.ok(args.includes('https://hpc.example.edu.cn'))

  const parsed = parseCliArgs(['--channel', 'chrome', '--port', '9333', '--dry-run', '--json'])
  assert.equal(parsed.channel, 'chrome')
  assert.equal(parsed.port, 9333)
  assert.equal(parsed.dryRun, true)

  const logs = []
  const rcHelp = await runLauncher(['--help'], { log: (m) => logs.push(m) })
  assert.equal(rcHelp, 0)
  assert.match(logs.join('\n'), /launch_cdp_browser\.mjs/)

  const dryLogs = []
  const rcDry = await runLauncher(
    ['--channel', 'edge', '--port', '9444', '--url', 'https://hpc.example.edu.cn', '--dry-run', '--json'],
    {
      log: (m) => dryLogs.push(m),
      findBrowserExecutable: () => ({ channel: 'edge', executable: '/usr/bin/microsoft-edge' }),
    },
  )
  assert.equal(rcDry, 0)
  const payload = JSON.parse(dryLogs.join(''))
  assert.equal(payload.dryRun, true)
  assert.equal(payload.channel, 'edge')
  assert.equal(payload.port, 9444)
  assert.equal(payload.executable, '/usr/bin/microsoft-edge')
})
