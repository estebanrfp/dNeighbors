/**
 * Ground truth for a peer-to-peer app: what one device writes reaches another over a real WebRTC
 * connection (not shared storage), and a device cut off from the network keeps working and converges
 * when it returns. Two devices of one person — the administrator's laptop and phone — each in its own
 * BrowserContext, in a room of this run's own.
 */
import { test, expect } from '@playwright/test'
import { ADMIN, RUN, nav, watchErrors } from './peers.js'
import { observePeerConnections, transportStats } from './webrtc.js'

/** A device whose peer connections are observed from before its first script. */
const device = async (browser, room, tag, errors) => {
  const context = await browser.newContext()
  await observePeerConnections(context)
  const page = await context.newPage()
  watchErrors(page, tag, errors)
  await page.goto(`./?room=${room}`)
  const door = page.locator('#identity-modal')
  await door.getByRole('button', { name: ADMIN.button }).click()
  await expect(door).toBeHidden()
  await nav(page, 'board')
  return { context, page }
}

/** A notice posted through the board's own dialog. */
const post = async (page, title) => {
  await page.getByRole('button', { name: 'Post notice' }).click()
  const dialog = page.locator('#notice-modal')
  await dialog.locator('input[name="title"]').fill(title)
  await dialog.locator('textarea[name="body"]').fill('Posted by the P2P audit.')
  await dialog.getByRole('button', { name: 'Post' }).click()
  await expect(dialog).toBeHidden()
}
const board = page => page.locator('#view-board')

test('a notice crosses a real peer connection, and writes made offline converge', async ({ browser }) => {
  const room = `p2p-${RUN}`, errors = []
  const a = await device(browser, room, 'A', errors)
  const b = await device(browser, room, 'B', errors)

  // The state first, through the other device's screen…
  await post(a.page, `Before ${RUN}`)
  await expect(board(b.page)).toContainText(`Before ${RUN}`, { timeout: 90_000 })
  // …then the transport that carried it
  // (polled: GenosRTC may replace the connection that carried the data, and a pair being renegotiated
  // reports nothing succeeded for a moment)
  for (const [tag, page] of [['A', a.page], ['B', b.page]]) {
    await expect.poll(async () => { const s = await transportStats(page); return s.succeededPairs > 0 && s.bytesSent > 0 && s.bytesReceived > 0 && s.dataChannelsOpen > 0 },
      { message: `${tag}: ICE selected a working pair, bytes both ways, a channel open`, timeout: 30_000 }).toBe(true)
  }

  // Offline: B keeps working, A keeps going, and both end up with both
  await b.context.setOffline(true)
  await post(b.page, `Offline ${RUN}`)
  await expect(board(b.page)).toContainText(`Offline ${RUN}`)
  await post(a.page, `Meanwhile ${RUN}`)
  await b.context.setOffline(false)
  for (const page of [a.page, b.page]) for (const title of [`Offline ${RUN}`, `Meanwhile ${RUN}`]) {
    await expect(board(page)).toContainText(title, { timeout: 120_000 })
  }

  expect(errors).toEqual([])
  for (const { context } of [a, b]) await context.close()
})
