// Tiny global helpers: toast('Saved') and await ask({...}) work from any page.
const listeners = { toast: [], ask: [] }
export function on(kind, fn) { listeners[kind].push(fn); return () => { listeners[kind] = listeners[kind].filter((f) => f !== fn) } }
export function toast(message, type = 'ok') { listeners.toast.forEach((f) => f({ message, type })) }
export function ask(opts) {
  return new Promise((resolve) => {
    if (listeners.ask.length === 0) return resolve(window.confirm(opts.body || opts.title))
    listeners.ask.forEach((f) => f({ ...opts, resolve }))
  })
}
