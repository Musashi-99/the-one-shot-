import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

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

const hero = (page: Page) => page.getByTestId('hero')
const sheet = (page: Page) => page.getByRole('dialog')

async function addMoney(page: Page, amount = '5000') {
  await page.getByLabel('Amount (₹)').fill(amount)
  await page.locator('form').getByRole('button', { name: 'Add money' }).click()
}
async function addExpense(page: Page, amount: string, note: string) {
  await page.getByRole('button', { name: 'Add expense', exact: true }).click()
  await expect(sheet(page).getByLabel('Amount (₹)')).toBeFocused()
  await sheet(page).getByLabel('Amount (₹)').fill(amount)
  await sheet(page).getByLabel('What was it for?').fill(note)
  await sheet(page).getByRole('button', { name: 'Add expense' }).click()
  await expect(sheet(page)).toBeHidden()
}
const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

async function axe(page: Page) {
  const result = await new AxeBuilder({ page }).analyze()
  const serious = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

test('money flow: empty, add, spend, over, delete, undo, edit, reload', async ({ page }) => {
  await expect(hero(page)).toContainText('Add your money')
  await expect(page.getByRole('heading', { name: 'Money I have' })).toBeVisible()
  await addMoney(page)
  // 5000 over 21 days (20 Dec .. 9 Jan) = 238
  await expect(hero(page)).toContainText('Left to spend today')
  await expect(page.getByTestId('hero-amount')).toHaveText('₹238')
  await expect(hero(page)).not.toHaveClass(/over/)

  await addExpense(page, '100', 'Lunch')
  await expect(page.getByTestId('hero-amount')).toHaveText('₹138')
  await expect(page.getByTestId('per-day')).toHaveText('₹245')

  await addExpense(page, '300', 'Shoes')
  await expect(hero(page)).toContainText("Over today's limit by")
  await expect(page.getByTestId('hero-amount')).toHaveText('₹162')
  await expect(hero(page)).toHaveClass(/over/)

  await page.getByRole('button', { name: 'Delete Shoes' }).click()
  await expect(page.getByTestId('hero-amount')).toHaveText('₹138')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByTestId('hero-amount')).toHaveText('₹162')

  await page.getByRole('button', { name: /^Edit Shoes/ }).click()
  await sheet(page).getByLabel('Amount (₹)').fill('50')
  await sheet(page).getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByTestId('hero-amount')).toHaveText('₹88')

  await page.reload()
  await expect(page.getByTestId('hero-amount')).toHaveText('₹88')
})

test('tree, search, copy report, WhatsApp link', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await addMoney(page)
  await addExpense(page, '150', 'Lunch')
  await addExpense(page, '80', 'Auto')
  await page.getByRole('link', { name: 'Plan' }).click()

  const week = page.getByTestId('week-1')
  await expect(week.getByRole('button', { name: /Week 1.*this week/ })).toHaveAttribute('aria-expanded', 'true')
  await expect(week.getByRole('button', { name: /Sun, 20 Dec/ })).toHaveAttribute('aria-expanded', 'true')
  await expect(week.getByRole('button', { name: /Delete Lunch/ })).toBeVisible()
  await week.getByRole('button', { name: /Sun, 20 Dec/ }).click()
  await expect(week.getByRole('button', { name: /Delete Lunch/ })).toBeHidden()
  await expect(page.getByTestId('week-2')).toContainText('starts 22 Dec')

  await page.getByPlaceholder('Search spends…').fill('aut')
  await expect(page.getByRole('status').first()).toContainText('1 spend · ₹80')
  await page.getByPlaceholder('Search spends…').fill('')

  await page.getByRole('button', { name: 'Copy report' }).click()
  await expect(page.getByRole('button', { name: 'Copied!' })).toBeVisible()
  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text).toContain('Total money: ₹5,000')
  expect(text).toContain('Today: spent ₹230 of ₹238')
  const href = await page.getByRole('link', { name: 'Send on WhatsApp' }).getAttribute('href')
  expect(href).toContain('https://wa.me/?text=')
  expect(decodeURIComponent(href!)).toContain('Spent so far: ₹230')
})

