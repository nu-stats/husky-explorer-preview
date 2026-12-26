// Pure helpers for the Technology page: the four Internet-use measures and where each year sits in a data row, an Albers map of the
// states (Alaska and Hawaii as insets), class breaks for the map's colors, and CSV text. No page code, so each piece is tested.

export const DATASET = 'broadband-iowa-asu'
export const TABLE = 'BB'
export const LAST_YEAR = 2014

/** The measures in the order of a data row (the build's variables are ACC_1997 ... ACC_2014, BRD_2000 ..., MOB_2011 ..., FUL_2011 ...). */
export const MEASURES = [
  { key: 'ACC', first: 1997, label: 'Home Internet access', about: 'People whose household has Internet access at home.' },
  { key: 'BRD', first: 2000, label: 'Home broadband', about: 'People with higher-speed (not dial-up) Internet access at home.' },
  { key: 'MOB', first: 2011, label: 'Mobile Internet', about: 'People with Internet access through a mobile broadband plan or a phone.' },
  { key: 'FUL', first: 2011, label: 'Fully connected households', about: 'Households counted as fully connected in the Iowa-ASU codebook.' },
]

/**
 * How many broadband providers serve a census tract (the Broadband Integrated Time Series, FCC Form 477): a count, 2008 to 2018, for
 * 2010 tracts, so it is shown one state at a time. It is its own dataset and is never put on the percent scale of the four above.
 */
export const PROVIDER_MEASURE = {
  key: 'PROV',
  first: 2008,
  last: 2018,
  label: 'Broadband providers available',
  about: 'How many companies told the FCC they serve at least part of the tract. This is who offers service, not who uses it, and a provider counts for a tract it reaches only in part.',
  dataset: 'broadband-providers-bits',
  table: 'PR',
  unit: 'count',
  levels: ['tract'],
}
export const ALL_MEASURES = [...MEASURES, PROVIDER_MEASURE]

/** The last year a measure covers. */
export const lastOf = (m) => m.last ?? LAST_YEAR

/** The years a measure covers. */
export const yearsOf = (m) => Array.from({ length: lastOf(m) - m.first + 1 }, (_, i) => m.first + i)

/** The name of one number in a row. */
export const variable = (m, year) => `${m.key}_${year}`

/** The value of a measure in a year for one area row ({ v: [...] } with the build's variable names given), or null. */
export function valueOf(variables, row, m, year) {
  const i = variables.indexOf(variable(m, year))
  const v = i >= 0 ? row?.v?.[i] : null
  return typeof v === 'number' ? v : null
}

/** All the years of a measure for one row, as [year, value] pairs (null where there is no estimate). */
export const seriesOf = (variables, row, m) => yearsOf(m).map((y) => [y, valueOf(variables, row, m, y)])

// ---- the map -------------------------------------------------------------------------------------------------------------------
const RAD = Math.PI / 180

function albers({ p1, p2, lat0, lon0 }) {
  const n = (Math.sin(p1 * RAD) + Math.sin(p2 * RAD)) / 2
  const c = Math.cos(p1 * RAD) ** 2 + 2 * n * Math.sin(p1 * RAD)
  const rho0 = Math.sqrt(c - 2 * n * Math.sin(lat0 * RAD)) / n
  return ([lon, lat]) => {
    const rho = Math.sqrt(c - 2 * n * Math.sin(lat * RAD)) / n
    const theta = n * (lon - lon0) * RAD
    return [rho * Math.sin(theta), rho0 - rho * Math.cos(theta)]
  }
}

const LOWER48 = albers({ p1: 29.5, p2: 45.5, lat0: 37.5, lon0: -96 })
const ALASKA = albers({ p1: 55, p2: 65, lat0: 50, lon0: -154 })
const HAWAII = albers({ p1: 8, p2: 18, lat0: 13, lon0: -157 })

export const MAP_WIDTH = 960
export const MAP_HEIGHT = 650

/**
 * A projection for the national map: the lower 48 states and the District of Columbia in a conic equal-area Albers view, with Alaska
 * and Hawaii drawn smaller in the lower left. Puerto Rico is not drawn (its figures are in the table).
 * @returns {(state: string) => (point: number[]) => number[] | null} the point projector for a state's FIPS code, null for a point to leave out
 */
export function nationalProjection() {
  // Bounds of each group in the raw projection, taken from the 2024 state outlines (Alaska without the Aleutians past 180 degrees).
  const us = { x0: -0.3689, y1: 0.2458, s: 1180, dx: 60, dy: 12 }
  const ak = { x0: -0.2699, y1: 0.3725, s: 400, dx: 14, dy: 506 }
  const hi = { x0: -0.3388, y1: 0.2806, s: 650, dx: 232, dy: 526 }
  const place = (g, raw) => ([x, y]) => [(x - g.x0) * g.s + g.dx, (g.y1 - y) * g.s + g.dy].map((v) => Math.round(v * 10) / 10)
  const fit = (g, raw) => {
    const to = place(g, raw)
    return (pt) => to(raw(pt))
  }
  const lower = fit(us, LOWER48)
  const alaska = fit(ak, ALASKA)
  const hawaii = fit(hi, HAWAII)
  return (state) => (state === '02' ? (pt) => (pt[0] > 0 ? null : alaska(pt)) : state === '15' ? hawaii : state === '72' ? () => null : lower)
}

