// The years of crime for one area on the Crime data page: the FBI's Return A summary reports added up by the build (crime-ucr, 1985 to 2025),
// and for a city or town the FBI's published city table (cius-2025, 2020 to 2025) in a year the summary reports give no rate for (a department that
// has moved to incident-based reporting). Each row says which source it comes from.

export const UCR_FIRST = 1985
export const UCR_LAST = 2025
export const UCR_WIDTH = 11 // per year: TOT, VC, MU, RA, RO, AA, POP, COV, AGY, VR, TR (crime-ucr table UC)
export const EST_FIRST = 1979
export const EST_LAST = 2025
export const EST_WIDTH = 14 // per year: POP, VC, MU, RA, RO, AA, PC, BU, LA, MV, VR, PR, RB, NS (crime-fbi-est table FE)
export const FBI_FIRST = 2020
export const FBI_LAST = 2025
export const FBI_WIDTH = 7 // per year: residents, violent, property, murder, then the rates (cius-2025 table CR)
/** Under this percent of the population in agencies that reported all twelve months, a rate rests on little of it. */
export const MIN_COVERAGE = 90

export const SOURCE_UCR = 'FBI summary reports (Return A)'
export const SOURCE_FBI = 'FBI city table'
/** The city table counts rape by the revised definition (more offenses than the old one the Return A sums use). */
export const BASIS_FBI = 'rape by the revised definition'
export const SOURCE_EST = 'FBI estimate'
export const FLAG_FIRST = 1985
export const FLAG_WIDTH = 3 // per year: months of larceny collapsed, months of motor vehicle theft collapsed (a bit per month, January lowest), offenses missing (crime-ucr-flags table UF)
/** A county, state or nation carries the incomplete-property-crime note only when the missing offenses are at least this share of its property crime. */
export const AREA_NOTE_SHARE = 0.02

const round1 = (x) => Math.round(x * 10) / 10

/**
 * A state's total drawn on under MIN_COVERAGE percent of its residents is not shown: beside other years it reads as a fall in crime. The year stays,
 * with its coverage, and dashes for the figures. Other levels are returned as they are.
 */
function holdBack(level, row) {
  if (level !== 'state' || row.coverage === null || row.coverage >= MIN_COVERAGE) return row
  return { ...row, vc: null, pc: null, mc: null, vr: null, pr: null, note: 'blank' }
}

/**
 * The yearly rows of an area, newest first.
 * @param {(number|null)[]|null|undefined} ucr the area's values in crime-ucr (41 years of 11), or none
 * @param {(number|null)[]|null|undefined} fbi the area's values in cius-2025 (6 years of 7), or none
 * @param {'us'|'state'|'county'|'place'|'cousub'} level
 * @returns {{ year: number, source: string, pop: number|null, vc: number|null, pc: number|null, mc: number|null, vr: number|null, pr: number|null, coverage: number|null, agencies: number|null, note: string }[]}
 *   `note` is '' (a plain row), 'low' (a rate drawn on under 90 percent of the population: state and nation) or 'blank' (counts but no rate: a county
 *   or city that did not report enough)
 */
export function seriesFor(ucr, fbi, level) {
  const rows = []
  const wholeArea = level === 'us' || level === 'state'
  for (let year = UCR_LAST; year >= UCR_FIRST; year--) {
    const k = ucr ? ucr.slice((year - UCR_FIRST) * UCR_WIDTH, (year - UCR_FIRST + 1) * UCR_WIDTH) : null
    const f = fbi && year >= FBI_FIRST && year <= FBI_LAST ? fbi.slice((year - FBI_FIRST) * FBI_WIDTH, (year - FBI_FIRST + 1) * FBI_WIDTH) : null
    const own = k && k[6] !== null && k[6] > 0 ? k : null
    const city = f && f.some((v) => v !== null) ? f : null
    // The summary reports lead; the city table stands in only where they give no rate for a city or town.
    if (own && (own[9] !== null || !city)) {
      const violentRate = own[9]
      const totalRate = own[10]
      // No agency reported all twelve months: the sums are zero because nothing was counted, not because there was no crime, so show dashes.
      const nothing = own[7] === 0 || own[8] === 0
      rows.push(holdBack(level, {
        year,
        source: SOURCE_UCR,
        pop: own[6],
        vc: nothing ? null : own[1],
        pc: nothing ? null : own[0] !== null && own[1] !== null ? own[0] - own[1] : null,
        mc: nothing ? null : own[2],
        vr: violentRate,
        pr: violentRate !== null && totalRate !== null ? round1(totalRate - violentRate) : null,
        coverage: own[7],
        agencies: own[8],
        note: violentRate === null ? 'blank' : wholeArea && own[7] !== null && own[7] < MIN_COVERAGE ? 'low' : '',
      }))
    } else if (city) {
      rows.push({ year, source: SOURCE_FBI, pop: city[0], vc: city[1], pc: city[2], mc: city[3], vr: city[4], pr: city[5], coverage: null, agencies: null, note: '', basis: BASIS_FBI })
    }
  }
  return rows
}

