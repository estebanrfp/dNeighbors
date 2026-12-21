/**
 * The community without its administrator.
 *
 * The administrator's device is the only one whose key can sign a role, and the only one that runs
 * governance. Nothing else depends on it being online: every fact travels with its author's
 * signature and every role with the administrator's, so any neighbour relays them and every peer
 * judges them alike. This spec closes the administrator's browser and proves it:
 *
 * 1. Alice is promoted while the administrator is online; then the administrator leaves.
 * 2. Bob arrives on a device of his own with nobody in authority online. Alice alone serves him the
 *    whole community — the same books, the same numbers, Alice's role signed by the administrator.
 * 3. Without a signer online Bob stays a guest: governance needs a key to sign with.
 * 4. Bob leaves. The administrator comes back, governance promotes Bob in his absence, and leaves.
 * 5. Bob returns on the same device and learns his own promotion from Alice — the only peer online.
 *
 * Every peer is its own browser profile; Alice and Bob keep theirs on disk to come back as a real
 * neighbour does. The transport is asserted at the end: the data crossed a real WebRTC connection.
 */
import { test, expect, chromium } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ADMIN, ALICE, BOB, LOADED, RUN, nav, openPeer, personRow, roleOf, watchErrors } from './peers.js'
import { observePeerConnections, transportStats } from './webrtc.js'

const room = `relay-${RUN}`
const presence = page => page.locator('#presence')
const overviewKpi = (page, label) => page.locator('#view-overview .kpi', { hasText: label }).locator('.kpi-value')

/** A neighbour's own browser profile: its graph, its oplog and its clock survive a close. */
const device = who => mkdtempSync(join(tmpdir(), `dneighbors-${who}-`))

/** Open (or reopen) a persistent profile and sign in through the identity door. */
const openDevice = async (dir, who, errors, tag) => {
  const { baseURL, viewport, launchOptions } = test.info().project.use
  const context = await chromium.launchPersistentContext(dir, { baseURL, viewport, args: launchOptions?.args })
  await observePeerConnections(context)
  const page = context.pages()[0] ?? await context.newPage()
  watchErrors(page, tag, errors)
  await page.goto(`./?room=${room}`)
  const door = page.locator('#identity-modal')
  await expect(door).toBeVisible()
  await door.getByRole('button', { name: who.button }).click()
  await expect(door).toBeHidden()
  return { context, page }
}

/** The numbers a neighbour reads on the overview: they must be the same on every peer. */
const books = async page => {
  await nav(page, 'overview')
  await expect(page.locator('#status-left')).toContainText(LOADED, { timeout: 90_000 })
  return {
    status: await page.locator('#status-left').textContent(),
    cash: await overviewKpi(page, 'Cash').textContent(),
    arrears: await overviewKpi(page, 'In arrears').textContent()
  }
}

test('neighbours relay the community and its signed roles while the administrator is away', async ({ browser }) => {
  test.setTimeout(420_000)
  const errors = []
  const aliceDir = device('alice'), bobDir = device('bob')

  // 1. The administrator opens the community and governance promotes Alice.
  let admin = await openPeer(browser, ADMIN, room, errors, 'admin')
  await admin.page.getByRole('button', { name: 'Load sample building' }).click()
  await expect(admin.page.locator('#status-left')).toContainText(LOADED)
  const alice = await openDevice(aliceDir, ALICE, errors, 'alice')
  await expect(roleOf(alice.page)).toHaveText('resident', { timeout: 60_000 })
  const aliceBooks = await books(alice.page)

  // The administrator leaves — and is gone: Alice sees no peer at all.
  await admin.context.close()
  await expect(presence(alice.page)).toHaveText('0 peers', { timeout: 60_000 })

  // 2. Bob arrives on his own device. Only Alice is online; she serves him everything.
  let bob = await openDevice(bobDir, BOB, errors, 'bob')
  await expect(presence(bob.page)).toHaveText('1 peer', { timeout: 60_000 })
  expect(await books(bob.page)).toEqual(aliceBooks)
  await nav(bob.page, 'team')
  await expect(personRow(bob.page, ALICE)).toContainText('resident')

  // 3. No signer online, so no promotion: governance would act within 12 s (8 s watched, a 4 s
  //    cycle); a negative over time needs the time itself, so this is the one fixed wait.
  await bob.page.waitForTimeout(20_000)
  await expect(roleOf(bob.page)).toHaveText('guest')
  await nav(bob.page, 'overview')
  await expect(bob.page.locator('#view-overview [data-guest-wait]')).toContainText('Whenever the administrator\'s device is online')

  // 4. Bob leaves. The administrator comes back on a fresh device, learns the community from
  //    Alice, promotes Bob in his absence, and leaves again.
  await bob.context.close()
  await expect(presence(alice.page)).toHaveText('0 peers', { timeout: 60_000 })
  admin = await openPeer(browser, ADMIN, room, errors, 'admin again')
  await nav(alice.page, 'team')
  await expect(personRow(alice.page, BOB)).toContainText('resident', { timeout: 90_000 })
  await admin.context.close()
  await expect(presence(alice.page)).toHaveText('0 peers', { timeout: 60_000 })

  // 5. Bob comes back on the same device. Alice is the only peer; his promotion comes from her.
  bob = await openDevice(bobDir, BOB, errors, 'bob again')
  await expect(presence(bob.page)).toHaveText('1 peer', { timeout: 60_000 })
  await expect(roleOf(bob.page)).toHaveText('resident', { timeout: 60_000 })

  // Promoted, Bob writes, and Alice — the only other peer — accepts it.
  await nav(bob.page, 'board')
  await bob.page.getByRole('button', { name: 'Post notice' }).click()
  const dialog = bob.page.locator('#notice-modal')
  await dialog.locator('input[name="title"]').fill('Bob is back, promoted by relay')
  await dialog.locator('textarea[name="body"]').fill('Signed by the administrator while I was away; served by Alice.')
  await dialog.getByRole('button', { name: 'Post' }).click()
  await nav(alice.page, 'board')
  await expect(alice.page.locator('#view-board')).toContainText('Bob is back, promoted by relay')

  // It crossed a real peer connection.
  await expect.poll(async () => { const s = await transportStats(bob.page); return s.succeededPairs > 0 && s.bytesReceived > 0 },
    { message: 'Bob: a working ICE pair with bytes received', timeout: 30_000 }).toBe(true)

  expect(errors).toEqual([])
  await alice.context.close()
  await bob.context.close()
  for (const dir of [aliceDir, bobDir]) rmSync(dir, { recursive: true, force: true })
})
