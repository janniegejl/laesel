// Every browser test uses this `test`. It fails when the browser refuses something because of the security
// headers, and when there is an error in the console or one that nobody caught, in any tab of the test.
import { test as base, expect, type BrowserContext } from '@playwright/test'

export { expect }

interface Fixtures {
  /**
   * For an error the test causes on purpose, such as a sign-in that is refused. `part` is some of its text or
   * of the address it came from. It must happen, and it can never excuse the security headers.
   */
  expectConsoleError: (part: string) => void
}

const REPORT = 'reportRefusedByHeaders'

/** The events also tell about code that hides the error, which may never reach the console. */
async function listenForRefusals(context: BrowserContext, refused: string[]) {
  await context.exposeBinding(REPORT, (_, refusal: string) => refused.push(refusal))
  await context.addInitScript((name) => {
    const report = (window as unknown as Record<string, (refusal: string) => void>)[name]
    document.addEventListener('securitypolicyviolation', ({ effectiveDirective, blockedURI, sourceFile, lineNumber }) =>
      report?.(`${effectiveDirective} refused ${blockedURI} (${sourceFile || document.URL}:${lineNumber})`),
    )
  }, REPORT)
}

export const test = base.extend<Fixtures>({
  expectConsoleError: [
    async ({ context }, use) => {
      const refused: string[] = []
      const errors: string[] = []
      const expected: string[] = []
      await listenForRefusals(context, refused)
      context.on('console', (message) => {
        if (message.type() === 'error') errors.push(`${message.text()} (${message.location().url})`)
      })
      context.on('weberror', (error) => errors.push(String(error.error())))

      await use((part) => expected.push(part))

      // An answer from each tab means that everything it said before has arrived.
      await Promise.all(context.pages().map((page) => page.evaluate(() => null)))
      expect(refused, 'refused because of the security headers in firebase.json').toEqual([])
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
