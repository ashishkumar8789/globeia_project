import { test, expect } from '@playwright/test'

for (const width of [1440, 1280, 768, 390]) {
  test('render all pages at ' + width, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
    await page.setViewportSize({ width, height: width > 1000 ? 960 : 844 })
    for (const [name, path, selector] of [
      ['overview', '/', '.pipeline'], ['orders', '/orders', '.orders'],
      ['queue', '/queue', '.queue-item'], ['detail', '/orders/PT-1003', '.steps'],
      ['hold', '/orders/PT-1009', '.hold'], ['tracking', '/track', 'form'],
      ['result', '/track', '.track-result'],
    ]) {
      await page.goto(path)
      if (name === 'result') {
        await page.getByLabel('Order reference').fill('PT-1003')
        await page.getByLabel('Email address').fill('mei.tanaka@example.com')
        await page.getByRole('button', { name: 'Track my order' }).click()
      }
      await page.locator(selector).first().waitFor()
      await page.evaluate(() => document.fonts.ready)
      expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(width)
      if (width === 1440 || width === 390) {
        await page.screenshot({ path: 'screenshots/' + name + '-' + width + '.png',
          fullPage: !['orders', 'queue'].includes(name) })
      }
    }
    expect(errors).toEqual([])
  })
}
