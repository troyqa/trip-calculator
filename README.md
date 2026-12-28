# Trip Calculator

**Додаток: https://troyqa.github.io/trip-calculator/**

[Українською](#українською) · [In English](#in-english)

## Українською

Показує, скільки коштує поїздка автомобілем Україною: загалом і з кожної людини. Працює на телефоні й комп'ютері, українською та англійською, без реєстрації.

- **Маршрут:** пошук міст, сіл та адрес, точки з карти, зупинки, дорога назад.
- **Авто:** вибір марки, моделі й двигуна підставляє витрату, бак і пальне. Витрата тут оцінка реальної, паспортна показана поруч, усе можна змінити.
- **Пальне:** середні ціни за областями оновлюються щодня, свою ціну можна вписати вручну.
- **Гроші:** пальне, амортизація, стоянка, їжа, поділ між пасажирами.
- **Дозаправка:** чи вистачить бака, скільки долити й до якого кілометра, заправки вздовж дороги.
- **Google Maps:** відкрити маршрут там або перенести його звідти за повним посиланням.

### Як влаштовано

| Папка | Що в ній |
| --- | --- |
| `packages/trip-calculator` | Додаток: React, TypeScript, Vite, Leaflet |
| `packages/trip-calculator/scripts` | Оновлення цін, населених пунктів і заправок |
| `packages/trip-calculator/public/data` | Дані, які записує GitHub Actions, і `cars.json`, база авто |
| `docs` | Рішення та стан роботи |
| `legacy` | Попередня версія. Не збирається, її можна видалити |

Сервера й секретних ключів немає. `deploy.yml` тестує і публікує сайт після кожної зміни в `main`. `data.yml` щодня оновлює ціни, а першого числа місяця ще й дані OpenStreetMap.

### Запуск у себе

```bash
cd packages/trip-calculator
npm install
npm run dev
```

Тести: `npm test` перевіряє формули й посилання, `npm run build && npm run test:e2e` проходить головний сценарій у браузері.

## In English

Shows what a car trip in Ukraine costs, in total and per person. It works on phones and computers, in Ukrainian and English, with no sign-up.

- **Route:** search for cities, villages and addresses, pick points on the map, add stops, include the way back.
- **Car:** pick a make, model and engine to fill in consumption, tank size and fuel. Consumption is an estimate of real use, with the official figure beside it, and everything can be edited.
- **Fuel:** average prices by region are refreshed daily, and you can enter your own.
- **Money:** fuel, wear and tear, parking, food, split between passengers.
- **Refuelling:** whether the tank is enough, how much to add and by which kilometre, stations along the road.
- **Google Maps:** open the route there, or import one from a full link.

There is no server and no secret key. The app lives in `packages/trip-calculator`; `legacy` is the previous version, is not built and can be deleted. To run it locally:

```bash
cd packages/trip-calculator
npm install
npm run dev
```

`npm test` covers the formulas and link handling, `npm run build && npm run test:e2e` runs the main scenario in a browser.

## Дані / Data

- Карта, населені пункти, заправки / map, places, stations: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL
- Маршрути / routing: [FOSSGIS OSRM](https://routing.openstreetmap.de/about.html), запасний / fallback: OSRM demo server
- Адреси / addresses: [Photon](https://photon.komoot.io)
- Авто / cars: власна вибірка, джерела в `docs/DECISIONS.md` / own selection, sources in `docs/DECISIONS.md`
- Ціни на пальне / fuel prices: [Мінфін](https://index.minfin.com.ua/ua/markets/fuel/)
