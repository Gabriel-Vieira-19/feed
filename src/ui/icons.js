// Ícones de traço simples. Todos herdam a cor do texto (currentColor).
const svg = inner => `<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;

export const icons = {
  feed: svg(`<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>`),
  user: svg(`<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-4 3.2-6 7-6s6.2 2 7 6"/>`),
  heart: svg(`<path d="M20.8 5.8a5 5 0 0 0-7.1 0L12 7.5l-1.7-1.7a5 5 0 0 0-7.1 7.1L12 21l8.8-8.1a5 5 0 0 0 0-7.1Z"/>`),
  download: svg(`<path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M5 20h14"/>`),
  close: svg(`<path d="M6 6l12 12M18 6 6 18"/>`),
  flip: svg(`<path d="M20 11a8 8 0 0 0-14.5-3.5M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 3.5M20 20v-4h-4"/>`),
  loop: svg(`<path d="m17 2 4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="m7 22-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>`),
  none: svg(`<circle cx="12" cy="12" r="7.5"/><path d="M6.7 17.3 17.3 6.7"/>`),
};
