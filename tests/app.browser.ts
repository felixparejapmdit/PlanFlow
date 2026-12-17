import AxeBuilder from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { decode } from 'jpeg-js'
import { ALL_FORMATS, BufferSource, Input } from 'mediabunny'
import { layoutOf } from './labelledPlans.ts'

/** A spot on the plan, given as a share of its width and height. */
async function spot(page: Page, across: number, down: number): Promise<[number, number]> {
  const { x, y, width, height } = (await page.getByRole('application').boundingBox())!
  return [x + width * across, y + height * down]
}

async function tapPlan(page: Page, across: number, down: number) {
  await page.mouse.click(...(await spot(page, across, down)))
}

/** Saving takes a few hundredths of a second, so a test waits for it before it reloads the page. */
async function reloadOnceSaved(page: Page, roomsSaved: number) {
  const saved = () =>
    page.evaluate(
      () =>
        new Promise<number>((done) => {
          const opening = indexedDB.open('planflow')
          opening.onsuccess = () => {
            const all = opening.result.transaction('projects').objectStore('projects').getAll()
            all.onsuccess = () => {
              opening.result.close()
              done(all.result.reduce((sum, { rooms }) => sum + rooms.length, 0))
            }
          }
        }),
    )
  await expect.poll(saved).toBe(roomsSaved)
  await page.reload()
}

/** Opens the app with the bungalow already traced, or with parts of it changed. */
async function openTraced(page: Page, baseURL = '', change: object = {}) {
  await page.goto('.')
  const picture = new URL('samples/radford-bungalow.jpg', baseURL).pathname
  const record = { id: 'radford-bungalow', name: 'Three-bedroom bungalow', picture, ...layoutOf('radford-bungalow'), changed: 1, ...change }
  await page.evaluate((text) => {
    return new Promise((done) => {
      const opening = indexedDB.open('planflow')
      opening.onsuccess = () => {
        const saving = opening.result.transaction('projects', 'readwrite')
        saving.objectStore('projects').put(JSON.parse(text))
        saving.oncomplete = done
      }
    })
  }, JSON.stringify(record)) // which leaves out everything that's undefined
  await page.reload()
}

/** The bungalow with only its first room, which is much less work for a computer without a graphics card. */
const oneRoom = () => {
  const { rooms, openings } = layoutOf('radford-bungalow')
  return { rooms: rooms.slice(0, 1), openings: openings.filter(({ room }) => room === 1) }
}

/** How far across or down the plan an edge of room 1 is, in percent. */
const edge = (page: Page, side: string) => page.getByRole('slider', { name: `Room 1, ${side} edge` })
const position = async (slider: Locator) => Number(await slider.getAttribute('aria-valuenow'))

