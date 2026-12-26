// The trend page: one indicator for one area in 2000, 2010, 2020 and 2024, from data/build/trends (src/build-trends.ts).
// The line breaks where the area's land changed; re-estimates onto the 2020 land are drawn apart. No margins of error.
import { defaultState, watchState } from './lib/default-state.js'
import { esc } from './lib/chart.js'
import { fetchData } from './lib/data.js'
import { STATE_NAMES } from './lib/match.js'
import { breaksOf, estimatedOf, findAreas, leadText, publishedOf, shown, isSmallArea, TREND_LEVELS, TREND_YEARS, trendSvg, trendTable } from './lib/trends.js'

const $ = (id) => document.getElementById(id)
const params = new URL(location.href).searchParams
const choice = { level: params.get('l') ?? 'place', state: params.get('s') ?? defaultState(STATE_NAMES, Object.keys(STATE_NAMES)), geoid: params.get('g') ?? '', indicator: params.get('i') ?? 'pop', adjusted: params.get('a') === '1' }
let codebook = null
let file = null
const files = new Map()

// A Census Bureau variable label for reading: "Estimate!!Total:!!Male:" becomes "Total: › Male:".
const clean = (label) =>
  String(label ?? '')
    .replace(/^\s*(Estimate)?\s*!!/, '')
    .replace(/!!/g, ' › ')
    .trim()

function status(text) {
  $('status').textContent = text
}

async function getJson(url) {
  if (!files.has(url))
    files.set(
      url,
      fetchData(url).then((res) => {
        if (!res.ok) throw new Error(`No trend data at ${url} (HTTP ${res.status}). Run "node src/build-trends.ts" first.`)
        return res.json()
      }),
    )
  return files.get(url)
}

function remember() {
  const url = new URL(location.href)
  for (const [k, v] of [['l', choice.level], ['s', choice.state], ['g', choice.geoid], ['i', choice.indicator], ['a', choice.adjusted ? '1' : '0']]) url.searchParams.set(k, v)
  history.replaceState(null, '', url)
}

function fillStatic() {
  $('level').innerHTML = TREND_LEVELS.map(([id, name]) => `<option value="${id}">${esc(name)}</option>`).join('')
  $('level').value = choice.level
  $('state').innerHTML = Object.entries(STATE_NAMES)
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([fips, name]) => `<option value="${fips}">${esc(name)}</option>`)
    .join('')
  $('state').value = choice.state
  watchState($('state'))
  const groups = new Map()
  for (const ind of codebook.indicators) groups.set(ind.group, [...(groups.get(ind.group) ?? []), ind])
  $('indicator').innerHTML = [...groups]
    .map(([g, list]) => `<optgroup label="${esc(g)}">${list.map((i) => `<option value="${esc(i.id)}">${esc(i.label)}</option>`).join('')}</optgroup>`)
    .join('')
  $('indicator').value = choice.indicator
  if ($('indicator').value !== choice.indicator) choice.indicator = codebook.indicators[0].id
  $('estimate-notice').textContent = codebook.estimates?.notice ?? ''
  $('credit').textContent = codebook.estimates?.credit ?? ''
  if (codebook.notice) $('api-notice').textContent = codebook.notice
}

function fillAreas() {
  const one = choice.level === 'state'
  $('q-label').hidden = one
  $('area-label').hidden = one
  const found = findAreas(file.rows, one ? '' : $('q').value)
  if (one) choice.geoid = Object.keys(file.rows)[0] ?? ''
  else if (!file.rows[choice.geoid]) choice.geoid = found[0]?.geoid ?? ''
  $('area').innerHTML = found.map((a) => `<option value="${a.geoid}">${esc(a.name)}</option>`).join('')
  $('area').value = choice.geoid
}

async function loadFile() {
  status('Loading…')
  try {
    file = await getJson(`/husky-explorer-preview/data/trends/${choice.level}/${choice.state}.json`)
    status('')
  } catch (e) {
    file = { rows: {} }
    status(e.message)
  }
  fillAreas()
  draw()
}

