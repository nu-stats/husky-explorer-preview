// One indicator over 2000, 2010, 2020 and 2024 for one area, from the trend files (src/build-trends.ts). An area whose
// boundaries changed shows its figures as published first (one line, a mark under each change), and a button swaps it
// for the adjusted line: the same land every year, the 2000 and 2010 figures re-estimated onto the 2020 land (each row's
// "est"). No margins of error: the trend files have none.

import { esc, niceMax } from './chart.js'
import { formatValue } from './format.js'

export const TREND_YEARS = [2000, 2010, 2020, 2024]

/** The line as published, and the adjusted (estimated) line: two colors, so no one mistakes one for the other. */
export const PUBLISHED_COLOR = '#3f4a2c' // deep moss: the figures as published (a solid line)
export const ADJUSTED_COLOR = '#6a5a50' // smoky espresso: geographically harmonized estimates (the same solid line; the switch, the box and the banner say which view it is)

export const TREND_LEVELS = [
  ['state', 'State'],
  ['county', 'County'],
  ['cousub', 'Town or township'],
  ['place', 'City or place'],
]

/**
 * Where a row's land changed, as the index of the earlier year of each pair: 0 is a break between 2000 and 2010, 1 between
 * 2010 and 2020. From the notes the build writes (src/trends/areas.ts); rows joined across a code change with no note
 * kept their land and have none.
 */
export function breaksOf(row) {
  const notes = (row?.notes ?? []).join(' ')
  const out = new Set()
  if (/between 2000 and 2010|New or redrawn in 2010/.test(notes)) out.add(0)
  if (/between 2010 and 2020|New or redrawn in 2020/.test(notes)) out.add(1)
  return out
}

/** The published figures of indicator `k`, one per year (null where there is none). */
export const publishedOf = (row, k) => TREND_YEARS.map((_, y) => row?.v?.[k]?.[y] ?? null)

/**
 * Whether the area gets an asterisk after its name: under `codebook.estimates.small.below` people in 2020 and re-estimated
 * figures that rest on survey data. No figure is ever hidden.
 */
export function isSmallArea(codebook, row) {
  const small = codebook?.estimates?.small
  const pop = codebook?.indicators?.findIndex((i) => i.id === 'pop') ?? -1
  const people = pop >= 0 ? row?.v?.[pop]?.[2] : null
  if (!small || people === null || people === undefined || people >= small.below) return false
  return (row?.est?.years ?? []).some((year) => codebook.indicators.some((ind) => ind.survey?.[year]))
}

/** The re-estimated figures of indicator `k` on the 2020 land, one per year: null for the years not re-estimated. */
export function estimatedOf(row, k) {
  const out = TREND_YEARS.map(() => null)
  const est = row?.est
  if (!est) return out
  est.years.forEach((year, j) => {
    const y = TREND_YEARS.indexOf(year)
    if (y >= 0) out[y] = est.v?.[k]?.[j] ?? null
  })
  return out
}

/** Pairs of neighboring years to join with a line: both have a figure and the land did not change between them. */
export function segments(values, breaks = new Set()) {
  const out = []
  for (let y = 0; y + 1 < values.length; y++) if (values[y] !== null && values[y + 1] !== null && !breaks.has(y)) out.push([y, y + 1])
  return out
}

/** A figure as the page shows it. Median year built is a year, not a count ("1,965"). */
export function shown(value, unit) {
  if (value === null || value === undefined || Number.isNaN(value)) return 'no figure'
  if (unit === 'year') return String(Math.round(value))
  if (unit === 'people' && !Number.isInteger(value)) return value.toFixed(2)
  return formatValue(value, unit)
}

/** The value axis: from zero, except for years (a median year built of 1965 is not drawn from year 0). */
export function axisRange(values, unit) {
  const have = values.filter((v) => v !== null && Number.isFinite(v))
  if (!have.length) return [0, 1]
  if (unit === 'year') {
    const lo = Math.floor(Math.min(...have) / 10) * 10 - 10
    const hi = Math.ceil(Math.max(...have) / 10) * 10 + 10
    return [lo, hi]
  }
  const hi = unit === 'percent' ? Math.min(100, niceMax(Math.max(...have))) : niceMax(Math.max(...have))
  return [0, hi > 0 ? hi : 1]
}

/**
 * The adjusted figures: the same land (the 2020 land) every year, the re-estimate where there is one and the published
 * figure in the years already on that land. Null when nothing was re-estimated (the area kept its land).
 */
export function adjustedOf(published, estimated) {
  if (!estimated.some((v) => v !== null)) return null
  return published.map((v, y) => (estimated[y] !== null ? estimated[y] : v))
}

/**
 * The chart as an SVG string: one line. `adjusted` false draws the figures as published, in red, with a small mark
 * under each change of boundaries; true draws the adjusted figures in blue, so the two views never look alike.
 */