test('a tap finds a room, and the user approves or removes it', async ({ page }) => {
  await page.goto('.')
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await tapPlan(page, 0.127, 0.278)
  await expect(page.getByText('Room 1 found')).toBeVisible()
  await expect(page.getByRole('heading', { name: '1 room, 1 to check' })).toBeVisible()

  await tapPlan(page, 0.14, 0.35)
  await expect(page.getByText('Room 1 selected')).toBeVisible()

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

test('a wrong edge is dragged onto its wall, and stays there after a reload', async ({ page }) => {
  await page.goto('.')
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await tapPlan(page, 0.3, 0.3) // low in the bath, where the finder stops at a line inside the room
  expect(await position(edge(page, 'top'))).toBeCloseTo(25, 0)
  const approved = page.getByRole('checkbox', { name: 'Edges right for room 1' })
  await approved.check()

  await page.mouse.move(...(await spot(page, 0.32, 0.251)))
  await page.mouse.down()
  await page.mouse.move(...(await spot(page, 0.32, 0.118)), { steps: 5 })
  await page.mouse.up()
  expect(await position(edge(page, 'top'))).toBeCloseTo(11, 0)
  await expect(approved).not.toBeChecked()

  await reloadOnceSaved(page, 1)
  await expect(page.getByRole('heading', { name: '1 room, 1 to check' })).toBeVisible()
  await tapPlan(page, 0.32, 0.15)
  await expect(page.getByText('Room 1 selected')).toBeVisible()
  expect(await position(edge(page, 'top'))).toBeCloseTo(11, 0)
})

test('a tap beside an edge still finds the next room', async ({ page }) => {
  await page.goto('.')
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await tapPlan(page, 0.463, 0.383)
  await expect(edge(page, 'left')).toBeVisible()
  await tapPlan(page, 0.32, 0.209)
  await expect(page.getByRole('heading', { name: '2 rooms, 2 to check' })).toBeVisible()
})

test('doors and windows are found, corrected and kept', async ({ page }) => {
  await page.goto('.')
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await tapPlan(page, 0.127, 0.278)
  await expect(page.getByText('Room 1 found, with 2 doors and 2 windows')).toBeVisible()
  await page.getByLabel('Name of room 1').fill('Bedroom')
  await page.getByRole('button', { name: 'Check the doors and windows' }).click()
  await expect(page.getByRole('heading', { name: '4 openings, 4 to check' })).toBeVisible()

  await tapPlan(page, 0.11, 0.104) // the window in the top wall
  const window = page.getByRole('slider', { name: 'Window, Bedroom, top wall, right edge' })
  const before = await position(window)
  await window.focus()
  await page.keyboard.press('Shift+ArrowRight')
  expect(await position(window)).toBeGreaterThan(before + 1)
  await expect(page.getByRole('heading', { name: '4 openings, 3 to check' })).toBeVisible()

  await tapPlan(page, 0.11, 0.46) // a blank piece of the bottom wall
  await expect(page.getByText('Window added')).toBeVisible()
  await page.getByRole('combobox', { name: 'Kind of opening, Bedroom, bottom wall' }).selectOption('Door')
  await expect(page.getByRole('slider', { name: 'Door, Bedroom, bottom wall, left edge' })).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Doors and windows', exact: true }).click()
  await expect(page.getByRole('heading', { name: '5 openings, 3 to check' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Kind of opening, Bedroom, bottom wall' })).toHaveValue('door')
})

test('one typed size sets all the others', async ({ page }) => {
  await page.goto('.')
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await tapPlan(page, 0.127, 0.278)
  await tapPlan(page, 0.72, 0.568)
  await expect(page.getByRole('heading', { name: '2 rooms, 2 to check' })).toBeVisible()
  await page.getByRole('button', { name: 'Size', exact: true }).click()
  await expect(page.getByText('These sizes are a guess')).toBeVisible()
  await page.getByLabel('Sizes in').selectOption('feet')
  await page.getByLabel('Width of Room 2').fill('13')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Depth of Room 1')).toHaveValue(`11' 10"`) // the plan itself says 12 feet
  await page.getByLabel('Width of Room 2').fill('wide')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Type a size such as')).toBeVisible()
  await expect(page.getByLabel('Width of Room 2')).toHaveValue(`13' 0"`)

  await page.reload()
  await page.getByRole('button', { name: 'Size', exact: true }).click()
  await expect(page.getByLabel('Depth of Room 1')).toHaveValue(`11' 10"`)
})

test('changes can be undone one by one', async ({ page }) => {
  await page.goto('.')
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await tapPlan(page, 0.127, 0.278)
  await page.getByRole('checkbox', { name: 'Edges right for room 1' }).check()
  await page.getByRole('button', { name: 'Remove room 1' }).click()
  await expect(page.getByRole('heading', { name: /room/ })).toHaveCount(1) // only the title of the step
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('heading', { name: '1 room, all checked' })).toBeVisible()
  await page.keyboard.press('Control+z')
  await expect(page.getByRole('heading', { name: '1 room, 1 to check' })).toBeVisible()
  await page.keyboard.press('Control+z')
  await expect(page.getByRole('button', { name: 'Undo' })).toBeHidden()
})

test('a room the finder misses can be drawn by hand', async ({ page }) => {
  await page.goto('.')
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await tapPlan(page, 0.02, 0.3)
  await expect(page.getByText('No room found there')).toBeVisible()
  await page.getByRole('button', { name: 'Draw this room by hand' }).click()
  await expect(page.getByText('Room 1 added')).toBeVisible()
  await expect(edge(page, 'left')).toBeVisible()
})

test('a plan saved before doors and windows existed still opens', async ({ page, baseURL }) => {
  await openTraced(page, baseURL, { rooms: [{ id: 1, box: [57, 97, 322, 385], tap: [190, 240], approved: true }], openings: undefined })
  await expect(page.getByRole('heading', { name: '1 room, all checked' })).toBeVisible()
  await page.getByRole('button', { name: 'Check the doors and windows' }).click()
  await expect(page.getByRole('heading', { name: '4 openings, 4 to check' })).toBeVisible()
})

test('rooms can be found with the keyboard alone', async ({ page }) => {
  await page.goto('.')
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await page.getByRole('application').focus()
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.press('Shift+ArrowUp')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Room 1 found')).toBeVisible()

  await edge(page, 'left').focus()
  const before = await position(edge(page, 'left'))
  await page.keyboard.press('Shift+ArrowRight')
  expect(await position(edge(page, 'left'))).toBeGreaterThan(before + 1)
  await page.keyboard.press('ArrowUp') // the left edge can't go up, so this does nothing
  expect(await position(edge(page, 'left'))).toBeLessThan(before + 3)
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

test("a user's own plan is still there after a reload, until they remove it", async ({ page }) => {
  await page.goto('.')
  await page.getByLabel('Add your own plan').setInputFiles('public/samples/gordon-two-bedrooms.jpg')
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await tapPlan(page, 0.213, 0.252)
  await expect(page.getByText('Room 1 found')).toBeVisible()

  await reloadOnceSaved(page, 1)
  await expect(page.getByRole('heading', { name: '1 room, 1 to check' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Floor plan: gordon-two-bedrooms' })).toBeVisible()
  await page.getByRole('button', { name: 'Plan', exact: true }).click()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Remove gordon-two-bedrooms' }).click()
  await expect(page.getByRole('radio', { name: 'Three-bedroom bungalow' })).toBeChecked()

  await reloadOnceSaved(page, 0)
  await expect(page.getByRole('radio', { name: 'Three-bedroom bungalow' })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'gordon-two-bedrooms' })).toBeHidden()
})

test("a user's own picture can be cropped and turned", async ({ page }) => {
  const shape = () => page.getByRole('img', { name: 'Floor plan' }).evaluate((plan: HTMLImageElement) => plan.naturalWidth / plan.naturalHeight)
  await page.goto('.')
  await page.getByLabel('Add your own plan').setInputFiles('public/samples/gordon-two-bedrooms.jpg')
  await page.getByRole('button', { name: 'Crop and straighten' }).click()
  for (const corner of ['Bottom left', 'Bottom right']) {
    await page.getByRole('button', { name: `${corner} corner` }).focus()
    for (let i = 0; i < 9; i++) await page.keyboard.press('Shift+ArrowUp')
  }
  await page.getByRole('button', { name: 'Use this part' }).click()
  await expect.poll(shape).toBeCloseTo(1500 * 0.9 / (1585 * 0.45), 1)
  await page.getByRole('button', { name: 'Turn' }).click()
  await expect.poll(shape).toBeCloseTo((1585 * 0.45) / (1500 * 0.9), 1)
  await page.reload()
  await expect.poll(shape).toBeCloseTo((1585 * 0.45) / (1500 * 0.9), 1)
})

test('the app keeps working, and says so, when the device is full', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...entry) {
      const request = put.apply(this, entry)
      this.transaction.abort() // what a browser does when there's no space left
      return request
    }
  })
  await page.goto('.')
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await tapPlan(page, 0.127, 0.278)
  await expect(page.getByText('Room 1 found')).toBeVisible()
  await expect(page.getByRole('alert')).toContainText("can't save on this device")
})

test('the app opens when the browser blocks its storage', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { get: () => { throw new Error('blocked') } }))
  await page.goto('.')
  await expect(page.getByRole('alert')).toContainText("can't save on this device")
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await tapPlan(page, 0.127, 0.278)
  await expect(page.getByText('Room 1 found')).toBeVisible()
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

test('the house is built, and the guided walk plays', async ({ page, baseURL }) => {
  await openTraced(page, baseURL)
  await page.getByRole('button', { name: 'Walk', exact: true }).click()
  await expect(page.getByRole('application', { name: 'The house in 3D, from above' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '60 seconds, 7 stops' })).toBeVisible()
  await expect(page.getByText('Working out the daylight')).toBeHidden({ timeout: 60_000 })

  const time = page.getByRole('slider', { name: 'Place in the walk' })
  await page.getByRole('button', { name: 'Play the walk' }).click()
  await expect.poll(async () => Number(await time.inputValue()), { timeout: 30_000 }).toBeGreaterThan(10)
  await page.getByRole('button', { name: 'Pause' }).click()
  await expect(page.getByRole('application', { name: 'The house in 3D, from inside' })).toBeVisible()

  await page.getByRole('button', { name: 'kitchen', exact: true }).click()
  await expect(time).toHaveAttribute('aria-valuetext', /kitchen/)
})

test('the stops of the walk can be changed, and stay changed', async ({ page, baseURL }) => {
  const stops = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: /^Visit/ }) })
  await openTraced(page, baseURL)
  await page.getByRole('button', { name: 'Walk', exact: true }).click()
  await page.getByRole('button', { name: 'Visit kitchen earlier' }).click()
  await expect(stops.nth(3)).toContainText('kitchen')
  await page.getByRole('button', { name: 'Take library out of the walk' }).click()
  await page.getByRole('button', { name: 'hall', exact: true }).click()
  await expect(stops.nth(6)).toContainText('hall')

  const stop = page.getByRole('button', { name: /^Stop 1, living/ })
  await stop.focus() // which can scroll the page
  const before = await stop.boundingBox()
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp')
  await expect(page.getByText('Stop 1 moved.')).toBeVisible()
  expect((await stop.boundingBox())!.y).toBeLessThan(before!.y - 5)

  await page.reload()
  await page.getByRole('button', { name: 'Walk', exact: true }).click()
  await expect(stops.nth(6)).toContainText('hall')
  await page.getByRole('button', { name: 'Plan it again' }).click()
  await expect(stops.nth(6)).toContainText('library')
})

