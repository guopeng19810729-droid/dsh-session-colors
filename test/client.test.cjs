'use strict'
// Node built-in test runner only: mocks the tiny browser surface used by client.js.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const CLIENT = path.join(__dirname, '..', 'client.js')
const STORAGE_KEY = 'dsh.session-marks.v1'

function boot(initial = {}, initialRows = []) {
  const storage = new Map([[STORAGE_KEY, JSON.stringify(initial)]])
  const localStorage = {
    getItem: key => storage.has(key) ? storage.get(key) : null,
    setItem: (key, value) => storage.set(key, String(value)),
  }
  const rows = []
  const makeRow = (id) => {
    const attrs = new Map([['data-row-key', `session:${id}`]])
    const row = {
      attrs,
      getAttribute: key => attrs.has(key) ? attrs.get(key) : null,
      setAttribute: (key, value) => attrs.set(key, String(value)),
      removeAttribute: key => attrs.delete(key),
      hasAttribute: key => attrs.has(key),
    }
    rows.push(row)
    return row
  }
  for (const id of initialRows) makeRow(id)
  const styles = []
  const listeners = new Map()
  const document = {
    head: { appendChild: el => styles.push(el) },
    body: {},
    createElement: () => ({ attrs: {}, setAttribute(k, v) { this.attrs[k] = v }, textContent: '', remove() { this.removed = true } }),
    querySelectorAll: (selector) => {
      assert.equal(selector, '[data-row-key^="session:"]')
      return rows
    },
  }
  class MutationObserver {
    constructor(callback) { this.callback = callback; this.disconnected = false }
    observe(target, options) { assert.equal(target, document.body); this.options = options }
    disconnect() { this.disconnected = true }
  }
  const window = {
    localStorage,
    requestAnimationFrame: callback => { callback(); return 0 },
    cancelAnimationFrame: () => {},
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: name => listeners.delete(name),
  }
  let definition
  window.__ModuleLoader__ = { load(def) { definition = def } }
  const sandbox = { window, document, MutationObserver, console, setTimeout, clearTimeout }
  vm.runInNewContext(fs.readFileSync(CLIENT, 'utf8'), sandbox, { filename: 'client.js' })
  assert.equal(definition.id, 'dsh-session-colors')
  const plugin = definition.factory()
  assert.deepEqual(Array.from(plugin.inject), ['contextMenus'])
  const registrations = []
  const cleanups = []
  const ctx = {
    contextMenus: { register(c) { registrations.push(c); return () => { c.unregistered = true } } },
    effect(fn) { cleanups.push(fn()) },
  }
  plugin.apply(ctx)
  return {
    rows, makeRow, registrations, styles, storage, listeners, cleanups,
    actions(id, target = 'session') {
      return registrations.find(c => c.target === target).resolve({ sessionId: id, displayTitle: id })
    },
    stored() { return JSON.parse(storage.get(STORAGE_KEY)) },
  }
}

test('registers both menu targets and injects two colors', () => {
  const env = boot()
  assert.deepEqual(env.registrations.map(c => c.target), ['session', 'sessionHeader'])
  assert.equal(env.styles.length, 1)
  assert.match(env.styles[0].textContent, /#ff6b6b!important/)
  assert.match(env.styles[0].textContent, /#4ade80!important/)
})

test('paints saved marks at startup, ignores invalid values and leaves unknown rows alone', () => {
  const env = boot({ saved: 'important', bad: 'blue' }, ['saved', 'other'])
  const [saved, other] = env.rows
  assert.equal(saved.getAttribute('data-dsh-session-mark'), 'important')
  assert.equal(other.getAttribute('data-dsh-session-mark'), null)
  // Invalid saved values are never treated as marks; a later save writes only valid marks.
  assert.equal(env.actions('bad').some(a => a.label === '取消标记'), false)
  env.actions('other').find(a => a.label === '标为重要').run()
  assert.deepEqual(Object.keys(env.stored()).sort(), ['other', 'saved'])
})

test('menu offers mark actions and conditionally offers clear', () => {
  const env = boot()
  assert.equal(env.actions('a').map(a => a.label).join('|'), '标为重要|标为抓紧推进')
  env.actions('a').find(a => a.id === 'dsh-session-colors.important').run()
  assert.equal(env.actions('a').map(a => a.label).join('|'), '标为重要|标为抓紧推进|取消标记')
  assert.equal(env.actions('a', 'sessionHeader').length, 3)
})

test('important and urgent are mutually exclusive and persist under the shared key', () => {
  const env = boot()
  const row = env.makeRow('one')
  env.actions('one').find(a => a.label === '标为重要').run()
  assert.equal(row.getAttribute('data-dsh-session-mark'), 'important')
  assert.deepEqual(env.stored(), { one: 'important' })
  env.actions('one').find(a => a.label === '标为抓紧推进').run()
  assert.equal(row.getAttribute('data-dsh-session-mark'), 'urgent')
  assert.deepEqual(env.stored(), { one: 'urgent' })
  env.actions('one').find(a => a.label === '取消标记').run()
  assert.equal(row.hasAttribute('data-dsh-session-mark'), false)
  assert.deepEqual(env.stored(), {})
})

test('marks are isolated by session id and storage events refresh rows', () => {
  const env = boot()
  const a = env.makeRow('a')
  const b = env.makeRow('b')
  env.actions('a').find(x => x.label === '标为重要').run()
  assert.equal(a.getAttribute('data-dsh-session-mark'), 'important')
  assert.equal(b.hasAttribute('data-dsh-session-mark'), false)
  env.storage.set(STORAGE_KEY, JSON.stringify({ b: 'urgent' }))
  env.listeners.get('storage')({ key: STORAGE_KEY })
  assert.equal(b.getAttribute('data-dsh-session-mark'), 'urgent')
  assert.equal(a.hasAttribute('data-dsh-session-mark'), false)
})

test('cleanup removes styles, observers, listeners and menu registrations', () => {
  const env = boot()
  env.cleanups.forEach(fn => typeof fn === 'function' && fn())
  assert.equal(env.styles[0].removed, true)
  assert.equal(env.listeners.has('storage'), false)
  assert.equal(env.registrations.every(c => c.unregistered), true)
})
