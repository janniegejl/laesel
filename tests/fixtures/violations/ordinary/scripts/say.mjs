// Prints what the user should do. Scripts may hold Danish text.
import { join } from 'node:path'

export const source = join('.', 'public', 'kilder')
console.log(`Kør: npm run setup, og læs ${source}`)