test('a room without a door says so, and a plan without rooms has no house', async ({ page, baseURL }) => {
  const { openings } = layoutOf('radford-bungalow')
  await openTraced(page, baseURL, { openings: openings.filter(({ kind }) => kind === 'window'), walk: [{ room: 1 }, { room: 2 }] })
  await page.getByRole('button', { name: 'Walk', exact: true }).click()
  await expect(page.getByText('No way in. Add a door or gap in Check, or clear the way in Style.')).toHaveCount(1)
  await page.getByRole('button', { name: 'Plan', exact: true }).click()
  await page.getByText('House with two porches').click()
  await page.getByRole('button', { name: 'Walk', exact: true }).click()
  await expect(page.getByRole('heading', { name: "There's no house yet" })).toBeVisible()
})

test('a room gets a style and other furniture, keeps them, and is saved as a picture', async ({ page, baseURL }) => {
  await openTraced(page, baseURL, oneRoom())
  await page.getByRole('button', { name: 'Style', exact: true }).click()
  await page.getByRole('button', { name: 'Modern' }).click()
  const bed = page.getByRole('button', { name: /^Double bed/ })
  const before = await bed.boundingBox()
  await bed.press('ArrowRight')
  await expect(page.getByText('Double bed moved.')).toBeVisible()
  expect((await bed.boundingBox())!.x).toBeGreaterThan(before!.x + 2)
  await page.getByLabel('Piece to add').selectOption('Armchair')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByRole('button', { name: 'Turn' }).click()
  await expect(page.getByText('Armchair turned.')).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Style', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Modern' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: /^Armchair/ })).toHaveCount(1)

  await page.getByLabel('Compare styles').selectOption('Next to Plain')
  const line = page.getByRole('slider', { name: 'Modern to the left of this line, Plain to the right' })
  await line.press('ArrowLeft')
  await expect(line).toHaveAttribute('aria-valuenow', '45')

  await page.getByLabel('Shape of the picture').selectOption('Square')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save picture' }).click()])
  expect(download.suggestedFilename()).toMatch(/^Three-bedroom[ _]bungalow,[ _]first[ _]bedroom\.jpg$/)
  const { width, height, data } = decode(await readFile(await download.path()), { useTArray: true })
  expect([width, height]).toEqual([2160, 2160])
  const darkest = (x: number, y: number) => Math.min(...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 3))
  expect(darkest(40, 810)).toBeGreaterThan(240) // the corner with the label is white
  expect(darkest(1400, 1800)).toBeLessThan(235) // and the room under it isn't
})

