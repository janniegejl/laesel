// The barcode on the back of a book, drawn from its ISBN as EAN-13 does.
const LEFT = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
]
const invert = (bars: string) => Array.from(bars, (bar) => (bar === '0' ? '1' : '0')).join('')
const reverse = (bars: string) => Array.from(bars).toReversed().join('')
/** The first digit is not drawn. It decides which of the left digits are turned. */
const TURNED = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']

/** The digits of an ISBN, as 13 of them. */
export const digitsOf = (isbn: string): string => isbn.replace(/\D/g, '')

/** One character for each stripe, 1 for a black one. Null when the number does not have 13 digits. */
export function barcodeOf(isbn: string): string | null {
  const digits = digitsOf(isbn)
  if (digits.length !== 13) return null
  const pattern = (digit: string) => LEFT[Number(digit)] ?? ''
  const turned = TURNED[Number(digits[0])] ?? ''
  const left = Array.from(digits.slice(1, 7), (digit, at) =>
    turned[at] === 'L' ? pattern(digit) : reverse(invert(pattern(digit))),
  )
  const right = Array.from(digits.slice(7), (digit) => invert(pattern(digit)))
  return ['101', ...left, '01010', ...right, '101'].join('')
}
