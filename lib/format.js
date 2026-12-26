import { degrees } from './temperature.js'

/** Husky Explorer shows no margins of error, on any site or on this computer (the owner's decision, 2026-12-07): no page shows or
 * downloads one. The code that formats them stays, switched off here, so the decision is one line to change. */
export const SHOW_MOE = false

/** A table file without its margin-of-error columns (ACS variables ending _nnnM), the merged all-states table (which has no meta)
 * included. A file with none, or marked as having none, is returned as it is. */
export function dropMoeColumns(file) {
  if (file?.meta?.hasMoe === false || !Array.isArray(file?.variables) || !file.rows) return file
  const keep = file.variables.map((id, i) => (/_\d+M$/.test(id) ? -1 : i)).filter((i) => i >= 0)
  if (keep.length === file.variables.length) return file
  const rows = Object.fromEntries(Object.entries(file.rows).map(([g, r]) => [g, { ...r, v: keep.map((i) => r.v[i] ?? null) }]))
  return { ...file, ...(file.meta ? { meta: { ...file.meta, hasMoe: false } } : {}), variables: keep.map((i) => file.variables[i]), rows }
}

/** A dataset catalog without its margin-of-error variables. */
export function dropMoeCatalog(catalog) {
  if (!Array.isArray(catalog?.tables)) return catalog
  return { ...catalog, tables: catalog.tables.map((t) => ({ ...t, variables: (t.variables ?? []).filter((v) => v.kind !== 'moe') })) }
}

const MOE_SENTENCE = /[^.]*\bmargins? of error\b[^.]*\.\s*/gi
/** The text, without its sentences about margins of error when the site shows none. */
export function moeText(text, show = SHOW_MOE) {
  return show ? text : text.replace(MOE_SENTENCE, ' ').replace(/\s{2,}/g, ' ').trim()
}

/**
 * A download (rows of cells) for a site that shows no margins of error: the columns headed "margin of error" (or "Margin")
 * in the first rows are taken out, and so are sentences about margins in the text cells. Unchanged when the site shows them.
 * @param {unknown[][]} grid
 */
export function withoutMoe(grid, show = SHOW_MOE) {
  if (show) return grid
  const head = grid.slice(0, 5)
  const drop = new Set()
  for (const row of head) row.forEach((c, i) => typeof c === 'string' && /margin of error|^margin$/i.test(c) && drop.add(i))
  return grid
    .map((row) => (row.length > 1 ? row.filter((_, i) => !drop.has(i)) : row).map((c) => (typeof c === 'string' ? moeText(c, false) : c)))
    .filter((row) => row.length && !(row.length === 1 && row[0] === ''))
}

const count = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const oneDecimal = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** @param {number | null | undefined} value @param {'count'|'dollars'|'percent'} unit */
export function formatValue(value, unit) {
  if (value === null || value === undefined || Number.isNaN(value)) return 'no data'
  if (unit === 'percent') return value.toFixed(1) + '%'
  if (unit === 'dollars') return '$' + count.format(value)
  if (unit === 'years') return value.toFixed(1) + ' years'
  if (unit === 'ugm3') return value.toFixed(1) + ' µg/m³'
  if (unit === 'ppb') return value.toFixed(1) + ' ppb'
  if (unit === 'number') return number.format(value)
  if (unit === 'celsius') return degrees(value)
  if (unit === 'index') return value.toFixed(1)
  if (unit === 'per100') return value.toFixed(1) + ' per 100'
  if (unit === 'per1000') return value.toFixed(2) + ' per 1,000'
  if (unit === 'per100k') return oneDecimal.format(value) + ' per 100,000'
  if (unit === 'days') return count.format(Math.round(value)) + (Math.round(value) === 1 ? ' day' : ' days')
  return count.format(value)
}

export function formatMoe(moe, unit) {
  if (!SHOW_MOE || moe === null || moe === undefined || Number.isNaN(moe)) return ''
  if (unit === 'percent') return '±' + moe.toFixed(1) + ' points'
  if (unit === 'dollars') return '±$' + count.format(moe)
  if (unit === 'years') return '±' + moe.toFixed(1) + ' years'
  if (unit === 'ugm3') return '±' + moe.toFixed(1) + ' µg/m³'
  if (unit === 'ppb') return '±' + moe.toFixed(1) + ' ppb'
  return '±' + count.format(moe)
}

/** Decimals that tell the class bounds apart. */
export function decimalsFor(unit) {
  return unit === 'count' || unit === 'dollars' || unit === 'days' ? 0 : unit === 'number' ? 2 : 1
}