test('the walk becomes a video with the plan and the label in it', async ({ page, baseURL, browserName }) => {
  test.setTimeout(300_000)
  await openTraced(page, baseURL, oneRoom())
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await page.getByRole('button', { name: 'Square' }).click()
  const make = page.getByRole('button', { name: 'Make the video' })
  if (!(await page.evaluate(() => 'VideoEncoder' in window))) {
    await expect(page.getByText("This browser can't make videos")).toBeVisible()
    return expect(make).toBeDisabled()
  }
  await expect(make).toBeEnabled({ timeout: 60_000 })
  await make.click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await make.click()
  await expect(page.getByText(/^Frame \d+ of \d+/)).toBeVisible()
  const frames = Number(await page.getByRole('progressbar', { name: 'Making the video' }).getAttribute('max'))
  const save = page.getByRole('link', { name: 'Save the video' })
  await expect(save).toBeVisible({ timeout: 200_000 })

  // The corner with the label is white, and the house under it isn't. Safari's engine on Linux doesn't always play videos.
  if (browserName === 'chromium') {
    const colours = await page.getByLabel('The video: Three-bedroom bungalow').evaluate(async (video: HTMLVideoElement) => {
      while (!video.readyState) await new Promise((done) => setTimeout(done, 50))
      await new Promise((done) => {
        video.onseeked = done
        video.currentTime = 5
      })
      const canvas = new OffscreenCanvas(video.videoWidth, video.videoHeight)
      const context = canvas.getContext('2d')!
      context.drawImage(video, 0, 0)
      return [[20, 405], [700, 900]].map(([x, y]) => [...context.getImageData((x * canvas.width) / 1080, (y * canvas.height) / 1080, 1, 1).data])
    })
    expect(Math.min(...colours[0])).toBeGreaterThan(240)
    expect(Math.min(...colours[1])).toBeLessThan(235)
  }

  const [download] = await Promise.all([page.waitForEvent('download'), save.click()])
  expect(download.suggestedFilename()).toMatch(/^Three-bedroom[ _]bungalow[ _]walkthrough\.mp4$/) // Safari on Linux leaves no spaces
  const input = new Input({ source: new BufferSource(await readFile(await download.path())), formats: ALL_FORMATS })
  const track = (await input.getPrimaryVideoTrack())!
  expect((await track.computePacketStats()).packetCount).toBe(frames)
  expect(await input.computeDuration()).toBeCloseTo(frames / 30, 1)
  expect(await input.getMetadataTags()).toMatchObject({ title: 'Three-bedroom bungalow', comment: 'Computer-generated 3D view' })
})

