import { expect, test, type Page } from '@playwright/test'

/** Taps the plan at a spot given as a share of its width and height. */
async function tapPlan(page: Page, across: number, down: number) {
  const plan = page.getByRole('application')
  const { width, height } = (await plan.boundingBox())!
  await plan.click({ position: { x: width * across, y: height * down } })
}

test('a tap finds a room, and the user approves or removes it', async ({ page }) => {
  await page.goto('.')
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await tapPlan(page, 0.127, 0.278)
  await expect(page.getByText('Room 1 found')).toBeVisible()
  await expect(page.getByRole('heading', { name: '1 room, 1 to check' })).toBeVisible()

  await tapPlan(page, 0.14, 0.35)
  await expect(page.getByText('That is room 1 again')).toBeVisible()

  await page.getByRole('checkbox', { name: 'Edges right for room 1' }).check()
  await expect(page.getByRole('heading', { name: '1 room, all checked' })).toBeVisible()
  await page.getByRole('button', { name: 'Remove room 1' }).click()
  await expect(page.getByRole('heading', { name: /1 room/ })).toBeHidden()
})

test('two quick taps become two rooms', async ({ page }) => {
  await page.goto('.')
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await page.getByRole('application').evaluate((plan) => {
    const { left, top, width, height } = plan.getBoundingClientRect()
    for (const [across, down] of [[0.127, 0.278], [0.463, 0.383]]) {
      const spot = { bubbles: true, clientX: left + width * across, clientY: top + height * down }
      plan.dispatchEvent(new MouseEvent('click', spot))
    }
  })
  await expect(page.getByRole('heading', { name: '2 rooms, 2 to check' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Edges right for room 2' })).toBeVisible()
})

test('rooms can be found with the keyboard alone', async ({ page }) => {
  await page.goto('.')
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await page.getByRole('application').focus()
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.press('Shift+ArrowUp')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Room 1 found')).toBeVisible()
})

test("a user's own plan opens, and nothing leaves the device", async ({ page, baseURL }) => {
  const requests: string[] = []
  page.on('request', (request) => requests.push(`${request.method()} ${request.url()}`))
  await page.goto('.')
  await page.getByLabel('Add your own plan').setInputFiles('public/samples/gordon-two-bedrooms.jpg')
  await expect(page.getByRole('radio', { name: 'gordon-two-bedrooms' })).toBeChecked()
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await tapPlan(page, 0.213, 0.252)
  await expect(page.getByText('Room 1 found')).toBeVisible()

  const outside = requests.filter((request) => !request.startsWith(`GET ${baseURL}`) && !request.includes(' blob:'))
  expect(outside).toEqual([])

  const blockedBy = await page.evaluate(() => {
    const blocked = new Promise<string>((done) => {
      document.addEventListener('securitypolicyviolation', (event) => done(event.effectiveDirective), { once: true })
    })
    fetch('https://example.com/').catch(() => {})
    return blocked
  })
  expect(blockedBy).toBe('connect-src')
})

test('switching plans keeps the rooms already tapped', async ({ page }) => {
  await page.goto('.')
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await tapPlan(page, 0.127, 0.278)
  await expect(page.getByText('Room 1 found')).toBeVisible()
  await page.getByRole('button', { name: 'Plan', exact: true }).click()
  await page.getByText('House with two porches').click()
  await page.getByText('Three-bedroom bungalow').click()
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await expect(page.getByRole('heading', { name: '1 room, 1 to check' })).toBeVisible()
})

test('a file that is not a picture gets a clear message', async ({ page }) => {
  await page.goto('.')
  const file = { name: 'notes.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a picture') }
  await page.getByLabel('Add your own plan').setInputFiles(file)
  await expect(page.getByRole('alert')).toContainText('Choose a JPG or PNG picture')
  await expect(page.getByRole('button', { name: 'Check the rooms' })).toBeDisabled()
})

test('the app opens and finds rooms without a connection', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', "Playwright can't take Safari offline with a stored copy")
  await page.goto('.')
  await expect(page.getByText('PlanFlow now works offline too')).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await page.getByText('Small two-bedroom house').click()
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await tapPlan(page, 0.213, 0.252)
  await expect(page.getByText('Room 1 found')).toBeVisible()
})
