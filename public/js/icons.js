/* Inline SVG icons, in the outlined style of the reference screens. */
const ICON = (() => {
  const s = (p, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ${extra}>${p}</svg>`;
  return {
    home:    s('<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>'),
    helpdesk:s('<path d="M5 13.5v-1.5a7 7 0 0 1 14 0v1.5"/><rect x="3" y="12.5" width="3.8" height="5.5" rx="1.9"/><rect x="17.2" y="12.5" width="3.8" height="5.5" rx="1.9"/><path d="M19 18v.8a2.7 2.7 0 0 1-2.7 2.7H13.5"/>'),
    notice:  s('<path d="M4 5h16v11H8l-4 4z"/><path d="M8 9h8M8 12.5h5"/>'),
    visitor: s('<circle cx="12" cy="8" r="3.2"/><path d="M5 20a7 7 0 0 1 14 0"/><path d="M19 4h2v2"/>'),
    carpool: s('<path d="M4 16v-3l1.8-4.2A2 2 0 0 1 7.6 7.5h8.8a2 2 0 0 1 1.8 1.3L20 13v3"/><circle cx="7.5" cy="16.5" r="1.6"/><circle cx="16.5" cy="16.5" r="1.6"/><path d="M4 13h16"/>'),
    cab:     s('<path d="M4 16v-3l1.8-4.2A2 2 0 0 1 7.6 7.5h8.8a2 2 0 0 1 1.8 1.3L20 13v3"/><circle cx="7.5" cy="16.5" r="1.6"/><circle cx="16.5" cy="16.5" r="1.6"/><path d="M9.5 4.5h5v3h-5z"/>'),
    event:   s('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="15" r="1.4" fill="currentColor" stroke="none"/>'),
    community:s('<circle cx="9" cy="8.5" r="2.8"/><circle cx="17" cy="10" r="2.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><path d="M15 19a4 4 0 0 1 5.5-3.7"/>'),
    handshake:s('<path d="M12 9.2 9.8 7.4a2.4 2.4 0 0 0-3.1 0L3.5 10v4.6l2.2 2a1.5 1.5 0 0 0 2.2-.2"/><path d="M12 9.2l2.2-1.8a2.4 2.4 0 0 1 3.1 0L20.5 10v4.6"/><path d="m7.9 16.4 1.9 1.7a1.4 1.4 0 0 0 2-.2l.2-.2.9.8a1.4 1.4 0 0 0 2-.2l2.9-3.1"/>'),
    tools:   s('<path d="M14.5 6.5a3.5 3.5 0 0 0 4.6 4.6l-7.2 7.2a2.4 2.4 0 0 1-3.4-3.4z"/><path d="M6 6l3 3"/>'),
    box:     s('<path d="M3.5 7.5 12 4l8.5 3.5v9L12 20l-8.5-3.5z"/><path d="M3.5 7.5 12 11l8.5-3.5M12 11v9"/>'),
    directory:s('<rect x="4.5" y="3.5" width="15" height="17" rx="2.5"/><circle cx="12" cy="10" r="2.4"/><path d="M8 17a4 4 0 0 1 8 0"/>'),
    chart:   s('<path d="M4 20V4"/><path d="M4 20h16"/><rect x="7.5" y="12" width="3" height="5" rx="1"/><rect x="13" y="8" width="3" height="9" rx="1"/>'),
    shield:  s('<path d="M12 3.5 19 6v5.5c0 4.2-2.9 7.3-7 9-4.1-1.7-7-4.8-7-9V6z"/><path d="m9.3 12 1.9 1.9 3.6-3.6"/>'),
    approve: s('<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.4 2.4 4.6-4.9"/>'),
    list:    s('<path d="M8 6.5h12M8 12h12M8 17.5h12"/><circle cx="4.2" cy="6.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="4.2" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="4.2" cy="17.5" r="1.1" fill="currentColor" stroke="none"/>'),
    plus:    s('<path d="M12 5v14M5 12h14"/>'),
    chev:    s('<path d="m9 5 7 7-7 7"/>'),
    user:    s('<circle cx="12" cy="8" r="3.4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>'),
    search:  s('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
    more:    s('<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>'),
    inbox:   s('<path d="M3.5 13 6 5.5h12L20.5 13v5.5h-17z"/><path d="M3.5 13H9a3 3 0 0 0 6 0h5.5"/>'),
  };
})();
