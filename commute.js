// Commuting: where the residents of a county work, from the files the commuting build wrote
// (the county measures, and each county's biggest work destinations).
import { defaultState, watchState } from './lib/default-state.js'
import { loadGeometry, loadIndex, loadTable } from './lib/data.js'
import { formatValue } from './lib/format.js'
import { centers, destinationRows, geometryPath, miles, projection } from './lib/commute.js'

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
// Connecticut's counties were replaced by planning regions in 2022; the commuting files still use the old ones.
const OLD_CT = { '09001': 'Fairfield County (old)', '09003': 'Hartford County (old)', '09005': 'Litchfield County (old)', '09007': 'Middlesex County (old)', '09009': 'New Haven County (old)', '09011': 'New London County (old)', '09013': 'Tolland County (old)', '09015': 'Windham County (old)' }
const count = (n) => formatValue(n, 'count')

let built = {}
const flowFiles = new Map()

function loadFlows(state) {
  if (!flowFiles.has(state)) {
    flowFiles.set(
      state,
      fetch(`/husky-explorer-preview/data/commuting-2023/flows/${state}.json`).then((r) => {
        if (!r.ok) throw new Error(`No commuting file for this state (HTTP ${r.status}). Run "Fetch data" to build it. Alaska, Michigan and Puerto Rico have no 2023 data.`)
        return r.json()
      }),
    )
  }
  return flowFiles.get(state)
}

async function fillCounties() {
  const state = el('state').value
  const t = await loadTable('commuting-2023', 'CM', 'county', state)
  const ids = Object.keys(t.file.rows).sort((a, b) => t.name(a).localeCompare(t.name(b)))
  el('county').replaceChildren(...ids.map((g) => new Option(t.name(g).split(',')[0], g)))
  el('county').value = ids[0]
}

// Darker means more of the home county's residents work there: smoky blue to steel, the same family as the home page map.
const RAMP = ['#e3e9ec', '#cfdbe2', '#b9cad5', '#a2b8c7', '#8aa4b6', '#7390a4', '#5d7a8f', '#4a6679', '#3a5366']
// Dark mode: more jobs is brighter, so the shading stands out from the dark panel.
const SHADES = window.matchMedia('(prefers-color-scheme: dark)').matches ? [...RAMP].reverse() : RAMP
const pct = (n) => `${n.toFixed(1)}%`

async function show() {
  el('status').textContent = ''
  const state = el('state').value
  const home = el('county').value
  const [t, flows] = await Promise.all([loadTable('commuting-2023', 'CM', 'county', state), loadFlows(state)])
  const flow = flows.flows[home]
  if (!flow) throw new Error('No commuting flows for this county.')
  const row = t.file.rows[home].v // WRK JOB SAME OUT IN NET
  const place = t.name(home)
  const short = place.split(',')[0]
  el('title').textContent = `Where people who live in ${short} work`
  // Three plain facts first, then the other side of the story (the jobs located here).
  el('facts').replaceChildren(
    fact(count(row[0]), `jobs are held by people who live in ${short}`),
    fact(pct(100 - row[3]), `of those jobs are inside ${short} (${count(row[2])})`),
    fact(pct(row[3]), 'of those jobs are in other counties'),
  )
  el('summary').textContent = `The other direction: ${short} has ${count(row[1])} jobs in all, and ${pct(row[4])} of them are held by people who live in other counties.`

  // Outlines of every state the flows touch (usually one to three) so the shading sits on a map.
  const states = [...new Set([state, ...flow.to.map(([id]) => id.slice(0, 2))])].filter((s) => built[s]?.levels.includes('county'))
  const geos = await Promise.all(states.map((s) => loadGeometry('county', s).catch(() => ({ features: [] }))))
  const features = geos.flatMap((g) => g.features)
  const where = centers(features)
  const names = new Map(features.map((f) => [f.properties.id, f.properties.name]))
  const nameOf = (id) => {
    const base = names.get(id) ?? OLD_CT[id] ?? `County ${id}`
    const st = built[id.slice(0, 2)]?.name ?? ''
    return id.slice(0, 2) === state || base === st ? base : `${base}, ${st}`
  }

  const rows = destinationRows(flow, home, nameOf)
  const others = rows.filter((r) => !r.stays && where.get(r.id))
  // The map is zoomed to the home county and its biggest nearby destinations; the list holds the rest.
  const homeAt = where.get(home)
  const close = (r) => !homeAt || Math.hypot(where.get(r.id)[0] - homeAt[0], where.get(r.id)[1] - homeAt[1]) < 2.4 // about 150 miles
  const near = others.filter(close).slice(0, 5)
  const points = [home, ...near.map((r) => r.id)].map((id) => where.get(id)).filter(Boolean)
  if (points.length) drawMap(features, where, home, near, others, points, short)
  else el('flow-map').replaceChildren()

  // The ranked list: a bar for each work county, the home county first if it is the top.
  const biggest = Math.max(1, ...rows.map((r) => r.jobs))
  const list = rows.slice(0, 12).map((r) =>
    make('li', { 'data-id': r.id }, make('span', { className: 'dest' }, r.stays ? `Stay in ${short.replace(/ County$/, '')}` : r.name.replace(/ County(,|$)/, '$1'), r.stays ? make('em', { textContent: 'home' }) : ''), make('span', { className: 'bar' }, make('i', { style: `width:${((100 * r.jobs) / biggest).toFixed(1)}%` })), make('span', { className: 'jobs', textContent: count(r.jobs) }), make('span', { className: 'share', textContent: r.share === null ? '' : pct(r.share) }), make('span', { className: 'miles', textContent: r.stays || !where.get(r.id) || !where.get(home) ? '' : `${Math.round(miles(where.get(home), where.get(r.id))).toLocaleString('en-US')} mi` })),
  )
  const heads = make('li', { className: 'head', 'aria-hidden': 'true' }, make('span', { textContent: 'Work county' }), make('span'), make('span', { className: 'jobs', textContent: 'Jobs' }), make('span', { className: 'share', textContent: 'Share' }), make('span', { className: 'miles', textContent: 'Away' }))
  el('destinations').replaceChildren(make('h3', { textContent: `Where those ${count(row[0])} jobs are` }), make('ol', {}, heads, ...list), make('p', { className: 'note', textContent: 'Counts are jobs, not people: someone with two jobs counts twice. The share is of all jobs held by residents. “Away” is the distance between the two counties’ centers, as the crow flies.' }))
  for (const li of el('destinations').querySelectorAll('li')) {
    li.addEventListener('mouseenter', () => mark(li.dataset.id, true))
    li.addEventListener('mouseleave', () => mark(li.dataset.id, false))
  }
}

