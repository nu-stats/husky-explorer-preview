// Technology: Internet and broadband use by state and county, 1997 to 2014, from the Iowa-ASU Broadband Data Portal (built by
// node src/build-sources.ts --sources broadband). A map shaded by one measure and year, a ranked list, one area's years, and downloads.
import { loadGeometry, loadIndex, loadTable } from './lib/data.js'
import { ALL_STATES } from './lib/national.js'
import { defaultState, watchState } from './lib/default-state.js'
import { ALL_MEASURES as MEASURES, breaks, classOf, DATASET, fitProjection, format, lastOf, legendLabels, MAP_HEIGHT, MAP_WIDTH, nationalProjection, outlinePath, RAMP, seriesOf, TABLE, toCsv, valueOf, yearsOf } from './lib/technology.js'

const el = (id) => document.getElementById(id)
const make = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props)
  e.append(...kids)
  return e
}
const SVG = 'http://www.w3.org/2000/svg'
const svg = (tag, attrs = {}) => {
  const e = document.createElementNS(SVG, tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
  return e
}
const PROVIDERS = MEASURES.find((m) => m.key === 'PROV')
const mapKey = () => (view.level === 'tract' ? `tract:${view.state}` : view.level)
const projectFor = (data, id) => (view.level === 'tract' ? data.fit : project(projectionKey(id)))

const view = { measure: 0, level: 'state', year: 2014, selected: null, find: '', state: null }
let built = {}
const loaded = {} // by level, or tract:<state>: { variables, rows, features, states } // { variables, rows, geo: Feature[] }
const NONE = 'var(--none)' // a place with no estimate (a color per light or dark mode, in style.css)
// Dark mode: the highest class is the brightest, so the shading stands out from the dark panel.
const DARK = window.matchMedia('(prefers-color-scheme: dark)').matches
const SHADES = DARK ? [...RAMP].reverse() : RAMP
const PLURAL = { state: 'states', county: 'counties', msa: 'metropolitan areas', pcity: 'principal cities of metropolitan areas', tract: 'census tracts' }
const SINGULAR = { state: 'State', county: 'County', msa: 'Metropolitan area', pcity: 'Principal cities', tract: 'Census tract' }
// The map draws Alaska and Hawaii in insets, so it asks for a state's code: a metro area is always on the lower-48 map, whatever its code starts with.
const projectionKey = (id) => (view.level === 'msa' || view.level === 'pcity' ? '00' : id.slice(0, 2))

// ---- loading ------------------------------------------------------------------------------------------------------------------
async function loadLevel(level) {
  const slot = level === 'tract' ? `tract:${view.state}` : level
  if (loaded[slot]) return loaded[slot]
  loaded[slot] = (async () => {
    // The tract counts are their own dataset, on the 2010 tracts, one state at a time.
    if (level === 'tract') {
      const [t, geo] = await Promise.all([loadTable(PROVIDERS.dataset, PROVIDERS.table, 'tract', view.state), loadGeometry('tract', view.state, 2010)])
      return { variables: t.file.variables, rows: t.file.rows, features: geo.features, states: [], fit: fitProjection(geo.features) }
    }
    if (level === 'state') {
      const [t, geo] = await Promise.all([loadTable(DATASET, TABLE, 'state', ALL_STATES), loadGeometry('state', 'us')])
      return { variables: t.file.variables, rows: t.file.rows, features: geo.features, states: [] }
    }
    // The 50 largest metropolitan areas are one national table and one national boundary file, on the 2013 definitions the data use.
    // The principal cities of the same areas: the workbook's estimate for the cities taken together, drawn as their place outlines.
    if (level === 'msa' || level === 'pcity') {
      const [t, geo] = await Promise.all([loadTable(DATASET, TABLE, level, 'us'), loadGeometry(level, 'us')])
      return { variables: t.file.variables, rows: t.file.rows, features: geo.features, states: [] }
    }
    // The index says which states have the dataset, not at which level: a state with no covered county answers 404, and is left out.
    const asked = Object.keys(built).filter((s) => built[s].levels.includes('county') && built[s].datasets.includes(DATASET))
    const got = await Promise.allSettled(asked.map((s) => loadTable(DATASET, TABLE, 'county', s)))
    const states = asked.filter((_, i) => got[i]?.status === 'fulfilled')
    const tables = got.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
    if (!tables.length) throw new Error('No county estimates have been built. Run "Fetch data", or: node src/build-sources.ts --sources broadband')
    const geos = await Promise.all(states.map((s) => loadGeometry('county', s)))
    const rows = Object.assign({}, ...tables.map((t) => t.file.rows))
    return { variables: tables[0].file.variables, rows, features: geos.flatMap((g) => g.features), states }
  })()
  loaded[slot].catch(() => (loaded[slot] = null))
  return loaded[slot]
}

// ---- drawing --------------------------------------------------------------------------------------------------------------------
const project = nationalProjection()
let stateOutlines = null
let paths = new Map() // area id -> <path> of the level on screen

function allValues(data, m) {
  const out = []
  for (const id of Object.keys(data.rows)) for (const y of yearsOf(m)) out.push(valueOf(data.variables, data.rows[id], m, y))
  return out
}

async function draw() {
  el('status').textContent = ''
  const m = MEASURES[view.measure]
  view.year = Math.min(lastOf(m), Math.max(m.first, view.year))
  const year = el('year')
  year.min = String(m.first)
  year.max = String(lastOf(m))
  year.value = String(view.year)
  el('year-out').textContent = String(view.year)
  el('measure-about').textContent = m.about + (m.unit !== 'count' && m.first > 1997 ? ` Estimated from ${m.first} on.` : '')
  const data = await loadLevel(view.level)
  const limits = breaks(allValues(data, m))
  // N is the number of areas that have an estimate for this measure and year.
  const n = Object.keys(data.rows).filter((id) => valueOf(data.variables, data.rows[id], m, view.year) !== null).length
  el('title').textContent = `${m.label}, ${view.year}: ${PLURAL[view.level]} (N=${n.toLocaleString('en-US')})`
  if (!el('tech-map').firstChild || el('tech-map').dataset.level !== mapKey()) buildMap(data)
  for (const [id, path] of paths) {
    const v = valueOf(data.variables, data.rows[id], m, view.year)
    const c = classOf(v, limits)
    path.style.fill = c < 0 ? NONE : (SHADES[Math.min(c, SHADES.length - 1)] ?? NONE)
    // A city is a speck on a national map: its outline takes the fill color, wide enough to see.
    if (view.level === 'pcity') path.style.stroke = path.style.fill
    path.dataset.value = v === null ? '' : String(v)
  }
  // How many areas fall in each class this year, so each legend entry says how much of the map it covers.
  const counts = new Array(limits.length + 1).fill(0)
  for (const id of Object.keys(data.rows)) {
    const c = classOf(valueOf(data.variables, data.rows[id], m, view.year), limits)
    if (c >= 0) counts[Math.min(c, counts.length - 1)]++
  }
  legend(limits, m, counts, Math.max(0, data.features.length - counts.reduce((a, b) => a + b, 0)))
  list(data, m)
  hover(null, data)
  detail(data)
}

function buildMap(data) {
  paths = new Map()
  const root = svg('svg', { viewBox: `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`, 'aria-hidden': 'true', focusable: 'false' })
  const layer = (cls) => root.appendChild(svg('g', { class: cls }))
  const fill = layer('areas')
  for (const f of data.features) {
    if (!f.geometry) continue
    const id = f.properties.id
    const d = outlinePath(f.geometry, projectFor(data, id))
    if (!d) continue
    const p = svg('path', { d, class: (id in data.rows ? 'area' : 'area none') + (view.level === 'pcity' ? ' speck' : ''), 'data-id': id })
    p.style.fill = NONE
    fill.appendChild(p)
    if (id in data.rows) paths.set(id, p)
  }
  // The state lines on top, so counties read as parts of states.
  const lines = layer('states')
  const draw = (features) => {
    for (const f of features) {
      if (!f.geometry) continue
      const d = outlinePath(f.geometry, project(f.properties.id.slice(0, 2)))
      if (d) lines.appendChild(svg('path', { d, class: 'state-line' }))
    }
  }
  if (view.level === 'state' || view.level === 'tract') draw([])
  else if (stateOutlines) draw(stateOutlines)
  const box = el('tech-map')
  box.replaceChildren(root)
  box.dataset.level = mapKey()
  root.addEventListener('pointermove', (e) => hover(e.target.closest?.('[data-id]')?.dataset.id ?? null, data))
  root.addEventListener('pointerleave', () => hover(null, data))
  root.addEventListener('click', (e) => {
    const id = e.target.closest?.('[data-id]')?.dataset.id
    if (id && id in data.rows) select(id)
  })
}

// A state's row is named by the boundary file (the population file the build matched states to has only a placeholder name).
const nameOf = (data, id) => {
  const n = data.rows[id]?.n
  if (n && !/^state \d+$/.test(n)) return n
  return data.features.find((f) => f.properties.id === id)?.properties.name ?? id
}

function hover(id, data) {
  const m = MEASURES[view.measure]
  const box = el('readout')
  const shown = id ?? view.selected
  if (!shown || !(shown in data.rows)) {
    const all = valuesIn(data, m, view.year)
    const mid = quantile(all, 0.5)
    box.replaceChildren(
      make('b', { textContent: `All ${PLURAL[view.level]}: middle ${mid === null ? 'none' : format(mid, m)}` }),
      make('span', { textContent: ` ${m.label}, ${view.year}, of ${all.length.toLocaleString('en-US')} areas with a value. Point at an area or pick one from the list.` }),
    )
    return
  }
  const v = valueOf(data.variables, data.rows[shown], m, view.year)
  box.replaceChildren(make('b', { textContent: nameOf(data, shown) }), make('span', { textContent: ` ${m.label}, ${view.year}: ${format(v, m)}` }))
}

function legend(limits, m, counts, none) {
  const n = (k) => `(n=${k.toLocaleString('en-US')})`
  const labels = legendLabels(limits, m.unit)
  el('legend').replaceChildren(
    ...labels.map((text, i) => make('span', { className: 'key' }, make('i', { style: `background:${SHADES[Math.min(i, SHADES.length - 1)]}` }), `${text} ${n(counts[i] ?? 0)}`)),
    make('span', { className: 'key' }, make('i', { style: `background:${NONE}` }), `${m.unit === 'count' ? 'No data' : 'No estimate'} ${n(none)}`),
  )
}

// ---- the list ---------------------------------------------------------------------------------------------------------------------
function list(data, m) {
  const first = Math.max(m.first, 1997)
  const rows = Object.keys(data.rows)
    .map((id) => ({ id, name: nameOf(data, id), v: valueOf(data.variables, data.rows[id], m, view.year), v0: valueOf(data.variables, data.rows[id], m, first) }))
    .filter((r) => r.name.toLowerCase().includes(view.find.toLowerCase()))
    .sort((a, b) => (b.v ?? -1) - (a.v ?? -1) || a.name.localeCompare(b.name))
  el('list').tHead.replaceChildren(
    make('tr', {}, make('th', { scope: 'col', textContent: SINGULAR[view.level] }), make('th', { scope: 'col', className: 'num', textContent: String(view.year) }), make('th', { scope: 'col', className: 'num', textContent: `Since ${first}` })),
  )
  // A state has thousands of tracts: the table shows the first 300 (Find reaches the rest) and the downloads hold all of them.
  const SHOWN = 300
  const capped = rows.length > SHOWN
  el('list').tBodies[0].replaceChildren(
    ...rows.slice(0, SHOWN).map((r) => {
      const change = r.v !== null && r.v0 !== null && view.year !== first ? r.v - r.v0 : null
      const tr = make('tr', { tabIndex: 0, className: r.id === view.selected ? 'on' : '' }, make('th', { scope: 'row', textContent: r.name }), make('td', { className: 'num', textContent: r.v === null ? '–' : format(r.v, m) }), make('td', { className: 'num', textContent: change === null ? '' : `${change >= 0 ? '+' : ''}${change.toFixed(1)}${m.unit === 'count' ? '' : ' pts'}` }))
      tr.dataset.id = r.id
      tr.addEventListener('click', () => select(r.id))
      tr.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          select(r.id)
        }
      })
      tr.addEventListener('mouseenter', () => {
        paths.get(r.id)?.classList.add('hot')
        hover(r.id, data)
      })
      tr.addEventListener('mouseleave', () => {
        paths.get(r.id)?.classList.remove('hot')
        hover(null, data)
      })
      return tr
    }),
    ...(capped ? [make('tr', {}, make('td', { colSpan: 3, className: 'note', textContent: `The first ${SHOWN} of ${rows.length.toLocaleString('en-US')} are listed. Use Find to look for another; the downloads hold all of them.` }))] : []),
  )
}

