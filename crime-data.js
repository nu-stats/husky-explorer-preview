// Crime data: how crime is trending in the nation, a state, a county, or a city or town: a line chart, the latest year, and one year per row back to 1985, from the FBI's Return A
// summary reports added up by the build (1985 to 2025), with the FBI's published city table standing in for a city or town in a year the summary reports
// give no rate for. For a city or town it also shows how much it reported to the incident-based system and its police staffing. The cautions and the
// research are on Data sources.
import { esc } from './lib/chart.js'
import { trendChart } from './lib/crime-chart.js'
import { applyContribution, applyFlags, contributionText, estimateSeries, fillSeries, flagNotes, flagText, latestRow, seriesCsv, seriesFor, shortName, SOURCE_FBI, sourceNote, totalRate, warning } from './lib/crime-series.js'
import { loadIndex, loadTable } from './lib/data.js'
import { defaultState, watchState } from './lib/default-state.js'
import { ALL_STATES, US, US_NAME } from './lib/national.js'

const el = (id) => document.getElementById(id)
const NR_FIRST = 2022 // per year: months sent, months with incidents, incidents, incidents per 1,000
const num = (n) => (n === null || n === undefined ? '–' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 }))
const dec = (n) => (n === null || n === undefined ? '–' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })) // rates and percents always show one decimal, 1,445.0 not 1,445
const whole = (n) => (n === null || n === undefined ? '–' : Math.round(n).toLocaleString('en-US'))
const signed = (n) => (n < 0 ? `−${whole(-n)}` : `+${whole(n)}`) // a fill can lower a count: the state's year can be smaller than the months sent
const UCR = 'crime-ucr'
const EST = 'crime-fbi-est'
const FLAGS = 'crime-ucr-flags'
const FILL = 'crime-state-fill'
const FILL_STATES = ['36', '06', '34', '12'] // New York, California, New Jersey and Florida

let built = {}
let ku = null // the Return A sums (crime-ucr) at this level
let cr = null // the FBI city table (cius-2025), cities and towns only
let es = null // the FBI's own estimates (crime-fbi-est), nation and states only
let fl = null // property crime that looks incomplete (crime-ucr-flags), by area
let sf = null // the sums with New York's and California's own counts filled in (crime-state-fill): the nation, those two states and their counties, cities and towns
let notices = [] // the sources' credit lines (a table of all states has no file notice of its own, so the nation's file gives it)
let nr = null
let pe = null
let nat = [] // the FBI's national estimate by year (crime-fbi-est), for each area's contribution to the nation and the comparison
let stEst = [] // the FBI's estimate for the selected state, for the comparison
let showAll = false
let current = null
const names = new Map()

async function tryTable(dataset, table, level, state, check = true) {
  if (check && !built[state]?.datasets.includes(dataset)) return null
  try {
    return await loadTable(dataset, table, level, state)
  } catch {
    return null
  }
}

const level = () => el('level').value
const isCity = () => level() === 'place' || level() === 'cousub'
const nameOf = (id) => ku?.name(id) ?? cr?.name(id) ?? es?.name(id) ?? id

function setVisible() {
  // The nation has no state to pick; the state list is the list of states itself.
  el('state-label').hidden = level() === 'us' || level() === 'state'
  el('name-label').hidden = level() === 'us'
}

