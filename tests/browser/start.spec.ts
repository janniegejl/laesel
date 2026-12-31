import { layout } from '../../src/texts/layout'
import { signIn } from '../../src/texts/signIn'
import { welcome } from '../../src/texts/welcome'
import { expect, test } from './fixtures'

test('the first page opens under the security headers', async ({ page }) => {
  const answer = await page.goto('/')
  // Without the policy nothing would be refused, and no test here could notice what breaks it.
  expect(answer?.headers()['content-security-policy']).toContain("script-src 'self'")
  await expect(page).toHaveTitle(layout.tabTitle(welcome.title))
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.getByRole('button', { name: welcome.enter }).click()
  await expect(page).toHaveTitle(layout.tabTitle(signIn.title['sign-in']))
})