/** An SVG path for a Polygon or MultiPolygon, projecting each point with `project` (a point it returns null for is dropped). */
export function outlinePath(geometry, project) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : []
  const rings = []
  for (const poly of polys) {
    for (const ring of poly) {
      const pts = ring.map(project).filter(Boolean)
      if (pts.length >= 3) rings.push('M' + pts.map((p) => p.join(',')).join('L') + 'Z')
    }
  }
  return rings.join('')
}

/**
 * A projection for one state's tracts: the features' own box, scaled to fill the map with a small margin. Longitude is shortened by the
 * cosine of the middle latitude, so a state keeps its shape.
 * @param {{ geometry: { coordinates: unknown } | null }[]} features
 * @returns {(point: number[]) => number[]}
 */
export function fitProjection(features) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  const walk = (c) => {
    if (typeof c[0] === 'number') {
      x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1])
    } else for (const k of c) walk(k)
  }
  for (const f of features) if (f.geometry) walk(f.geometry.coordinates)
  if (!Number.isFinite(x0)) return () => [0, 0]
  const k = Math.cos(((y0 + y1) / 2) * RAD)
  const w = Math.max((x1 - x0) * k, 1e-9)
  const h = Math.max(y1 - y0, 1e-9)
  const pad = 14
  const s = Math.min((MAP_WIDTH - 2 * pad) / w, (MAP_HEIGHT - 2 * pad) / h)
  const dx = (MAP_WIDTH - w * s) / 2
  const dy = (MAP_HEIGHT - h * s) / 2
  const tenth = (n) => Math.round(n * 10) / 10
  return ([lon, lat]) => [tenth(dx + (lon - x0) * k * s), tenth(dy + (y1 - lat) * s)]
}

// ---- colors ---------------------------------------------------------------------------------------------------------------------
/** The ramp, smoky blue to steel, the same family as the home page map. */
export const RAMP = ['#e6ecef', '#cfdbe2', '#b9cad5', '#a2b8c7', '#8aa4b6', '#6c8aa0', '#4f6e84', '#365265']

/**
 * Class breaks that hold still while the year changes: quantiles of every value of the measure (all years, all areas), rounded to a
 * whole percent, so the same color means the same thing in 1998 and in 2014.
 * @param {number[]} values
 * @param {number} classes
 * @returns {number[]} the upper limits of the first classes-1 classes, ascending and distinct
 */
export function breaks(values, classes = RAMP.length) {
  const sorted = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b)
  if (sorted.length === 0) return []
  const out = []
  for (let i = 1; i < classes; i++) {
    const at = Math.min(sorted.length - 1, Math.floor((i / classes) * sorted.length))
    const edge = Math.round(sorted[at])
    if (!out.length || edge > out[out.length - 1]) out.push(edge)
  }
  return out
}

/** The class of a value: 0 for at most the first limit, up to breaks.length for above the last; -1 for no value. */
export function classOf(value, limits) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return -1
  let c = 0
  while (c < limits.length && value > limits[c]) c++
  return c
}

/** Legend text for each class: "Up to 30%", "31–45%", ..., "Over 85%". */
export function legendLabels(limits, unit = 'percent') {
  if (limits.length === 0) return ['All values']
  const u = unit === 'count' ? '' : '%'
  // A class of one whole number reads "5", not "5–5".
  const span = (lo, hi) => (lo === hi ? `${lo}${u}` : `${lo}–${hi}${u}`)
  return [`Up to ${limits[0]}${u}`, ...limits.slice(1).map((l, i) => span((limits[i] ?? 0) + 1, l)), `Over ${limits[limits.length - 1]}${u}`]
}

/** A number as the page shows it: "83.0%" for a percent, "4" or "4.6" providers for a count. */
export function format(v, m) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return m.unit === 'count' ? 'No data' : 'No estimate'
  if (m.unit === 'count') return Number.isInteger(v) ? String(v) : v.toFixed(1)
  return `${v.toFixed(1)}%`
}

// ---- CSV ------------------------------------------------------------------------------------------------------------------------
const cell = (v) => (v === null || v === undefined ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))

/** CSV text with a header line and one line per row; a null or missing value is an empty cell. */
export const toCsv = (header, rows) => [header, ...rows].map((r) => r.map(cell).join(',')).join('\n') + '\n'
