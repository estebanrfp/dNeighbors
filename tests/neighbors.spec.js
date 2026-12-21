// End-to-end: every peer in its own BrowserContext (own OPFS, localStorage, IndexedDB), every run in its own room.
import { test, expect } from '@playwright/test'
import { ADMIN, BOB, LOADED, RUN, kpi, motionOf, nav, openDwelling, openPeer, roleOf } from './peers.js'

const room = `test-${RUN}`

/** Text nodes that read as a value the code never meant to show: what the DOM prints for null, false or undefined. */
const strayText = page => page.locator('#content').evaluate(root => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const found = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (/^(null|false|undefined|NaN)$/.test(node.textContent.trim())) found.push(node.parentElement.id || node.parentElement.className)
  return found
})
const overlaps = (x, y) => x.x < y.x + y.width && y.x < x.x + x.width && x.y < y.y + y.height && y.y < x.y + x.height

test('a community: fees by share, payments, queries, votes, suppliers, 3D, and a second device in real time', async ({ browser }) => {
  const errors = []
  const { context: contextA, page: a } = await openPeer(browser, ADMIN, room, errors, 'A')
  await expect(roleOf(a)).toHaveText('administrator')
  await a.getByRole('button', { name: 'Load sample building' }).click()
  await expect(a.locator('#status-left')).toContainText(LOADED)
  await expect(kpi(a, 'In arrears')).toHaveText('3')
  // Arrears and due told apart, and the cash explained from where the year started
  await expect(a.locator('.kpi', { hasText: 'In arrears' })).toContainText('two fees or more behind · 1 more due')
  await expect(a.locator('#view-overview .panel-foot')).toHaveText('Due: behind by less than two monthly fees. In arrears: two or more.')
  await expect(a.locator('.kpi', { hasText: 'Cash' })).toContainText('at the start of the year')
  // No branch that shows nothing prints its null
  expect(await strayText(a)).toEqual([])

  // Fees by share, worked out by hand: a flat with a garage pays General 66 + Lift 25 + Garage 20
  expect(await (await openDwelling(a, '1A')).fact('fee').textContent()).toBe('€111.00')
  expect(await (await openDwelling(a, '4A')).fact('fee').textContent()).toBe('€91.00')
  expect(await (await openDwelling(a, 'Shop 1')).fact('fee').textContent()).toBe('€90.00')
  // The shares add up to the whole building, exactly
  await expect(a.locator('#dwellings-total')).toHaveText('22 of 22 dwellings · the whole building 100 %')

  // 2B owes four months and two levy instalments: 4 × 111 + 2 × 88
  const twoB = await openDwelling(a, '2B')
  await expect(twoB.fact('balance')).toHaveText('-€620.00')
  await expect(twoB.fact('status')).toHaveText('in arrears')
  await a.locator('#dwelling-detail').getByRole('button', { name: 'Record payment' }).click()
  await expect(a.locator('#payment-modal input[name="amount"]')).toHaveValue('620')
  // Enter in a field submits the form: Cancel is never the dialog's default button
  await a.locator('#payment-modal input[name="amount"]').press('Enter')
  await expect(twoB.fact('balance')).toHaveText('€0.00')
  await expect(twoB.fact('status')).toHaveText('up to date')
  await nav(a, 'overview')
  await expect(kpi(a, 'In arrears')).toHaveText('2')

  // Search ($text, $like, $or) and a cost group by its graph ($edge)
  await nav(a, 'dwellings')
  await a.fill('#dwelling-search', 'moore')
  await expect(a.locator('#dwelling-list li')).toHaveCount(1)
  await expect(a.locator('#dwelling-list li')).toContainText('3A')
  await a.fill('#dwelling-search', 'shop')
  await expect(a.locator('#dwelling-list li')).toHaveCount(2)
  await a.fill('#dwelling-search', '')
  await a.locator('#group-chips').getByRole('button', { name: 'Garage' }).click()
  await expect(a.locator('#dwellings-total')).toHaveText('10 of 22 dwellings · the whole building 100 %')

  // Expenses of one group ($in) over the year ($between)
  await nav(a, 'treasury')
  await a.locator('#view-treasury .chips').getByRole('button', { name: 'Lift', exact: true }).click()
  const expenses = a.locator('#view-treasury tbody')
  await expect(expenses).toContainText('Lift maintenance')
  await expect(expenses).not.toContainText('Cleaning')

  // The levy passed at the last meeting by 15 to 3, two abstaining, two absent
  await nav(a, 'meetings')
  const facade = motionOf(a, 'Repair the facade')
  await expect(facade.locator('.tally')).toHaveAttribute('data-tally', '15/3/2')
  await expect(facade.locator('.pill')).toHaveText('passed')
  await expect(motionOf(a, 'Install solar panels').locator('.pill')).toHaveText('open')
  // The administrator holds no dwelling: the motion says why there is no ballot, and what its rule is measured against
  const hall = motionOf(a, 'Repaint the entrance hall')
  await expect(hall.locator('.ballot-note')).toContainText('never by an office')
  await expect(hall).toContainText('Measured against the dwellings that vote')

  // Suppliers: $near within 15 km, by trade, then farther
  await nav(a, 'suppliers')
  const found = a.locator('#view-suppliers .panel-head h3', { hasText: 'found' })
  await expect(found).toHaveText('9 found')
  await a.locator('#view-suppliers select[aria-label="Trade"]').selectOption('solar')
  await expect(found).toHaveText('1 found')
  await a.locator('#view-suppliers input[type="range"]').fill('40')
  await expect(found).toHaveText('2 found')
  await expect(a.locator('#view-suppliers')).toContainText('Eastfield Roofs & Solar')

  // The building in WebGPU: a box per dwelling, coloured by a motion's votes
  await nav(a, 'building')
  await expect.poll(() => a.evaluate(() => window.neighbors.building.state), { timeout: 20_000 }).toMatchObject({ gpu: true, fallback: false, boxes: 22, risen: true })
  // A chip carries a motion's short name; the heading gives its full title
  await a.locator('#building-chips').getByRole('button', { name: 'Repair the facade', exact: true }).click()
  await expect(a.locator('#stage-sub')).toHaveText(/^Repair the facade: a levy of €12,000/)
  await expect(a.locator('#building-legend')).toContainText('Yes · 15')
  await expect(a.locator('#building-legend')).toContainText('Did pass')
  // Every label sits on its own dwelling: a click where it reads selects the dwelling it names
  const labels = await a.locator('#labels span.on').evaluateAll(spans => spans.map(span => {
    const r = span.getBoundingClientRect()
    return { code: span.textContent, x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height }
  }))
  expect(labels).toHaveLength(22)
  // Turned edge-on, the labels step aside rather than pile up; the reset button brings back the front
  const stage = await a.locator('#gpu').boundingBox()
  await a.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2)
  await a.mouse.down()
  await a.mouse.move(stage.x + stage.width / 2 - 230, stage.y + stage.height / 2, { steps: 12 })
  await a.mouse.up()
  await expect(a.locator('#labels span.on')).toHaveCount(0)
  await a.getByRole('button', { name: 'Reset view' }).click()
  await expect(a.locator('#labels span.on')).toHaveCount(22)
  for (const { code, x, y, h } of labels) for (const dy of [-h / 2 + 1, 0, h / 2 - 1]) {
    await a.mouse.click(x, y + dy)
    await expect(a.locator('#building-info h3'), `${code} at ${dy}`).toHaveText(new RegExp(`^${code} ·`))
  }
  // Every sample motion's chip carries a clean short name
  const chips = a.locator('#building-chips .chip')
  expect((await chips.allTextContents()).filter(text => text.includes('…'))).toEqual([])
  await expect(chips.filter({ hasText: /^Roof antenna$/ })).toHaveCount(1)
  // In a narrow window, a motion's longer legend and the hint never cover each other
  await a.setViewportSize({ width: 1024, height: 768 })
  for (let i = 0; i < await chips.count(); i++) {
    await chips.nth(i).click()
    const [legend, hint] = [await a.locator('#building-legend').boundingBox(), await a.locator('#stage-hint').boundingBox()]
    expect(overlaps(legend, hint), `chip ${i}`).toBe(false)
  }
  await a.setViewportSize({ width: 1400, height: 860 })

  // A second device sees a notice the moment it is posted
  const { context: contextB, page: b } = await openPeer(browser, BOB, room, errors, 'B')
  await expect(b.locator('#status-left')).toContainText('255 payments', { timeout: 90_000 })
  await nav(b, 'board')
  await nav(a, 'board')
  await a.getByRole('button', { name: 'Post notice' }).click()
  await a.fill('#notice-modal input[name="title"]', 'Lift out of service on Monday')
  await a.fill('#notice-modal textarea[name="body"]', 'Summit Lifts replaces the door sensor from 9:00.')
  await a.locator('#notice-modal').getByRole('button', { name: 'Post' }).click()
  await expect(b.locator('#view-board')).toContainText('Lift out of service on Monday', { timeout: 60_000 })

  // Where WebGPU is missing, the building is a facade of the same dwellings
  const contextC = await browser.newContext()
  const c = await contextC.newPage()
  await c.goto(`./?room=${room}&gpu=0#building`)
  await expect(c.locator('#identity-modal')).toBeVisible()
  // The door has a visible way out: look around as a guest
  await c.locator('#identity-modal').getByRole('button', { name: 'Close' }).click()
  await expect(c.locator('#identity-modal')).toBeHidden()
  await expect(c.locator('#status-left')).toContainText('255 payments', { timeout: 90_000 })
  await expect(c.locator('#facade .unit')).toHaveCount(22)
  // Read without an identity, the Overview shows no waiting notice, and no null in its place
  await nav(c, 'overview')
  await expect(c.locator('#view-overview .kpis')).toBeVisible()
  await expect(c.locator('#view-overview [data-guest-wait]')).toHaveCount(0)
  expect(await strayText(c)).toEqual([])

  expect(errors).toEqual([])
  for (const context of [contextA, contextB, contextC]) await context.close()
})
