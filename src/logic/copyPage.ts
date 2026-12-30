// The html copy as the user sees it when the file is opened: a plain page with every book.
import type { Book, DogEar, LegacyValues, UserLibrary } from './types'

type Words = LegacyValues['page']

const ESCAPED: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}
/** Every text from the user goes through this. */
const escape = (text = '') => text.replace(/[&<>"']/g, (sign) => ESCAPED[sign] ?? sign)

// Made once: making it is slow, and a page can hold thousands of numbers.
const danishNumbers = new Intl.NumberFormat('da-DK')
const formatNumber = (value: number) => danishNumbers.format(value)

function formatDate(date: string, { months }: Words): string {
  const [year = '', month, day] = date.split('-')
  return month === undefined ? year : `${Number(day)}. ${months[Number(month) - 1] ?? ''} ${year}`
}

const byText = (a: string, b: string) => a.localeCompare(b)
const dateOf = ({ finished, started }: Book) => finished || started || ''

/** Those being read first, then the latest. */
function byRecent(a: Book, b: Book): number {
  const rank = (book: Book) => (book.status === 'reading' ? 0 : 1)
  return rank(a) - rank(b) || byText(dateOf(b), dateOf(a)) || a.title.localeCompare(b.title, 'da')
}

/** One line for each time the book has been read, and one for what it is now. */
function describeReadings(book: Book, words: Words): string[] {
  const finished = (book.previousReads ?? []).map((reading) => reading.finished ?? '')
  if (book.status === 'read') finished.push(book.finished ?? '')
  const lines = finished
    .toSorted(byText)
    .map((date, index) => `${index > 0 || book.readBefore ? words.readAgain : words.read} ${formatDate(date, words)}`)
  return book.status === 'read' ? lines : [...lines, words[book.status]]
}

function describeBook(book: Book, words: Words): string {
  return [
    escape(book.author),
    ...describeReadings(book, words).map(escape),
    book.pages ? `${formatNumber(book.pages)} ${words.pages}` : '',
    '★'.repeat(book.rating ?? 0),
    book.isFavorite ? '♥' : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

function writeQuote({ text, characterName, isFavorite }: DogEar): string {
  const speaker = characterName ? ` – ${escape(characterName)}` : ''
  return `“${escape(text)}”${speaker}${isFavorite ? ' ♥' : ''}`
}

function writeCharacter({ text, characterName }: DogEar): string {
  const name = `<b>${escape(characterName)}</b>`
  return text ? `${name}: ${escape(text)}` : name
}

function writeList(heading: string, dogEars: DogEar[], write: (dogEar: DogEar) => string, words: Words): string {
  if (dogEars.length === 0) return ''
  const items = dogEars.map((dogEar) => {
    const page = dogEar.page ? ` <small>${words.pageNumber} ${formatNumber(dogEar.page)}</small>` : ''
    return `<li>${write(dogEar)}${page}</li>`
  })
  return `<h3>${heading}</h3><ul>${items.join('')}</ul>`
}

const writeText = (heading: string, text?: string) =>
  text ? `<h3>${heading}</h3><p class="t">${escape(text)}</p>` : ''

function writeArticle(book: Book, dogEars: DogEar[], words: Words): string {
  const lastPage = Number.MAX_SAFE_INTEGER
  const sorted = dogEars.toSorted((a, b) => (a.page || lastPage) - (b.page || lastPage))
  const ofKind = (kind: DogEar['kind']) => sorted.filter((dogEar) => dogEar.kind === kind)
  return [
    `<article><h2>${escape(book.title)}</h2><p class="m">${describeBook(book, words)}</p>`,
    writeText(words.summary, book.summary),
    writeText(words.review, book.review),
    writeList(words.quotesHeading, ofKind('quote'), writeQuote, words),
    writeList(words.notesHeading, ofKind('note'), ({ text }) => escape(text), words),
    writeList(words.charactersHeading, ofKind('character'), writeCharacter, words),
    '</article>',
  ].join('')
}

const STYLE = [
  'body{margin:0 auto;max-width:760px;padding:40px 24px 80px;background:#fffaf5;color:#1d1520;font:17px/1.55 Inter,system-ui,sans-serif;overflow-wrap:anywhere}',
  'h1,h2{font-family:Fraunces,Georgia,serif;font-weight:600;line-height:1.15;margin:0 0 4px}',
  'h1{font-size:40px}',
  'h2{font-size:25px}',
  'h3{font-size:14px;color:#6b5a66;margin:16px 0 4px}',
  '.m,small{color:#6b5a66;font-size:14px}',
  '.m{margin:0}',
  '.t{white-space:pre-wrap;margin:0}',
  'article{border-top:1px solid #e2d3d3;margin-top:28px;padding-top:24px;break-inside:auto}',
  'ul{margin:0;padding-left:20px}',
  'li{margin:6px 0;white-space:pre-wrap}',
].join('')

/** `data` is the finished element with the data, which the page itself does not show. */
export function writePage(
  { books, dogEars }: UserLibrary,
  today: string,
  { words, data }: { words: Words; data: string },
): string {
  const date = formatDate(today, words)
  const count = (kind: DogEar['kind']) => formatNumber(dogEars.filter((dogEar) => dogEar.kind === kind).length)
  const summary = [
    `${words.savedFrom} ${date}`,
    `${formatNumber(books.length)} ${words.books}`,
    `${count('quote')} ${words.quotes}`,
    `${count('note')} ${words.notes}`,
    `${count('character')} ${words.characterNotes}`,
  ].join(' · ')
  const dogEarsOf = new Map(books.map(({ id }): [string, DogEar[]] => [id, []]))
  for (const dogEar of dogEars) dogEarsOf.get(dogEar.bookId)?.push(dogEar)
  const articles = books.toSorted(byRecent).map((book) => writeArticle(book, dogEarsOf.get(book.id) ?? [], words))
  return [
    '<!DOCTYPE html><html lang="da"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    `<title>${words.title} ${date}</title><style>${STYLE}</style></head>`,
    `<body><h1>${words.title}</h1><p class="m">${summary}</p>`,
    ...articles,
    `${data}</body></html>`,
  ].join('')
}
