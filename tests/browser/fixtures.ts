// Every browser test uses this `test`. It fails when the browser refuses something because of the security
// headers, and when there is an error in the console or one that nobody caught, in any tab of the test.
// tests/scripts/browser-guard.test.ts tries it on pages that must fail. What it cannot see is in docs/kontroller.md.
//
// Keep every shelf under 150 books and dog-ears together. The Firestore emulator replays only its last 200 messages
// when Chromium asks again, so a larger shelf can lose its start and never show.
import { readFileSync } from 'node:fs'
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test'

export { expect }

interface Fixtures {
  /**
   * For an error the test causes on purpose, such as a sign-in that is refused. `part` is some of its text or
   * of the address it came from, at least ten characters. It must happen, and it can never excuse the security headers.
   */
  expectConsoleError: (part: string) => void
}

interface Settings {
  hosting: { headers: { headers: { key: string; value: string }[] }[] }
}
const { hosting } = JSON.parse(readFileSync('firebase.test.json', 'utf8')) as Settings
const POLICY = hosting.headers[0]?.headers.find(({ key }) => key === 'Content-Security-Policy')?.value

/**
 * Firebase asks for this one image, with a new number each time, when it has lost its connection. The headers refuse
 * it, as they should, and nobody needs the answer. Everything around the address must also be as expected.
 */
const LOST_CONNECTION = String.raw`https://www\.google\.com/images/cleardot\.gif(\?zx=[a-z0-9]+)?`
const REFUSED_IMAGE = new RegExp(`^img-src refused ${LOST_CONNECTION} \\(`)
const SAID_OF_IMAGE = new RegExp(
  `^Loading the image '${LOST_CONNECTION}' violates the following Content Security Policy `,
)

/**
 * A busy Firestore emulator can forget a connection it has just numbered, and answers "Unknown SID" with status 400.
 * Firebase opens a new one at once, and the journey itself shows that the books still come. A connection that is
 * refused from the beginning has no number (SID), and counts.
 */
const SAID_OF_CHANNEL = /^Failed to load resource: the server responded with a status of 400 /
const NUMBERED_CHANNEL =
  /^http:\/\/127\.0\.0\.1:\d+\/google\.firestore\.v1\.Firestore\/(Listen|Write)\/channel\?(.*&)?SID=[^&]/
const isForgottenConnection = (text: string, address: string) =>
  SAID_OF_CHANNEL.test(text) && NUMBERED_CHANNEL.test(address)

/** The checks show only the beginning of an address, and this part is the same every time. */
const shorten = (address: string) => address.replace(/database=[^&]*&/, '')

const REPORT = 'reportRefusedByHeaders'

/** The events also tell about code that hides the error, which may never reach the console. */
async function listenForRefusals(context: BrowserContext, refused: string[]) {
  await context.exposeBinding(REPORT, (_, refusal: string) => {
    if (!REFUSED_IMAGE.test(refusal)) refused.push(refusal)
  })
  await context.addInitScript((name) => {
    const report = (window as unknown as Record<string, (refusal: string) => void>)[name]
    // Not on document: a new window gets another one when its page arrives.
    window.addEventListener('securitypolicyviolation', ({ effectiveDirective, blockedURI, sourceFile, lineNumber }) =>
      report?.(`${effectiveDirective} refused ${blockedURI} (${sourceFile || document.URL}:${lineNumber})`),
    )
  }, REPORT)
}

/** A page that a test answers itself, with page.route, would otherwise be without the policy. */
function listenForOpenPages(context: BrowserContext, address: string, open: string[]) {
  context.on('response', (answer) => {
    const isPage = answer.request().isNavigationRequest() && answer.url().startsWith(address)
    if (isPage && answer.headers()['content-security-policy'] !== POLICY) open.push(answer.url())
  })
}

/** An answer from a tab means that everything it said before has arrived. A tab that is leaving has said it. */
async function waitForAnswer(page: Page) {
  try {
    await page.evaluate(() => null)
  } catch (error) {
    const isLeaving = /Execution context was destroyed|Target page.* has been closed/.test(String(error))
    if (!isLeaving) throw error
  }
}

export const test = base.extend<Fixtures>({
  expectConsoleError: [
    async ({ context, baseURL }, use) => {
      const open: string[] = []
      const refused: string[] = []
      const errors: string[] = []
      const expected: string[] = []
      await listenForRefusals(context, refused)
      listenForOpenPages(context, baseURL ?? '', open)
      context.on('console', (message) => {
        const [text, address] = [message.text(), message.location().url]
        if (message.type() !== 'error' || SAID_OF_IMAGE.test(text) || isForgottenConnection(text, address)) return
        errors.push(`${text} (${shorten(address)})`)
      })
      context.on('weberror', (error) => errors.push(String(error.error())))

      await use((part) => {
        if (part.trim().length < 10) throw new Error('expectConsoleError needs at least ten characters of the error.')
        expected.push(part)
      })

      await Promise.all(context.pages().map(waitForAnswer))
      expect(refused, 'refused because of the security headers in firebase.json').toEqual([])
      expect(open, 'pages that came without the policy in firebase.test.json').toEqual([])
      const isExpected = (error: string) => expected.some((part) => error.includes(part))
      expect(
        errors.filter((error) => !isExpected(error)),
        'errors in the console',
      ).toEqual([])
      const missing = expected.filter((part) => !errors.some((error) => error.includes(part)))
      expect(missing, 'expected errors that never came').toEqual([])
    },
    { auto: true },
  ],
})