test('the house is saved as a 3D file, with a camera that takes the walk', async ({ page, baseURL }) => {
  test.setTimeout(120_000)
  await openTraced(page, baseURL, oneRoom())
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const save = page.getByRole('button', { name: 'Save the 3D file' })
  await expect(save).toBeEnabled({ timeout: 60_000 })
  const [download] = await Promise.all([page.waitForEvent('download'), save.click()])
  expect(download.suggestedFilename()).toMatch(/^Three-bedroom[ _]bungalow\.glb$/)
  await expect(page.getByText(/^3D file saved: \d+ MB\.$/)).toBeVisible()

  // A GLB file starts with 12 bytes about itself, then the length of its JSON part, its type, and the JSON.
  const file = await readFile(await download.path())
  const { scenes, nodes, animations, accessors, images } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString())
  expect(scenes[0]).toMatchObject({ name: 'Three-bedroom bungalow', extras: { label: 'Computer-generated 3D view' } })
  const node = (name: string) => nodes.find((one: { name: string }) => one.name === name)
  expect(['House', 'Sun', 'Plan', 'Marker'].filter((name) => !node(name))).toEqual([])
  const walk = node('Walk')
  expect(walk.camera).toBeDefined()
  expect(walk.extras).toMatchObject({ width: 1080, height: 1920, fps: 30 })
  expect(walk.children.map((child: number) => nodes[child].name)).toContain('Card')
  const [{ channels, samplers }] = animations
  expect(channels.length).toBe(3)
  expect(accessors[samplers[0].input].count).toBeGreaterThan(30)
  expect(images.map(({ mimeType }: { mimeType: string }) => mimeType)).toContain('image/jpeg')
})

