import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'allow' })

test('без інтернету відкривається останній розрахунок', async ({ page, context }) => {
  await context.route(/openstreetmap\.org/, (r) => r.fulfill({ status: 204 }))
  await context.route(/routed-car|project-osrm/, (r) =>
    r.fulfill({ json: { code: 'Ok', routes: [{ legs: [1, 2].map(() => ({ distance: 1e5, duration: 3600 })), geometry: '_izlhA_ibr~A_ibE_ibE' }], waypoints: [{ distance: 1 }] } }),
  )
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.getByRole('button', { name: /Показати приклад/ }).click()
  const total = page.getByTestId('total')
  await expect(total).toBeVisible()
  await expect(page.getByTestId('stations-count')).toBeVisible()
  const before = await total.textContent()

  await context.unrouteAll()
  await context.setOffline(true)
  await page.reload()
  await expect(total).toHaveText(before!)
  await expect(page.getByText('Показано останній збережений розрахунок')).toBeVisible()
})