async function loadAreas() {
  setVisible()
  const state = el('state').value
  el('names').replaceChildren()
  names.clear()
  el('card').hidden = true
  el('empty').hidden = false
  ku = cr = nr = pe = es = fl = sf = null
  nat = []
  stEst = []
  notices = []
  el('pick').textContent = 'Pick a place'
  if (level() === 'us') ku = await tryTable(UCR, 'UC', 'us', US, false)
  else if (level() === 'state') ku = await tryTable(UCR, 'UC', 'state', ALL_STATES, false)
  else ku = await tryTable(UCR, 'UC', level(), state)
  if (level() === 'us') fl = await tryTable(FLAGS, 'UF', 'us', US, false)
  else if (level() === 'state') fl = await tryTable(FLAGS, 'UF', 'state', ALL_STATES, false)
  else fl = await tryTable(FLAGS, 'UF', level(), state)
  if (level() === 'us') es = await tryTable(EST, 'FE', 'us', US, false)
  else if (level() === 'state') es = await tryTable(EST, 'FE', 'state', ALL_STATES, false)
  // Built only for the nation, New York, California, New Jersey and their areas (so the all-states loader, which asks the first states alphabetically,
  // would find none): those states are read directly, and a missing file just means no filled years to show.
  if (level() === 'us') sf = await tryTable(FILL, 'SF', 'us', US, false)
  else if (level() === 'state') {
    const files = (await Promise.all(FILL_STATES.map((s) => tryTable(FILL, 'SF', 'state', s, false)))).filter(Boolean)
    sf = files.length ? { file: { meta: files[0].file.meta, rows: Object.assign({}, ...files.map((t) => t.file.rows)) } } : null
  } else if (FILL_STATES.includes(state)) sf = await tryTable(FILL, 'SF', level(), state)
  // The nation's estimate (every area's contribution is a share of it), and the state's, for the comparison.
  const natTab = await tryTable(EST, 'FE', 'us', US, false)
  nat = estimateSeries(natTab?.file.rows[US]?.v ?? Object.values(natTab?.file.rows ?? {})[0]?.v ?? null)
  if (level() !== 'us' && level() !== 'state') {
    const stTab = await tryTable(EST, 'FE', 'state', state, false)
    stEst = estimateSeries(stTab?.file.rows[state]?.v ?? Object.values(stTab?.file.rows ?? {})[0]?.v ?? null)
  }
  if (isCity()) [cr, nr, pe] = await Promise.all([tryTable('cius-2025', 'CR', level(), state), tryTable('nibrs-reporting', 'NR', level(), state), tryTable('police-employees', 'PE', level(), state)])
  const wholeAreas = level() === 'us' || level() === 'state'
  if (wholeAreas) {
    const [a, b] = await Promise.all([tryTable(UCR, 'UC', 'us', US, false), tryTable(EST, 'FE', 'us', US, false)])
    notices = [ku && a?.file.meta?.notice, es && b?.file.meta?.notice, sf?.file.meta?.notice]
  } else notices = [ku?.file.meta?.notice, cr?.file.meta?.notice, sf?.file.meta?.notice]
  if (!ku && !cr && !es) {
    el('status').textContent = 'No crime data is built for this kind of area here. Try another kind of area or state.'
    return
  }
  const ids = new Set([...Object.keys(ku?.file.rows ?? {}), ...Object.keys(cr?.file.rows ?? {}), ...Object.keys(es?.file.rows ?? {})])
  for (const id of [...ids].sort((a, b) => nameOf(a).localeCompare(nameOf(b)))) {
    names.set(nameOf(id), id)
    el('names').append(new Option('', nameOf(id)))
  }
  const where = level() === 'us' || level() === 'state' ? '' : ` in ${built[state]?.name ?? 'this state'}`
  const what = { us: 'the nation', state: 'states', county: 'counties', place: 'cities and places', cousub: 'towns and townships' }[level()]
  el('status').textContent = level() === 'us' ? '' : `${names.size.toLocaleString('en-US')} ${what}${where} with crime data.`
  if (level() === 'us') {
    show(US)
    if (el('picker').open) el('picker').close()
  }
}

const fact = (big, small, extra = '') => `<div class="fact"><b>${big}</b><span>${esc(small)}</span>${extra}</div>`
const raise = (t) => esc(t).replace(/^([†‡§*]) ?/, '<sup>$1</sup>') // a footnote's symbol is raised, with no space after it
const GROUPS = [['total', 'Total', (r) => totalRate(r)], ['violent', 'Violent', (r) => r.vr], ['property', 'Property', (r) => r.pr]]
const LAST_ROWS = 12

