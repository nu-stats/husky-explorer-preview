// The lean layout a hosted site stores its table files in: each area's GEOID and name once per folder
// (dataset/level/state/areas.json) instead of in every table, and the figures column by column. The site build writes it
// (src/sites/build.ts) and lib/data.js turns it back into the usual { meta, variables, rows }, so pages see no difference.
// A lean table is { meta, variables, cols } and, only when its areas are not the first ones of the list, "at": their places in it.

/** An empty area list for one folder. */
export const newAreas = () => ({ ids: [], names: [], index: new Map() })

/**
 * A table as a lean table, adding its areas to the folder's list; null when it cannot be stored that way without losing
 * anything (no variables, a row with more than a name and figures, or an area whose name differs from the list's).
 */
export function leanTable(file, areas) {
  const { variables, rows, ...rest } = file ?? {}
  if (!Array.isArray(variables) || !variables.length || !rows) return null
  const list = Object.entries(rows)
  if (!list.length) return null
  for (const [id, row] of list) {
    if (typeof row.n !== 'string' || !Array.isArray(row.v) || row.v.length !== variables.length || Object.keys(row).length !== 2) return null
    const i = areas.index.get(id)
    if (i !== undefined && areas.names[i] !== row.n) return null
  }
  const at = list.map(([id, row]) => {
    let i = areas.index.get(id)
    if (i === undefined) {
      i = areas.ids.push(id) - 1
      areas.names.push(row.n)
      areas.index.set(id, i)
    }
    return i
  })
  const cols = variables.map((_, c) => list.map(([, row]) => row.v[c]))
  return { ...rest, variables, cols, ...(at.every((a, i) => a === i) ? {} : { at }) }
}

/** The usual table file from a lean one and its folder's area list ({ ids, names }). */
export function fullTable(lean, areas) {
  const { cols, at, ...rest } = lean
  const rows = {}
  for (let r = 0; r < cols[0].length; r++) {
    const i = at ? at[r] : r
    rows[areas.ids[i]] = { n: areas.names[i], v: cols.map((col) => col[r]) }
  }
  return { ...rest, rows }
}
