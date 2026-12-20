// One consistent icon set: 24x24, round 2px strokes, uses the current text colour.
const s = (body, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${body}</svg>`;

export const ICON = {
  speaker: s('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>'),
  turtle: s('<path d="M4 15.5c0-4.4 3.2-7.5 7.5-7.5s7.5 3.1 7.5 7.5z" fill="currentColor" fill-opacity=".25"/><path d="M4 15.5c0-4.4 3.2-7.5 7.5-7.5s7.5 3.1 7.5 7.5zM19 13.5h1.6a1.9 1.9 0 0 0 0-3.8c-1 0-1.6.6-1.9 1.4M7 15.5V18M16 15.5V18M8.5 9.5l3 3 3-3M11.5 12.5v3"/>'),
  star: '<svg viewBox="0 0 24 24"><path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill="#f2b84b" stroke="#d99a22" stroke-width="1.2" stroke-linejoin="round"/></svg>',
  starOff: '<svg viewBox="0 0 24 24"><path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill="rgba(38,48,64,.12)" stroke="rgba(38,48,64,.18)" stroke-width="1.2" stroke-linejoin="round"/></svg>',
  coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#f2b84b"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="#d99a22" stroke-width="1.6"/><path d="M10.5 8.5h3v7h-3z" fill="#fff3cf"/></svg>',
  home: s('<path d="M4 11l8-6.5 8 6.5M6 9.5V19h12V9.5M10 19v-5h4v5"/>'),
  sound: s('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>'),
  mute: s('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  check: s('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'stroke-width="3"'),
  cross: s('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>', 'stroke-width="3"'),
  lock: s('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>'),
  trophy: s('<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4.5v1.5A3.5 3.5 0 0 0 8 11M17 6h2.5v1.5A3.5 3.5 0 0 1 16 11M12 14v3.5M8.5 20.5h7M9.5 17.5h5v3h-5z"/>'),
  crown: s('<path d="M4 8l4 4 4-7 4 7 4-4-2 11H6z" fill="currentColor" fill-opacity=".25"/>'),
  arrow: s('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  back: s('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  copy: s('<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>'),
  compass: s('<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
  plus: s('<path d="M12 5v14M5 12h14"/>'),
  minus: s('<path d="M5 12h14"/>'),
  dice: s('<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>'),
  eyeOff: s('<path d="M3 12s3.5-6 9-6c2 0 3.6.7 5 1.7M21 12s-3.5 6-9 6c-2 0-3.6-.7-5-1.7M4 20L20 4"/>'),
  device: s('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>', 'class="dev"'),
  download: s('<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>'),
  share: s('<path d="M12 15V3.5M8 7.5l4-4 4 4M6 11H5v9.5h14V11h-1"/>'),
  play: s('<path d="M8 5.5v13l10-6.5z" fill="currentColor"/>'),
  reset: s('<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4.5v4h4"/>'),
  user: s('<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>')
};

export function starsHTML(n, size = 40, animate = false) {
  let h = `<div class="stars" style="--sz:${size}px">`;
  for (let i = 0; i < 3; i++) h += `<div class="s${i < n && animate ? ' on' : ''}" style="animation-delay:${0.25 + i * 0.22}s">${i < n ? ICON.star : ICON.starOff}</div>`;
  return h + '</div>';
}