// ---- one area's years -------------------------------------------------------------------------------------------------------------
function select(id) {
  view.selected = id
  for (const [k, p] of paths) p.classList.toggle('picked', k === id)
  for (const tr of el('list').tBodies[0].rows) tr.classList.toggle('on', tr.dataset.id === id)
  loadLevel(view.level).then((data) => {
    hover(null, data)
    detail(data)
  })
}

// The values of a measure in one year, smallest first, for the areas that have one.
const valuesIn = (data, m, year) =>
  Object.keys(data.rows)
    .map((id) => valueOf(data.variables, data.rows[id], m, year))
    .filter((v) => v !== null)
    .sort((p, q) => p - q)

/** The value a fraction p of the way up a sorted list (0.5 is the median), between two neighbors when it falls between them. */
function quantile(sorted, p) {
  if (!sorted.length) return null
  const i = (sorted.length - 1) * p
  const lo = Math.floor(i)
  const hi = Math.ceil(i)
  return (sorted[lo] ?? 0) + ((sorted[hi] ?? 0) - (sorted[lo] ?? 0)) * (i - lo)
}

// The frame of a years chart: grid lines, value labels and year labels. A percent runs 0 to 100; a count runs 0 to the next even number above the tallest value.
function axes(m, tallest, label) {
  const W = 420
  const H = 150
  const pad = { l: 36, r: 12, t: 12, b: 24 }
  const last = lastOf(m)
  const top = m.unit === 'count' ? Math.max(4, 2 * Math.ceil(tallest / 2)) : 100
  const x = (year) => pad.l + ((year - m.first) / (last - m.first || 1)) * (W - pad.l - pad.r)
  const y = (v) => pad.t + (1 - v / top) * (H - pad.t - pad.b)
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label })
  for (const g of m.unit === 'count' ? [0, top / 2, top] : [0, 25, 50, 75, 100]) {
    chart.append(svg('line', { x1: pad.l, x2: W - pad.r, y1: y(g), y2: y(g), class: 'grid' }))
    const t = svg('text', { x: pad.l - 6, y: y(g) + 4, class: 'tick', 'text-anchor': 'end' })
    t.textContent = m.unit === 'count' ? String(g) : `${g}%`
    chart.append(t)
  }
  for (const yr of new Set([m.first, last, view.year])) {
    const t = svg('text', { x: x(yr), y: H - 6, class: 'tick', 'text-anchor': yr === m.first ? 'start' : yr === last ? 'end' : 'middle' })
    t.textContent = String(yr)
    chart.append(t)
  }
  return { chart, x, y, last }
}

