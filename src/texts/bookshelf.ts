import type { Lead } from '../logic/shelfView'

const books = (count: number) => `${count.toLocaleString('da-DK')} ${count === 1 ? 'bog' : 'bøger'}`

/** The texts on Min bogreol and in the top of every page. Dates are given as they are to be shown. */

export const bookshelf = {
  /** "1 bog", "2 bøger". */
  books,

  status: { all: 'Alle', reading: 'Læser nu', read: 'Læst', want: 'Vil læse' },
  readIn: (year: number) => `Læst i ${year}`,

  highFive: (title: string) => `High five! ${title} er læst færdig.`,
  loading: 'Henter din reol…',
  empty: {
    title: 'Her er helt stille',
    message: 'Sæt din første bog på hylden, så vågner æslet.',
    /** Another way of signing in can give another user, for example when Apple hides the address. */
    otherUser:
      'Har du allerede bøger i Læsel? Så er du måske logget ind på en anden måde end sidst. Log ud, og prøv en af de andre.',
    add: '+ Tilføj din første bog',
  },
  noMatches: 'Ingen bøger matcher.',
  add: '+ Tilføj bog',

  filter: 'Filtrer efter status',
  search: { label: 'Søg', placeholder: 'Søg i titel, forfatter, land eller genre' },
  sort: {
    label: 'Sortér efter',
    orders: { date: 'Senest læst', title: 'Titel', author: 'Forfatter', favorite: 'Favoritter' },
    rainbow: 'Regnbue på hylden',
    newestOnShelf: 'Nyeste først på hylden',
  },
  stacks: {
    label: 'Andre år',
    open: (year: number, count: number) => `Vis bøgerne fra ${year}, ${count} ${count === 1 ? 'bog' : 'bøger'}`,
  },
  filtered: {
    back: 'Tilbage',
    all: 'Vis alle bøger',
    others: 'Vælg en anden',
    club: 'Bogklubben',
    month: (month: number, year: number | 'all') =>
      `${new Date(2000, month - 1).toLocaleString('da-DK', { month: 'long' }).replace(/^./, (first) => first.toUpperCase())} ${year === 'all' ? '' : year}`.trim(),
    author: (name: string) => `Se alle bøger af ${name}`,
    showClub: 'Se alle bogklubbens bøger',
  },
  icons: {
    summary: 'Resume',
    review: 'Anmeldelse',
    companionNotes: 'Bogfæller',
    quote: 'Citater',
    note: 'Noter',
    character: 'Persongalleri',
    back: 'Bagsiden',
    open: (what: string, title: string) => `${what}: ${title}`,
  },
  view: {
    title: (name: string) => `Bogen ${name}`,
    edit: 'Redigér bog',
    turn: 'Vend bogen',
    finish: 'Jeg er færdig',
    everything: 'Alt om bogen',
    read: (date: string) => `Læst ${date}`,
    reread: (date: string) => `Genlæst ${date}`,
    started: (date: string) => `Startet ${date}`,
    ask: 'Hvad handlede den om?',
    companions: 'Bogfæller',
    writeSummary: 'Skriv resume',
    pages: (count: number) => `${count.toLocaleString('da-DK')} sider`,
    size: (width: number, height: number) => `${width} × ${height} mm`,
  },
  years: { label: 'Vælg år', all: 'Alle år', noDate: 'Uden dato' },

  book: {
    by: (title: string, author: string) => (author ? `${title} af ${author}` : title),
    open: (name: string) => `Åbn ${name}`,
    audiobook: 'lydbog',
    favorite: 'favorit',
    reread: 'genlæst',
    heart: (title: string) => `Favorit: ${title}`,
    giveHeart: 'Giv bogen et hjerte',
    removeHeart: 'Fjern hjertet',
    finished: (date: string, isReread: boolean) => `${isReread ? 'Genlæst' : 'Læst'} ${date}`,
    started: (date: string) => `Startet ${date}`,
    page: (page: number, pages: number) => `Side ${page.toLocaleString('da-DK')} af ${pages.toLocaleString('da-DK')}`,
    percent: (percent: number) => `${percent} %`,
    share: (percent: number, pages: number) => `${percent} % af ${pages.toLocaleString('da-DK')} sider`,
    progress: (percent: number) => `Læst ${percent} procent`,
  },
  ribbon: { reading: 'Læser nu', club: 'Bogklub', both: 'Klubben læser' },

  spines: {
    label: 'Dine læste bøger som bogrygge',
    first: 'Din første bog',
    back: 'Rul reolen til venstre',
    backTooltip: 'Tilbage på hylden',
    forward: 'Rul reolen til højre',
    forwardTooltip: 'Flere bøger',
  },

  menu: {
    home: 'Læsel, til forsiden',
    label: 'Sektioner',
    open: 'Menu',
    close: 'Luk menuen',
    bookshelf: 'Min bogreol',
  },
  lead: {
    start: 'Hold styr på det, du læser.',
    year: (year: number) => `Du kigger på ${year}.`,
    readThisYear: (count: number) => `Du har læst ${books(count)} i år. Godt gået.`,
  },
  leadOf: (lead: Lead) => {
    if (lead.kind === 'year') return bookshelf.lead.year(lead.year)
    return lead.kind === 'this-year' ? bookshelf.lead.readThisYear(lead.count) : bookshelf.lead.start
  },

  undo: 'Fortryd',
} as const
