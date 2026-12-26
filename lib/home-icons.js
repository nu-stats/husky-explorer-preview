// Line icons for the home page cards, drawn for this site (24 by 24, one stroke). Each has an ink and a tint for its tile.
const s = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`
export const ICONS = {
  profile: s('<circle cx="12" cy="9" r="3"/><path d="M12 21s-7-6-7-11a7 7 0 0114 0c0 5-7 11-7 11z"/>'),
  trends: s('<path d="M3 18l6-6 4 4 8-9"/><path d="M15 7h6v6"/>'),
  map: s('<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>'),
  origins: s('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),
  commute: s('<path d="M4 8h13l3 3v5H4z"/><circle cx="8" cy="17" r="1.8"/><circle cx="16" cy="17" r="1.8"/>'),
  crime: s('<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>'),
  campus: s('<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.5V16c3 2.5 9 2.5 12 0v-4.5"/>'),
  compare: s('<rect x="3" y="5" width="7" height="14" rx="2"/><rect x="14" y="5" width="7" height="14" rx="2"/><path d="M6.5 15v-3M17.5 15V9"/>'),
  report: s('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>'),
  tables: s('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M10 4v16"/>'),
  technology: s('<path d="M2 9a15 15 0 0120 0M5 12.5a10 10 0 0114 0M8.5 16a5 5 0 017 0"/><circle cx="12" cy="19.2" r="0.9"/>'),
  heat: s('<path d="M10 14V5a2 2 0 014 0v9a4 4 0 11-4 0z"/><path d="M12 9v7"/>'),
  sources: s('<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 21V5M9 8h6"/>'),
}
// [ink, tile tint]: the muted tones of the map ramps. Ink against its tint is at least 4.5 to 1.
export const TONES = {
  profile: ['#3f4a2c', '#dfe5cf'], trends: ['#35545e', '#dbe6e9'], map: ['#3f5a3b', '#dde8d6'], origins: ['#7a4f33', '#f1e1d3'], commute: ['#35545e', '#dbe6e9'],
  crime: ['#6a5a50', '#e9e1db'], campus: ['#6a4658', '#eadde2'], compare: ['#6a4658', '#eadde2'], report: ['#7a4f33', '#f1e1d3'], tables: ['#35545e', '#dbe6e9'], sources: ['#53575c', '#e4e2db'], technology: ['#35545e', '#dbe6e9'], heat: ['#7a4f33', '#f1e1d3'],
}
