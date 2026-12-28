import { expect, test, type Page } from '@playwright/test'
import { digits, mockNetwork, mockPrices } from './helpers'

async function choose(page: Page, label: string, text: string) {
  const input = page.getByRole('combobox', { name: label, exact: true })
  await input.click()
  await input.fill(text)
  await page.getByRole('option').filter({ hasText: text }).first().click()
}

const total = async (page: Page) => digits(await page.getByTestId('total').textContent())

test('головний сценарій: Кременчук, Полтава, Харків і назад', async ({ page }) => {
  await mockNetwork(page)
  await mockPrices(page)
  await page.goto('/')
  await choose(page, 'Звідки', 'Кременчук')
  await choose(page, 'Куди', 'Харків')
  await page.getByLabel('Витрата').fill('8')

  // 100 км × 8 л / 100 × 75 ₴ = 600 ₴
  await expect(page.getByTestId('total')).toHaveText(/^600/)

  await page.getByRole('button', { name: 'Додати зупинку' }).click()
  await choose(page, 'Через', 'Полтава')
  await expect(page.getByTestId('sign-there').getByRole('listitem')).toHaveCount(2)
  expect(await total(page)).toBe(1200)

  // Назад через ті самі зупинки: 400 км, 32 л, 2400 ₴.
  await page.getByText('Туди й назад').click()
  await expect(page.getByTestId('distance')).toHaveText(/^400/)
  await expect(page.getByTestId('sign-back')).toContainText('Полтава')
  await expect(page.getByTestId('sign-back')).toContainText('Кременчук')
  expect(await total(page)).toBe(2400)

  // Четверо, водій не платить: 2400 / 3 = 800.
  await page.getByText('Пасажири').click()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '+1' }).click()
  await expect(page.getByTestId('per-person')).toHaveText(/^600/)
  await page.getByText('Водій теж платить').click()
  await expect(page.getByTestId('per-person')).toHaveText(/^800/)

  // Амортизація 400 км × 2,5 = 1000; стоянка 200. Разом 3600.
  await page.getByText('Амортизація', { exact: true }).click()
  await page.getByText('Додати знос авто').click()
  await page.getByLabel('За кілометр').fill('2,5')
  await page.getByText('Інші витрати').click()
  await page.getByLabel('Стоянка').fill('200')
  await expect.poll(() => total(page)).toBe(3600)
  await expect(page.getByTestId('breakdown')).toContainText('Амортизація')

  // Бак 50 л, у баку 25 л: (25 − 5) / 0,08 = 250 км; долити 32 + 5 − 25 = 12 л, 900 ₴.
  await page.getByText('Бак і дозаправка').click()
  await page.getByLabel('Об’єм бака').fill('50')
  await page.getByRole('textbox', { name: 'Зараз у баку' }).fill('25')
  await expect(page.getByTestId('refuel')).toContainText('12 л')
  await expect(page.getByTestId('refuel')).toContainText('900')
  await expect(page.getByTestId('refuel')).toContainText('250 км')

  // Експорт містить усі п'ять точок шляху.
  const hrefs = await page.getByTestId('gmaps').evaluateAll((a) => a.map((x) => (x as HTMLAnchorElement).href))
  const points = hrefs.map((h) => new URL(h).searchParams).flatMap((q) => [q.get('origin'), ...(q.get('waypoints')?.split('|') ?? []), q.get('destination')])
  expect(points).toHaveLength(5)
  expect(points[0]).toBe(points[4])
})

test('заправки видно в списку, фільтр працює', async ({ page }) => {
  await mockNetwork(page)
  await mockPrices(page)
  await page.goto('/')
  await page.getByRole('button', { name: /Показати приклад/ }).click()
  const count = page.getByTestId('stations-count')
  await expect(count).not.toHaveText('0')
  const all = Number(await count.textContent())
  await page.getByLabel('Мережа').selectOption({ index: 1 })
  await expect.poll(async () => Number(await count.textContent())).toBeLessThan(all)
  await expect(page.locator('.station-list li').first()).toContainText('км')
})

test('посилання на розрахунок відкриває ту саму суму й не чіпає збережене', async ({ page, context }) => {
  await mockNetwork(page)
  await mockPrices(page)
  await page.goto('/#p=49.06590,33.42040,Кременчук&p=49.58970,34.55070,Полтава&c=10&f=dp&uah=90&n=2&rt=1&w=1')
  // 200 км: 20 л × 90 = 1800, амортизація 200.
  await expect.poll(() => total(page)).toBe(2000)
  await expect(page.getByTestId('per-person')).toHaveText(/^1.000/)
  await expect(page.getByText('Це розрахунок із посилання')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('tc:cars'))).toBeNull()
  void context
})

