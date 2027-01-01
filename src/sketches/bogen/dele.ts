// The same parts in the three proposals, so only the way of showing them differs.
export const book = { title: 'Havet i maj', author: 'Lea Skov' }

export const parts = [
  {
    name: 'Om bogen',
    short: 'Om bogen',
    says: 'Læser nu · side 112 af 285',
    fields: ['Titel', 'Forfatter', 'Antal sider', 'Jeg er på side', 'Startet', 'Færdig'],
  },
  { name: 'Forside', short: 'Forside', says: 'Farve og motiv', fields: ['Billede', 'Farve', 'Motiv'] },
  {
    name: 'Mere om bogen',
    short: 'Mere',
    says: 'Roman · Papir · Bibliotek',
    fields: ['Land', 'Køn', 'Genre', 'Hvordan læser du den?', 'Hvor har du den fra?'],
  },
  { name: 'Resume', short: 'Resume', says: 'Ikke skrevet', fields: ['Resume'] },
  { name: 'Din anmeldelse', short: 'Anmeldelse', says: '★★★★ ♥', fields: ['Vurdering', 'Min anmeldelse', 'Bogfæller'] },
] as const
