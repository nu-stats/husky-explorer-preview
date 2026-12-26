// Color ramps, light to dark, shared by interpolating the nine colors to however many classes are asked for.
// The map's four (Blues, Greens, Purples, Oranges: the names the measures use) are earth tones in the site's own palette:
// soft and low in saturation: stone to slate-sage, mist to slate-blue, stone to dusty mauve, sand to muted clay. YlOrRd is the nine-class ColorBrewer
// scheme (Cynthia Brewer, Mark Harrower and The Pennsylvania State University, Apache-2.0), used by the heat page.

export const RAMPS = {
  Blues: ['#f1f3f3', '#e3e9ec', '#cfdbe2', '#b9cad5', '#a2b8c7', '#8aa4b6', '#6c8aa0', '#4f6e84', '#365265'],
  Greens: ['#f1f4f5', '#e0e8ea', '#c9d7da', '#aec2c8', '#93aab2', '#78919b', '#5e7882', '#47606a', '#334853'],
  Purples: ['#f6f2f3', '#ebe2e5', '#dccdd2', '#c9b2ba', '#b29aa3', '#967f8a', '#7a6671', '#5f4e58', '#443840'],
  YlOrRd: ['#ffffcc', '#ffeda0', '#fed976', '#feb24c', '#fd8d3c', '#fc4e2a', '#e31a1c', '#bd0026', '#800026'],
  Oranges: ['#f7f2ec', '#eee0d2', '#e3cdb7', '#d6b698', '#c79e7a', '#b3855f', '#966b49', '#745237', '#533a27'],
}

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
const toHex = (rgb) => '#' + rgb.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')

/** n colors from a ramp, light to dark. One class gets a middle-dark color. */
export function rampColors(name, n) {
  const base = RAMPS[name]
  if (!base) throw new Error(`Unknown color ramp "${name}".`)
  if (n <= 1) return [base[6]]
  return Array.from({ length: n }, (_, i) => {
    // Start at the second color so the lightest class still shows on a white page.
    const t = 1 + (i * (base.length - 2)) / (n - 1)
    const lo = Math.floor(t)
    const hi = Math.min(base.length - 1, lo + 1)
    const f = t - lo
    const a = hex(base[lo])
    const b = hex(base[hi])
    return toHex(a.map((x, k) => x + (b[k] - x) * f))
  })
}