function show(id) {
  const lv = level()
  showAll = false
  const rows = applyFlags(seriesFor(ku?.file.rows[id]?.v ?? null, cr?.file.rows[id]?.v ?? null, lv), fl?.file.rows[id]?.v ?? null, lv)
  const wholeNation = lv === 'us'
  if (!wholeNation) applyContribution(rows, nat)
  const notes = flagNotes(rows, lv)
  el('flag-note').hidden = notes.length === 0
  el('flag-note').replaceChildren(...notes.map((t) => Object.assign(document.createElement('p'), { innerHTML: raise((/^\d{4}: /.test(t) ? '* ' : '') + t) })))
  const name = id === US ? US_NAME : nameOf(id)
  const short = id === US ? US_NAME : shortName(name, lv)
  const estRows = estimateSeries(es?.file.rows[id]?.v ?? null)
  el('empty').hidden = true
  el('card').hidden = false
  el('pick').textContent = short
  el('pick').title = name
  const last = latestRow(rows)
  const who = lv === 'us' || lv === 'state' || lv === 'county' ? 'the agencies' : 'the department'
  const star = last?.flag ? '<sup>*</sup>' : ''
  const rated = rows.filter((r) => totalRate(r) !== null)

  // The line chart.
  const chart = trendChart(rows)
  el('trend').hidden = !chart.svg
  el('trend-svg').innerHTML = chart.svg
  el('trend-years').textContent = rated.length ? `${rated[rated.length - 1].year} to ${rated[0].year}` : ''
  el('trend-gaps').hidden = !chart.gaps
  el('trend-gaps').innerHTML = chart.gaps

  // The answer and the four figures.
  const doer = lv === 'place' || lv === 'cousub' ? `the ${esc(short)} police department` : `the agencies in ${wholeNation ? 'the United States' : esc(short)}`
  el('answer').innerHTML = !last
    ? 'No crime is reported for this area.'
    : last.vr === null || last.pr === null
      ? `In ${last.year}, ${doer} did not report enough for a rate: ${whole(last.vc)} violent and ${whole(last.pc)} property crimes were reported.`
      : `In ${last.year}, ${doer} reported ${dec(totalRate(last))}${star} crimes for every 100,000 residents: ${dec(last.vr)} violent and ${dec(last.pr)}${star} property.`
  const contrib = last && !wholeNation ? `<div class="contrib">Contribution to national values:<div><b>Total</b> ${contributionText(last.st)}${star}</div><div><b>Violent</b> ${contributionText(last.sv)}</div><div><b>Property</b> ${contributionText(last.sp)}${star}</div></div>` : ''
  const none = (what) => `no ${what} rate for ${last?.year}: not enough reporting`
  el('facts').innerHTML = last
    ? fact(dec(totalRate(last)) + star, totalRate(last) === null ? none('total') : `total crimes per 100,000 residents in ${last.year}`) +
      fact(dec(last.vr), last.vr === null ? `${none('violent crime')} (${whole(last.vc)} reported by ${who})` : `violent crimes per 100,000 residents in ${last.year}`) +
      fact(dec(last.pr) + star, last.pr === null ? `${none('property crime')} (${whole(last.pc)} reported)` : `property crimes per 100,000 residents in ${last.year}`) +
      fact(last.coverage !== null ? `${dec(last.coverage)}%` : '–', last.coverage !== null ? `of residents are in agencies that reported all twelve months in ${last.year}` : 'full-year reporting is not measured for this year', contrib)
    : fact('–', 'no crime reported for this area') + fact('–', '') + fact('–', '') + fact('–', '')
  const caution = last ? warning(last, lv) : ''
  el('warning').hidden = !caution
  el('warning').textContent = caution

  // The details the old page's figure boxes carried: murders, and a city's police staffing.
  const staff = pe?.file.rows[id]?.v
  const staffLast = staff ? staff.slice(-4) : null // employees, officers, residents, employees per 1,000 (the latest year, 2025)
  const parts = []
  if (last && last.mc !== null) parts.push(`Murders and nonnegligent manslaughters in ${last.year}: ${whole(last.mc)}.`)
  if (isCity()) parts.push(staffLast && staffLast[3] !== null ? `Police staffing: ${dec(staffLast[3])} employees per 1,000 residents in 2025 (${whole(staffLast[0])} employees, ${whole(staffLast[1])} officers).` : 'Police staffing is not reported for this department.')
  el('details').textContent = parts.join(' ')
  // How much the department reported to the FBI's incident-based system: a low crime number next to little reporting means little.
  const rep = isCity() ? nr?.file.rows[id]?.v : null
  if (rep) {
    const months = rep[rep.length - 4]
    const incidents = rep[rep.length - 2]
    const per1000 = rep[rep.length - 1]
    const full = months === 12
    el('reporting').innerHTML = `<span class="pill ${full ? 'ok' : 'warn'}">${full ? 'Reported all 12 months' : `Reported ${num(months)} of 12 months`}</span> It sent the FBI incident reports for ${num(months)} of 12 months in ${NR_FIRST + rep.length / 4 - 1}: ${whole(incidents)} incidents, ${dec(per1000)} per 1,000 residents.${full ? '' : ' A department that reported only part of a year shows lower numbers than it would have.'}`
  } else el('reporting').textContent = isCity() ? 'No incident-based reporting check is built for this department, so the numbers above are the FBI’s published counts only.' : ''

  // How it compares: the area, its state and the nation, one group of bars for each kind of crime. The state and the nation are the FBI's estimates.
  const natRow = last ? nat.find((r) => r.year === last.year) : null
  const stRow = last ? stEst.find((r) => r.year === last.year) : null
  const canCompare = !wholeNation && last && natRow && last.vr !== null
  el('compare').hidden = !canCompare
  if (canCompare) {
    el('compare-year').textContent = String(last.year)
    el('compare-groups').innerHTML = GROUPS.map(([key, title, get]) => {
      const items = [[short, get(last), 'me'], ...(stRow ? [[built[el('state').value]?.name ?? 'State', get(stRow), 'st']] : []), ['United States', get(natRow), 'us']]
      const top = Math.max(...items.map((x) => x[1] ?? 0))
      return `<div class="vg g-${key}"><h3>${title}</h3><div class="vb">${items.map(([label, v, kind]) => `<div class="vc ${kind}"><b>${dec(v)}</b><i style="height:${Math.max(2, ((v ?? 0) / top) * 120).toFixed(0)}px"></i><span>${esc(label)}</span></div>`).join('')}</div></div>`
    }).join('')
    el('compare-note').textContent = `${short}’s figures are counted from what its agencies reported. The ${stRow ? 'state and national figures are' : 'national figures are'} the FBI’s own estimates, which also cover agencies that did not report, so they are not counted the same way.`
  }

  renderYears(rows, lv)
  const marked = (note) => rows.some((r) => r.note === note)
  const marks = [
    sourceNote(rows),
    marked('low') ? '† Partial reporting: under 90 percent of residents are in agencies that reported all twelve months, so the rate rests on those agencies alone.' : '',
    marked('blank') ? '‡ Not enough reporting for a rate: the counts are what was reported.' : '',
    wholeNation ? '' : 'Contribution to national values: the crimes this area’s agencies reported, divided by the FBI’s estimate of all crimes reported in the nation that year. It runs a little low where agencies did not report.',
    'Full year reported: the percent of residents in agencies that reported all twelve months.',
    'The counts of crimes, murders and residents are in the CSV download below.',
  ].filter(Boolean)
  el('mark-notes').hidden = marks.length === 0
  el('mark-notes').replaceChildren(...marks.map((t) => Object.assign(document.createElement('p'), { innerHTML: raise(t) })))
  el('year-note').textContent =
    'Each year is the sum of what the agencies sent the FBI’s Return A summary reports' + (isCity() ? ', or the FBI’s own published city table where the summary reports give no rate (the city table counts rape by the revised definition, which counts more offenses, so its violent crime runs a few percent higher)' : '') + '. From 2021 many agencies moved to the incident-based system and send no summary report, so a fall across 2020 to 2022 may be a change in who reported, not in crime. Lighter rows rest on under 90 percent of residents.'
  const fillRows = fillSeries(sf?.file.rows[id]?.v ?? null, level())
  el('filled').hidden = fillRows.length === 0
  el('fill-years').querySelector('tbody').innerHTML = fillRows
    .map((r) => `<tr><td>${r.year}</td><td class="n">${whole(r.pop)}</td><td class="n">${whole(r.vc)}</td><td class="n">${dec(r.vr)}</td><td class="n">${whole(r.pc)}</td><td class="n">${dec(r.pr)}</td><td class="n">${whole(r.mc)}</td><td class="n">${r.coverage === null ? '–' : `${dec(r.coverage)}%`}</td><td class="src">${esc(`${whole(r.filled)} ${r.filled === 1 ? 'agency' : 'agencies'}: ${signed(r.addedV)} violent, ${signed(r.addedP)} property`)}</td></tr>`)
    .join('')
  el('estimates').hidden = estRows.length === 0
  el('est-years').querySelector('tbody').innerHTML = estRows
    .map((r) => `<tr><td>${r.year}</td><td class="n">${whole(r.pop)}</td><td class="n">${whole(r.vc)}</td><td class="n">${dec(r.vr)}</td><td class="n">${whole(r.pc)}</td><td class="n">${dec(r.pr)}</td><td class="n">${whole(r.mc)}</td><td class="src">${esc(r.basis)}</td></tr>`)
    .join('')
  el('est-note').textContent = 'Violent crime counts rape by the definition in use until 2013 through 2016 and by the revised definition, which counts more offenses, from 2017, so the estimate steps up in 2017 without more crime. The file has no national line for 2017 to 2020; those years are the state estimates added up.'
  el('credit').textContent = notices.filter(Boolean).join(' ')
  current = { name, rows: rows.concat(fillRows, estRows), all: rows, lv }
  const url = new URL(location.href)
  url.searchParams.set('g', id)
  url.searchParams.set('s', el('state').value)
  url.searchParams.set('l', lv)
  history.replaceState(null, '', url)
}