/**
 * The FBI's own estimated crime for the nation or a state, newest first (1979 to 2025). Kept apart from the agency counts of `seriesFor`.
 * @param {(number|null)[]|null|undefined} est the area's values in crime-fbi-est (47 years of 14), or none
 * @returns {{ year: number, source: string, pop: number, vc: number, pc: number, mc: number, vr: number, pr: number, coverage: null, agencies: null, note: string, basis: string }[]}
 *   `basis` says how rape was counted that year and whether the nation is the states added up
 */
export function estimateSeries(est) {
  const rows = []
  if (!est) return rows
  for (let year = EST_LAST; year >= EST_FIRST; year--) {
    const k = est.slice((year - EST_FIRST) * EST_WIDTH, (year - EST_FIRST + 1) * EST_WIDTH)
    if (k[0] === null || k[0] === undefined || k[0] <= 0) continue
    const basis = [k[12] === 2 ? 'revised rape definition' : '', k[13] === 1 ? 'state estimates added up' : ''].filter(Boolean).join('; ')
    rows.push({ year, source: SOURCE_EST, pop: k[0], vc: k[1], pc: k[6], mc: k[2], vr: k[10], pr: k[11], coverage: null, agencies: null, note: '', basis })
  }
  return rows
}

export const FILL_FIRST = 1985
export const FILL_LAST = 2025
export const FILL_WIDTH = 14 // per year: the 11 values of crime-ucr, then agencies filled, violent and property crimes added (crime-state-fill table SF)
export const SOURCE_FILL = 'FBI summary reports, with state counts filled in'

/**
 * The years in which New York's or California's own crime files filled in agencies the FBI file lacks, for a state or the nation, newest first
 * (crime-state-fill). Only years the fill changed are given; the other years are the same as the FBI-file sums.
 * @param {(number|null)[]|null|undefined} sf the area's values in crime-state-fill (41 years of 14), or none
 * @returns {{ year: number, source: string, pop: number|null, vc: number|null, pc: number|null, mc: number|null, vr: number|null, pr: number|null, coverage: number|null, agencies: number|null, note: string, filled: number, addedV: number, addedP: number }[]}
 */
