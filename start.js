import { SITE } from './lib/site.js'
import { setupPagesMenu } from './pages-menu.js'
import { loadIndex } from './lib/data.js'
import { ICONS, TONES } from './lib/home-icons.js'
import { availableGroups } from './lib/home-tools.js'
import { GRID } from './lib/us-dots.js'

// The start page: one question that opens the map with the request filled in, a halftone map, and a list of every page.
const $ = (id) => document.getElementById(id)

// Ask: the map page takes the request, shows what it understood, and draws nothing until the person says yes.
function ask(text) {
  const t = text.trim()
  if (t) location.href = `/husky-explorer-preview/map.html?ask=${encodeURIComponent(t)}`
}
$('ask').addEventListener('submit', (e) => {
  e.preventDefault()
  ask($('q').value)
})
// The hosted copy holds Census, crime and technology data only: its last example asks for one of those.
if (SITE) {
  const last = [...document.querySelectorAll('[data-ask]')].at(-1)
  if (last) {
    last.dataset.ask = 'Poverty in Cook County, Illinois'
    last.textContent = 'Poverty rate'
  }
}
for (const b of document.querySelectorAll('[data-ask]')) b.addEventListener('click', () => ask(b.dataset.ask))

// The list of every page (pages-menu.js): the button, the link in the text, and the "/" key.
setupPagesMenu([$('open-pages'), $('open-pages-2')])

// The tools: three large choices, then a quiet list. Each shows only when its page is in this copy and its data is built.
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const head = (url) => fetch(url, { method: 'HEAD' }).then((r) => r.ok, () => false)
// A hosted copy keeps the large data files gzipped (X.json.gz), so a file counts when either form is there.
const exists = async (url) => (await head(url)) || (!!SITE?.gzip && (await head(`${url}.gz`)))
const icon = (t) => `<span class="ico" style="color:${TONES[t.id][0]}">${ICONS[t.id]}</span>`
const big = (t) => `<a class="big" href="${t.href}">${icon(t)}<b>${esc(t.name)}</b><span class="about">${esc(t.about)}</span></a>`
const row = (t) => `<a class="row${t.warn ? ' warn' : ''}" href="${t.href}">${icon(t)}<span class="name">${esc(t.name)}</span><span class="about">${esc(t.about)}</span><span class="go" aria-hidden="true">→</span></a>`
const section = (g) => `<section class="sec" aria-label="${esc(g.title)}"><h2>${esc(g.title)}</h2>${g.tools.map(row).join('')}</section>`
async function drawTools() {
  const index = await loadIndex().catch(() => null)
  const datasets = new Set(index ? Object.values(index).flatMap((s) => s.datasets) : [])
  const groups = await availableGroups(SITE, datasets, exists)
  const lead = groups.find((g) => g.lead)
  const rest = groups.filter((g) => !g.lead)
  const half = Math.ceil(rest.length / 2)
  $('tools').innerHTML =
    (lead ? `<div class="bigs">${lead.tools.map(big).join('')}</div>` : '') +
    `<div class="lists"><div>${rest.slice(0, half).map(section).join('')}</div><div>${rest.slice(half).map(section).join('')}</div></div>`
}
drawTools()

// The map behind the heading: the lower 48 states as dots (lib/us-dots.js). A dot's size and shade follow its county's population, smoky blue to steel.
// Decoration only.
const svg = $('dots')
const dark = matchMedia('(prefers-color-scheme: dark)').matches
const RAMP = dark
  ? ['#2c3a44', '#34454f', '#3f525e', '#4b6170', '#5b7384', '#6e8798', '#839cac', '#9bb1bf', '#b3c5d0', '#cad8e0']
  : ['#e6ecef', '#d9e2e8', '#c9d6de', '#b8c9d4', '#a6bbc8', '#94adbc', '#829fb0', '#7192a5', '#628599', '#55788d']
const CELL = 7.4
const OX = 300
const OY = 18
svg.setAttribute('viewBox', '0 0 1440 720')
svg.setAttribute('preserveAspectRatio', 'xMidYMin slice')
const dots = []
GRID.forEach((row, gy) => {
  for (let gx = 0; gx < row.length; gx++) {
    const v = row.charCodeAt(gx) - 48
    if (v < 0 || v > 9) continue
    dots.push(`<circle cx="${(OX + (gx + 0.5) * CELL).toFixed(1)}" cy="${(OY + (gy + 0.5) * CELL).toFixed(1)}" r="${(CELL * (0.2 + 0.3 * (v / 9))).toFixed(2)}" fill="${RAMP[v]}"/>`)
  }
})
svg.innerHTML = dots.join('')
