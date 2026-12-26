// "All pages": a window that lists every page of the site, opened by a button or the "/" key. Arrows move, Enter opens,
// Esc closes. Used by the home page and the map page. A hosted copy lists only the pages it holds (lib/site.js).
import { SITE } from './lib/site.js'
import { loadIndex } from './lib/data.js'
import { availableGroups, GROUPS } from './lib/home-tools.js'

// NIBRS checker and the agency report card are left off this list for now (their pages still exist).
const ALL_PAGES = [
  ['/', 'Home', 'Ask a question in your own words'],
  ['/husky-explorer-preview/map.html', 'Map', 'Counties, towns, tracts and more'],
  ['/husky-explorer-preview/profile.html', 'Location profile', 'One place at a glance'],
  ['/husky-explorer-preview/report.html', 'Report builder', 'Pick measures, get a report'],
  ['/husky-explorer-preview/compare.html', 'Compare locations', 'Side by side'],
  ['/husky-explorer-preview/tables.html', 'Data tables', 'Every table, to download'],
  ['/husky-explorer-preview/origins.html', 'Where people come from', 'Birthplace and ancestry'],
  ['/husky-explorer-preview/commute.html', 'Commuting', 'How and how far people travel'],
  ['/husky-explorer-preview/technology.html', 'Technology', 'Internet and broadband use, 1997 to 2014'],
  ['/husky-explorer-preview/trends.html', 'Trends 2000–2024', 'Population, income and more over time'],
  ['/husky-explorer-preview/heat.html', 'Heat over time', 'Summer heat, 2000 to 2024'],
  ['/husky-explorer-preview/crime-data.html', 'Crime data', 'Reported crime for a city or town'],
  ['/husky-explorer-preview/surveys.html', 'Survey data', 'Files from household surveys'],
  ['/husky-explorer-preview/campus.html', 'Campus crime', 'Colleges and universities'],
  ['/husky-explorer-preview/sources.html', 'Data sources', 'Credits and the Census notice'],
]
export const PAGES = SITE ? ALL_PAGES.filter(([href]) => href.endsWith('/') || SITE.pages.includes(href.slice(href.lastIndexOf('/') + 1))) : ALL_PAGES

// A page the home page manages (lib/home-tools.js) is listed only when its data is built here, the same rule the home page uses.
const hidden = new Set()
let checked
const check = () =>
  (checked ??= (async () => {
    try {
      const index = await loadIndex()
      const datasets = new Set(Object.values(index).flatMap((s) => s.datasets ?? []))
      const has = async (u) => (await fetch(u, { method: 'HEAD' }).then((r) => r.ok, () => false)) || (!!SITE?.gzip && (await fetch(`${u}.gz`, { method: 'HEAD' }).then((r) => r.ok, () => false)))
      const ready = new Set((await availableGroups(SITE, datasets, has)).flatMap((g) => g.tools.map((t) => t.href)))
      for (const t of GROUPS.flatMap((g) => g.tools)) if (!ready.has(t.href)) hidden.add(t.href)
    } catch {
      // No index: leave the list as it is.
    }
  })())

const CSS = `
dialog.pages-dialog { width: min(640px, calc(100% - 32px)); max-height: 80vh; background: var(--card, #fbfaf7); color: var(--text, #23262a); border: 1px solid var(--edge, #7d8389); border-radius: 24px; padding: 14px; box-shadow: 0 24px 80px rgba(0, 0, 0, 0.3); }
dialog.pages-dialog::backdrop { background: rgba(35, 38, 42, 0.45); }
.pages-dialog .close-row { display: flex; justify-content: flex-end; margin: 0 0 4px; }
.pages-dialog .close-row button { background: none; border: 1.5px solid var(--edge, #7d8389); border-radius: 8px; padding: 4px 10px; min-height: 36px; font: inherit; font-size: 0.9rem; color: var(--muted, #575c62); cursor: pointer; }
.pages-dialog input { width: 100%; font: inherit; font-size: 1.3rem; background: transparent !important; color: var(--text, #23262a); border: 0 !important; border-bottom: 1.5px solid var(--edge, #7d8389) !important; border-radius: 0 !important; padding: 10px 8px 14px; min-height: 48px; }
.pages-dialog input:focus-visible { outline: none; box-shadow: 0 2px 0 var(--text, #23262a); }
.pages-dialog ul { list-style: none; margin: 8px 0 0; padding: 0; max-height: 52vh; overflow: auto; }
.pages-dialog li a { display: flex; justify-content: space-between; gap: 16px; padding: 10px 14px; margin: 2px 0; border-radius: 12px; color: var(--text, #23262a); text-decoration: none; min-height: 46px; align-items: center; }
.pages-dialog li a small { color: var(--muted, #575c62); font-size: 0.9rem; text-align: right; }
.pages-dialog li a:hover, .pages-dialog li a:focus-visible { background: var(--moss, var(--accent, #3f4a2c)); color: #fff; outline: none; }
.pages-dialog li a:hover small, .pages-dialog li a:focus-visible small { color: rgba(255, 255, 255, 0.85); }
.pages-dialog .keys { color: var(--muted, #575c62); font-size: 0.9rem; margin: 10px 8px 2px; }
@media (prefers-color-scheme: dark) { .pages-dialog li a:hover, .pages-dialog li a:focus-visible { color: #14130f; } .pages-dialog li a:hover small, .pages-dialog li a:focus-visible small { color: rgba(20, 19, 15, 0.8); } }
`

