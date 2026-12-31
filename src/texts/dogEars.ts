const count = (number: number, one: string, many: string) =>
  `${number.toLocaleString('da-DK')} ${number === 1 ? one : many}`

export const dogEars = {
  title: 'Æselører',
  fold: '+ Fold et æseløre',
  tabs: { label: 'Vælg visning', all: 'Æselører', favorites: 'Yndlingscitater' },
  form: {
    add: 'Fold et æseløre',
    edit: 'Redigér æseløre',
    book: 'Bog',
    chooseBook: 'Vælg din bog',
    kind: 'Hvad er det?',
    save: 'Gem',
    who: 'Hvem siger det? (valgfrit)',
    person: 'Hvem er det?',
    names: 'Forslag til navne',
    page: 'Side',
    inBook: (number: number) => `${count(number, 'æseløre', 'æselører')} i bogen`,
    text: {
      quote: 'Citat',
      note: 'Note',
      character: 'Note om personen (valgfrit)',
    },
    problems: {
      book: 'Vælg først en bog.',
      text: 'Skriv noget, før du folder.',
      name: 'Skriv, hvem det er.',
      page: 'Siden skal være et helt tal over 0.',
    },
  },
  kinds: { quote: 'Citat', note: 'Note', character: 'Person' },
  groups: { quote: 'Citater', note: 'Noter', character: 'Personer' },
  all: 'Alt',
  filter: 'Vis kun',
  books: { label: 'Vælg bog', all: 'Alle bøger' },
  search: { label: 'Søg i alle æselører', placeholder: 'Søg i alle' },
  more: (number: number) => `Se ${number} mere`,
  left: (number: number) => `${number} tilbage`,
  moreOnPhone: 'Se flere æselører',
  waiting: (number: number) => `${number} venter på at blive bladret i`,
  noHits: 'Ingen æselører matcher.',
  noneHere: 'Der er ingen æselører her endnu.',
  another: 'Find et andet',
  onPage: (page: number) => `Side ${page}`,
  openBook: (title: string) => `Alle æselører fra ${title}`,
  favorites: {
    title: 'Yndlingscitater',
    lead: (quotes: number, books: number) => `${count(quotes, 'citat', 'citater')} fra ${count(books, 'bog', 'bøger')}`,
    search: 'Søg i citater, bøger og personer',
    sort: 'Sortér efter',
    newest: 'Nyeste først',
    byBook: 'Bog',
    noHits: 'Ingen citater matcher.',
    empty: {
      title: 'Ingen yndlingscitater endnu',
      message: 'Tryk på hjertet på et citat under Æselører, så kommer det frem her.',
    },
  },
  people: {
    quotes: (number: number) => count(number, 'citat', 'citater'),
  },
  empty: {
    title: 'Ingen æselører endnu',
    message: 'Fold det første, så kan du altid finde det igen.',
    noBooks: 'Sæt en bog på reolen først. Så kan du folde æselører i den.',
  },
  justFolded: 'Lige foldet',
  edit: (title: string) => `Redigér æseløre fra ${title}`,
  delete: (title: string) => `Slet æseløre fra ${title}`,
  favorite: (title: string) => `Yndlingscitat fra ${title}`,
  confirm: {
    title: 'Slet æseløret?',
    message: 'Teksten forsvinder.',
    person: (name: string) => ({
      title: `Vil du slette teksten om ${name}?`,
      message: `${name} bliver i persongalleriet, men denne tekst forsvinder.`,
    }),
    keep: 'Behold',
    delete: 'Ja, slet',
  },
  orphans: {
    title: 'Æselører uden bog',
    message: 'Bogen, de hører til, står ikke på din reol. Kopiér teksten, hvis du vil gemme den, før du sletter.',
    delete: (text: string) => `Slet æseløret “${text}”`,
    question: 'Teksten forsvinder, og det kan ikke fortrydes.',
  },
  refused: {
    title: 'Smid teksten væk?',
    message: 'Den blev ikke gemt, og den findes kun her.',
  },
  deleted: 'Æseløret er slettet.',
  saved: 'Æseløret er foldet.',
  /** For a new one, by how many the book now has. */
  folded: (number: number, title: string) => {
    if (number === 1) return `Det første æseløre i “${title}” er foldet.`
    if (number % 5 === 0) return `${number} æselører i “${title}”. Sikke en samling!`
    return 'Æseløret er foldet.'
  },
  updated: 'Æseløret er gemt.',
} as const
