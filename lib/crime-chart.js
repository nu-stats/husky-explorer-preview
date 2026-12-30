// The drawings of the report at the top of the Crime data page: a strip of color per offense, one cell a year, and a line graph of one offense
// against the United States. Plain SVG; the colors come from the page's CSS. The strip leaves a year with no figure open; the graph joins the years on
// either side with a dotted line, which gives that year no value.

const W = 860
const H = 240
const LEFT = 56
const RIGHT = 14
const TOP = 12
const BOTTOM = 26

export const rateText = (n) => (n === null || n === undefined ? 'no figure' : n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }))

/** The change from the year before as a percent with a sign, or a dash where it cannot be worked out. */
export function changeText(now, before) {
  if (now === null || now === undefined || !before) return '–'
  const p = Math.round(((now - before) / before) * 1000) / 10
  return `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

/** Years as words: [1985, 1986, 1987, 2021] is "1985 to 1987 and 2021". */
export function yearsText(years) {
  const runs = []
  for (const y of [...years].sort((a, b) => a - b)) {
    const run = runs[runs.length - 1]
    if (run && y === run[1] + 1) run[1] = y
    else runs.push([y, y])
  }
  const parts = runs.map(([a, b]) => (a === b ? `${a}` : b === a + 1 ? `${a}, ${b}` : `${a} to ${b}`))
  return parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

/**
 * The strip: a cell a year, oldest at the left, deeper the higher the figure is against the highest in the strip.
 * @param {(number|null)[]} values oldest first
 */
export function strip(values, label) {
  const max = Math.max(0, ...values.filter((v) => v !== null))
  const cells = values.map((v, i) => (v === null ? `<rect class="none" x="${i}" y="0.47" width="1.03" height="0.07"/>` : `<rect x="${i}" y="0" width="1.03" height="1" style="--v:${max ? Math.round(6 + 94 * (v / max)) : 6}%"/>`)).join('')
  return `<svg class="strip" viewBox="0 0 ${values.length} 1" preserveAspectRatio="none" role="img" aria-label="${label}">${cells}</svg>`
}

/** The year under a point `fraction` of the way across the line graph's drawing. */
export function yearAt(fraction, first, last) {
  const t = (fraction * W - LEFT) / (W - LEFT - RIGHT)
  return Math.round(first + Math.min(1, Math.max(0, t)) * (last - first))
}

/**
 * The line graph: the area (solid) and the United States (dashed), a year a point, with a dotted bridge across years that have no figure.
 * @param {{ year: number, place: number|null, us: number|null }[]} points any order
 * @param {number} mark the year the upright line stands at
 */
export function lineGraph(points, mark, label) {
  const sorted = [...points].sort((a, b) => a.year - b.year)
  const all = sorted.flatMap((p) => [p.place, p.us]).filter((v) => v !== null && v !== undefined)
  if (!all.length) return ''
  const y0 = sorted[0].year
  const y1 = sorted[sorted.length - 1].year
  const max = Math.max(...all) || 1
  const unit = 10 ** Math.floor(Math.log10(max / 4))
  const step = [1, 2, 5, 10].map((m) => m * unit).find((s) => max / s <= 5)
  const top = Math.ceil(max / step) * step
  const x = (year) => LEFT + ((year - y0) / (y1 - y0 || 1)) * (W - LEFT - RIGHT)
  const y = (v) => TOP + (1 - v / top) * (H - TOP - BOTTOM)
  const at = (year, v) => `${x(year).toFixed(1)} ${y(v).toFixed(1)}`
  let g = ''
  for (let i = 0; i * step <= top + step / 2; i++) {
    const v = Math.round(i * step * 1000) / 1000
    g += `<line class="grid" x1="${LEFT}" x2="${W - RIGHT}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="tick" x="${LEFT - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${v.toLocaleString('en-US')}</text>`
  }
  for (let year = Math.ceil(y0 / 5) * 5; year <= y1; year += 5) g += `<text class="tick" x="${x(year).toFixed(1)}" y="${H - 6}" text-anchor="middle">${year}</text>`
  g += `<line class="mark" x1="${x(mark).toFixed(1)}" x2="${x(mark).toFixed(1)}" y1="${TOP}" y2="${H - BOTTOM}"/>`
  for (const key of ['us', 'place']) {
    let d = ''
    let dots = ''
    let bridges = ''
    let before = null
    for (let i = 0; i < sorted.length; i++) {
      const v = sorted[i][key]
      if (v === null || v === undefined) continue
      const joined = before !== null && before === i - 1
      if (before !== null && !joined) bridges += `M${at(sorted[before].year, sorted[before][key])}L${at(sorted[i].year, v)}`
      d += `${joined ? 'L' : 'M'}${at(sorted[i].year, v)}`
      before = i
      // The marked year gets its point.
      if (sorted[i].year === mark) dots += `<circle class="s-${key}" cx="${x(sorted[i].year).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3.5"/>`
    }
    if (d) g += `${bridges ? `<path class="bridge s-${key}" d="${bridges}"/>` : ''}<path class="line s-${key}" d="${d}"/>${dots}`
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${g}</svg>`
}