/** Wires the given buttons and the "/" key to the list of pages. */
export function setupPagesMenu(buttons, extras = []) {
  // extras: [{ name, about, keywords, run }] are listed after the pages; choosing one calls run() instead of going to a page.
  const style = document.createElement('style')
  style.textContent = CSS
  document.head.append(style)
  const dlg = document.createElement('dialog')
  dlg.className = 'pages-dialog'
  dlg.setAttribute('aria-label', 'All pages')
  dlg.innerHTML =
    '<form method="dialog" class="close-row"><button aria-label="Close">Esc</button></form>' +
    '<label for="pages-find" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Find a page</label>' +
    '<input id="pages-find" type="text" autocomplete="off" placeholder="Find a page">' +
    '<ul></ul><p class="keys">↑ ↓ to move · Enter to open · Esc to close</p>'
  document.body.append(dlg)
  const list = dlg.querySelector('ul')
  const find = dlg.querySelector('input')
  const draw = () => {
    const q = find.value.trim().toLowerCase()
    const extra = extras.filter((x) => !q || `${x.name} ${x.about} ${x.keywords ?? ''}`.toLowerCase().includes(q)).map((x) => {
      const li = document.createElement('li')
      const a = Object.assign(document.createElement('a'), { href: '#' })
      a.dataset.extra = '1'
      a.addEventListener('click', (e) => { e.preventDefault(); dlg.close(); setTimeout(() => x.run(), 60) })
      a.append(x.name, Object.assign(document.createElement('small'), { textContent: x.about }))
      li.append(a)
      return li
    })
    list.replaceChildren(
      ...PAGES.filter(([href, name, about]) => !hidden.has(href) && (!q || `${name} ${about}`.toLowerCase().includes(q))).map(([href, name, about]) => {
        const li = document.createElement('li')
        const a = Object.assign(document.createElement('a'), { href })
        if (href === location.pathname || (href === '/' && location.pathname === '/husky-explorer-preview/index.html')) a.setAttribute('aria-current', 'page')
        a.append(name, Object.assign(document.createElement('small'), { textContent: about }))
        li.append(a)
        return li
      }),
      ...extra,
    )
  }
  const links = () => [...list.querySelectorAll('a')]
  const open = () => {
    find.value = ''
    draw()
    dlg.showModal()
    find.focus()
    check().then(draw)
  }
  for (const b of buttons) b?.addEventListener('click', open)
  find.addEventListener('input', draw)
  find.addEventListener('keydown', (e) => {
    const l = links()
    if (e.key === 'ArrowDown' && l[0]) (e.preventDefault(), l[0].focus())
    else if (e.key === 'Enter' && l[0]) (e.preventDefault(), l[0].dataset.extra ? l[0].click() : (location.href = l[0].href))
  })
  list.addEventListener('keydown', (e) => {
    const l = links()
    const i = l.indexOf(document.activeElement)
    if (e.key === 'ArrowDown') (e.preventDefault(), l[Math.min(l.length - 1, i + 1)]?.focus())
    else if (e.key === 'ArrowUp') (e.preventDefault(), i <= 0 ? find.focus() : l[i - 1].focus())
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !dlg.open && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '') && !document.activeElement?.isContentEditable) (e.preventDefault(), open())
  })
}
