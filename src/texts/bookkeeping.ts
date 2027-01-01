const books = (number: number) => (number === 1 ? 'bog' : 'bøger')
const number = (value: number) => value.toLocaleString('da-DK')

export const bookkeeping = {
  title: 'Bogholderi',
  empty: {
    title: 'Ingen tal endnu',
    message: 'Sæt en bog på reolen, så begynder regnskabet.',
  },
  goal: {
    reached: (read: number, goal: number) => `${number(read)} af ${number(goal)}`,
    readIn: (year: number) => `bøger læst i ${year}`,
    label: (year: number) => `Mit mål for ${year}:`,
    unit: 'bøger',
  },
  figures: {
    pagesIn: (year: number) => `sider læst i ${year}`,
    pagesAll: 'sider læst i alt',
    rating: 'gennemsnitlig vurdering',
    noRating: '–',
    allRead: 'bøger læst i alt',
    best: 'bøger i dit bedste år',
    reading: (count: number) => `${books(count)} i gang`,
  },
  months: {
    title: (year: number) => `Læste bøger pr. måned i ${year}`,
    allTitle: 'Læste bøger pr. år',
    short: ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'],
    without: (count: number) => `Og ${number(count)} ${books(count)} uden måned.`,
  },
  columnValue: (name: string, count: number) => `${name}: ${number(count)} ${books(count)}`,
  genders: {
    title: 'Forfatternes køn',
    names: { woman: 'Kvinder', man: 'Mænd', both: 'Begge', other: 'Andet' } as Record<string, string>,
    total: books,
    share: (percent: number) => `${percent} %`,
  },
  genres: 'Genrer du læser',
  countries: 'Lande du læser fra',
  otherCountries: 'Og fra',
  top: 'Dine højest vurderede',
  show: (what: string) => `Se bøgerne. ${what}`,
  backup: {
    title: 'Hvis uheldet er ude',
    load: 'Læg en kopi ind',
  },
  nothing: 'Ikke noget at vise endnu.',
} as const
