/**
 * Platform check: does a BrowserContext really isolate what GenosDB stores? Playwright documents isolation
 * for cookies, localStorage, sessionStorage and IndexedDB, not for OPFS — where the graph lives. Asserted
 * here on every engine rather than believed, so a browser update that changes it fails loudly.
 */
import { expect, test } from '@playwright/test'

const writeOpfs = (page, name, contents) => page.evaluate(async ([fileName, body]) => {
  const root = await navigator.storage.getDirectory()
  const handle = await root.getFileHandle(fileName, { create: true })
  const writable = await handle.createWritable()
  await writable.write(body)
  await writable.close()
}, [name, contents])

const readOpfs = (page, name) => page.evaluate(async fileName => {
  const root = await navigator.storage.getDirectory()
  try { return await (await (await root.getFileHandle(fileName)).getFile()).text() } catch { return null }
}, name)

test('OPFS and localStorage do not cross between contexts', async ({ browser }) => {
  const a = await browser.newContext(), b = await browser.newContext()
  const pageA = await a.newPage(), pageB = await b.newPage()
  await pageA.goto('./?room=isolation-probe'); await pageB.goto('./?room=isolation-probe')
  await writeOpfs(pageA, 'probe.bin', 'peer-a')
  await pageA.evaluate(() => localStorage.setItem('probe', 'peer-a'))
  expect(await readOpfs(pageB, 'probe.bin')).toBeNull()
  expect(await pageB.evaluate(() => localStorage.getItem('probe'))).toBeNull()
  expect(await readOpfs(pageA, 'probe.bin')).toBe('peer-a')   // the control: the read is real
  await a.close(); await b.close()
})

test('two tabs of one context DO share storage — why tabs are not peers', async ({ browser }) => {
  const context = await browser.newContext()
  const tab1 = await context.newPage(), tab2 = await context.newPage()
  await tab1.goto('./?room=isolation-probe'); await tab2.goto('./?room=isolation-probe')
  await writeOpfs(tab1, 'shared.bin', 'tab-1')
  expect(await readOpfs(tab2, 'shared.bin')).toBe('tab-1')
  await context.close()
})