export function trendSvg({ label, unit, published, estimated, breaks, adjusted = false }, { W = 640, H = 300 } = {}) {
  const left = 64, right = 24, top = 28, bottom = 50
  const adj = adjustedOf(published, estimated)
  const values = adjusted && adj ? adj : published
  const isEst = values.map((_, y) => adjusted && adj !== null && estimated[y] !== null)
  const [lo, hi] = axisRange(values, unit)
  const inset = 32 // the first and last years sit inside the axis, so their labels clear the value labels
  const x = (y) => left + inset + ((TREND_YEARS[y] - TREND_YEARS[0]) / (TREND_YEARS.at(-1) - TREND_YEARS[0])) * (W - left - right - 2 * inset)
  const yy = (v) => top + (1 - (v - lo) / (hi - lo)) * (H - top - bottom)
  const base = H - bottom
  const color = adjusted && adj ? ADJUSTED_COLOR : PUBLISHED_COLOR
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="system-ui, sans-serif" font-size="12" role="img" aria-label="${esc(label)}, 2000 to 2024, ${adjusted && adj ? 'adjusted for boundary changes' : 'as published'}">`]
  for (let i = 0; i <= 4; i++) {
    const v = lo + ((hi - lo) * i) / 4
    out.push(`<line class="grid" x1="${left}" x2="${W - right}" y1="${yy(v)}" y2="${yy(v)}" stroke="currentColor" stroke-opacity="0.15"/>`)
    out.push(`<text x="${left - 8}" y="${yy(v) + 4}" text-anchor="end" fill="currentColor" fill-opacity="0.7">${esc(shown(v, unit))}</text>`)
  }
  TREND_YEARS.forEach((year, y) => out.push(`<text x="${x(y)}" y="${base + 18}" text-anchor="middle" fill="currentColor">${year}</text>`))
  // As published, each change of boundaries gets a small mark under the axis.
  if (!(adjusted && adj))
    for (const y of breaks) {
      const bx = (x(y) + x(y + 1)) / 2
      out.push(`<path class="break" d="M${bx} ${base}v-8" stroke="#8a6a2f" stroke-width="2"/>`)
      out.push(`<text class="break-label" x="${bx}" y="${base + 36}" text-anchor="middle" fill="#6b5222" font-weight="600">Boundaries changed</text>`)
    }
  for (const [a, b] of segments(values))
    out.push(`<line class="line"${adjusted && adj ? ' stroke-dasharray="1 7" stroke-linecap="round"' : ''} x1="${x(a)}" y1="${yy(values[a])}" x2="${x(b)}" y2="${yy(values[b])}" stroke="${color}" stroke-width="3"/>`)
  values.forEach((v, y) => {
    if (v === null) {
      out.push(`<text x="${x(y)}" y="${base - 6}" text-anchor="middle" fill="currentColor" fill-opacity="0.6" font-style="italic">no figure</text>`)
      return
    }
    const what = isEst[y] ? 'estimated for its 2020 area' : 'published'
    out.push(`<circle class="${isEst[y] ? 'est-dot' : 'pub-dot'}" cx="${x(y)}" cy="${yy(v)}" r="5.5" fill="${color}"><title>${TREND_YEARS[y]}, ${what}: ${esc(shown(v, unit))}</title></circle>`)
    out.push(`<text x="${x(y)}" y="${yy(v) - 12}" text-anchor="middle" fill="currentColor" font-weight="600">${esc(shown(v, unit))}</text>`)
  })
  out.push('</svg>')
  return out.join('')
}

/**
 * The table under the chart: for each year, the source, the published figure and, where there is one, the estimate on
 * the 2020 land.
 * @param {{ years: Record<string, { release: string }> }} indicator from the codebook
 * @param {Record<string, { label: string }>} releases from the codebook
 */
export function trendTable(indicator, releases, published, estimated) {
  return TREND_YEARS.map((year, y) => ({
    year,
    source: releases[indicator.years[year]?.release]?.label ?? '',
    published: published[y],
    estimated: estimated[y],
  }))
}

/** The line over the chart: what is shown and over which years, nothing more ("Total population change, 2000–2024"). */
export const leadText = (label) => `${label} change, 2000–2024`

/** Areas of a trend file whose name holds every word typed, sorted by name. */
export function findAreas(rows, query, limit = 200) {
  const words = String(query ?? '').toLowerCase().split(/\s+/).filter(Boolean)
  return Object.entries(rows ?? {})
    .filter(([, r]) => words.every((w) => r.n.toLowerCase().includes(w)))
    .sort((a, b) => a[1].n.localeCompare(b[1].n))
    .slice(0, limit)
    .map(([geoid, r]) => ({ geoid, name: r.n }))
}