function draw() {
  remember()
  const row = file?.rows?.[choice.geoid]
  const k = codebook.indicators.findIndex((i) => i.id === choice.indicator)
  const ind = codebook.indicators[k]
  if (!row || !ind) {
    $('title').textContent = 'Trends, 2000 to 2024'
    $('lead').textContent = 'Change, 2000–2024'
    for (const id of ['chart', 'chart-note', 'table', 'small-note', 'area-notes', 'defs', 'caution']) $(id).innerHTML = ''
    return
  }
  const published = publishedOf(row, k)
  const estimated = estimatedOf(row, k)
  const breaks = breaksOf(row)
  const small = isSmallArea(codebook, row)
  const hasEst = estimated.some((v) => v !== null)
  const name = `${row.n}${small ? "*" : ""}`
  $('title').textContent = `${ind.label}: ${name}`
  const adjusted = hasEst && choice.adjusted
  $('chart').innerHTML = trendSvg({ label: `${ind.label}, ${name}`, unit: ind.unit, published, estimated, breaks, adjusted })
  $('adjust-row').hidden = !hasEst
  $('lead').textContent = leadText(ind.label)
  $('adjust').setAttribute('aria-pressed', String(adjusted))
  $('view-pub').setAttribute('aria-pressed', String(!adjusted))
  $('view-hint').innerHTML = adjusted
    ? ''
    : '<b>Click “Geographically harmonized”</b> to see every year fitted to 2020 boundaries.'
  $('chart-box').classList.toggle('adjusted', adjusted)
  $('adjust-banner').hidden = !adjusted
  $('chart-note').textContent = !hasEst
    ? 'Boundaries unchanged from 2000 to 2024, as far as the Census Bureau’s files show.'
    : adjusted
      ? ''
      : 'As published: each year counts the area as it was drawn that year, and its boundaries changed, so the line mixes different land. Press “Geographically harmonized” to fit every year to 2020 boundaries.'
  $('caution').textContent = ind.caution ?? ''
  $('small-note').innerHTML = [small ? (codebook.estimates?.small?.note ?? '') : ''].filter(Boolean).map((n) => `<span class="foot">${esc(n)}</span>`).join('')
  const t = trendTable(ind, codebook.releases, published, estimated)
  $('table').innerHTML =
    `<caption>${esc(ind.label)}, ${esc(name)}</caption><thead><tr><th class="lbl" scope="col">Year</th><th scope="col">Published</th>${hasEst ? '<th scope="col">Harmonized to 2020 boundaries</th>' : ''}<th class="lbl" scope="col">Source</th></tr></thead><tbody>` +
    t
      .map(
        (r, y) =>
          `<tr${breaks.has(y - 1) ? ' class="after-break"' : ''}><td class="lbl">${r.year}</td><td>${esc(shown(r.published, ind.unit))}</td>${hasEst ? `<td class="est">${r.estimated === null ? '' : esc(shown(r.estimated, ind.unit))}</td>` : ''}<td class="lbl">${esc(r.source)}</td></tr>`,
      )
      .join('') +
    '</tbody>'
  const notes = row.notes ?? []
  const was = row.was ?? []
  $('area-notes').innerHTML =
    notes.length || was.length
      ? `<h3>About this area’s boundaries</h3><ul>${notes.map((n) => `<li>${esc(n)}</li>`).join('')}${was.map((w) => `<li>Joined with an older code: ${esc(w.why)}</li>`).join('')}</ul>${
          hasEst
            ? `<p class="note">How ${esc(ind.label.toLowerCase())} was re-estimated: ${TREND_YEARS.slice(0, 2)
                .filter((_, y) => estimated[y] !== null)
                .map((y) => `${y}: ${esc(ind.estimated?.[y] ?? '')}`)
                .join(' ')}</p>`
            : ''
        }`
      : '<p class="note">This area kept its land from 2000 to 2024 as far as the Census Bureau’s lists show, so its figures can be read as one line.</p>'
  $('defs').innerHTML =
    '<ul>' +
    TREND_YEARS.map((year) => {
      const d = ind.years[year]
      if (!d) return ''
      const vars = (list) => list.map((v) => `${v.table} ${clean(v.label)} (${v.id})`).join('; ')
      const what = d.first ? vars([d.first]) : `${vars(d.num)}, out of ${vars(d.den)}`
      return `<li><b>${year}</b>: ${esc(codebook.releases[d.release]?.label ?? d.release)}. ${esc(what)}</li>`
    }).join('') +
    '</ul>'
}

async function start() {
  try {
    codebook = await getJson('/husky-explorer-preview/data/trends/indicators.json')
  } catch (e) {
    status(e.message)
    return
  }
  fillStatic()
  $('level').addEventListener('change', () => {
    choice.level = $('level').value
    choice.geoid = ''
    loadFile()
  })
  $('state').addEventListener('change', () => {
    choice.state = $('state').value
    choice.geoid = ''
    loadFile()
  })
  $('q').addEventListener('input', () => {
    fillAreas()
    draw()
  })
  $('area').addEventListener('change', () => {
    choice.geoid = $('area').value
    draw()
  })
  $('adjust').addEventListener('click', () => {
    choice.adjusted = true
    draw()
  })
  for (const id of ['view-pub', 'back-pub'])
    $(id).addEventListener('click', () => {
      choice.adjusted = false
      draw()
    })
  $('indicator').addEventListener('change', () => {
    choice.indicator = $('indicator').value
    draw()
  })
  await loadFile()
}

start()
