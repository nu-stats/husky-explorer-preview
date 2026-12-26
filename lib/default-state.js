// The state a page opens on. No state is the house favorite: a visitor's last choice comes first, then California
// (the state with the most people), then the first state that has been built. `watchState` remembers the choice.
const KEY = 'husky-state'
const FALLBACK = '06'

/** The state code to open on: the one picked last time if it is built, else California, else the first built. */
export function defaultState(built, fips, storage = globalThis.localStorage) {
  let saved = null
  try { saved = storage?.getItem(KEY) } catch { /* private mode */ }
  if (saved && built[saved]) return saved
  return built[FALLBACK] ? FALLBACK : fips[0]
}

/** Remembers each state the visitor picks in the select, for the next page. */
export function watchState(select, storage = globalThis.localStorage) {
  select.addEventListener('change', () => {
    const v = select.value
    if (!/^\d{2}$/.test(v)) return
    try { storage?.setItem(KEY, v) } catch { /* private mode */ }
  })
}
