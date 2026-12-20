import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { demo } from './demo'

const NOW = new Date('2026-12-20T10:00:00+05:30')
const errors: string[] = []

test.beforeEach(async ({ page }) => {
  errors.length = 0
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.clock.setFixedTime(NOW)
  await page.goto('/')
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
})
test.afterEach(() => expect(errors).toEqual([]))

const sheet = (page: Page) => page.getByRole('dialog')
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).click()
const settings = (page: Page) => page.goto('/settings')

async function pickDark(page: Page) {
  await settings(page)
  await page.getByRole('button', { name: 'dark', exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
}

async function capture(page: Page, text: string) {
  await page.getByRole('button', { name: 'Quick capture' }).click()
  await expect(sheet(page).getByRole('textbox', { name: 'Capture' })).toBeFocused()
  await sheet(page).getByRole('textbox', { name: 'Capture' }).fill(text)
}
async function addMoney(page: Page, amount = '5000') {
  await tab(page, 'Money')
  await page.getByLabel('Amount (₹)').fill(amount)
  await page.locator('form').getByRole('button', { name: 'Add money' }).click()
}
async function dailyLimit(page: Page) {
  await page.getByRole('button', { name: 'Set a daily limit' }).click()
  await sheet(page).getByLabel('From (empty = today)').fill('2026-12-15')
  await sheet(page).getByLabel('Until').fill('2027-01-09')
  await sheet(page).getByRole('button', { name: 'Save daily limit' }).click()
}
async function seed(page: Page) {
  await page.goto('/settings/import')
  await page.locator('input[type=file]').setInputFiles({ name: 'demo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(demo)) })
  page.once('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: 'Replace all' }).click()
  await page.getByRole('button', { name: 'Restore backup' }).click()
  await expect(page.getByRole('status').last()).toContainText('Restored')
}

const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), page.url()).toBeLessThanOrEqual(0)

async function axe(page: Page) {
  const result = await new AxeBuilder({ page }).analyze()
  const serious = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(serious.map((v) => `${page.url()} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

/** Every control must offer a 44px target (a checkbox or radio may rely on its label). */
async function tapTargets(page: Page) {
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, a[href], input:not([type=file]), select, textarea, summary')]
      .map((el) => (el instanceof HTMLInputElement && el.type === 'checkbox' ? (el.closest('label') ?? el) : el))
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5)
      })
      .map((el) => `${el.tagName} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`),
  )
  expect(small, page.url()).toEqual([])
}

test('first launch shows empty states on every tab', async ({ page }) => {
  await expect(page.getByTestId('hero')).toContainText('Add your money')
  await expect(page.getByText('Nothing due today')).toBeVisible()
  await tab(page, 'Notes')
  await expect(page.getByText('Your notes live here')).toBeVisible()
  await tab(page, 'Tasks')
  await expect(page.getByText('Nothing planned for today')).toBeVisible()
  await tab(page, 'Trips')
  await expect(page.getByText('Plan your first trip')).toBeVisible()
  await page.goto('/notes/inbox')
  await expect(page.getByText('All sorted')).toBeVisible()
})

test('quick capture 250 lunch becomes an expense and updates money', async ({ page }) => {
  await addMoney(page)
  await dailyLimit(page)
  await expect(page.getByTestId('hero-amount')).toHaveText('₹238')
  await capture(page, '250 lunch')
  await sheet(page).getByRole('button', { name: /Looks like an expense · ₹250 · lunch/ }).click()
  await sheet(page).getByRole('button', { name: 'Add expense' }).click()
  await expect(sheet(page)).toBeHidden()
  await expect(page.getByTestId('hero')).toContainText("Over today's limit by")
  await expect(page.getByTestId('hero-amount')).toHaveText('₹12')

  await page.getByRole('button', { name: 'Delete lunch' }).click()
  await expect(page.getByTestId('hero-amount')).toHaveText('₹238')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByTestId('hero-amount')).toHaveText('₹12')
  await page.getByRole('button', { name: /^Edit lunch/ }).click()
  await sheet(page).getByLabel('Amount (₹)').fill('100')
  await sheet(page).getByRole('button', { name: 'Save changes' }).click()
  await page.reload()
  await expect(page.getByTestId('hero-amount')).toHaveText('₹138')
  await expect(page.getByTestId('per-day')).toHaveText('₹245')
})

test('no preset dates: the daily limit appears only after picking them', async ({ page }) => {
  await addMoney(page)
  await expect(page.getByTestId('hero-amount')).toHaveText('₹5,000')
  await expect(page.getByTestId('per-day')).toHaveCount(0)
  await page.getByRole('button', { name: 'Set a daily limit' }).click()
  await expect(sheet(page).getByLabel('Until')).toHaveValue('')
  await sheet(page).getByLabel('Until').fill('2026-12-29')
  await sheet(page).getByRole('button', { name: 'Save daily limit' }).click()
  await expect(page.getByTestId('hero-amount')).toHaveText('₹500')
  await page.reload()
  await expect(page.getByTestId('hero-amount')).toHaveText('₹500')
  await page.getByRole('button', { name: 'Change dates' }).click()
  await sheet(page).getByRole('button', { name: 'Remove daily limit' }).click()
  await expect(page.getByTestId('hero-amount')).toHaveText('₹5,000')
})

test('a trip has its own money and a per-day amount from its dates', async ({ page }) => {
  await tab(page, 'Trips')
  await page.getByRole('button', { name: 'New trip' }).click()
  await sheet(page).getByLabel('Trip name').fill('Mizoram')
  await sheet(page).getByLabel('Start date').fill('2026-12-20')
  await sheet(page).getByLabel('End date').fill('2026-12-24')
  await sheet(page).getByRole('button', { name: 'Save trip' }).click()
  await page.getByRole('navigation', { name: 'Trip sections' }).getByRole('link', { name: 'money' }).click()
  await page.getByRole('button', { name: 'Add money' }).click()
  await sheet(page).getByLabel('Amount (₹)').fill('10000')
  await sheet(page).getByRole('button', { name: 'Add money' }).click()
  await expect(page.getByTestId('trip-amount')).toHaveText('₹2,000')
  await page.getByRole('button', { name: 'Add expense' }).click()
  await sheet(page).getByLabel('Amount (₹)').fill('500')
  await sheet(page).getByLabel('What was it for?').fill('Taxi')
  await sheet(page).getByRole('button', { name: 'Add expense' }).click()
  await expect(page.getByTestId('trip-amount')).toHaveText('₹1,500')
  await expect(page.getByTestId('trip-per-day')).toContainText('₹2,000 per day · 5 days')
  await tab(page, 'Money')
  await expect(page.getByTestId('hero')).toContainText('Add your money')
})

test('money report: copy and WhatsApp link', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await seed(page)
  await tab(page, 'Money')
  await page.getByRole('button', { name: 'Copy report' }).click()
  await expect(page.getByRole('status').last()).toContainText('Copied!')
  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text).toContain('Total money: ₹14,000')
  const href = await page.getByRole('link', { name: 'Send on WhatsApp' }).getAttribute('href')
  expect(href).toContain('https://wa.me/?text=')
  await page.getByRole('link', { name: 'Analytics' }).click()
  await expect(page.getByText('Total Expenses')).toBeVisible()
})

test('inbox capture becomes a note that autosaves and survives reload', async ({ page }) => {
  await capture(page, 'idea for the college fest')
  await sheet(page).getByRole('button', { name: 'Save to Inbox' }).click()
  await tab(page, 'Notes')
  await page.getByRole('link', { name: 'Inbox, 1 to sort' }).click()
  await page.getByRole('button', { name: 'note', exact: true }).click()
  await expect(page.getByText('All sorted')).toBeVisible()
  await tab(page, 'Notes')
  await page.getByRole('link', { name: /idea for the college fest/ }).click()
  await page.getByLabel('Title').fill('Fest plan')
  await page.getByRole('textbox', { name: 'Note' }).fill('- [ ] book the stage\n**bold** <img src=x onerror=alert(1)>')
  await expect(page.getByText('Saved')).toHaveClass(/^(?!.*opacity-0)/)
  await page.reload()
  await expect(page.getByLabel('Title')).toHaveValue('Fest plan')
  await page.getByRole('button', { name: 'Preview' }).click()
  await expect(page.getByText('<img src=x onerror=alert(1)>')).toBeVisible()
  await expect(page.locator('.md img')).toHaveCount(0)
  await page.getByRole('checkbox', { name: 'book the stage' }).check()
  await page.getByRole('button', { name: 'Edit' }).click()
  await expect(page.getByRole('textbox', { name: 'Note' })).toHaveValue(/- \[x\] book the stage/)
})

test('task appears in Today, completes, and a repeating one spawns the next', async ({ page }) => {
  await tab(page, 'Tasks')
  await page.getByRole('textbox', { name: 'Add a task' }).fill('water plants today !')
  await page.getByRole('textbox', { name: 'Add a task' }).press('Enter')
  await expect(page.getByRole('button', { name: /^water plants/ })).toBeVisible()
  await page.getByRole('button', { name: /^water plants/ }).click()
  await sheet(page).getByLabel('Repeat').selectOption('daily')
  await sheet(page).getByRole('button', { name: 'Save' }).click()
  await page.getByRole('checkbox', { name: 'Done: water plants' }).click()
  await expect(page.getByText('1 of 1 done today')).toBeVisible()
  await page.getByRole('button', { name: 'Upcoming' }).click()
  await expect(page.getByText('Tomorrow · Mon, 21 Dec')).toBeVisible()
  await expect(page.getByRole('button', { name: /^water plants/ })).toBeVisible()
})

test('trip: plan, packing, booking and an expense that may or may not count', async ({ page }) => {
  await addMoney(page)
  await dailyLimit(page)
  await tab(page, 'Trips')
  await page.getByRole('button', { name: 'New trip' }).click()
  await sheet(page).getByLabel('Trip name').fill('Pune')
  await sheet(page).getByLabel('Money for this trip (₹)').fill('3000')
  await sheet(page).getByRole('button', { name: 'Save trip' }).click()

  const sections = page.getByRole('navigation', { name: 'Trip sections' })
  await sections.getByRole('link', { name: 'places' }).click()
  await page.getByRole('button', { name: 'Add item to day 1', exact: true }).click()
  await sheet(page).getByLabel('Title').fill('Fort visit')
  await sheet(page).getByLabel('Place').fill('Sinhagad')
  await sheet(page).getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('link', { name: 'Go to Fort visit in Maps' })).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=Sinhagad')

  await sections.getByRole('link', { name: 'packing' }).click()
  await page.getByLabel('Add from template').selectOption('Weekend')
  await page.getByRole('checkbox', { name: 'ID card' }).click()
  await expect(page.getByText('1 / 5 packed')).toBeVisible()

  await sections.getByRole('link', { name: 'bookings' }).click()
  await page.getByRole('button', { name: 'Add booking' }).click()
  await sheet(page).getByLabel('Provider').fill('Deccan Queen')
  await sheet(page).getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Deccan Queen')).toBeVisible()

  await sections.getByRole('link', { name: 'money' }).click()
  await page.getByRole('button', { name: 'Add expense' }).click()
  await sheet(page).getByLabel('Amount (₹)').fill('200')
  await sheet(page).getByLabel('What was it for?').fill('Snacks on train')
  await sheet(page).getByRole('button', { name: 'Add expense' }).click()
  await expect(page.getByText('₹2,800', { exact: true }).first()).toBeVisible()

  // trip spending stays out of the main money unless the user asks for it
  await tab(page, 'Money')
  await expect(page.getByTestId('hero-amount')).toHaveText('₹238')
  await expect(page.getByRole('heading', { name: 'Paid separately' })).toBeVisible()
  await page.getByRole('button', { name: /^Edit Snacks on train/ }).first().click()
  await sheet(page).getByLabel('Also take from my main money').check()
  await sheet(page).getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByTestId('hero-amount')).toHaveText('₹38')
  await tab(page, 'Trips')
  await page.getByRole('link', { name: /Pune/ }).click()
  await expect(page.getByText('₹2,800 left')).toBeVisible()
})

test('search finds notes, tasks and trips with one word', async ({ page }) => {
  await seed(page)
  await page.getByRole('button', { name: 'Search' }).click()
  await page.getByRole('searchbox', { name: 'Search everything' }).fill('goa')
  await expect(sheet(page).getByRole('heading', { name: 'Notes' })).toBeVisible()
  await expect(sheet(page).getByRole('heading', { name: 'Trips' })).toBeVisible()
  await sheet(page).getByRole('searchbox').fill('priya')
  await sheet(page).getByRole('button', { name: /Email Priya/ }).click()
  await expect(sheet(page).getByLabel('Title')).toHaveValue('Email Priya the photos')
})

test('CSV import with messy columns, then export, reset and restore', async ({ page }) => {
  await page.goto('/settings/import')
  await page.getByLabel('CSV text').fill(
    'Txn Date;Narration;Withdrawal;Deposit;Ref\n15/12/2026;From dad;;5,000;A1\n16/12/2026;Books;₹300;;A2\n16/12/2026;Books;₹300;;A2\nbad;x;1;;\n',
  )
  await page.getByRole('button', { name: 'Read pasted text' }).click()
  await expect(page.getByTestId('counts')).toHaveText('2Will import1Skipped1Duplicates')
  await axe(page)
  await noSideScroll(page)
  await page.getByRole('button', { name: 'Import 2 entries' }).click()

  await seed(page)
  await settings(page)
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Back up now' }).click()])
  expect(download.suggestedFilename()).toBe('life-hub-backup-2026-12-20.json')
  const file = await download.path()
  await expect(page.getByText('Last backup: today')).toBeVisible()
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Money', exact: true }).click()])
  expect(readFileSync(await csv.path(), 'utf8')).toContain('trip_id,paid_separately')

  page.once('dialog', (d) => void d.accept('DELETE'))
  await page.getByRole('button', { name: 'Reset app' }).click()
  await expect(page.getByRole('status').last()).toContainText('All data deleted')
  await page.goto('/notes')
  await expect(page.getByText('Your notes live here')).toBeVisible()

  await page.goto('/settings/import')
  await page.locator('input[type=file]').setInputFiles(file)
  await page.getByRole('button', { name: 'Restore backup' }).click()
  await tab(page, 'Notes')
  await expect(page.getByText('Goa packing ideas')).toBeVisible()
  await tab(page, 'Trips')
  await expect(page.getByText('Goa with friends')).toBeVisible()
})

test('old localStorage data is imported once', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.clear()
    const ts = Date.parse('2026-12-18T09:00:00+05:30')
    localStorage.setItem('funds-v1', JSON.stringify([{ id: 1, ts, amt: 1000, note: 'Old money' }]))
    localStorage.setItem('expenses-v1', JSON.stringify([{ id: 2, ts, what: 'Old chai', amt: 12.5 }]))
  })
  await page.reload()
  await tab(page, 'Money')
  await page.getByRole('button', { name: /Fri, 18 Dec/ }).click()
  await page.getByRole('button', { name: 'Delete Old chai' }).click()
  await page.reload()
  await expect(page.getByTestId('week-1')).toBeVisible()
  await expect(page.getByText('Old chai')).toHaveCount(0)
})

test('app lock asks for the PIN after a reload', async ({ page }) => {
  await settings(page)
  await page.getByLabel('App lock PIN').fill('2468')
  await page.getByRole('button', { name: 'Set PIN' }).click()
  await expect(page.getByRole('button', { name: 'Turn off app lock' })).toBeVisible()
  await page.reload()
  await page.getByLabel('PIN').fill('0000')
  await page.getByRole('button', { name: 'Unlock' }).click()
  await expect(page.getByRole('alert')).toContainText('not right')
  await page.getByLabel('PIN').fill('2468')
  await page.getByRole('button', { name: 'Unlock' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
})

test('works offline, including a reload of a deep link', async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.goto('/trips')
  await expect(page.getByText('Plan your first trip')).toBeVisible()
  await addMoney(page)
  await dailyLimit(page)
  await page.reload()
  await expect(page.getByTestId('hero-amount')).toHaveText('₹238')
  await tab(page, 'Tasks')
  await expect(page.getByText('Nothing planned for today')).toBeVisible()
})

test('sync: two devices end up with the same data, and only ciphertext is uploaded', async ({ browser }) => {
  let stored = ''
  const uploads: string[] = []
  const gist = () => ({ id: 'g1', created_at: '2026-12-20', files: { 'life-hub-sync.json': { content: stored, truncated: false, raw_url: '' } } })
  async function device(time: string) {
    const context = await browser.newContext({ serviceWorkers: 'block' })
    await context.route('https://api.github.com/**', async (route) => {
      const request = route.request()
      if (request.method() === 'POST' || request.method() === 'PATCH') {
        stored = (request.postDataJSON() as { files: Record<string, { content: string }> }).files['life-hub-sync.json'].content
        uploads.push(stored)
      }
      const list = new URL(request.url()).pathname === '/gists' && request.method() === 'GET'
      await route.fulfill({ json: list ? (stored ? [gist()] : []) : gist(), headers: { 'access-control-allow-origin': '*' } })
    })
    const page = await context.newPage()
    await page.clock.setFixedTime(new Date(time))
    await page.goto('/')
    return page
  }
  async function connect(page: Page, passphrase: string) {
    await page.goto('/settings')
    await page.getByLabel('GitHub token').fill('test-token')
    await page.getByLabel('Sync passphrase').fill(passphrase)
    await page.getByRole('button', { name: 'Turn on sync' }).click()
  }
  const syncNow = async (page: Page) => {
    await page.goto('/settings')
    await page.getByRole('button', { name: 'Sync now' }).click()
    await expect(page.getByTestId('sync-status')).toContainText('Last synced')
  }

  const laptop = await device('2026-12-20T10:00:00+05:30')
  await addMoney(laptop, '5000')
  await connect(laptop, 'correct horse battery')
  await expect(laptop.getByRole('button', { name: 'Sync now' })).toBeVisible()
  expect(stored).not.toContain('Starting money')

  const phone = await device('2026-12-20T10:05:00+05:30')
  await connect(phone, 'wrong passphrase')
  await expect(phone.getByRole('alert')).toContainText('passphrase does not match')
  await connect(phone, 'correct horse battery')
  await expect(phone.getByRole('button', { name: 'Sync now' })).toBeVisible()
  await tab(phone, 'Money')
  await expect(phone.getByTestId('hero-amount')).toHaveText('₹5,000')

  // an expense on the phone reaches the laptop
  await capture(phone, '250 lunch')
  await sheet(phone).getByRole('button', { name: /Looks like an expense/ }).click()
  await sheet(phone).getByRole('button', { name: 'Add expense' }).click()
  await syncNow(phone)
  await syncNow(laptop)
  await tab(laptop, 'Money')
  await expect(laptop.getByTestId('hero-amount')).toHaveText('₹4,750')

  // and deleting it on the laptop removes it from the phone
  await laptop.clock.setFixedTime(new Date('2026-12-20T10:10:00+05:30'))
  await laptop.getByRole('button', { name: /Sun, 20 Dec/ }).isVisible()
  await laptop.getByRole('button', { name: 'Delete lunch' }).click()
  await syncNow(laptop)
  await syncNow(phone)
  await tab(phone, 'Money')
  await expect(phone.getByTestId('hero-amount')).toHaveText('₹5,000')
  expect(uploads.every((u) => !u.includes('lunch'))).toBe(true)
  await laptop.context().close()
  await phone.context().close()
})

test('places: paste a Maps link, go there, tick it as visited', async ({ page }) => {
  await tab(page, 'Trips')
  await page.getByRole('button', { name: 'New trip' }).click()
  await sheet(page).getByLabel('Trip name').fill('Mizoram')
  await sheet(page).getByLabel('Start date').fill('2026-12-18')
  await sheet(page).getByLabel('End date').fill('2027-01-06')
  await sheet(page).getByRole('button', { name: 'Save trip' }).click()
  await page.getByRole('navigation', { name: 'Trip sections' }).getByRole('link', { name: 'places' }).click()
  await page.getByRole('button', { name: 'Add a place' }).click()
  await sheet(page).getByLabel('Google Maps link').fill('Reiek Peak https://maps.app.goo.gl/AbC1')
  await expect(sheet(page).getByLabel('Title')).toHaveValue('Reiek Peak')
  await sheet(page).getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: /^Today · Day 3/ })).toContainText('1 item')
  await expect(page.getByRole('link', { name: 'Go to Reiek Peak in Maps' })).toHaveAttribute('href', 'https://maps.app.goo.gl/AbC1')
  await expect(page.getByTestId('visited-count')).toHaveText('0 of 1 place visited')

  await tab(page, 'Home')
  await expect(page.getByRole('heading', { name: "Today's places" })).toBeVisible()
  await page.getByRole('checkbox', { name: 'Visited Reiek Peak' }).click()
  await page.reload()
  await page.getByRole('link', { name: 'See all →' }).nth(1).click()
  await expect(page.getByTestId('visited-count')).toHaveText('1 of 1 place visited')
  await page.getByRole('button', { name: 'To visit' }).click()
  await expect(page.getByText('You have visited every place.')).toBeVisible()
  await axe(page)
  await noSideScroll(page)
})

const SCREENS = [
  '/', '/money', '/money/analytics', '/notes', '/notes/inbox', '/notes/n1', '/tasks', '/tasks?view=upcoming', '/tasks?view=waiting',
  '/trips', '/trips/goa', '/trips/goa/itinerary', '/trips/goa/packing', '/trips/goa/bookings', '/trips/goa/budget', '/trips/goa/journal',
  '/settings', '/settings/import', '/settings/trash',
]

for (const theme of ['light', 'dark'] as const) {
  test(`every screen: axe, tap targets, no sideways scroll (${theme})`, async ({ page }, info) => {
    test.setTimeout(120_000)
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await seed(page)
    if (theme === 'dark') await pickDark(page)
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      for (const path of SCREENS) {
        await page.goto(path)
        await expect(page.locator('main h1, main h2').first()).toBeVisible()
        await noSideScroll(page)
        if (width === 390) {
          await axe(page)
          await tapTargets(page)
        }
        await page.screenshot({ path: info.outputPath(`${path.replace(/\W+/g, '_') || 'home'}-${width}.png`), fullPage: true })
      }
    }
    await page.goto('/')
    await capture(page, '250 lunch')
    await noSideScroll(page)
    await axe(page)
    await tapTargets(page)
    await page.screenshot({ path: info.outputPath('capture-320.png') })
  })
}

test('readme screenshots', async ({ page }) => {
  test.skip(!process.env.SHOTS, 'run with npm run shots')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await seed(page)
  const shot = async (name: string) => page.screenshot({ path: `docs/screenshots/${name}.png`, scale: 'css' })
  for (const [name, path] of [
    ['home', '/'], ['money', '/money'], ['analytics', '/money/analytics'], ['notes', '/notes'], ['tasks', '/tasks'],
    ['trips', '/trips'], ['itinerary', '/trips/goa/itinerary'], ['trip-money', '/trips/goa/budget'],
  ]) {
    await page.goto(path)
    await expect(page.locator('main h1').first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await shot(name)
  }
  await page.goto('/')
  await capture(page, '250 lunch')
  await shot('capture')
  await sheet(page).getByRole('button', { name: 'Close' }).click()
  await pickDark(page)
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  await shot('dark')
  await settings(page)
  await page.getByRole('button', { name: 'light', exact: true }).click()
  await page.goto('/')
  await page.setViewportSize({ width: 1280, height: 800 })
  await noSideScroll(page)
  await shot('desktop')
})
