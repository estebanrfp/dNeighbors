/**
 * A session that survives a reload: a mnemonic session dies with the tab, a passkey resumes it.
 *
 * GenosDB wraps the key under the authenticator's PRF secret and refuses an authenticator that
 * yields none (CRYPTOGRAPHY.md §8.2). Playwright's `context.credentials.install()` has no PRF, so
 * the authenticator here is Chromium's own virtual one, over CDP, with PRF on — and off, to prove
 * the refusal reaches the person as words instead of silence.
 */
import { test, expect } from '@playwright/test'
import { ALICE, RUN, roleOf } from './peers.js'

/** Chromium's virtual platform authenticator, attached before the page touches navigator.credentials. */
const withAuthenticator = async (browser, hasPrf) => {
  const context = await browser.newContext()
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf }
  })
  await page.goto(`./?room=passkey-${RUN}`)
  const door = page.locator('#identity-modal')
  await door.getByRole('button', { name: ALICE.button }).click()
  await expect(door).toBeHidden()
  await expect(roleOf(page)).toHaveText('guest')
  await page.locator('#session-chip').click()
  await expect(door).toBeVisible()
  await door.getByRole('button', { name: 'Protect with passkey' }).click()
  return { context, page, door }
}

test('a passkey keeps the session across a reload', async ({ browser }) => {
  const { context, page, door } = await withAuthenticator(browser, true)
  await expect(door.locator('#identity-unlock')).toHaveText('passkey')
  await expect(door.locator('#identity-passkey')).toHaveText('yes')

  await page.reload()
  await expect(door).toBeHidden()
  await expect(page.locator('#session-chip')).toContainText(ALICE.address.slice(0, 6))
  await context.close()
})

test('an authenticator without PRF is refused, and the person is told so', async ({ browser }) => {
  const { context, page } = await withAuthenticator(browser, false)
  await expect(page.locator('#toasts')).toContainText('no PRF')
  await context.close()
})