/** The year-by-year table: the three rates, the area's contribution to the nation (not for the nation itself), and the full-year reporting. */
function renderYears(rows, lv) {
  const wholeNation = lv === 'us'
  el('years').querySelector('thead').innerHTML = wholeNation
    ? '<tr><th scope="col">Year</th><th scope="col">Total crime rate</th><th scope="col">Violent crime rate</th><th scope="col">Property crime rate</th><th scope="col" title="Percent of residents in agencies that reported all twelve months">Full year reported</th></tr>'
    : '<tr><th scope="col" rowspan="2">Year</th><th scope="col" rowspan="2">Total crime rate</th><th scope="col" rowspan="2">Violent crime rate</th><th scope="col" rowspan="2">Property crime rate</th><th scope="colgroup" colspan="3" class="grp">Contribution to national values</th><th scope="col" rowspan="2" title="Percent of residents in agencies that reported all twelve months">Full year reported</th></tr><tr><th scope="col">Total</th><th scope="col">Violent</th><th scope="col">Property</th></tr>'
  const shown = showAll ? rows : rows.slice(0, LAST_ROWS)
  el('years').querySelector('tbody').innerHTML = shown
    .map((r) => {
      const label = r.note === 'low' ? '<sup class="mark" title="Partial reporting: see the note below the table">†</sup>' : r.note === 'blank' ? '<sup class="mark" title="Not enough reporting for a rate: see the note below the table">‡</sup>' : ''
      const star = r.flag ? '<sup class="star" title="Property crime looks incomplete: see the note below the table">*</sup>' : '' // after the property crime figures; the note under the table says why
      const flagTip = r.flag ? ` title="${esc(`Property crime looks incomplete (${flagText(r.flag)}). Violent crime is not affected.`)}"` : ''
      const tip = r.flag ? flagTip : r.note === 'low' ? ' title="Under 90 percent of residents are in agencies that reported all twelve months: read the rate with care"' : r.note === 'blank' ? ' title="Not enough reporting for a rate"' : ''
      const cov = r.coverage === null ? '–' : `${dec(r.coverage)}%`
      const share = wholeNation ? '' : `<td>${contributionText(r.st)}${star}</td><td>${contributionText(r.sv)}</td><td>${contributionText(r.sp)}${star}</td>`
      return `<tr class="${r.note === 'low' ? 'low' : ''}"${tip}><td>${r.year}${r.source === SOURCE_FBI ? '<sup class="mark" title="From the FBI city table: see the note below the table">§</sup>' : ''}</td><td>${dec(totalRate(r))}${star}</td><td>${dec(r.vr)}</td><td>${dec(r.pr)}${star}</td>${share}<td>${cov}${label}</td></tr>`
    })
    .join('')
  el('more').hidden = rows.length <= LAST_ROWS
  el('more').textContent = showAll ? `Show only the latest ${LAST_ROWS} years` : `Show all ${rows.length} years, back to ${rows[rows.length - 1]?.year ?? 1985}`
}

