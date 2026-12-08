// Inline SVG icons (stroke style, 24×24)
const P = {
  home: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
  walk: 'M13 4a1.5 1.5 0 1 0 0-.01M10 21l2-6 3 3v3M9 12l3-4 3 3 3 1M12 8l-3 1-2 3',
  plan: 'M3 4h18v16H3zM3 12h8M11 4v12M15 12h6',
  cut: 'M4 20h16M4 16l4-4 4 4 4-6 4 4M4 8h4M10 8h4M16 8h4',
  walls: 'M3 20V8l9-5 9 5v12zM9 20v-6h6v6',
  roof: 'M2 12l10-8 10 8M5 10v10h14V10',
  sofa: 'M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M2 12a2 2 0 0 1 4 0v3h12v-3a2 2 0 0 1 4 0v5H2zM5 17v2M19 17v2',
  pin: 'M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11zM12 12a2 2 0 1 0 0-.01',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .3-1.5-1.5.3-2-3-1-1 2h-2l-1-2-3 1 .3 2L5.6 8.3 3.6 8l-1 3 2 1v2l-2 1 1 3 2-.3 1.5 1.5-.3 2 3 1 1-2h2l1 2 3-1-.3-2 1.5-1.5 2 .3 1-3-2-1z',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  close: 'M6 6l12 12M18 6L6 18',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z',
  fan: 'M12 12m-1.5 0a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0M12 10.5C11 6 13 3 16 4s1 5-2.5 6.5M13.5 12.5c4.5 1 6.5 3.5 4.5 6s-5-.5-5.5-4.5M10.5 12.5C6 14 4 12 5 9s5-1 5.5 2',
  blinds: 'M4 4h16M5 4v12h14V4M5 8h14M5 12h14M12 16v4',
  garage: 'M3 21V9l9-5 9 5v12M6 21v-9h12v9M6 15h12M6 18h12',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  unlock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 7.5-2',
  thermo: 'M10 13.5V5a2 2 0 0 1 4 0v8.5a4 4 0 1 1-4 0z',
  tv: 'M3 6h18v11H3zM8 21h8M12 17v4',
  speaker: 'M7 3h10v18H7zM12 14m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 7v.01',
  plug: 'M9 3v5M15 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v3',
  motion: 'M13 4a1.5 1.5 0 1 0 0-.01M7 21l3-7 3 2v5M8 10l3-3 3 3 3 1M3 8h2M2 12h3',
  door: 'M5 21V3h11v18M16 21h3M13 12v.01',
  smoke: 'M12 12m-8 0a8 4 0 1 0 16 0 8 4 0 1 0-16 0M12 12v.01',
  drop: 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z',
  camera: 'M3 7h12v10H3zM15 10l6-3v10l-6-3',
  vacuum: 'M12 12m-8 0a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 12m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  sun: 'M12 12m-4 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z',
  cloud: 'M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9a4.5 4.5 0 0 0 1 9z',
  rain: 'M7 14h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 5a4.5 4.5 0 0 0 1 9zM8 17l-1 3M12 17l-1 3M16 17l-1 3',
  snow: 'M7 14h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 5a4.5 4.5 0 0 0 1 9zM8 18h.01M12 20h.01M16 18h.01',
  fog: 'M4 10h16M3 14h18M6 18h12M7 6h10',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', next: 'M9 6l6 6-6 6', back: 'M15 6l-6 6 6 6',
  move: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  alert: 'M12 3l10 18H2zM12 10v5M12 18v.01',
  play: 'M7 4l13 8-13 8z', pause: 'M7 4h4v16H7zM13 4h4v16h-4z', power: 'M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0',
  scene: 'M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16', download: 'M12 4v12M7 11l5 5 5-5M4 20h16', wand: 'M4 20L16 8M14 4v2M18 8h2M17 5l1-1M20 12h-1',
};
export const icon = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${P[n] || P.pin}"/></svg>`;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function typeIcon(cfg, s) {
  switch (cfg.type) {
    case 'light': return 'bulb'; case 'fan': return 'fan'; case 'cover': return cfg.sub === 'garage' ? 'garage' : 'blinds';
    case 'lock': return s && s.state === 'locked' ? 'lock' : 'unlock'; case 'climate': return 'thermo';
    case 'media': return cfg.sub === 'tv' ? 'tv' : 'speaker'; case 'switch': return 'plug'; case 'motion': return 'motion';
    case 'contact': return 'door'; case 'smoke': return 'smoke'; case 'leak': return 'drop'; case 'temp': return 'thermo';
    case 'camera': return 'camera'; case 'vacuum': return 'vacuum'; case 'alarm': return 'shield';
  }
  return 'pin';
}
