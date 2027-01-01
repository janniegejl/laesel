// The line icons of the app, drawn on 24 x 24 and shown with AppIcon. The drawings are from the design:
// use the one that exists for a thing before adding a new one.

interface IconPart {
  /** The drawing itself, as the d of an SVG path. */
  readonly d: string
  /** Filled with the text colour instead of only drawn as a line. */
  readonly filled?: true
  /** Only for a part that must keep its own line, wherever the icon is shown. */
  readonly strokeWidth?: number
}

export const ICONS = {
  // Finding your way around
  back: [{ d: 'M20 12H4.5M11 5.5 4.5 12l6.5 6.5' }],
  forward: [{ d: 'M4 12h15.5M13 5.5l6.5 6.5-6.5 6.5' }],
  previous: [{ d: 'M15 5l-7 7 7 7' }],
  next: [{ d: 'M9 5l7 7-7 7' }],
  close: [{ d: 'M6 6l12 12M18 6 6 18' }],
  menu: [{ d: 'M4 7h16M4 12h16M4 17h16' }],
  chevronDown: [{ d: 'm6 9.5 6 6 6-6' }],
  library: [{ d: 'M3.5 9.5 12 4.5l8.5 5zM4.5 20h15M6.5 12.5V17M10.2 12.5V17M13.8 12.5V17M17.5 12.5V17' }],
  restart: [{ d: 'M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 3.5v5h5' }],
  fullScreen: [{ d: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5' }],
  leaveFullScreen: [{ d: 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5' }],

  // Things to do
  search: [{ d: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM15.5 15.5l5 5' }],
  edit: [{ d: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z' }],
  delete: [{ d: 'M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7' }],
  download: [{ d: 'M12 4v11M7 10.5l5 5 5-5M5 20h14' }],
  upload: [{ d: 'M12 15.5V4.5M7 9l5-5 5 5M5 20h14' }],
  shuffle: [
    {
      d: 'M3 7h3.5c5 0 6 10 11 10H21M3 17h3.5c1.8 0 3-1.2 4-2.8M13.5 9.8C14.5 8.2 15.7 7 17.5 7H21M18.3 4.2 21 7l-2.7 2.8M18.3 14.2 21 17l-2.7 2.8',
    },
  ],
  check: [{ d: 'm5 12.5 4.5 4.5L19 7.5' }],

  // What a book can be
  heart: [
    {
      d: 'M12 20.3C6.5 16 3.2 12.8 3.2 8.9C3.2 6.1 5.3 4.2 7.7 4.2C9.5 4.2 11.1 5.2 12 7C12.9 5.2 14.5 4.2 16.3 4.2C18.7 4.2 20.8 6.1 20.8 8.9C20.8 12.8 17.5 16 12 20.3Z',
    },
  ],
  audiobook: [
    { d: 'M4 15.5V12.5A8 8 0 0 1 20 12.5V15.5', strokeWidth: 2.2 },
    {
      d: 'M3.5 14.5H7V20.5H5.5A2 2 0 0 1 3.5 18.5ZM20.5 14.5H17V20.5H18.5A2 2 0 0 0 20.5 18.5Z',
      filled: true,
      strokeWidth: 1.2,
    },
  ],
  bookClub: [
    {
      d: 'M4 4.5h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H8.5L5 16.5v-3H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2zM19 9.5h1a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-1v3l-3.5-3H12a2 2 0 0 1-2-2',
    },
  ],

  // How a book is read and where it is from
  paper: [{ d: 'M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5v13' }],
  ebook: [
    {
      d: 'M7 3h10a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 17 21H7a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 7 3zM9 7.5h6M9 11h6M11 17.5h2',
    },
  ],
  ownShelf: [{ d: 'M3 20h18M5 20V6h3v14M8 20V8h3v12M13.5 20l-2-12.5 3-.5 2 13' }],
  borrowed: [{ d: 'M4 8h14M14.5 4.5 18 8l-3.5 3.5M20 16H6M9.5 12.5 6 16l3.5 3.5' }],

  // What is written about a book
  summary: [{ d: 'M4 5.5h16M4 10h16M4 14.5h16M4 19h9' }],
  star: [{ d: 'M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 3 1.1-6.1-4.5-4.3 6.1-.8z' }],
  quote: [
    {
      d: 'M10.3 5.2C6 6.5 3.5 9.7 3.5 14c0 3 1.7 4.9 4 4.9 2.1 0 3.6-1.5 3.6-3.5 0-2-1.4-3.4-3.2-3.4-.4 0-.8.1-1 .2.4-2.3 2-4.1 4.2-5.1zM20.3 5.2c-4.3 1.3-6.8 4.5-6.8 8.8 0 3 1.7 4.9 4 4.9 2.1 0 3.6-1.5 3.6-3.5 0-2-1.4-3.4-3.2-3.4-.4 0-.8.1-1 .2.4-2.3 2-4.1 4.2-5.1z',
      filled: true,
      strokeWidth: 0,
    },
  ],
  note: [{ d: 'M12 4v16M5.1 8l13.8 8M18.9 8L5.1 16', strokeWidth: 2.6 }],
  person: [
    {
      d: 'M12 3.2c3 0 5 2.1 5 5 0 3-2.2 5.6-5 5.6s-5-2.6-5-5.6c0-2.9 2-5 5-5zM3.5 21c-.4-4.2 3.3-6.3 8.5-6.3s8.9 2.1 8.5 6.3c-2-1.7-5-2.3-8.5-2.3S5.5 19.3 3.5 21z',
      filled: true,
      strokeWidth: 0,
    },
  ],
  backCover: [{ d: 'M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8M21 3v5h-5' }],
} as const satisfies Record<string, readonly IconPart[]>

export type IconName = keyof typeof ICONS

export const iconParts = (name: IconName): readonly IconPart[] => ICONS[name]