const points = (pairs, x, y) => pairs.map(([yr, v]) => `${x(yr).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
const dots = (chart, pairs, x, y) => {
  for (const [yr, v] of pairs) chart.append(svg('circle', { cx: x(yr), cy: y(v), r: yr === view.year ? 5 : 2.6, class: yr === view.year ? 'dot now' : 'dot' }))
}
const seriesNote = (m, last) =>
  m.unit === 'count'
    ? 'The count steps at 2014, when the FCC changed how it is built. For 2008 to 2010, tracts redrawn since 2000 have weighted counts.'
    : 'Years without a survey are estimated.'

function detail(data) {
  const id = view.selected
  if (!id || !(id in data.rows)) return summary(data)
  const m = MEASURES[view.measure]
  const real = seriesOf(data.variables, data.rows[id], m).filter(([, v]) => v !== null)
  const { chart, x, y, last } = axes(m, Math.max(0, ...real.map(([, v]) => v)), `${nameOf(data, id)}: ${m.label}, ${m.first} to ${lastOf(m)}`)
  if (real.length > 1) chart.append(svg('polyline', { points: points(real, x, y), class: 'line' }))
  dots(chart, real, x, y)
  const back = make('button', { type: 'button', className: 'link', textContent: `← All ${PLURAL[view.level]}` })
  back.addEventListener('click', () => select(null))
  el('series').replaceChildren(make('h3', { textContent: nameOf(data, id) }), back, chart, make('p', { className: 'note', textContent: seriesNote(m, last) }))
}

// With no area picked, the chart shows every area at once: each one as a faint line (when there are not too many), the middle area each
// year as the dark line, and the band that holds the middle half of the areas. It is the middle of the areas on the map, not a figure for the country.
function summary(data) {
  const m = MEASURES[view.measure]
  const per = yearsOf(m).map((yr) => [yr, valuesIn(data, m, yr)]).filter(([, v]) => v.length)
  const { chart, x, y, last } = axes(m, Math.max(0, ...per.map(([, v]) => v[v.length - 1] ?? 0)), `All ${PLURAL[view.level]}: ${m.label}, ${m.first} to ${lastOf(m)}`)
  const at = (p) => per.map(([yr, v]) => [yr, quantile(v, p)])
  if (per.length > 1) chart.append(svg('polygon', { points: [points(at(0.75), x, y), points(at(0.25).reverse(), x, y)].join(' '), class: 'band' }))
  const ids = Object.keys(data.rows)
  if (ids.length <= 400) {
    for (const id of ids) {
      const real = seriesOf(data.variables, data.rows[id], m).filter(([, v]) => v !== null)
      if (real.length > 1) chart.append(svg('polyline', { points: points(real, x, y), class: 'thin' }))
    }
  }
  const middle = at(0.5)
  if (middle.length > 1) chart.append(svg('polyline', { points: points(middle, x, y), class: 'line' }))
  dots(chart, middle, x, y)
  const n = valuesIn(data, m, view.year).length
  el('series').replaceChildren(
    make('h3', { textContent: `All ${PLURAL[view.level]} (N=${n.toLocaleString('en-US')})` }),
    chart,
    make('p', { className: 'note', textContent: `Dark line: the middle area each year. Band: the middle half of areas. Not a national figure. ${seriesNote(m, last)}` }),
  )
}

// ---- downloads --------------------------------------------------------------------------------------------------------------------
function save(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

async function csvView() {
  const data = await loadLevel(view.level)
  const m = MEASURES[view.measure]
  const rows = Object.keys(data.rows)
    .sort((a, b) => nameOf(data, a).localeCompare(nameOf(data, b)))
    .map((id) => [id, nameOf(data, id), valueOf(data.variables, data.rows[id], m, view.year)])
  save(`${m.unit === 'count' ? 'broadband' : 'internet'}-${slug(m.label)}-${view.year}-${view.level}.csv`, toCsv(['GEOID', SINGULAR[view.level], `${m.label}, ${view.year} (${m.unit === 'count' ? 'providers' : 'percent'})`], rows))
}

async function csvAll() {
  const data = await loadLevel(view.level)
  const cols = MEASURES.filter((m) => (m.levels ?? ['state', 'county', 'msa', 'pcity']).includes(view.level)).flatMap((m) => yearsOf(m).map((y) => [m, y]))
  const rows = Object.keys(data.rows)
    .sort((a, b) => nameOf(data, a).localeCompare(nameOf(data, b)))
    .map((id) => [id, nameOf(data, id), ...cols.map(([m, y]) => valueOf(data.variables, data.rows[id], m, y))])
  save(`internet-all-years-${view.level}.csv`, toCsv(['GEOID', SINGULAR[view.level], ...cols.map(([m, y]) => `${m.label} ${y} (${m.unit === 'count' ? 'providers' : 'percent'})`)], rows))
}

// The states that have tract counts built.
const providerStates = () => Object.keys(built).filter((s) => built[s].datasets.includes(PROVIDERS.dataset)).sort()

// ---- start --------------------------------------------------------------------------------------------------------------------------
async function start() {
  built = await loadIndex()
  if (!Object.values(built).some((s) => s.datasets.includes(DATASET))) {
    el('status').textContent = 'The Internet-use data has not been built on this computer yet. Run "Fetch data", or: node src/build-sources.ts --sources broadband'
    return
  }
  el('measure').replaceChildren(...MEASURES.map((m, i) => [m, i]).filter(([m]) => m.key !== 'PROV' || providerStates().length).map(([m, i]) => new Option(m.label, String(i))))
  // The tract counts are shown one state at a time; the percent measures by state, county or metropolitan area.
  const syncMode = () => {
    const tractOnly = MEASURES[view.measure].key === 'PROV'
    if (tractOnly) view.level = 'tract'
    else if (view.level === 'tract') view.level = 'state'
    el('level').hidden = tractOnly
    el('credit').hidden = tractOnly
    el('credit-providers').hidden = !tractOnly
    el('state-pick').hidden = !tractOnly
    for (const r of document.querySelectorAll('input[name="level"]')) r.checked = r.value === view.level
    el('tech-map').replaceChildren()
    view.selected = null
  }
  const states = providerStates()
  view.state = defaultState(Object.fromEntries(states.map((s) => [s, built[s]])), states)
  el('state').replaceChildren(...states.map((s) => new Option(built[s].name, s)))
  el('state').value = view.state ?? ''
  watchState(el('state'))
  el('state').addEventListener('change', () => {
    view.state = el('state').value
    view.selected = null
    el('tech-map').replaceChildren()
    redraw()
  })
  el('measure').addEventListener('change', () => {
    view.measure = Number(el('measure').value)
    syncMode()
    redraw()
  })
  for (const r of document.querySelectorAll('input[name="level"]')) {
    r.addEventListener('change', async () => {
      view.level = r.value
      view.selected = null
      el('tech-map').replaceChildren()
      if (r.value !== 'state' && !stateOutlines) stateOutlines = (await loadLevel('state')).features
      redraw()
    })
  }
  el('year').addEventListener('input', () => {
    view.year = Number(el('year').value)
    redraw()
  })
  el('find').addEventListener('input', () => {
    view.find = el('find').value
    redraw()
  })
  el('csv-view').addEventListener('click', () => csvView().catch(fail))
  el('csv-all').addEventListener('click', () => csvAll().catch(fail))
  stateOutlines = (await loadLevel('state')).features
  // A link can name the view: ?l=county&m=BRD&y=2010&a=06001 (level, measure key, year, area).
  const q = new URLSearchParams(location.search)
  const mi = MEASURES.findIndex((m) => m.key === q.get('m'))
  if (mi >= 0) view.measure = mi
  if (['county', 'msa', 'pcity'].includes(q.get('l'))) view.level = q.get('l')
  if (/^\d{2}$/.test(q.get('s') ?? '') && states.includes(q.get('s'))) {
    view.state = q.get('s')
    el('state').value = view.state
  }
  syncMode()
  if (Number(q.get('y'))) view.year = Number(q.get('y'))
  el('measure').value = String(view.measure)
  for (const r of document.querySelectorAll('input[name="level"]')) r.checked = r.value === view.level
  view.selected = q.get('a')
  await draw()
  if (view.selected) select(view.selected)
}

const fail = (err) => (el('status').textContent = String(err.message ?? err))
const redraw = () => draw().catch(fail)
start().catch(fail)