el('name').addEventListener('change', () => {
  const id = names.get(el('name').value.trim())
  if (id) {
    show(id)
    el('picker').close()
  }
})
el('more').addEventListener('click', () => {
  showAll = !showAll
  if (current) renderYears(current.all, current.lv)
})
const openPicker = () => {
  if (!el('picker').open) el('picker').showModal()
}
el('pick').addEventListener('click', openPicker)
el('open-picker').addEventListener('click', openPicker)
el('state').addEventListener('change', loadAreas)
el('level').addEventListener('change', loadAreas)
el('csv').addEventListener('click', () => {
  if (!current) return
  const url = URL.createObjectURL(new Blob([seriesCsv(current.name, current.rows)], { type: 'text/csv' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: 'crime-data.csv' })
  a.click()
  URL.revokeObjectURL(url)
})

async function start() {
  built = await loadIndex()
  const fips = Object.keys(built)
    .filter((f) => built[f].datasets.includes('cius-2025') || built[f].datasets.includes(UCR) || built[f].datasets.includes(EST))
    .sort((a, b) => built[a].name.localeCompare(built[b].name))
  if (!fips.length) throw new Error('No FBI crime data is built yet. Run "Fetch data" first.')
  for (const f of fips) el('state').add(new Option(built[f].name, f))
  const q = new URLSearchParams(location.search)
  el('state').value = fips.includes(q.get('s')) ? q.get('s') : defaultState(built, fips)
  if (['us', 'state', 'county', 'place', 'cousub'].includes(q.get('l'))) el('level').value = q.get('l')
  watchState(el('state'))
  await loadAreas()
  const g = q.get('g')
  if (g && level() !== 'us' && (ku?.file.rows[g] || cr?.file.rows[g] || es?.file.rows[g])) {
    el('name').value = nameOf(g)
    show(g)
  } else if (level() !== 'us') openPicker()
}

start().catch((e) => {
  el('status').textContent = String(e.message ?? e)
})
