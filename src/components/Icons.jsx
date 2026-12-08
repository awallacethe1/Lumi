// Simple stroke icons (24×24), drawn for this app.
const P = {
  image: <><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-9 9" /></>,
  undo: <><path d="M9 14L4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 010 11H11" /></>,
  redo: <><path d="M15 14l5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 000 11H13" /></>,
  compare: <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M12 2v20" /><path d="M12 4h6a3 3 0 013 3v10a3 3 0 01-3 3h-6z" fill="currentColor" stroke="none" opacity=".35" /></>,
  download: <><path d="M12 4v11" /><path d="M7 10l5 5 5-5" /><path d="M5 20h14" /></>,
  share: <><path d="M12 15V4" /><path d="M8 8l4-4 4 4" /><path d="M6 12v6a2 2 0 002 2h8a2 2 0 002-2v-6" /></>,
  smooth: <><path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z" /><path d="M18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" /><path d="M5 16l.6 1.4L7 18l-1.4.6L5 20l-.6-1.4L3 18l1.4-.6z" /></>,
  heal: <><rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-45 12 12)" /><path d="M10 10h.01M14 14h.01M14 10h.01M10 14h.01" strokeWidth="2.4" /></>,
  whiten: <><path d="M7 4c-2 0-3.5 1.6-3.5 4 0 3 1.5 4.5 2 8 .3 2.2.8 4 2 4 1.6 0 1.5-5 4.5-5s2.9 5 4.5 5c1.2 0 1.7-1.8 2-4 .5-3.5 2-5 2-8 0-2.4-1.5-4-3.5-4-2 0-3 1-5 1s-3-1-5-1z" /></>,
  reshape: <><path d="M4 16c3-6 6-8 9-6s4 4 7-2" /><circle cx="13" cy="10" r="6" strokeDasharray="2 2.5" /></>,
  restore: <><path d="M15.5 4.5l4 4L10 18H6v-4z" /><path d="M13 7l4 4" /><path d="M4 21h16" /></>,
  adjust: <><path d="M5 4v16M12 4v16M19 4v16" /><circle cx="5" cy="15" r="2.2" fill="var(--bg-2)" /><circle cx="12" cy="8" r="2.2" fill="var(--bg-2)" /><circle cx="19" cy="13" r="2.2" fill="var(--bg-2)" /></>,
  filters: <><circle cx="9" cy="9" r="5" /><circle cx="15" cy="9" r="5" /><circle cx="12" cy="14.5" r="5" /></>,
  crop: <><path d="M6 2v14a2 2 0 002 2h14" /><path d="M2 6h14a2 2 0 012 2v14" /></>,
  rotate: <><path d="M20 11a8 8 0 10-2.3 5.7" /><path d="M20 4v7h-7" /></>,
  flip: <><path d="M12 3v18" strokeDasharray="2 2" /><path d="M9 7L3 17h6zM15 7l6 10h-6z" /></>,
  revert: <><path d="M3 12a9 9 0 109-9 9.7 9.7 0 00-6.7 2.8L3 8" /><path d="M3 3v5h5" /></>,
  fit: <><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></>,
  close: <><path d="M6 6l12 12M18 6L6 18" /></>,
  hair: <><path d="M5 20c0-9 2.5-16 7-16s7 7 7 16" /><path d="M9 20c0-6 1-11 3-13M15 20c0-6-1-11-3-13" /></>,
  background: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="12" cy="11" r="3" /><path d="M6.5 20c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5" /></>,
  details: <><path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z" /></>,
  matte: <><circle cx="12" cy="12" r="8" /><path d="M8 9.5l2 2M14 8l2 2M9 15l1.5-1.5" /></>,
  light: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></>,
  body: <><circle cx="12" cy="4.5" r="2" /><path d="M8 9h8l-1.2 5H9.2z" /><path d="M9.2 14L8 21M14.8 14L16 21M8 9l-2.5 5M16 9l2.5 5" /></>,
  blur: <><circle cx="12" cy="12" r="8" strokeDasharray="1.5 2.5" /><circle cx="12" cy="12" r="4" opacity=".6" /><circle cx="12" cy="12" r="1" fill="currentColor" /></>,
  erase: <><path d="M4 16l8.5-8.5a2 2 0 012.8 0l3.2 3.2a2 2 0 010 2.8L13 19H7z" /><path d="M9.5 10.5l6 6" /><path d="M13 19h7" /></>,
  makeup: <><path d="M9 21h6v-9H9z" /><path d="M10 12V8l4-4v8" /><path d="M8 21h8" /></>,
  face: <><path d="M12 3c-4 0-7 3.2-7 8 0 5 3.4 10 7 10s7-5 7-10c0-4.8-3-8-7-8z" /><path d="M9 10h.01M15 10h.01" strokeWidth="2.6" /><path d="M9.5 15.5c1.4 1.2 3.6 1.2 5 0" /></>,
  looks: <><path d="M5 19L15 9" /><path d="M14 4v2M18 8h2M17 5l1-1M10 6l1 1M17 11l1 1" /><path d="M14 10l2-2" strokeWidth="2.4" /></>,
};

export default function Icon({ name, size = 22, ...rest }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {P[name]}
    </svg>
  );
}
