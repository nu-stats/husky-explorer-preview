// The tools the home page offers, in the order it shows them. A tool is shown only when the page exists in this copy of the site
// and the data it needs is present, so every copy lists exactly what it can run. `need` is a data file to look for, or a list of files of which any one will do.
export const GROUPS = [
  { title: '', lead: true, tools: [
    { id: 'profile', href: '/husky-explorer-preview/profile.html', name: 'Look up a place', about: 'One town, county or tract at a glance, with every table the Census Bureau publishes for it.' },
    { id: 'trends', href: '/husky-explorer-preview/trends.html', name: 'See how it changed', about: 'Population, income and more, 2000 to 2024.', need: '/husky-explorer-preview/data/trends/indicators.json' },
    { id: 'map', href: '/husky-explorer-preview/map.html', name: 'Explore the map', about: 'Counties, towns, tracts and more, for one measure at a time.' },
  ] },
  { title: 'People and places', tools: [
    { id: 'origins', href: '/husky-explorer-preview/origins.html', name: 'Where people come from', about: 'Birthplace and ancestry.' },
    { id: 'commute', href: '/husky-explorer-preview/commute.html', name: 'Commuting', about: 'Where the people of a county go to work.', dataset: 'commuting-2023' },
    { id: 'heat', href: '/husky-explorer-preview/heat.html', name: 'Heat over time', about: 'Summer heat and wet-bulb temperature, 2000 to 2024.', need: ['/husky-explorer-preview/data/heat-2000-2020/index.json', '/husky-explorer-preview/data/wetbulb-prism/index.json'] },
    { id: 'technology', href: '/husky-explorer-preview/technology.html', name: 'Technology', about: 'Internet and broadband use, 1997 to 2014, by state and county.', dataset: 'broadband-iowa-asu' },
  ] },
  { title: 'Crime and safety', tools: [
        { id: 'crime', href: '/husky-explorer-preview/crime-data.html', name: 'Crime data', about: 'Reported crime in a city or town, with how complete the reporting is.', dataset: 'cius-2025' },
    { id: 'campus', href: '/husky-explorer-preview/campus.html', name: 'Campus crime', about: 'Reports from about 9,100 colleges and universities.', need: '/husky-explorer-preview/data/campus/index.json' },
  ] },
  { title: 'Compare and build', tools: [
    { id: 'compare', href: '/husky-explorer-preview/compare.html', name: 'Compare locations', about: 'Up to three places, side by side.' },
    { id: 'report', href: '/husky-explorer-preview/report.html', name: 'Report builder', about: 'Pick measures, get a report to download.' },
    { id: 'tables', href: '/husky-explorer-preview/tables.html', name: 'Data tables', about: 'Every table, to read or download.' },
  ] },
  { title: 'Behind the numbers', tools: [
    { id: 'sources', href: '/husky-explorer-preview/sources.html', name: 'Data sources', about: 'Where every number comes from, with credits and terms.' },
  ] },
]

async function anyOf(files, has) {
  for (const f of files) if (await has(f)) return true
  return false
}

/** Keeps the tools this copy can run. site: the SITE record (null: everything); datasets: names built for any state; has(url): whether a data file exists. */
export async function availableGroups(site, datasets, has) {
  const out = []
  for (const g of GROUPS) {
    const tools = []
    for (const t of g.tools) {
      if (site && !site.pages.includes(t.href.slice(t.href.lastIndexOf('/') + 1))) continue
      if (t.dataset && !datasets.has(t.dataset)) continue
      const needs = [].concat(t.need ?? [])
      if (needs.length && !(await anyOf(needs, has))) continue
      tools.push(t)
    }
    if (tools.length) out.push({ ...g, tools })
  }
  return out
}