test('імпорт повного посилання Google Maps і пояснення для короткого', async ({ page }) => {
  await mockNetwork(page)
  await mockPrices(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Вставити з Google Maps' }).click()
  const link = page.getByLabel('Посилання на маршрут або місце')
  await link.fill('https://maps.app.goo.gl/AbCdEf')
  await page.getByRole('button', { name: 'Перенести' }).click()
  await expect(page.getByText('Це коротке посилання')).toBeVisible()
  await link.fill('https://www.google.com/maps/dir/Кременчук/Полтава/Kharkiv/@49.5,34.8,9z/data=!4m20!4m19!1m5!1m1!1s0x1!2m2!1d33.4204!2d49.0659!1m5!1m1!1s0x2!2m2!1d34.5507!2d49.5897!1m5!1m1!1s0x3!2m2!1d36.231!2d49.9923!3e0')
  await page.getByRole('button', { name: 'Перенести' }).click()
  await expect(page.getByText('Перенесено точок: 3')).toBeVisible()
  await expect(page.getByTestId('sign-there').getByRole('listitem')).toHaveCount(2)
})

test('«Поділитися» з Android приймає текст', async ({ page }) => {
  await mockNetwork(page)
  await mockPrices(page)
  await page.goto('/?text=' + encodeURIComponent('Від Кременчук до Полтава\nhttps://maps.app.goo.gl/x'))
  await expect(page.getByRole('combobox', { name: 'Куди', exact: true })).toHaveValue('Полтава')
  await expect(page).toHaveURL(/\/$/)
})

test('англійська мова повна й запам’ятовується', async ({ page }) => {
  await mockNetwork(page)
  await mockPrices(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'English' }).click()
  await page.getByRole('button', { name: /Show an example/ }).click()
  await page.getByText('Round trip').click()
  await page.getByText('Tank and refuelling').click()
  await page.getByLabel('Tank size').fill('50')
  await page.getByRole('button', { name: 'Choose a car from the list' }).click()
  await page.getByLabel('Make').selectOption({ label: 'ZAZ' })
  await page.getByLabel('Model').selectOption({ label: 'Slavuta' })
  await expect(page.getByText('tank 39 L')).toBeVisible()
  await page.getByRole('button', { name: 'Use these figures' }).click()
  await expect(page.getByLabel('Tank size')).toHaveValue('39')
  await page.getByRole('textbox', { name: 'In the tank now' }).fill('10')
  await expect(page.getByTestId('refuel')).toContainText('need to refuel')
  await page.reload()
  await expect(page.getByTestId('sign-there')).toContainText('Poltava')
  await expect(page.getByTestId('stations-count')).toBeVisible()
  // Кирилиця лишається тільки в перемикачі мови та в назвах мереж заправок.
  const text = await page.evaluate(() => {
    document.querySelectorAll('.langs, .station-list, .filters select, .advice').forEach((e) => e.remove())
    return document.body.innerText
  })
  expect(text.match(/[а-яіїєґ]+/gi) ?? []).toEqual([])
})

test('авто з бази підставляє реальну витрату, бак і пальне', async ({ page }) => {
  await mockNetwork(page)
  await mockPrices(page)
  await page.goto('/#p=49.06590,33.42040,Кременчук&p=49.58970,34.55070,Полтава&c=10&f=a95')
  await expect.poll(() => total(page)).toBe(750)
  await page.getByRole('button', { name: 'Вибрати авто з бази' }).click()
  await page.getByLabel('Марка').selectOption('Volkswagen')
  await page.getByLabel('Модель').selectOption('Passat')
  await page.getByLabel('Покоління й роки').selectOption({ label: 'B6, 2005–2010' })
  await expect(page.getByRole('button', { name: 'Підставити' })).toBeDisabled()
  await page.getByLabel('Двигун').selectOption({ label: '2,0 дизель, 140–170\u00a0к.\u00a0с.' })
  await expect(page.getByText('Реальна витрата приблизно 6,9 л / 100 км, бак 70 л')).toBeVisible()
  await page.getByRole('button', { name: 'Підставити' }).click()

  // 100 км × 6,9 л / 100 × 80 ₴ дизеля = 552 ₴
  await expect.poll(() => total(page)).toBe(552)
  await expect(page.getByText('Volkswagen Passat')).toBeVisible()
  await expect(page.getByText('B6, 2005–2010. 2,0 дизель, 140–170\u00a0к.\u00a0с.')).toBeVisible()
  await expect(page.getByText('За паспортом 6,2\u00a0л')).toBeVisible()
  await expect(page.locator('#tank .fold-sum')).toHaveText('70 л')

  // Після «Змінити» марка й модель уже стоять, своє число прибирає примітку.
  await page.getByRole('button', { name: /^Змінити/ }).click()
  await expect(page.getByLabel('Покоління й роки').locator('option:checked')).toHaveText('B6, 2005–2010')
  await page.getByRole('button', { name: 'Скасувати' }).click()
  await page.getByLabel('Витрата').fill('7,5')
  await expect(page.getByText('За паспортом')).toHaveCount(0)
})

