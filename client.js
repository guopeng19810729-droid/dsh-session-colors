/**
 * DSH-会话颜色 (dsh-session-colors) — browser half for DSH 0.3.x.
 *
 * Adds session-menu actions that mark a conversation in the browser's localStorage:
 *   important -> sidebar title red (#ff6b6b)
 *   urgent    -> sidebar title green (#4ade80)
 * The two colors are mutually exclusive. No host storage, network, dependencies or build step.
 */
window.__ModuleLoader__.load({
  id: 'dsh-session-colors',
  factory() {
    const STORAGE_KEY = 'dsh.session-marks.v1' // same key as the first hotfix; existing marks survive migration
    const ROW_SELECTOR = '[data-row-key^="session:"]'
    const ROW_ATTR = 'data-dsh-session-mark'
    const MARK_ATTR = 'data-dsh-session-colors'
    const VALID = new Set(['important', 'urgent'])
    const COLORS = { important: '#ff6b6b', urgent: '#4ade80' }
    const LABELS = {
      important: '标为重要',
      urgent: '标为抓紧推进',
      clear: '取消标记',
    }

    const CSS = [
      `[data-row-key^="session:"][data-dsh-session-mark="important"]>span:nth-of-type(2){color:${COLORS.important}!important}`,
      `[data-row-key^="session:"][data-dsh-session-mark="urgent"]>span:nth-of-type(2){color:${COLORS.urgent}!important}`,
    ].join('')

    function loadMarks() {
      const out = new Map()
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY)
        const parsed = raw ? JSON.parse(raw) : null
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [id, value] of Object.entries(parsed)) {
            if (typeof value === 'string' && VALID.has(value)) out.set(id, value)
          }
        }
      } catch (error) {
        console.warn('[dsh-session-colors] cannot read saved marks', error)
      }
      return out
    }

    function apply(ctx) {
      let marks = loadMarks()
      let refreshQueued = false
      let frame = 0
      let disposed = false

      function saveMarks() {
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(marks)))
        } catch (error) {
          console.warn('[dsh-session-colors] cannot persist marks', error)
        }
      }

      /** Paint already mounted sidebar rows whose session id has a saved mark. */
      function refreshRows() {
        refreshQueued = false
        frame = 0
        if (disposed) return
        for (const row of document.querySelectorAll(ROW_SELECTOR)) {
          const key = row.getAttribute('data-row-key') || ''
          if (!key.startsWith('session:')) continue
          const id = key.slice('session:'.length)
          const mark = marks.get(id)
          if (VALID.has(mark)) {
            if (row.getAttribute(ROW_ATTR) !== mark) row.setAttribute(ROW_ATTR, mark)
          } else if (row.hasAttribute(ROW_ATTR)) {
            row.removeAttribute(ROW_ATTR)
          }
        }
      }

      /** Coalesce DOM-mutation refreshes to at most one per animation frame. */
      function scheduleRefresh() {
        if (refreshQueued || disposed) return
        refreshQueued = true
        frame = typeof window.requestAnimationFrame === 'function'
          ? window.requestAnimationFrame(refreshRows)
          : setTimeout(refreshRows, 0)
      }

      function setMark(sessionId, value) {
        if (VALID.has(value)) marks.set(sessionId, value)
        else marks.delete(sessionId)
        saveMarks()
        refreshRows()
      }

      function resolveActions(sessionId) {
        const actions = [
          { id: 'dsh-session-colors.important', label: LABELS.important, run: () => setMark(sessionId, 'important') },
          { id: 'dsh-session-colors.urgent', label: LABELS.urgent, run: () => setMark(sessionId, 'urgent') },
        ]
        if (marks.has(sessionId)) {
          actions.push({ id: 'dsh-session-colors.clear', label: LABELS.clear, run: () => setMark(sessionId, '') })
        }
        return actions
      }

      ctx.effect(() => {
        const style = document.createElement('style')
        style.setAttribute(MARK_ATTR, 'style')
        style.textContent = CSS
        document.head.appendChild(style)
        return () => { style.remove() }
      }, 'dsh-session-colors: title colors')

      ctx.effect(() => {
        const observer = new MutationObserver(scheduleRefresh)
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['data-row-key'],
        })
        const onStorage = (event) => {
          if (event.key === null || event.key === STORAGE_KEY) {
            marks = loadMarks()
            scheduleRefresh()
          }
        }
        window.addEventListener('storage', onStorage)
        refreshRows()
        return () => {
          disposed = true
          observer.disconnect()
          window.removeEventListener('storage', onStorage)
          if (frame) {
            if (typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(frame)
            else clearTimeout(frame)
          }
        }
      }, 'dsh-session-colors: sidebar decorations')

      // Session rows use target "session"; the open conversation title uses "sessionHeader".
      for (const target of ['session', 'sessionHeader']) {
        ctx.effect(() => ctx.contextMenus.register({
          id: 'dsh-session-colors.actions',
          target,
          order: 260,
          resolve: ({ sessionId }) => resolveActions(sessionId),
        }), `dsh-session-colors: ${target} menu`)
      }
    }

    return { inject: ['contextMenus'], apply }
  },
})
