/**
 * Sanitized offline DOM & terminal mocks for KKVIEW, Sugon AC Console,
 * Open OnDemand (xterm + hterm), and React-based HPC web portals.
 */

export function createMockXterm({ initialLines = [], autoRespond = null } = {}) {
  const pastedChunks = []
  const lines = initialLines.map((item) =>
    typeof item === 'string'
      ? { text: item, isWrapped: false }
      : { text: item.text, isWrapped: Boolean(item.isWrapped) },
  )

  const term = {
    buffer: {
      active: {
        get length() {
          return lines.length
        },
        getLine(idx) {
          const row = lines[idx]
          if (!row) return null
          return {
            isWrapped: row.isWrapped,
            translateToString(trimRight = true) {
              return trimRight ? row.text.replace(/\s+$/, '') : row.text
            },
          }
        },
      },
    },
    paste(chunk) {
      pastedChunks.push(chunk)
      if (autoRespond) {
        autoRespond({ chunk, pastedChunks, lines })
      }
    },
    _pastedChunks: pastedChunks,
    _lines: lines,
  }
  return term
}

export function createMockHterm({ scrollback = [], screen = [], autoRespond = null } = {}) {
  const sentChunks = []
  const scrollRows = scrollback.map((t) => ({ textContent: t }))
  const screenRows = screen.map((t) => ({ textContent: t }))

  return {
    scrollbackRows_: scrollRows,
    screen_: { rowsArray: screenRows },
    io: {
      sendString(chunk) {
        sentChunks.push(chunk)
        if (autoRespond) {
          autoRespond({ chunk, sentChunks, scrollRows, screenRows })
        }
      },
    },
    _sentChunks: sentChunks,
  }
}

export function createKkviewVue2Dom(term) {
  const xtermEl = { parentElement: null }
  const vueWrapper = { __vue__: { term }, parentElement: null }
  xtermEl.parentElement = vueWrapper
  return {
    doc: {
      querySelectorAll(sel) {
        if (sel === '.xterm') return [xtermEl]
        return []
      },
    },
    win: {},
  }
}

export function createAcConsoleVue3Dom(term) {
  const xtermEl = { parentElement: null }
  const vue3Wrapper = { __vueParentComponent: { proxy: { term } }, parentElement: null }
  xtermEl.parentElement = vue3Wrapper
  return {
    doc: {
      querySelectorAll(sel) {
        if (sel === '.xterm') return [xtermEl]
        return []
      },
    },
    win: {},
  }
}

export function createOpenOnDemandIframeDom(term) {
  const innerXterm = { _terminal: term, parentElement: null }
  const innerDoc = {
    querySelectorAll(sel) {
      if (sel === '.xterm') return [innerXterm]
      return []
    },
  }
  const iframe = {
    contentWindow: { document: innerDoc },
    contentDocument: innerDoc,
  }
  return {
    doc: {
      querySelectorAll(sel) {
        if (sel === 'iframe') return [iframe]
        return []
      },
    },
    win: {},
  }
}

export function createOpenOnDemandHtermDom(hterm) {
  return {
    doc: { querySelectorAll: () => [] },
    win: { term_: hterm },
  }
}

export function createReactFiberDom(term) {
  const xtermEl = {
    __reactFiber$mock99: { memoizedProps: { term } },
    parentElement: null,
  }
  return {
    doc: {
      querySelectorAll(sel) {
        if (sel === '.xterm') return [xtermEl]
        return []
      },
    },
    win: {},
  }
}