test('кожен бензиновий двигун Octavia A5 показує свої числа', async ({ page }) => {
  await mockNetwork(page)
  await mockPrices(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Вибрати авто з бази' }).click()
  await page.getByLabel('Марка').selectOption('Škoda')
  await page.getByLabel('Модель').selectOption('Octavia')
  let seen = 0
  for (const years of ['A5, 2004–2008', 'A5 рестайлінг, 2008–2013']) {
    await page.getByLabel('Покоління й роки').selectOption({ label: years })
    const options = await page.getByLabel('Двигун').locator('optgroup[label="Бензин"] option').allTextContents()
    for (const label of options) {
      expect(label).toContain('бензин')
      await page.getByLabel('Двигун').selectOption({ label })
      const text = await page.locator('.picker-sum').textContent()
      expect(digits(text!.split('л /')[0]), `${years} ${label}`).toBeGreaterThan(6)
      seen++
    }
  }
  expect(seen).toBeGreaterThan(6)
})

test('збережене авто зі старою паспортною витратою просить оновити число', async ({ page }) => {
  await mockNetwork(page)
  await mockPrices(page)
  await page.addInitScript(() => {
    if (localStorage.getItem('tc:cars')) return
    localStorage.setItem('tc:cars', JSON.stringify([{ id: 'x', name: 'Škoda Octavia', consumption: 4.2, passport: 4.2, fuel: 'dp', tank: 55, level: null }]))
  })
  await page.goto('/')
  await expect(page.getByLabel('Витрата')).toHaveValue('4,2')
  await page.getByRole('button', { name: 'Оновити число' }).click()
  await expect(page.getByLabel('Модель')).toHaveValue('Octavia')
  await page.getByLabel('Покоління й роки').selectOption({ label: 'A5 рестайлінг, 2008–2013' })
  await page.getByLabel('Двигун').selectOption({ label: '1,6 бензин, 100\u00a0к.\u00a0с.' })
  await page.getByRole('button', { name: 'Підставити' }).click()
  await expect(page.getByLabel('Витрата')).toHaveValue('8')
  await expect(page.getByRole('button', { name: 'Оновити число' })).toHaveCount(0)
})

test('можна вибрати інший варіант маршруту', async ({ page }) => {
  await mockNetwork(page, { variants: true })
  await mockPrices(page)
  await page.goto('/#p=49.06590,33.42040,Кременчук&p=49.58970,34.55070,Полтава&c=10&f=a95&uah=100')
  await expect.poll(() => total(page)).toBe(1000)
  await page.getByText('90 км').click()
  await expect.poll(() => total(page)).toBe(900)
  // Туди й назад обраний варіант скидається, бо маршрут уже інший.
  await page.getByText('Туди й назад').click()
  await expect.poll(() => total(page)).toBe(2000)
})

test('помилки маршруту пояснюються', async ({ page }) => {
  await mockNetwork(page, { routing: 'no-route' })
  await mockPrices(page)
  await page.goto('/')
  await page.getByRole('button', { name: /Показати приклад/ }).click()
  await expect(page.getByText('Автомобільної дороги між цими точками не знайдено')).toBeVisible()
})

test('без сервісу маршрутів показує збережений розрахунок', async ({ page }) => {
  await mockNetwork(page)
  await mockPrices(page)
  await page.goto('/')
  await page.getByRole('button', { name: /Показати приклад/ }).click()
  await expect.poll(() => total(page)).toBeGreaterThan(0)
  const before = await total(page)
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await mockNetwork(page, { routing: 'down' })
  await mockPrices(page)
  await page.reload()
  await expect(page.getByText('Показано останній збережений розрахунок')).toBeVisible()
  expect(await total(page)).toBe(before)
})

test('комендантська година попереджає', async ({ page }) => {
  await mockNetwork(page)
  await mockPrices(page)
  await page.goto('/')
  await page.getByRole('button', { name: /Показати приклад/ }).click()
  await page.getByText('Виїзд і комендантська година').click()
  await page.getByLabel('Виїзд', { exact: true }).fill('2027-01-10T12:00')
  await expect(page.getByTestId('distance')).toBeVisible()
  await expect(page.getByTestId('curfew')).toHaveCount(0)
  await page.getByLabel('Виїзд', { exact: true }).fill('2027-01-10T23:00')
  await expect(page.getByTestId('curfew')).toBeVisible()
})

test('порядок точок змінюється з клавіатури й перетягуванням', async ({ page }) => {
  await mockNetwork(page)
  await mockPrices(page)
  await page.goto('/')
  await page.getByRole('button', { name: /Показати приклад/ }).click()
  const values = () => page.locator('.stops input').evaluateAll((all) => all.map((i) => (i as HTMLInputElement).value))
  await page.locator('.grip').first().focus()
  await page.keyboard.press('ArrowDown')
  expect(await values()).toEqual(['Полтава', 'Кременчук', 'Харків'])
  const a = (await page.locator('.grip').nth(2).boundingBox())!
  const b = (await page.locator('.grip').nth(0).boundingBox())!
  await page.mouse.move(a.x + 10, a.y + 20)
  await page.mouse.down()
  await page.mouse.move(b.x + 10, b.y + 20, { steps: 8 })
  await page.mouse.up()
  expect(await values()).toEqual(['Харків', 'Полтава', 'Кременчук'])
})

test('сторінка не ширша за екран', async ({ page }) => {
  await mockNetwork(page)
  await mockPrices(page)
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/')
  await page.getByRole('button', { name: /Показати приклад/ }).click()
  await expect(page.getByTestId('total')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})
