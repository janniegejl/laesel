/** The front page, for someone who is not signed in. The books are invented. */
export const welcome = {
  title: 'Velkommen til Læsel',
  points: {
    shelf: { title: 'Reolen', text: 'Alt, du har læst, står samlet. År for år.' },
    dogEars: { title: 'Æselører', text: 'Gem citater, noter og personer fra bogen.' },
    bookkeeping: { title: 'Bogholderi', text: 'Se sider, måneder, lande og dit eget mål.' },
  },
  enter: 'Log ind eller opret din reol',
  books: [
    { id: 'welcome-harbour', title: 'Havnen om natten', author: 'Ida Lund' },
    { id: 'welcome-book', title: 'Nøglebarnet', author: 'Lea Skov' },
    { id: 'welcome-summer', title: 'En sommer uden vind', author: 'Otto Falk' },
    { id: 'welcome-snow', title: 'Sporet i sneen', author: 'Per Eng' },
  ],
} as const
