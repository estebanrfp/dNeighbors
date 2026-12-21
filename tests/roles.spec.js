/**
 * Roles, governance, votes and the adversarial case.
 *
 * Governance onboards a newcomer by time alone; a resident votes only for the dwelling they hold;
 * the administrator signs each office; every peer — including one that took no part — reads the
 * same roles and the same books. Then the books are attacked with code we did not write: a second
 * GenosDB instance in the attacker's page, their real key, no interface in the way. Whatever
 * their role does not carry must count for nothing on the administrator's screen, and whatever
 * the engine refuses must never reach it.
 */
import { test, expect } from '@playwright/test'
import { ADMIN, ALICE, BOB, ENGINE_URL, LOADED, RUN, abbr, motionOf, nav, openDwelling, openPeer, personRow, roleOf } from './peers.js'

const room = `roles-${RUN}`
const DB = `dneighbors-${room}`
const SOLAR = 'Install solar panels'
const sample = (kind, key) => `${ADMIN.address}:${kind}:sample-${key}`

/** A device that joins later, signed out: it reads the books as they replicate to a stranger. */
const lateGuest = async browser => {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto(`./?room=${room}`)
  await expect(page.locator('#identity-modal')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('#status-left')).toContainText('255 payments', { timeout: 90_000 })
  return { context, page }
}

/** Code we did not write: the attacker's own engine instance, signed with their real key. */
const forge = (page, who, writes) => page.evaluate(async ([engineUrl, db, mnemonic, writes]) => {
  const { gdb } = await import(engineUrl)
  // A modified client ships the real constitution: only its own code differs.
  const tampered = await gdb(db, { rtc: true, sm: window.neighbors.constitution })
  await tampered.sm.loginOrRecoverUserWithMnemonic(mnemonic)
  // A forged op that never left the machine would prove nothing: wait for peers first.
  const deadline = Date.now() + 30_000
  let peers = 0
  while (Date.now() < deadline && !(peers = Object.keys(tampered.room?.getPeers?.() ?? {}).length)) await new Promise(resolve => setTimeout(resolve, 250))
  const results = []
  for (const [id, value] of writes) {
    try { await tampered.put(value, id); results.push('sent') } catch (error) { results.push(`threw: ${error.message}`) }
  }
  await new Promise(resolve => setTimeout(resolve, 3000))   // let the ops travel before the page moves on
  const { result: settings } = await tampered.get(writes.find(([id]) => id.endsWith(':settings'))?.[0] ?? '')
  return { peers, results, localSettings: settings?.value?.name ?? null }
}, [ENGINE_URL, DB, who.mnemonic, writes])