test('import messy CSV, export, replace all with the export, JSON restore', async ({ page }) => {
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.getByLabel('CSV text').fill(
    'Txn Date;Narration;Withdrawal;Deposit;Ref\n15/12/2026;From dad;;5,000;A1\n16/12/2026;Books;₹300;;A2\n16/12/2026;Books;₹300;;A2\nbad;x;1;;\n',
  )
  await page.getByRole('button', { name: 'Read pasted text' }).click()
  await expect(page.getByTestId('counts')).toHaveText('2Will import1Skipped1Duplicates')
  await expect(page.getByText('Row 5: Could not read date "bad"')).toBeVisible()
  await axe(page)
  await noSideScroll(page)
  await page.getByRole('button', { name: 'Import 2 entries' }).click()
  await expect(page.getByTestId('per-day')).toBeVisible()

  await page.getByRole('link', { name: 'Settings' }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download CSV' }).click()])
  expect(download.suggestedFilename()).toBe('expense-tracker-2026-12-20.csv')
  const csv = readFileSync(await download.path(), 'utf8')
  expect(csv).toContain('custom:Ref')
  await expect(page.getByText('Last backup: today')).toBeVisible()
  const [backup] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download JSON backup' }).click()])
  const json = await backup.path()

  page.on('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await expect(page.getByTestId('counts')).toHaveText('0Will import0Skipped2Duplicates')
  await page.getByRole('button', { name: 'Replace all' }).click()
  await page.getByRole('button', { name: 'Import 2 entries' }).click()
  await expect(page.getByRole('status').last()).toContainText('Imported 2 entries')

  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Delete all data' }).click()
  await expect(page.getByText('· 0 entries')).toBeVisible()
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.locator('input[type=file]').setInputFiles(json)
  await page.getByRole('button', { name: 'Import 2 entries' }).click()
  await page.getByRole('link', { name: 'Money' }).click()
  await expect(page.getByText('₹5,000 total')).toBeVisible()
})

test('old localStorage data is imported once', async ({ page }) => {
  await page.evaluate(() => {
    indexedDB.deleteDatabase('expense-tracker')
    localStorage.clear()
    const ts = Date.parse('2026-12-18T09:00:00+05:30')
    localStorage.setItem('funds-v1', JSON.stringify([{ id: 1, ts, amt: 1000, note: 'Old money' }]))
    localStorage.setItem('expenses-v1', JSON.stringify([{ id: 2, ts, what: 'Old chai', amt: 12.5 }]))
  })
  await page.reload()
  await page.getByRole('link', { name: 'Plan' }).click()
  await page.getByRole('button', { name: /Fri, 18 Dec/ }).click()
  await expect(page.getByText('Old chai')).toBeVisible()
  await page.getByRole('button', { name: 'Delete Old chai' }).click()
  await page.reload()
  await expect(page.getByTestId('week-1')).toBeVisible()
  await expect(page.getByText('Old chai')).toHaveCount(0)
})

test('works offline, including a reload', async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await addMoney(page)
  await addExpense(page, '20', 'Tea')
  await page.reload()
  await expect(page.getByTestId('hero-amount')).toHaveText('₹218')
})

for (const theme of ['light', 'dark'] as const) {
  test(`accessibility, screenshots and no sideways scroll (${theme})`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await addMoney(page, '1234567')
    await addExpense(page, '12345.5', 'A very long note that should be cut off with an ellipsis instead of scrolling')
    await addExpense(page, '80', 'Auto')
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      for (const tab of ['Home', 'Plan', 'Money', 'Analytics', 'Settings']) {
        await page.getByRole('link', { name: tab, exact: true }).click()
        await noSideScroll(page)
        if (width === 390) await axe(page)
        await page.screenshot({ path: info.outputPath(`${tab}-${width}-${theme}.png`), fullPage: width === 390 })
      }
    }
    await page.getByRole('button', { name: 'Add expense', exact: true }).click()
    await noSideScroll(page)
    await axe(page)
    await page.screenshot({ path: info.outputPath(`sheet-320-${theme}.png`) })
  })
}