test('a project file opens again as a new plan, which can be renamed and copied', async ({ page, baseURL }) => {
  test.setTimeout(120_000)
  await openTraced(page, baseURL, oneRoom())
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save the project file' }).click()])
  expect(download.suggestedFilename()).toMatch(/^Three-bedroom[ _]bungalow\.planflow\.json$/)
  const text = await readFile(await download.path(), 'utf8')

  await page.getByRole('button', { name: 'Plan', exact: true }).click()
  const add = page.getByLabel('Add your own plan')
  await add.setInputFiles({ name: 'half.planflow.json', mimeType: 'application/json', buffer: Buffer.from(text.slice(0, 1000)) })
  await expect(page.getByRole('alert')).toHaveText('This project file is damaged: part of it is missing.')
  await add.setInputFiles({ name: 'whole.planflow.json', mimeType: 'application/json', buffer: Buffer.from(text) })
  const name = page.getByRole('textbox', { name: 'Name on pictures and videos' })
  await expect(name).toHaveValue('Three-bedroom bungalow')
  await name.fill('Bungalow, first try')
  await name.press('Enter')
  await expect(page.getByRole('radio', { name: 'Bungalow, first try', exact: true })).toBeChecked()

  await page.getByRole('button', { name: 'Make a copy to try changes on' }).click()
  await expect(page.getByRole('radio', { name: 'Copy of Bungalow, first try' })).toBeChecked()
  await page.getByRole('button', { name: 'Check the rooms' }).click()
  await expect(page.getByText('1 room, all checked')).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Name of room 1' })).toHaveValue('first bedroom')
})

test('every step passes an accessibility scan, in the light and the dark theme', async ({ page, baseURL }) => {
  test.setTimeout(240_000)
  await openTraced(page, baseURL, oneRoom())
  const found: string[] = []
  const scan = async (where: string) => {
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    found.push(...violations.map(({ id, nodes }) => `${where}: ${id} at ${nodes.map(({ target }) => target.join(' ')).join(', ')}`))
  }
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme })
    for (const step of ['Plan', 'Check', 'Walk', 'Style', 'Export']) {
      await page.getByRole('button', { name: step, exact: true }).click()
      await expect(page.getByRole('heading', { level: 1 }).or(page.getByRole('heading', { level: 2 })).first()).toBeVisible()
      await scan(`${step}, ${theme}`)
    }
    await page.getByRole('button', { name: 'Check', exact: true }).click()
    for (const stage of ['Doors and windows', 'Size']) {
      await page.getByRole('button', { name: stage, exact: true }).click()
      await scan(`${stage}, ${theme}`)
    }
  }
  expect(found).toEqual([])
})