test('governance onboards, residents vote their own dwellings, offices are signed, and forged facts count for nothing', async ({ browser }) => {
  test.setTimeout(300_000)
  const errors = []

  // The administrator opens the community; this window runs the governance engine for the whole test.
  const admin = await openPeer(browser, ADMIN, room, errors, 'admin')
  await expect(roleOf(admin.page)).toHaveText('administrator')
  await admin.page.getByRole('button', { name: 'Load sample building' }).click()
  await expect(admin.page.locator('#status-left')).toContainText(LOADED)
  await nav(admin.page, 'team')
  await expect(admin.page.locator('#view-team [data-engine="on"]')).toBeVisible()

  // Alice, who holds 3A, arrives as a guest: she reads everything and signs nothing.
  const alice = await openPeer(browser, ALICE, room, errors, 'alice')
  await expect(roleOf(alice.page)).toHaveText('guest')
  await expect(alice.page.locator('#view-overview [data-guest-wait]')).toContainText('governance makes you a resident')
  await expect(alice.page.locator('#status-left')).toContainText(LOADED, { timeout: 90_000 })
  await nav(alice.page, 'meetings')
  const aliceYes = motionOf(alice.page, SOLAR).locator('.ballot[data-dwelling="3A"] [data-choice="yes"]')
  await expect(aliceYes).toBeDisabled()
  await expect(motionOf(alice.page, SOLAR).locator('.ballot-note')).toContainText('once you are a resident')

  // Governance: after 8 s watched unchanged, the administrator's window signs her in as a resident.
  await expect(roleOf(alice.page)).toHaveText('resident', { timeout: 60_000 })
  await expect(aliceYes).toBeEnabled()
  await expect(motionOf(alice.page, SOLAR).locator('.ballot-note')).toHaveCount(0)
  await aliceYes.click()
  await expect(motionOf(admin.page, SOLAR).locator('.tally')).toHaveAttribute('data-tally', '1/0/0', { timeout: 60_000 }).catch(async () => {
    await nav(admin.page, 'meetings')
    await expect(motionOf(admin.page, SOLAR).locator('.tally')).toHaveAttribute('data-tally', '1/0/0', { timeout: 60_000 })
  })

  // Bob, who holds 4C, votes against: two dwellings, two shares, one count on every device.
  const bob = await openPeer(browser, BOB, room, errors, 'bob')
  await expect(roleOf(bob.page)).toHaveText('resident', { timeout: 60_000 })
  await nav(bob.page, 'meetings')
  await motionOf(bob.page, SOLAR).locator('.ballot[data-dwelling="4C"] [data-choice="no"]').click()
  await nav(admin.page, 'meetings')
  await expect(motionOf(admin.page, SOLAR).locator('.tally')).toHaveAttribute('data-tally', '1/1/0', { timeout: 60_000 })
  await expect(motionOf(alice.page, SOLAR).locator('.tally')).toHaveAttribute('data-tally', '1/1/0', { timeout: 60_000 })
  // He holds no 3A: no ballot of his for it is offered
  await expect(motionOf(bob.page, SOLAR).locator('.ballot[data-dwelling="3A"]')).toHaveCount(0)

  // The administrator makes Alice treasurer; a peer that took no part reads the same office.
  await nav(admin.page, 'team')
  await personRow(admin.page, ALICE).locator('select').selectOption({ label: 'treasurer' })
  await expect(roleOf(alice.page)).toHaveText('treasurer', { timeout: 60_000 })
  await nav(bob.page, 'team')
  await expect(personRow(bob.page, ALICE).locator('.role-tag')).toHaveText('treasurer', { timeout: 60_000 })

  // She records 2B's arrears; the administrator and Bob read the same balance, signed by her.
  await openDwelling(alice.page, '2B')
  await alice.page.locator('#dwelling-detail').getByRole('button', { name: 'Record payment' }).click()
  await alice.page.locator('#payment-modal').getByRole('button', { name: 'Record payment' }).click()
  for (const page of [admin.page, bob.page]) {
    await expect(page.locator('#status-left')).toContainText('255 payments', { timeout: 60_000 })
    const twoB = await openDwelling(page, '2B')
    await expect(twoB.fact('balance')).toHaveText('€0.00')
    await expect(page.locator('#dwelling-detail .signed-by', { hasText: abbr(ALICE.address) }).first()).toBeVisible()
  }
  // A device that joins now, from nothing, receives her work too.
  const early = await lateGuest(browser)
  await expect((await openDwelling(early.page, '2B')).fact('balance')).toHaveText('€0.00')
  await early.context.close()

  // A resident records no money: the control says what it costs.
  const bobPay = (await openDwelling(bob.page, 'Shop 2'), bob.page.locator('#dwelling-detail').getByRole('button', { name: 'Record payment' }))
  await expect(bobPay).toBeDisabled()
  await expect(bobPay).toHaveAttribute('title', /treasurer role — you are resident/)

  // What the administrator sees before the attacks.
  const shop2 = await openDwelling(admin.page, 'Shop 2')
  await expect(shop2.fact('balance')).toHaveText('-€390.00')
  expect(errors).toEqual([])

  // ── The tampered client ───────────────────────────────────────────────────
  const now = Date.now()
  const fromBob = await forge(bob.page, BOB, [
    // A payment by a resident: the engine carries it (his own node), the books refuse it.
    [`${BOB.address}:payment:forged`, { type: 'payment', dwelling: sample('dwelling', 'shop2'), cents: 39000, method: 'cash', at: now, owner: BOB.address }],
    // An expense by a resident: the same.
    [`${BOB.address}:expense:forged`, { type: 'expense', group: sample('group', 'general'), category: 'Forged', payee: 'Bob', note: '', cents: 500000, at: now, owner: BOB.address }],
    // A ballot for a dwelling he does not hold: a resident may vote, never for 3A.
    [`${BOB.address}:ballot:sample-solar~sample-3a`, { type: 'ballot', motion: sample('motion', 'solar'), dwelling: sample('dwelling', '3a'), choice: 'no', at: now, owner: BOB.address }],
    // The close of a vote, by someone who is not its secretary.
    [`${BOB.address}:close:sample-solar`, { type: 'close', motion: sample('motion', 'solar'), votes: {}, at: now, owner: BOB.address }],
    // The administrator's own settings: every peer refuses a write to a node he does not own.
    [`${ADMIN.address}:settings`, { type: 'settings', name: 'Hijacked', address: '', city: 'Nowhere', yearStart: '2000-01', openingCents: 99999999, location: { latitude: 0, longitude: 0 }, owner: ADMIN.address }]
  ])
  expect(fromBob.peers).toBeGreaterThan(0)
  expect(fromBob.results).toEqual(['sent', 'sent', 'sent', 'sent', 'sent'])
  console.log(`tamper: Bob's instance had ${fromBob.peers} peers and reads the administrator's settings locally as "${fromBob.localSettings}"`)

  // The four forgeries the engine carries reach the administrator's replica and are named there
  // as not counted. The write to the administrator's settings never enters it.
  await nav(admin.page, 'team')
  await expect(admin.page.locator('#view-team')).toContainText('4 facts in this replica are not counted', { timeout: 60_000 })

  // Only now, with the forgeries in hand, nothing on the administrator's screen has moved.
  await expect((await openDwelling(admin.page, 'Shop 2')).fact('balance')).toHaveText('-€390.00')
  await nav(admin.page, 'meetings')
  await expect(motionOf(admin.page, SOLAR).locator('.tally')).toHaveAttribute('data-tally', '1/1/0')
  await expect(motionOf(admin.page, SOLAR).locator('.pill')).toContainText('open')
  await expect(admin.page.locator('#community-name')).toContainText('Parkside Court')
  await nav(admin.page, 'treasury')
  await expect(admin.page.locator('#view-treasury')).not.toContainText('Forged')

  // Revoking takes the pen and keeps the books: what Alice signed is sealed by the administrator first.
  await nav(admin.page, 'team')
  await personRow(admin.page, ALICE).locator('select').selectOption({ label: 'Revoke' })
  await expect(admin.page.locator('.toast', { hasText: '2 records sealed' })).toBeVisible()
  await expect(personRow(admin.page, ALICE).locator('.role-tag')).toHaveText('revoked', { timeout: 60_000 })
  await expect((await openDwelling(admin.page, '2B')).fact('balance')).toHaveText('€0.00')
  // And a device that joins after the revoke reads the same books and the same vote.
  const late = await lateGuest(browser)
  await expect((await openDwelling(late.page, '2B')).fact('balance')).toHaveText('€0.00')
  await expect(late.page.locator('#dwelling-detail .signed-by', { hasText: abbr(ALICE.address) }).first()).toBeVisible()
  await nav(late.page, 'meetings')
  await expect(motionOf(late.page, SOLAR).locator('.tally')).toHaveAttribute('data-tally', '1/1/0', { timeout: 60_000 })
  await late.context.close()

  for (const peer of [admin, alice, bob]) await peer.context.close()
  // A second engine instance in one page replaces its Security Manager: errors from the
  // attacker's own page after the forgery are his, not the community's.
  expect(errors.filter(error => error.startsWith('admin'))).toEqual([])
})
