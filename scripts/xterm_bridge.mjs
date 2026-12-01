/**
 * Universal WebShell terminal bridge for KKVIEW, Sugon AC Console, Open OnDemand,
 * Huawei Donau, Lenovo LiCO, and JupyterLab terminals.
 *
 * Works both inside browser_evaluate (DOM context) and in Node.js unit tests.
 */

export function findTerminalInstance(doc = globalThis.document, win = globalThis.window) {
  if (!doc) return null

  // 1. Scan .xterm elements (KKVIEW Vue2/Vue3, AC Console, JupyterLab, modern Open OnDemand)
  const xtermEls = typeof doc.querySelectorAll === 'function'
    ? Array.from(doc.querySelectorAll('.xterm'))
    : []

  for (const startEl of xtermEls) {
    let cur = startEl
    while (cur) {
      if (cur.__vue__ && cur.__vue__.term) {
        return { kind: 'xterm', portalHint: 'vue2-kkview-ac', instance: cur.__vue__.term }
      }
      if (cur.__vueParentComponent?.proxy?.term) {
        return { kind: 'xterm', portalHint: 'vue3', instance: cur.__vueParentComponent.proxy.term }
      }
      if (cur.__vueParentComponent?.setupState?.term) {
        return { kind: 'xterm', portalHint: 'vue3-setup', instance: cur.__vueParentComponent.setupState.term }
      }
      if (cur._terminal && cur._terminal.buffer) {
        return { kind: 'xterm', portalHint: 'dom-terminal', instance: cur._terminal }
      }
      if (cur.terminal && cur.terminal.buffer) {
        return { kind: 'xterm', portalHint: 'dom-terminal-prop', instance: cur.terminal }
      }
      // React fiber / props check
      for (const key of Object.keys(cur)) {
        if (key.startsWith('__reactFiber$') || key.startsWith('__reactProps$')) {
          const node = cur[key]
          const candidate = node?.memoizedProps?.term || node?.term || node?.stateNode?.term
          if (candidate && typeof candidate.paste === 'function') {
            return { kind: 'xterm', portalHint: 'react', instance: candidate }
          }
        }
      }
      cur = cur.parentElement || null
    }
  }

  // 2. Open OnDemand hterm / iframe fallback
  if (win) {
    if (win.term && typeof win.term.paste === 'function') {
      return { kind: 'xterm', portalHint: 'window-term', instance: win.term }
    }
    if (win.term_ && win.term_.io && typeof win.term_.io.sendString === 'function') {
      return { kind: 'hterm', portalHint: 'open-ondemand-hterm', instance: win.term_ }
    }
  }

  if (typeof doc.querySelectorAll === 'function') {
    const frames = Array.from(doc.querySelectorAll('iframe'))
    for (const frame of frames) {
      try {
        const fWin = frame.contentWindow
        const fDoc = frame.contentDocument || fWin?.document
        if (fDoc) {
          const nested = findTerminalInstance(fDoc, fWin)
          if (nested) {
            return { ...nested, portalHint: `iframe:${nested.portalHint}` }
          }
        }
      } catch {
        // Cross-origin frame, ignore
      }
    }
  }

  return null
}

export function extractTerminalBuffer(termObj, { maxChars = 12000 } = {}) {
  if (!termObj || !termObj.instance) return ''

  if (termObj.kind === 'hterm') {
    const t = termObj.instance
    const rows = []
    if (Array.isArray(t.scrollbackRows_)) {
      for (const r of t.scrollbackRows_) {
        rows.push(typeof r === 'string' ? r : (r?.textContent || ''))
      }
    }
    if (t.screen_ && Array.isArray(t.screen_.rowsArray)) {
      for (const r of t.screen_.rowsArray) {
        rows.push(typeof r === 'string' ? r : (r?.textContent || ''))
      }
    }
    const text = rows.join('\n').trimEnd()
    return text.length > maxChars ? text.slice(-maxChars) : text
  }

  const term = termObj.instance
  const buf = term.buffer?.active
  if (!buf) return ''

  const logicalLines = []
  for (let i = 0; i < buf.length; i++) {
    const line = buf.getLine(i)
    if (!line) continue
    const text = line.translateToString(true)
    if (line.isWrapped && logicalLines.length > 0) {
      logicalLines[logicalLines.length - 1] += text
    } else {
      logicalLines.push(text)
    }
  }

  const joined = logicalLines.join('\n').trimEnd()
  return joined.length > maxChars ? joined.slice(-maxChars) : joined
}

export function chunkText(text, chunkSize = 256) {
  if (!Number.isInteger(chunkSize) || chunkSize < 1) {
    throw new Error(`chunkSize must be a positive integer, got ${chunkSize}`)
  }
  const chars = Array.from(text)
  const chunks = []
  for (let i = 0; i < chars.length; i += chunkSize) {
    chunks.push(chars.slice(i, i + chunkSize).join(''))
  }
  return chunks
}

export function sendTerminalInput(termObj, text) {
  if (!termObj || !termObj.instance) {
    throw new Error('Terminal instance is missing')
  }
  if (termObj.kind === 'hterm') {
    termObj.instance.io.sendString(text)
    return
  }
  if (typeof termObj.instance.paste === 'function') {
    termObj.instance.paste(text)
    return
  }
  if (typeof termObj.instance.input === 'function') {
    termObj.instance.input(text)
    return
  }
  throw new Error('Terminal instance supports neither paste() nor sendString()')
}

export async function pasteChunkedCommand(termObj, command, options = {}) {
  const {
    chunkSize = 256,
    chunkDelayMs = 20,
    pollIntervalMs = 200,
    maxPolls = 50,
    maxChars = 12000,
    markerId = Math.random().toString(36).slice(2, 10),
    sleepFn = (ms) => new Promise((r) => setTimeout(r, ms)),
  } = options

  const donePrefix = `__HPC_DONE_${markerId}:`
  const wrapped = `${command}; printf '\\n${donePrefix}%d__\\n' $?\n`
  const chunks = chunkText(wrapped, chunkSize)

  for (let i = 0; i < chunks.length; i++) {
    sendTerminalInput(termObj, chunks[i])
    if (i + 1 < chunks.length && chunkDelayMs > 0) {
      await sleepFn(chunkDelayMs)
    }
  }

  const doneRegex = new RegExp(`^${donePrefix}(\\d+)__$`, 'm')
  for (let attempt = 0; attempt < maxPolls; attempt++) {
    if (pollIntervalMs > 0) await sleepFn(pollIntervalMs)
    const bufText = extractTerminalBuffer(termObj, { maxChars })
    const m = doneRegex.exec(bufText)
    if (m) {
      return {
        ok: true,
        exitCode: Number.parseInt(m[1], 10),
        chunksSent: chunks.length,
        marker: donePrefix,
        output: bufText,
      }
    }
  }

  return {
    ok: false,
    timeout: true,
    chunksSent: chunks.length,
    marker: donePrefix,
    output: extractTerminalBuffer(termObj, { maxChars }),
  }
}
