// Paths are shared between the symbol palette, canvas and exported drawings.
// Each 24 x 24 symbol is drawn with round joins and a 1.65 unit stroke.
export const symbols = [
  {
    id: 'speaker',
    group: 'Audio',
    name: 'Speaker',
    path: 'M6 2h12q1.5 0 1.5 1.5v17Q19.5 22 18 22H6q-1.5 0-1.5-1.5v-17Q4.5 2 6 2ZM16 14.5a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM13.4 6.5a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 1 1 2.8 0Z',
  },
  {
    id: 'mic',
    group: 'Audio',
    name: 'Microphone',
    path: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10.5V12a7 7 0 1 0 14 0v-1.5M12 19v3M9 22h6',
  },
  {
    id: 'mixer',
    group: 'Audio',
    name: 'Mixer',
    path: 'M4.5 3v8m0 5v5M12 3v2m0 5v11m7.5-18v11m0 5v2M2 11h5v5H2ZM9.5 5h5v5h-5ZM17 14h5v5h-5Z',
  },
  {
    id: 'array',
    group: 'Audio',
    name: 'Line array',
    path: 'M5 2h13v6H5ZM5 8v5l13 1V8M5 13l1 5 12 3 1-6-1-1M8 5h1.5M8 10.5l1.5.1M8.8 16.3l1.5.4M15 5h.3M15 11h.3M15.5 18h.3',
  },
  {
    id: 'sub',
    group: 'Audio',
    name: 'Subwoofer',
    path: 'M4 3h16q1 0 1 1v16q0 1-1 1H4q-1 0-1-1V4q0-1 1-1ZM17.5 12a5.5 5.5 0 1 1-11 0 5.5 5.5 0 1 1 11 0ZM13.5 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
  },
  {
    id: 'monitor',
    group: 'Audio',
    name: 'Monitor',
    path: 'M2 18 7.5 6H18l4 9-6 3H2Zm10.5-.5L18 6M4 14h9M6 10h8m3.3 4H19',
  },
  {
    id: 'camera',
    group: 'Video',
    name: 'Camera',
    path: 'M4 5.5h9q2 0 2 2v9q0 2-2 2H4q-2 0-2-2v-9q0-2 2-2ZM15 10l6.5-4v12L15 14',
  },
  {
    id: 'projector',
    group: 'Video',
    name: 'Projector',
    path: 'M4 7h16q2 0 2 2v8q0 2-2 2H4q-2 0-2-2V9q0-2 2-2ZM19 13a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM5 11.5h4M5 14.5h4M5 19v1.5M19 19v1.5M6 4h12',
  },
  {
    id: 'display',
    group: 'Video',
    name: 'Display',
    path: 'M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM12 17v4M8 21h8',
  },
  {
    id: 'led',
    group: 'Video',
    name: 'LED wall',
    path: 'M3 4h18q1 0 1 1v14q0 1-1 1H3q-1 0-1-1V5q0-1 1-1ZM8.6 4v16m6.8-16v16M2 9.3h20M2 14.7h20',
  },
  {
    id: 'laptop',
    group: 'Video',
    name: 'Laptop',
    path: 'M4 16V6q0-2 2-2h12q2 0 2 2v10M4 16h16l2.5 4H1.5L4 16Z',
  },
  {
    id: 'switcher',
    group: 'Video',
    name: 'Switcher',
    path: 'M2 6h20v13H2ZM5 10h1m3 0h1m3 0h1m3 0h1M5 15h1m3 0h1m3 0h1m3 0h1',
  },
  {
    id: 'moving',
    group: 'Lighting',
    name: 'Moving head',
    path: 'M8 5 15 2l4 7-7 4L8 5ZM8 9q-3-1-3 3v2q0 3 4 3h6q4 0 4-3v-2M10 17v2M14 17v2M5 22l1-3h12l1 3H5Z',
  },
  {
    id: 'par',
    group: 'Lighting',
    name: 'PAR light',
    path: 'M19 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM2 9v2q0 9 10 9t10-9V9M12 20v2M12 7v.5M9.5 11.5v.5m5-.5v.5',
  },
  {
    id: 'spot',
    group: 'Lighting',
    name: 'Spotlight',
    path: 'M8 3l8 6-5 7-8-6ZM15 11l6 1-6 8-3-5M10 16l-3 5M3 21h9',
  },
  { id: 'power', group: 'Infrastructure', name: 'Power', path: 'M14 2 4.5 14H11l-1 8 9.5-12H13L14 2Z' },
  {
    id: 'rack',
    group: 'Infrastructure',
    name: 'AV rack',
    path: 'M3 3h18v18H3ZM3 9h18M3 15h18M6 6h2M6 12h2M6 18h2M17 6h.5M17 12h.5M17 18h.5',
  },
  {
    id: 'network',
    group: 'Infrastructure',
    name: 'Network',
    path: 'M8.5 2h7v6h-7ZM2 16h7v6H2ZM15 16h7v6h-7ZM5.5 16v-4h13v4M12 8v4',
  },
  { id: 'truss', group: 'Infrastructure', name: 'Truss', path: 'M2 6h20v12H2ZM2 16 7 7l5 10 5-10 5 9' },
  {
    id: 'box',
    group: 'Infrastructure',
    name: 'Stage box',
    path: 'M3 5h18v14H3ZM7 9h.4m4.4 0h.4m4.4 0h.4M7 14.8h.4m4.4 0h.4m4.4 0h.4',
  },
  {
    id: 'foh',
    group: 'Infrastructure',
    name: 'FOH',
    path: 'M4 7h16l2 9H2L4 7ZM5 16v5m14-5v5M7 11h3M13 11h4M12 7V3M8 3h8',
  },
] as const

export type SymbolId = (typeof symbols)[number]['id']
export const symbolById = new Map(symbols.map((item) => [item.id, item]))
export const groups = Array.from(new Set(symbols.map((item) => item.group)))
export const cables = [
  ['XLR', '#ff4081'],
  ['HDMI', '#28d794'],
  ['SDI', '#28a8ff'],
  ['CAT6', '#ffbe21'],
  ['DMX', '#a574ff'],
  ['Power', '#ff4f43'],
  ['Fibre', '#08c7cb'],
  ['Speaker', '#ff8b38'],
  ['USB-C', '#6379f2'],
  ['Dante', '#ef4e86'],
  ['Other', '#31353b'],
] as const
