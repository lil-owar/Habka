// A handful of hairline icons, so no icon package is needed.
const PATHS: Record<string, string> = {
  home: 'M2 9l8-7 8 7M4 8v9h4v-5h4v5h4V8',
  pin: 'M8 3h8l-2 2-1 5 2 3H5l2-3 1-5-2-2zM10 13v5',
  grid: 'M3 3h5v5H3zM12 3h5v5h-5zM3 12h5v5H3zM12 12h5v5h-5z',
  list: 'M3 5h1m3 0h10M3 10h1m3 0h10M3 15h1m3 0h10',
  back: 'M16 10H4l5-5M4 10l5 5', forward: 'M4 10h12l-5-5M16 10l-5 5',
  page: 'M5 3h7l3 3v11H5zM12 3v3h3',
  people: 'M8 4a3 3 0 100 6 3 3 0 000-6zM2.500 17c0-3 2.5-5 5.5-5s5.500 2 5.500 5M13 4.500a3 3 0 010 5M15 12.500c1.6.8 2.5 2.5 2.500 4.500',
  settings: 'M3 6h9M15 6h2M13.500 4.500v3M3 14h3M9 14h8M7.500 12.500v3',
  history: 'M4.500 6.500A6.500 6.500 0 113.500 10M3.500 4v3h3M10 6.500V10l2.500 1.500',
  highlight: 'M12 3l5 5-8 8H4v-5zM10 5l5 5M3 18h14',
  note: 'M4 4h12v9l-4 4H4zM12 17v-4h4M7 8h6M7 11h3',
  footnote: 'M3 16l5-11 5 11M5 12h6M16 3v6M14.500 4.500L16 3',
  search: 'M9 4a5 5 0 100 10A5 5 0 009 4zM13 13l4 4',
  library: 'M4 4h3v12H4zM9 4h3v12H9zM13.5 4.5l3-.6 2 11.6-3 .6z',
  sidebar: 'M3 4h14v12H3zM8 4v12', panel: 'M3 4h14v12H3zM12 4v12', plus: 'M10 4v12M4 10h12',
  more: 'M5 10h.01M10 10h.01M15 10h.01', chevron: 'M6 8l4 4 4-4', focus: 'M6 3h8v14H6zM8 7h4M8 10h4',
  fullscreen: 'M4 7V4h3M13 4h3v3M16 13v3h-3M7 16H4v-3',
  exitscreen: 'M7 4v3H4M16 7h-3V4M13 16v-3h3M4 13h3v3',
  trash: 'M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11',
  sun: 'M10 7a3 3 0 100 6 3 3 0 000-6zM10 2v2M10 16v2M2 10h2M16 10h2M4.5 4.500l1.4 1.400M14.1 14.100l1.4 1.400M4.500 15.500l1.4-1.400M14.100 5.900l1.4-1.400',
  moon: 'M15 12.500A6 6 0 017.500 5a6 6 0 107.500 7.500z', undo: 'M7 6L4 9l3 3M4 9h8a4 4 0 010 8H9', redo: 'M13 6l3 3-3 3M16 9H8a4 4 0 000 8h3',
  left: 'M3 5h14M3 9h9M3 13h14M3 17h9', center: 'M3 5h14M5.500 9h9M3 13h14M5.500 17h9', right: 'M3 5h14M8 9h9M3 13h14M8 17h9', justify: 'M3 5h14M3 9h14M3 13h14M3 17h14',
  bullets: 'M8 5h9M8 10h9M8 15h9M3.500 5h.01M3.500 10h.01M3.500 15h.01', numbers: 'M8 5h9M8 10h9M8 15h9M3 4l1-.500V7M3 13h2l-2 3h2',
  quote: 'M4 4v12M8 7h9M8 10h9M8 13h6', rule: 'M3 10h4M10 10h.01M13 10h4', indent: 'M3 4h14M9 8h8M9 12h8M3 16h14M3 8l3 2-3 2', outdent: 'M3 4h14M9 8h8M9 12h8M3 16h14M6 8l-3 2 3 2',
  image: 'M3 4h14v12H3zM3 14l4-4 3 3 3-3 4 4M7 7.500h.01', spacing: 'M9 5h8M9 10h8M9 15h8M4.500 4v12M3 6l1.500-2L6 6M3 14l1.500 2L6 14',
}
export const Icon = ({ name }: { name: string }) => (
  <svg className={`i-${name}`} viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={PATHS[name]} /></svg>
)
