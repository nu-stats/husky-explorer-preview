// The map page's chrome: two small buttons at the top ("Husky Explorer" and "All pages"), and a dock at the bottom that folds the
// two sheets (map controls, details) in and out. Keys: 1, 2, and M for both. Credits are an entry at the end of "All pages".
import { setupPagesMenu } from './pages-menu.js'

const main = document.getElementById('main')
const credits = document.getElementById('credits')
const pagesButton = document.getElementById('open-pages')
const wide = matchMedia('(min-width: 901px)') // narrower windows keep the stacked page: no dock, credits stay at the foot

// ---- the sheets and the dock -------------------------------------------------------------------------------------------
const sides = [
  { key: 'left', box: document.querySelector('.float'), name: 'map controls', label: 'Controls', icon: '<path d="M2 4h12M2 8h12M2 12h7"/>', digit: '1' },
  { key: 'right', box: document.querySelector('aside'), name: 'details panel', label: 'Details', icon: '<rect x="2.5" y="2.5" width="11" height="11" rx="3"/><path d="M9.5 2.5v11"/>', digit: '2' },
].filter((side) => side.box)
const saved = (() => { try { return JSON.parse(localStorage.getItem('husky-sheets') || '{}') } catch { return {} } })()
const remember = () => { try { localStorage.setItem('husky-sheets', JSON.stringify(saved)) } catch { /* private mode: it just will not be remembered */ } }
const svg = (inner) => `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`

const dock = document.createElement('div')
dock.className = 'dock'
dock.setAttribute('role', 'toolbar')
dock.setAttribute('aria-label', 'Menus')
for (const side of sides) {
  side.box.id = side.box.id || `sheet-${side.key}`
  side.button = document.createElement('button')
  side.button.type = 'button'
  side.button.className = `dock-${side.key}`
  side.button.setAttribute('aria-controls', side.box.id)
  side.button.innerHTML = `${svg(side.icon)}${side.label} <kbd aria-hidden="true">${side.digit}</kbd>`
  side.button.title = `${side.label} (key ${side.digit})`
  dock.append(side.button)
}
const both = document.createElement('button')
both.type = 'button'
both.className = 'dock-both'
both.setAttribute('aria-label', 'Hide or show both menus')
both.title = 'Hide or show both menus (key M)'
both.innerHTML = `${svg('<path d="M3 6l5 4 5-4"/>')}<kbd aria-hidden="true">M</kbd>`
dock.append(Object.assign(document.createElement('span'), { className: 'dock-sep' }), both)
document.body.append(dock)

const isFolded = (side) => document.body.classList.contains(`fold-${side.key}`)
// Each sheet shrinks toward the button that owns it: aim its transform origin there before it moves.
function aim(box, button) {
  const at = button.getBoundingClientRect()
  box.style.transformOrigin = `${at.left + at.width / 2 - box.offsetLeft}px ${at.top + at.height / 2 - box.offsetTop}px`
}
function set(side, folded, remembered = true) {
  aim(side.box, side.button)
  document.body.classList.toggle(`fold-${side.key}`, folded)
  side.button.setAttribute('aria-expanded', String(!folded))
  if (folded && side.box.contains(document.activeElement)) side.button.focus()
  if (remembered) { saved[side.key] = folded; remember() }
}
const start = (side) => Boolean(saved[side.key]) && !new URLSearchParams(location.search).has('ask')
for (const side of sides) {
  set(side, start(side), false)
  side.button.addEventListener('click', () => set(side, !isFolded(side)))
}
both.addEventListener('click', toggleBoth)
function toggleBoth() {
  const fold = sides.some((side) => !isFolded(side))
  for (const side of sides) set(side, fold)
}

// The dock fades when the pointer is away from the foot of the window and no key was pressed lately.
let idle = 0
const wake = () => { dock.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => dock.classList.add('idle'), 3500) }
addEventListener('pointermove', (e) => { if (e.clientY > innerHeight - 140) wake() })
addEventListener('keydown', wake)
dock.addEventListener('focusin', wake)
wake()

// ---- credits: a sheet that unfolds out of the "All pages" button ---------------------------------------------------------
const creditsOpen = () => !document.body.classList.contains('fold-credits')
function setCredits(open) {
  if (!credits) return
  if (!wide.matches) { if (open) { credits.scrollIntoView({ block: 'center' }); credits.focus({ preventScroll: true }) } return }
  aim(credits, pagesButton)
  document.body.classList.toggle('fold-credits', !open)
  credits.toggleAttribute('inert', !open)
  if (open) credits.focus({ preventScroll: true })
  else if (credits.contains(document.activeElement)) pagesButton.focus()
}
if (credits) {
  const notices = document.getElementById('notices')
  const sync = () => { if (notices) notices.open = wide.matches; document.body.classList.toggle('fold-credits', wide.matches); credits.toggleAttribute('inert', wide.matches) }
  sync()
  wide.addEventListener('change', sync)
  credits.querySelector('.credits-close')?.addEventListener('click', () => setCredits(false))
  // a click anywhere else on the page puts it away
  document.addEventListener('pointerdown', (e) => { if (creditsOpen() && !credits.contains(e.target) && !pagesButton.contains(e.target)) setCredits(false) })
}
setupPagesMenu([pagesButton], credits ? [{ name: 'Credits and notices', about: 'Who supplied the data, and the Census notice', keywords: 'credits notices sources licences attribution census', run: () => setCredits(true) }] : [])

// ---- keys ----------------------------------------------------------------------------------------------------------------
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
  const t = e.target
  if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return
  if (e.key === 'Escape' && credits && creditsOpen() && wide.matches) { setCredits(false); e.preventDefault(); return }
  if (!wide.matches) return
  const side = sides.find((s) => s.digit === e.key)
  if (side) set(side, !isFolded(side))
  else if (e.key.toLowerCase() === 'm' && sides.length) toggleBoth()
  else return
  e.preventDefault()
})
