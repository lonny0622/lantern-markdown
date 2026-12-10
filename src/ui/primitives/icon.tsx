const paths = {
  'file-tree': 'M9 4v16 M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  outline: 'M15 4v16 M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
  'folder-open':
    'M4 19h13.5a2 2 0 0 0 1.9-1.4L21.5 11H8a2 2 0 0 0-1.9 1.4L4 19Z M4 19a1 1 0 0 1-1-1V7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v2',
  file: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z M14 3v5h5',
  'file-add':
    'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z M14 3v5h5 M12 11v6 M9 14h6',
  'chevron-right': 'm9 6 6 6-6 6',
  'chevron-down': 'm6 9 6 6 6-6',
  collapse: 'm7 10 5-5 5 5 M7 18l5-5 5 5',
  plus: 'M12 5v14 M5 12h14',
  close: 'm6 6 12 12 M18 6 6 18',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  save: 'M5 4h12l3 3v13H4V4Z M8 4v6h8V4 M8 20v-6h8v6',
  search: 'M15.5 10.2a5.3 5.3 0 1 1-10.6 0 5.3 5.3 0 0 1 10.6 0Z M14 14l5 5',
  settings: 'M4 6h16 M4 12h16 M4 18h16 M8 4v4 M16 10v4 M10 16v4',
  gear: 'M10 3h4l.6 2.7 1.3.7 2.7-.9 2 3.5-2 1.9v1.6l2 1.9-2 3.5-2.7-.9-1.3.7-.6 2.8h-4l-.6-2.8-1.3-.7-2.7.9-2-3.5 2-1.9v-1.6l-2-1.9 2-3.5 2.7.9 1.3-.7L10 3Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  translate: 'M3 6h12 M9 3v3 M5 9c1 3 4 6 7 7 M13 7c-1 4-4 8-9 10 M13 21l4-10 4 10 M15 17h4',
  source: 'm8 6-6 6 6 6 M16 6l6 6-6 6 M14 4l-4 16',
  eye: 'M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  type: 'M5 19l6-14h2l6 14 M8 14h8',
  check: 'm5 12 5 5 9-10',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M12 11v5 M12 8h.01',
  warning: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M12 8v4 M12 16h.01',
} satisfies Record<string, string>;

export type IconName = keyof typeof paths;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="icon"
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'more' ? 3.3 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