const fact = (big, small) => make('div', { className: 'fact' }, make('b', { textContent: big }), make('span', { textContent: small }))
const mark = (id, on) => el('flow-map').querySelector(`[data-county="${id}"]`)?.classList.toggle('on', on)

function drawMap(features, where, home, near, others, points, short) {
  const { project, width, height } = projection(points, 900, 0.22)
  const map = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': `Counties shaded by how many of the jobs held by people who live in ${short} are there` })
  const jobs = new Map(others.map((r) => [r.id, r.jobs]))
  const biggest = Math.max(1, ...others.map((r) => r.jobs))
  for (const f of features) {
    if (!f.geometry) continue
    const id = f.properties.id
    const level = jobs.has(id) ? Math.min(SHADES.length - 1, Math.floor(Math.sqrt(jobs.get(id) / biggest) * (SHADES.length - 1) + 0.5)) : -1
    const path = svg('path', { d: geometryPath(f.geometry, project), class: id === home ? 'home' : level >= 0 ? 'dest' : 'county', 'data-county': id })
    if (level >= 0 && id !== home) path.setAttribute('fill', SHADES[level])
    map.append(path)
  }
  // Names for the home county and the three biggest destinations; the list has the rest.
  const label = (id, text, strong) => {
    const c = where.get(id)
    if (!c) return
    const [x, y] = project(c)
    const t = svg('text', { x, y: y + 4, 'text-anchor': 'middle', class: strong ? 'home-name' : '' })
    t.textContent = text
    map.append(t)
  }
  label(home, short.replace(/ County$/, ''), true)
  for (const r of near.slice(0, 3)) label(r.id, r.name.split(',')[0].replace(/ County$/, ''), false)
  el('flow-map').replaceChildren(map)
}

const fail = (err) => {
  el('status').textContent = err.message
}

async function start() {
  built = await loadIndex()
  const fips = Object.keys(built)
    .filter((f) => built[f].datasets.includes('commuting-2023'))
    .sort((a, b) => built[a].name.localeCompare(built[b].name))
  if (!fips.length) throw new Error('No commuting data yet. Run "Fetch data" first.')
  for (const f of fips) el('state').add(new Option(built[f].name, f))
  el('state').value = defaultState(built, fips)
  watchState(el('state'))
  await fillCounties()
  await show().catch(fail)
  el('state').addEventListener('change', () => fillCounties().then(show).catch(fail))
  el('county').addEventListener('change', () => show().catch(fail))
}

start().catch(fail)