export function fillSeries(sf, level) {
  const rows = []
  if (!sf) return rows
  for (let year = FILL_LAST; year >= FILL_FIRST; year--) {
    const k = sf.slice((year - FILL_FIRST) * FILL_WIDTH, (year - FILL_FIRST + 1) * FILL_WIDTH)
    // A year whose fill changed no count (the agencies filled had sent the same crimes the state file holds) is left out.
    if (k.length < FILL_WIDTH || !k[11] || k[6] === null || k[6] <= 0 || (!Math.round(k[12] ?? 0) && !Math.round(k[13] ?? 0))) continue
    const vr = k[9]
    const tr = k[10]
    rows.push(holdBack(level, {
      year,
      source: SOURCE_FILL,
      pop: k[6],
      vc: k[1],
      pc: k[0] !== null && k[1] !== null ? k[0] - k[1] : null,
      mc: k[2],
      vr,
      pr: vr !== null && tr !== null ? round1(tr - vr) : null,
      coverage: k[7],
      agencies: k[8],
      note: '',
      filled: k[11],
      addedV: k[12] ?? 0,
      addedP: k[13] ?? 0,
    }))
  }
  return rows
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const joinPlain = (list) => (list.length <= 1 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`)

/** Months as plain words: runs of three or more months are "May to November", the rest are listed. */
export function monthsText(mask) {
  const parts = []
  let i = 0
  while (i < 12) {
    if (!(mask & (1 << i))) {
      i++
      continue
    }
    let j = i
    while (j + 1 < 12 && mask & (1 << (j + 1))) j++
    if (j - i >= 2) parts.push(`${MONTH_NAMES[i]} to ${MONTH_NAMES[j]}`)
    else for (let k = i; k <= j; k++) parts.push(MONTH_NAMES[k])
    i = j + 1
  }
  return joinPlain(parts)
}

/** About this many offenses, rounded the way a person would say it (the nearest 10 under a thousand, the nearest 100 above). */
export function aboutCount(n) {
  const step = n < 1000 ? 10 : 100
  return Math.max(step, Math.round(n / step) * step)
}

/**
 * Marks the rows of an area whose property crime looks incomplete (see src/extra/crime-flags.ts): sets `flag` ({ larceny, vehicleTheft, missing } with
 * month masks) on a row. A city or town carries it in any year it is flagged; a county, state or nation only when the missing offenses are at least
 * AREA_NOTE_SHARE of its property crime that year. Returns the rows.
 * @param {{ year: number, pc: number|null }[]} rows
 * @param {(number|null)[]|null|undefined} flags the area's values in crime-ucr-flags (41 years of 3), or none
 * @param {'us'|'state'|'county'|'place'|'cousub'} level
 */
export function applyFlags(rows, flags, level) {
  if (!flags) return rows
  const city = level === 'place' || level === 'cousub'
  for (const r of rows) {
    const i = (r.year - FLAG_FIRST) * FLAG_WIDTH
    const missing = flags[i + 2]
    if (!(missing > 0)) continue
    if (!city && !(r.pc > 0 && missing >= AREA_NOTE_SHARE * r.pc)) continue
    r.flag = { larceny: flags[i] ?? 0, vehicleTheft: flags[i + 1] ?? 0, missing }
  }
  return rows
}

/** What fell away and when: "larceny and motor vehicle theft are almost missing from May to November". */
function whatText(f) {
  if (f.larceny && f.vehicleTheft && f.larceny === f.vehicleTheft) return `larceny and motor vehicle theft are almost missing from ${monthsText(f.larceny)}`
  if (f.larceny && f.vehicleTheft) return `larceny is almost missing from ${monthsText(f.larceny)} and motor vehicle theft from ${monthsText(f.vehicleTheft)}`
  return f.larceny ? `larceny is almost missing from ${monthsText(f.larceny)}` : `motor vehicle theft is almost missing from ${monthsText(f.vehicleTheft)}`
}

/** The short text of a flag for a CSV cell and a tooltip. */
export function flagText(f) {
  return [f.larceny ? `larceny ${monthsText(f.larceny)}` : '', f.vehicleTheft ? `motor vehicle theft ${monthsText(f.vehicleTheft)}` : ''].filter(Boolean).join('; ')
}

/**
 * The notes above the by-year table, newest year first, one for each flagged year (at most three; the rest are counted).
 * @returns {string[]}
 */
export function flagNotes(rows, level) {
  const flagged = rows.filter((r) => r.flag)
  const city = level === 'place' || level === 'cousub'
  const notes = flagged.slice(0, 3).map((r) => {
    const n = aboutCount(r.flag.missing)
    const who = city ? 'The department sent all twelve months, but' : 'Some agencies sent all twelve months, but'
    return `${r.year}: property crime is incomplete. ${who} ${whatText(r.flag)} (about ${n.toLocaleString('en-US')} fewer offenses than its usual months). Violent crime is not affected. Do not read the ${r.year} property figures as a drop in crime.`
  })
  if (flagged.length > 3) notes.push(`The same check also flags ${flagged.length - 3} earlier year${flagged.length - 3 === 1 ? '' : 's'}, marked in the table.`)
  return notes
}

/** The latest row that has a rate, or the latest row of all if none has. */
export function latestRow(rows) {
  return rows.find((r) => r.vr !== null) ?? rows[0] ?? null
}

/** The warning for a row, or '' : what a low or blank rate rests on. */
export function warning(row, level) {
  if (!row) return ''
  const wholeArea = level === 'us' || level === 'state'
  if (row.note === 'low') {
    return `Only ${row.coverage} percent of the population in ${row.year} was in agencies that reported all twelve months, so this rate rests on those agencies alone.${row.year >= 2021 ? ' From 2021 many agencies moved from the old summary system to the incident-based system and send the FBI no summary report.' : ''}`
  }
  if (row.note === 'blank') {
    if (level === 'state' && row.coverage !== null) return `No state total for ${row.year}: only ${row.coverage} percent of residents were in agencies that reported all twelve months, under the ${MIN_COVERAGE} percent needed.`
    return wholeArea
      ? ''
      : level === 'county'
        ? `Not enough reporting in ${row.year}: only ${row.coverage} percent of the county’s population was in agencies that reported all twelve months, so no rate is shown.`
        : `Not enough reporting in ${row.year}: the department did not report all twelve months, so no rate is shown (the counts are what it did report).`
  }
  return ''
}

/** Violent plus property crimes per 100,000 residents (the sum of the two rates, one decimal), or null when either is missing. */
export function totalRate(r) {
  return r && r.vr !== null && r.vr !== undefined && r.pr !== null && r.pr !== undefined ? round1(r.vr + r.pr) : null
}

/**
 * Each row's contribution to the nation's crime that year, as percents with three decimals: the crimes the area's agencies reported, over the FBI's
 * estimate of all crimes reported in the nation (crime-fbi-est). Sets `sv` (violent), `sp` (property) and `st` (both) on every row, null where either side is
 * missing. The estimate is of all agencies, so a share runs a little low where agencies did not report. Returns the rows.
 * @param {{ year: number, vc: number|null, pc: number|null }[]} rows
 * @param {{ year: number, vc: number, pc: number }[]} nation the national estimate rows (estimateSeries of the nation)
 */
export function applyContribution(rows, nation) {
  const byYear = new Map(nation.map((n) => [n.year, n]))
  const share = (n, d) => (n === null || n === undefined || !d ? null : Math.round((n / d) * 1e5) / 1e3)
  for (const r of rows) {
    const n = byYear.get(r.year)
    r.sv = share(r.vc, n?.vc)
    r.sp = share(r.pc, n?.pc)
    r.st = share(r.vc !== null && r.pc !== null ? r.vc + r.pc : null, n ? n.vc + n.pc : null)
  }
  return rows
}

/** A contribution for display: one decimal and a percent sign, "<0.1%" for anything above zero but under a tenth, a dash for none. */
export function contributionText(p) {
  if (p === null || p === undefined) return '–'
  if (p > 0 && p < 0.1) return '<0.1%'
  return `${p.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

/** The name as people say it in a sentence: "Los Angeles city, California" is "Los Angeles", "Cook County, Illinois" stays "Cook County". */
export function shortName(name, level) {
  const head = String(name).split(',')[0]
  if (level === 'place' || level === 'cousub') return head.replace(/ (city and borough|municipality|metropolitan government|borough|village|township|town|city|CDP)$/i, '')
  return head
}

/** The CSV of an area's rows (a header, then one line per year). */
const one = (x) => (x === null || x === undefined ? '' : x.toFixed(1)) // rates and percents always carry one decimal: 1445.0, not 1445

/**
 * The footnote that says where the numbers come from. A § marks the years taken from the FBI city table; the other years, if any, are the summary reports.
 * @param {{ source: string }[]} rows
 */
export function sourceNote(rows) {
  const city = rows.filter((r) => r.source === SOURCE_FBI).length
  if (city === 0) return 'Source: the FBI summary reports (Return A).'
  const note = '§ From the FBI’s published city table (Table 8 of Crime in the United States), which counts rape by the revised definition, so its violent crime runs a few percent higher.'
  return city === rows.length ? note : note + ' Remaining years are from the FBI summary reports (Return A).'
}

export function seriesCsv(name, rows) {
  const q = (s) => `"${String(s).replace(/"/g, '""')}"`
  const head = 'Area,Year,Source,Residents,Violent crimes,Violent per 100000,Property crimes,Property per 100000,Total per 100000,Murders,Percent of residents in agencies reporting all 12 months,Property crime incomplete (months),Offenses missing (about)'
  const lines = rows.map((r) => [q(name), r.year, q(r.source), r.pop ?? '', r.vc ?? '', one(r.vr), r.pc ?? '', one(r.pr), one(totalRate(r)), r.mc ?? '', one(r.coverage), q(r.flag ? flagText(r.flag) : ''), r.flag ? aboutCount(r.flag.missing) : ''].join(','))
  return [head, ...lines].join('\n')
}

// The report at the top of the page: one line per offense, every year, beside the national figure.

/** The offenses of the report, in the order shown. */
export const OFFENSES = [
  ['total', 'Total crime'],
  ['violent', 'Violent crime'],
  ['murder', 'Murder'],
  ['rape', 'Rape'],
  ['robbery', 'Robbery'],
  ['assault', 'Aggravated assault'],
  ['property', 'Property crime'],
]

/** Violent and property rates added, or null when either is missing. */
const both = (violent, property) => (violent === null || property === null ? null : round1(violent + property))

const per100k = (count, pop) => (count === null || count === undefined || !(pop > 0) ? null : round1((count / pop) * 1e5))
const NO_FIGURES = Object.fromEntries(OFFENSES.map(([key]) => [key, null]))

/** The FBI's estimated rates by offense for one year of a crime-fbi-est array, or nulls. */
function estimateRates(est, year) {
  const k = est?.slice((year - EST_FIRST) * EST_WIDTH, (year - EST_FIRST + 1) * EST_WIDTH)
  if (!k || !(k[0] > 0)) return NO_FIGURES
  return { total: both(k[10] ?? null, k[11] ?? null), violent: k[10] ?? null, murder: per100k(k[2], k[0]), rape: per100k(k[3], k[0]), robbery: per100k(k[4], k[0]), assault: per100k(k[5], k[0]), property: k[11] ?? null }
}

/** An area's rates for one year, from its row on the page: a row with no rate (not enough reporting, or held back) shows none. */
function areaRates(row, ucr) {
  if (!row) return NO_FIGURES
  const murder = row.vr === null ? null : per100k(row.mc, row.pop)
  // Rape, robbery and assault are only in the summary reports; the FBI city table does not give them.
  const k = row.source === SOURCE_UCR && row.vr !== null && ucr ? ucr.slice((row.year - UCR_FIRST) * UCR_WIDTH, (row.year - UCR_FIRST + 1) * UCR_WIDTH) : null
  return { total: both(row.vr, row.pr), violent: row.vr, murder, rape: per100k(k?.[3], row.pop), robbery: per100k(k?.[4], row.pop), assault: per100k(k?.[5], row.pop), property: row.pr }
}

/**
 * The report's figures, newest year first. For the nation the place is the FBI's estimate and there is nothing to set beside it.
 * @param {object[]} rows the area's rows (seriesFor)
 * @param {(number|null)[]|null|undefined} ucr the area's values in crime-ucr
 * @param {(number|null)[]|null|undefined} nation the nation's values in crime-fbi-est
 * @param {'us'|'state'|'county'|'place'|'cousub'} level
 * @returns {{ years: { year: number, place: object, us: object|null, flag: boolean }[], recent: number|null, previous: number|null, missing: number[] }}
 *   `recent` is the newest year the area has any figure for, `previous` the calendar year before it, `missing` the years with none (oldest first)
 */
export function reportModel(rows, ucr, nation, level, estimate = null) {
  const byYear = new Map(rows.map((r) => [r.year, r]))
  const years = []
  for (let year = UCR_LAST; year >= UCR_FIRST; year--) {
    const row = byYear.get(year)
    const us = level === 'us' ? null : estimateRates(nation, year)
    // A state is shown by the FBI's estimate of it where there is one, so no year is lost to agencies that did not report.
    const own = level === 'us' ? estimateRates(nation, year) : estimate ? estimateRates(estimate, year) : areaRates(row, ucr)
    years.push({ year, place: own, us, flag: level !== 'us' && !estimate && Boolean(row?.flag) })
  }
  const has = (y) => Object.values(y.place).some((v) => v !== null)
  const recent = years.find(has)?.year ?? null
  return { years, recent, previous: recent !== null && recent > UCR_FIRST ? recent - 1 : null, missing: years.filter((y) => !has(y)).map((y) => y.year).reverse() }
}
