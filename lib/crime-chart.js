// The line chart at the top of the Crime data page: total, violent and property crime per 100,000 residents, one point a year, with a dotted line
// across any year that has no rate (and a note that says so). Plain SVG; the colors come from the page's CSS (classes s-total, s-violent, s-property).
import { totalRate } from './crime-series.js'

const W = 860
const H = 270
const LEFT = 52
const RIGHT = 128
const TOP = 16
const BOTTOM = 28
const SERIES = [
  ['total', 'Total', (r) => totalRate(r)],
  ['violent', 'Violent', (r) => r.vr],
  ['property', 'Property', (r) => r.pr],
]
const one = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** Runs of consecutive years in which the total rate is missing, between years that have one: [[2021, 2021]]. */
export function gapRuns(rows) {
  const have = rows.filter((r) => totalRate(r) !== null).map((r) => r.year)
  if (!have.length) return []
  const first = Math.min(...have)
  const last = Math.max(...have)
  const runs = []
  for (const r of [...rows].sort((a, b) => a.year - b.year)) {
    if (r.year < first || r.year > last || totalRate(r) !== null) continue
    const run = runs[runs.length - 1]
    if (run && r.year === run[1] + 1) run[1] = r.year
    else runs.push([r.year, r.year])
  }
  return runs
}

/** "2021", or "2019 to 2021". */
export const runText = (run) => (run[0] === run[1] ? `${run[0]}` : `${run[0]} to ${run[1]}`)

/**
 * @param {{ year: number, vr: number|null, pr: number|null }[]} rows the area's years, any order
 * @returns {{ svg: string, gaps: string }} the chart, and the note under it ('' when no year is missing; ‡ matches the table)
 */
export function trendChart(rows) {
  const years = rows.map((r) => r.year)
  const rated = rows.filter((r) => totalRate(r) !== null)
  if (rated.length < 2) return { svg: '', gaps: '' }
  const y0 = Math.min(...years)
  const y1 = Math.max(...years)
  const max = Math.max(...rated.map((r) => totalRate(r)))
  const step = max > 3000 ? 1000 : max > 1200 ? 500 : max > 400 ? 200 : 100
  const top = Math.ceil(max / step) * step
  const x = (year) => LEFT + ((year - y0) / (y1 - y0)) * (W - LEFT - RIGHT)
  const y = (v) => TOP + (1 - v / top) * (H - TOP - BOTTOM)
  const sorted = [...rows].sort((a, b) => a.year - b.year)
  const runs = gapRuns(rows)
  let g = ''
  for (let v = 0; v <= top; v += step) g += `<line class="grid" x1="${LEFT}" x2="${W - RIGHT}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="tick" x="${LEFT - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${v.toLocaleString('en-US')}</text>`
  const tickStep = y1 - y0 > 25 ? 5 : y1 - y0 > 10 ? 2 : 1
  for (let year = Math.ceil(y0 / tickStep) * tickStep; year <= y1; year += tickStep) g += `<text class="tick" x="${x(year).toFixed(1)}" y="${H - 8}" text-anchor="middle">${year}</text>`
  const ends = []
  for (const [key, name, get] of SERIES) {
    let d = ''
    let pen = false
    for (const r of sorted) {
      const v = get(r)
      if (v === null || v === undefined) {
        pen = false
        continue
      }
      d += `${pen ? 'L' : 'M'}${x(r.year).toFixed(1)} ${y(v).toFixed(1)}`
      pen = true
    }
    g += `<path class="line s-${key}" d="${d}"/>`
    for (const [a, b] of runs) {
      const before = [...sorted].reverse().find((r) => r.year < a && get(r) !== null && get(r) !== undefined)
      const after = sorted.find((r) => r.year > b && get(r) !== null && get(r) !== undefined)
      if (before && after) g += `<path class="dots s-${key}" d="M${x(before.year).toFixed(1)} ${y(get(before)).toFixed(1)}L${x(after.year).toFixed(1)} ${y(get(after)).toFixed(1)}"/>`
    }
    const latest = [...sorted].reverse().find((r) => get(r) !== null && get(r) !== undefined)
    if (latest) ends.push({ key, name, v: get(latest), at: y(get(latest)) })
  }
  ends.sort((a, b) => a.at - b.at)
  for (let i = 1; i < ends.length; i++) if (ends[i].at - ends[i - 1].at < 15) ends[i].at = ends[i - 1].at + 15
  for (const e of ends) g += `<text class="end s-${e.key}" x="${W - RIGHT + 8}" y="${(e.at + 4).toFixed(1)}">${e.name} ${one(e.v)}</text>`
  const label = `Line chart of total, violent and property crime per 100,000 residents, ${y0} to ${y1}`
  return {
    svg: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${g}</svg>`,
    gaps: runs.length ? `Note: ${runs.map(runText).join(' and ')} values interpolated<sup>‡</sup>` : '',
  }
}
