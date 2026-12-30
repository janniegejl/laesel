// The repository can be read by everyone. No personal content, private files or keys may be in it.
import { lstat } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { isDocument, listAllFiles, listFiles, readContent, searchFiles } from '../lib/files.mjs'

export const MAX_BYTES = 500_000
/** Files made to hold keys. They are often encrypted, so searching them for keys would find nothing. */
export const KEY_FILE = /\.(p12|pfx|jks|keystore|pem|key|p8)$/i
// In two parts, so this file does not find itself.
export const PRIVATE = ['pri', 'vat'].join('')
const COPIES = 'tests/fixtures/copy/'

const IMAGE = /\.(png|jpe?g|gif|webp|avif|svg|ico|bmp|tiff?|hei[cf])$/i
const IMAGE_FOLDERS = ['public/', 'docs/guide/billeder/']
// The first bytes of png, jpg, gif and webp, for an image with another extension.
const IMAGE_START = /^(\x89PNG|\xff\xd8\xff|GIF8|RIFF[\s\S]{4}WEBP)/

const inAllFiles = [
  {
    pattern: /claude\.(?:ai\/(?:public\/|code\/)?artifacts?|site\/artifacts)\/[a-z\d][\w-]*/gi,
    message: 'Link til et rigtigt artifact. Fjern det: siden kan indeholde private bøger.',
  },
  {
    pattern: /"type"\s*:\s*"service_account"|"private_key"\s*:\s*"-----BEGIN/g,
    message: 'Nøgle til en servicekonto. Slet filen, og luk nøglen i Google Cloud: den er ikke længere hemmelig.',
  },
]

// npm copies messages from the authors of packages into the lock file, addresses included, and it
// grows with every package. The second list is only for the deploy: packages.mjs is red when one is missing.
export const LOCK_FILES = ['package-lock.json', 'scripts/firebase-tools/package-lock.json']
const addresses = [
  {
    // Starting only where a word starts keeps this fast in long texts.
    pattern: /(?<![\p{L}\d._+-])[\p{L}\d._+-]+(?:@|%40)((?:[\p{L}\d-]+\.)+\p{L}{2,})/giu,
    message: ([address]) =>
      `Mailadressen ${address} må ikke ligge i projektet. Brug en adresse, der ender på @example.com.`,
    accept: ([address, domain]) => isAllowedAddress(address, domain),
  },
]

const outsideCopies = [
  {
    // In a copy a comma or a bracket always follows. A document that only mentions the mark has neither.
    pattern: /"eeyorear"\s*:\s*1\s*[,}]|<[a-z][^<>]*\sid\s*=\s*["']?eeyorear\b/gi,
    message: `Ligner en rigtig kopi af bøger. Opdigtede kopier til tests ligger i ${COPIES}.`,
  },
]

const READS_PRIVATE = `Koden må ikke læse fra ${PRIVATE}/. Mappen findes kun på én computer.`
const pathToPrivate = [{ pattern: new RegExp(`(?<![\\p{L}\\d_-])${PRIVATE}[/\\\\]`, 'giu'), message: READS_PRIVATE }]
// Its name as a text of its own, as in join(root, '...'). In src/texts/ it is a word for the user.
const nameOfPrivate = [{ pattern: new RegExp(`(["'\`])${PRIVATE}\\1`, 'giu'), message: READS_PRIVATE }]

function isAllowedAddress(address, domain) {
  const name = address.split(/@|%40/i)[0].toLowerCase()
  const host = domain.toLowerCase()
  if (host === 'example.com' || host.endsWith('.example.com')) return true
  if (host === 'users.noreply.github.com' || name === 'noreply') return true
  // git@github.com:... is how Git writes an address, and icon@2x.png is a file name.
  return (name === 'git' && host === 'github.com') || IMAGE.test(host)
}

const mayNamePrivate = (file) => isDocument(file) || /^\.\w*ignore$/.test(basename(file))

async function checkFile(root, file) {
  const findings = []
  const add = (message) => findings.push({ file, message })
  const { size } = await lstat(join(root, file))
  if (file.normalize('NFC').toLowerCase().split('/').slice(0, -1).includes(PRIVATE)) {
    add(`Filer i ${PRIVATE}/ må aldrig komme i Git. Fjern filen med: git rm --cached`)
  }
  if (size > MAX_BYTES && !LOCK_FILES.includes(file)) {
    add(
      `Filen fylder ${Math.round(size / 1000)} KB, og grænsen er ${MAX_BYTES / 1000} KB. Gør den mindre, eller lad være med at gemme den i Git.`,
    )
  }
  const start = (await readContent(root, file)).subarray(0, 16).toString('latin1')
  const isImage = IMAGE.test(extname(file)) || IMAGE_START.test(start)
  if (isImage && !IMAGE_FOLDERS.some((folder) => file.startsWith(folder))) {
    add(`Billeder må kun ligge i ${IMAGE_FOLDERS.join(' og ')}. Flyt filen, eller slet den.`)
  }
  return findings
}

async function keyFiles(root) {
  const message = 'Filer af den slags indeholder nøgler og må aldrig komme i Git. Fjern filen med: git rm --cached'
  // Also among the deliberate violations.
  return (await listAllFiles(root)).filter((file) => KEY_FILE.test(file)).map((file) => ({ file, message }))
}

export async function run({ root }) {
  const files = await listFiles(root)
  const findings = await Promise.all([
    keyFiles(root),
    ...files.map((file) => checkFile(root, file)),
    searchFiles(root, files, inAllFiles),
    searchFiles(
      root,
      files.filter((file) => !LOCK_FILES.includes(file)),
      addresses,
    ),
    searchFiles(
      root,
      files.filter((file) => !file.startsWith(COPIES)),
      outsideCopies,
    ),
    searchFiles(
      root,
      files.filter((file) => !mayNamePrivate(file)),
      pathToPrivate,
    ),
    searchFiles(
      root,
      files.filter((file) => !mayNamePrivate(file) && !file.startsWith('src/texts/')),
      nameOfPrivate,
    ),
  ])
  return findings.flat()
}
