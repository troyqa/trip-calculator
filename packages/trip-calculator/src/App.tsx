import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CarPanel } from './components/CarPanel'
import { ExtrasPanel } from './components/ExtrasPanel'
import { MapView } from './components/MapView'
import { shown } from './components/PlaceInput'
import { Board, Breakdown, Refuel, RoadSign } from './components/Result'
import { RoutePanel } from './components/RoutePanel'
import { Stations } from './components/Stations'
import { Icon } from './components/ui'
import { dicts } from './i18n'
import { calcCost, calcRefuel, hitsCurfew } from './lib/calc'
import { clock, duration, km, money } from './lib/format'
import { exportLinks, parseGoogleMaps, type ImportedPoint } from './lib/gmaps'
import { describePoint, findByName, nearestPlace } from './lib/places'
import { regionPrice, type PriceData } from './lib/prices'
import { fetchRoutes, RouteError, tripPoints } from './lib/routing'
import { decodeShare, encodeShare } from './lib/share'
import { adviseStations, loadStations, stationsAlong, type Station } from './lib/stations'
import { load, save } from './lib/storage'
import { newId, type Car, type Fuel, type Lang, type LatLng, type Place, type Route, type Settings, type Stop } from './lib/types'

const emptyCar = (): Car => ({ id: newId(), name: '', consumption: null, fuel: 'a95', tank: null, level: null })
const emptyStops = (): Stop[] => [{ id: newId(), place: null }, { id: newId(), place: null }]
const toStops = (places: (Place | null)[]): Stop[] => places.map((place) => ({ id: newId(), place }))

const DEFAULTS: Settings = {
  roundTrip: false, directReturn: false, people: 1, driverPays: true, wearOn: false, wearRate: 3, parking: null, tolls: null, food: null,
  departure: '', curfewFrom: '00:00', curfewTo: '05:00', priceRegion: null, manualPrice: {},
}

const EXAMPLE: Place[] = [
  { name: 'Кременчук', lat: 49.0659, lng: 33.4204, region: 'UA-53' },
  { name: 'Полтава', lat: 49.5897, lng: 34.5507, region: 'UA-53' },
  { name: 'Харків', lat: 49.9923, lng: 36.231, region: 'UA-63' },
]

interface SavedRoute {
  key: string
  routes: Route[]
  variant: number
}

function initial() {
  const shared = decodeShare(location.hash)
  const cars = load<Car[]>('cars', [])
  const list = cars.length ? cars : [emptyCar()]
  const settings = { ...DEFAULTS, ...load<Partial<Settings>>('settings', {}), departure: '' }
  if (!shared) {
    const stops = load<Stop[]>('stops', [])
    return { shared: false, variant: 0, stops: stops.length >= 2 ? stops : emptyStops(), cars: list, carId: load('carId', list[0].id), settings }
  }
  const car: Car = { ...emptyCar(), ...shared.car }
  return {
    shared: true,
    variant: shared.variant,
    stops: toStops(shared.places),
    cars: [car],
    carId: car.id,
    settings: { ...DEFAULTS, curfewFrom: settings.curfewFrom, curfewTo: settings.curfewTo, ...shared.settings, wearRate: shared.settings.wearRate ?? DEFAULTS.wearRate, manualPrice: shared.price ? { [shared.car.fuel]: shared.price } : {} },
  }
}

/** Точність зберігання геометрії: 5 знаків, до 2000 точок. */
function slim(route: Route): Route {
  const step = Math.max(1, Math.ceil(route.path.length / 2000))
  return { ...route, path: route.path.filter((_, i) => i % step === 0 || i === route.path.length - 1).map(([a, b]) => [Math.round(a * 1e5) / 1e5, Math.round(b * 1e5) / 1e5]) }
}

const isCoarse = () => matchMedia('(pointer: coarse)').matches

interface InstallEvent extends Event {
  prompt: () => Promise<void>
}

export function App() {
  const [start] = useState(initial)
  const [lang, setLang] = useState<Lang>(() => load<Lang>('lang', 'uk'))
  const [theme, setTheme] = useState<'auto' | 'light' | 'dark'>(() => (document.documentElement.dataset.theme as 'light' | 'dark' | undefined) ?? 'auto')
  const t = dicts[lang]

  const [stops, setStops] = useState<Stop[]>(start.stops)
  const [cars, setCars] = useState<Car[]>(start.cars)
  const [carId, setCarId] = useState(start.carId)
  const [settings, setSettings] = useState<Settings>(start.settings)
  const [recent, setRecent] = useState<Place[]>(() => load('recent', []))
  const guest = start.shared
  const car = cars.find((c) => c.id === carId) ?? cars[0]

  const [prices, setPrices] = useState<PriceData | null>(null)
  const [pricesFailed, setPricesFailed] = useState(false)
  const [routes, setRoutes] = useState<Route[]>([])
  const [variant, setVariant] = useState(start.variant)
  const route = routes[variant] ?? routes[0] ?? null
  const [routeState, setRouteState] = useState<'idle' | 'loading' | 'saved' | 'no-route' | 'network'>('idle')
  const [attempt, setAttempt] = useState(0)
  const [stationFile, setStationFile] = useState<Awaited<ReturnType<typeof loadStations>> | null>(null)
  const [stationsFailed, setStationsFailed] = useState(false)
  const [brand, setBrand] = useState('')
  const [onlyFuel, setOnlyFuel] = useState(false)
  const [picking, setPicking] = useState<string | null>(null)
  const [focus, setFocus] = useState<{ station: Station; at: number } | null>(null)
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null)
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [copied, setCopied] = useState(false)
  const [install, setInstall] = useState<InstallEvent | null>(null)
  const [resultVisible, setResultVisible] = useState(true)
  const [now, setNow] = useState(() => new Date())

  const onCar = (patch: Partial<Car>) => setCars((all) => all.map((c) => (c.id === car.id ? { ...c, ...patch } : c)))
  const onSettings = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }))

  // Збереження на пристрої. Розрахунок із чужого посилання нічого не перезаписує.
  useEffect(() => {
    if (guest) return
    save('stops', stops)
    save('cars', cars)
    save('carId', carId)
    save('settings', settings)
  }, [guest, stops, cars, carId, settings])
  useEffect(() => {
    save('lang', lang)
    document.documentElement.lang = lang
    document.title = `Trip Calculator: ${dicts[lang].tagline.toLowerCase()}`
  }, [lang])
  useEffect(() => {
    if (theme === 'auto') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = theme
    try {
      if (theme === 'auto') localStorage.removeItem('tc:theme')
      else localStorage.setItem('tc:theme', theme)
    } catch {
      // Без сховища тема діє до закриття сторінки.
    }
  }, [theme])

  useEffect(() => {
    fetch('./data/prices.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setPrices)
      .catch(() => setPricesFailed(true))
    const reload = () => location.reload()
    const onInstall = (e: Event) => {
      e.preventDefault()
      setInstall(e as InstallEvent)
    }
    const timer = setInterval(() => setNow(new Date()), 60_000)
    window.addEventListener('hashchange', reload)
    window.addEventListener('beforeinstallprompt', onInstall)
    return () => {
      clearInterval(timer)
      window.removeEventListener('hashchange', reload)
      window.removeEventListener('beforeinstallprompt', onInstall)
    }
  }, [])

  // Маршрут.
  const places = useMemo(() => stops.flatMap((s) => (s.place ? [s.place] : [])), [stops])
  const complete = !!stops[0].place && !!stops[stops.length - 1].place
  const routeKey = complete ? `${places.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(';')}|${settings.roundTrip}|${settings.roundTrip && settings.directReturn}` : ''
  const placesRef = useRef(places)
  placesRef.current = places
  const lastKey = useRef(routeKey)
  useEffect(() => {
    // Старі цифри поруч із новими назвами вводили б в оману, тож прибираємо їх одразу.
    if (lastKey.current !== routeKey) {
      setVariant(0)
      setRoutes([])
    }
    lastKey.current = routeKey
    if (!routeKey) {
      setRoutes([])
      setRouteState('idle')
      return
    }
    const abort = new AbortController()
    setRouteState('loading')
    const timer = setTimeout(() => {
      fetchRoutes(placesRef.current, settings.roundTrip, settings.directReturn, abort.signal)
        .then((r) => {
          setRoutes(r)
          setRouteState('idle')
        })
        .catch((e) => {
          if (abort.signal.aborted) return
          const code = e instanceof RouteError ? e.code : 'network'
          const saved = load<SavedRoute | null>('route', null)
          if (code === 'network' && saved?.key === routeKey && saved.routes) {
            setRoutes(saved.routes)
            setVariant(saved.variant)
            setRouteState('saved')
          } else {
            setRoutes([])
            setRouteState(code)
          }
        })
    }, 250)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [routeKey, attempt, settings.roundTrip, settings.directReturn])

  // Останній маршрут для роботи без інтернету.
  useEffect(() => {
    if (routes.length && routeState === 'idle' && routeKey) save('route', { key: routeKey, routes: routes.map(slim), variant } satisfies SavedRoute)
  }, [routes, variant, routeState, routeKey])

  // Область першої точки, якщо її не дав пошук.
  useEffect(() => {
    const first = stops[0]
    if (!first.place || first.place.region) return
    let live = true
    nearestPlace(first.place)
      .then((n) => {
        if (live && n) setStops((all) => all.map((s) => (s.id === first.id && s.place && !s.place.region ? { ...s, place: { ...s.place, region: n.region } } : s)))
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [stops])

  useEffect(() => {
    if (!route || stationFile || stationsFailed) return
    loadStations().then(setStationFile).catch(() => setStationsFailed(true))
  }, [route, stationFile, stationsFailed])

  const setPlace = useCallback((id: string, place: Place) => {
    setStops((all) => all.map((s) => (s.id === id ? { ...s, place } : s)))
  }, [])
  const setPoint = useCallback(
    (id: string, at: LatLng) => {
      setPlace(id, { ...at, name: `${at.lat.toFixed(4)}, ${at.lng.toFixed(4)}` })
      void describePoint(at).then((described) =>
        setStops((all) => all.map((s) => (s.id === id && s.place?.lat === at.lat && s.place.lng === at.lng ? { ...s, place: described } : s))),
      )
    },
    [setPlace],
  )

  // Недавні місця для порожнього поля.
  useEffect(() => {
    if (guest || !route) return
    setRecent((old) => {
      const next = [...placesRef.current, ...old].filter((p, i, a) => a.findIndex((x) => x.name === p.name) === i).slice(0, 5)
      save('recent', next)
      return next
    })
  }, [guest, route])

  const locate = (id: string) => {
    setMessage({ text: t.locating })
    if (!navigator.geolocation) return setMessage({ text: t.locationDenied, bad: true })
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setMessage(null)
        setPoint(id, { lat: coords.latitude, lng: coords.longitude })
      },
      () => setMessage({ text: t.locationDenied, bad: true }),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    )
  }

  const pickOnMap = (id: string) => {
    setPicking(id)
    document.querySelector('.map')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const addFromMap = (role: 'from' | 'via' | 'to', at: LatLng) => {
    if (role === 'via') {
      const stop = { id: newId(), place: null }
      setStops((all) => [...all.slice(0, -1), stop, all[all.length - 1]])
      setPoint(stop.id, at)
    } else setPoint(stops[role === 'from' ? 0 : stops.length - 1].id, at)
  }

  const importLink = async (text: string) => {
    const result = parseGoogleMaps(text)
    if (result.kind === 'none') return setMessage({ text: t.importNone, bad: true })
    const points = result.kind === 'points' ? result.points : result.hints
    if (!points.length) return setMessage({ text: t.importShort, bad: true })
    setMessage({ text: t.importing })
    const missing: string[] = []
    const found: Place[] = []
    for (const p of points.slice(0, 12)) {
      const place = await resolvePoint(p, lang)
      if (place) found.push(place)
      else missing.push(p.name ?? '?')
    }
    if (found.length === 1) setStops((all) => [...all.slice(0, -1), { ...all[all.length - 1], place: found[0] }])
    else if (found.length > 1) setStops(toStops(found))
    const text2 = [
      found.length > 1 && t.importDone(found.length),
      found.length === 1 && points.length === 1 && t.importOne,
      result.kind === 'short' && t.importHints,
      missing.length && t.importNotFound(missing.join(', ')),
    ].filter(Boolean).join('. ').replace(/\.\./g, '.')
    setMessage({ text: text2, bad: missing.length > 0 })
  }

  // «Поділитися» з Google Maps в установлений додаток (Android).
  const importRef = useRef(importLink)
  importRef.current = importLink
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const text = ['title', 'text', 'url'].map((k) => q.get(k)).filter(Boolean).join('\n')
    if (!text) return
    history.replaceState(null, '', location.pathname)
    void importRef.current(text)
  }, [])

  // Розрахунок.
  const region = settings.priceRegion ?? stops[0].place?.region
  const auto = prices && regionPrice(prices, region, car.fuel)
  const price = settings.manualPrice[car.fuel] ?? auto?.price ?? null
  const distance = route?.legs.reduce((s, l) => s + l.distanceKm, 0) ?? 0
  const minutes = route?.legs.reduce((s, l) => s + l.durationMin, 0) ?? 0
  const cost =
    route && car.consumption && price
      ? calcCost({
          distanceKm: distance,
          consumption: car.consumption,
          price,
          people: settings.people,
          driverPays: settings.driverPays,
          wearRate: settings.wearOn ? (settings.wearRate ?? 0) : 0,
          extras: (settings.parking ?? 0) + (settings.tolls ?? 0) + (settings.food ?? 0),
        })
      : null
  const refuel = route && car.consumption && car.tank && car.level !== null ? calcRefuel({ distanceKm: distance, consumption: car.consumption, tank: car.tank, level: car.level }) : null

  const allStations = useMemo(() => (route && stationFile ? stationsAlong(stationFile, route, car.fuel) : []), [route, stationFile, car.fuel])
  const activeBrand = allStations.some((s) => s.brand === brand) ? brand : ''
  const visibleStations = useMemo(
    () => allStations.filter((s) => (!activeBrand || s.brand === activeBrand) && (!onlyFuel || s.hasFuel === true)),
    [allStations, activeBrand, onlyFuel],
  )
  const advice = refuel && !refuel.enough ? adviseStations(visibleStations, refuel.stopsKm[0]) : []

  const depart = settings.departure ? new Date(settings.departure) : now
  const outMinutes = route?.legs.slice(0, route.outboundLegs).reduce((s, l) => s + l.durationMin, 0) ?? 0
  const arrival = new Date(depart.getTime() + outMinutes * 60_000)
  const curfew = !!route && hitsCurfew(depart, minutes, settings.curfewFrom, settings.curfewTo)

  const names = places.map((p) => p.name)
  const backNames = settings.directReturn ? [names[names.length - 1], names[0]] : [...names].reverse()
  const routeTitle = `${names.map((n) => shown(n, lang)).join(' → ')}${settings.roundTrip ? ' ↔' : ''}`
  const links = route ? exportLinks(tripPoints(places, settings.roundTrip, settings.directReturn), isCoarse() ? 3 : 9) : []

  const share = async () => {
    const hash = encodeShare({ places, car, price, variant: routes[variant] ? variant : 0, settings: { ...settings } })
    const url = `${location.origin}${location.pathname}#${hash}`
    const text = t.shareText(routeTitle, cost ? money(cost.total, lang) : km(distance, lang))
    try {
      if (navigator.share && isCoarse()) await navigator.share({ title: 'Trip Calculator', text, url })
      else {
        await navigator.clipboard.writeText(url)
        setCopied(true)
        setTimeout(() => setCopied(false), 3000)
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') window.prompt(t.share, url)
    }
  }

  const showStation = (station: Station) => {
    setFocus({ station, at: Date.now() })
    document.querySelector('.map')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  const openTank = () => {
    setOpen((o) => ({ ...o, tank: true }))
    setTimeout(() => document.getElementById('tank-size')?.focus(), 50)
  }
  const example = () => {
    setStops(toStops(EXAMPLE))
    if (!car.consumption) onCar({ consumption: 7.5 })
  }

  const resultRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = resultRef.current
    if (!el || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([e]) => setResultVisible(e.isIntersecting), { rootMargin: '0px 0px -90px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const systemDark = matchMedia('(prefers-color-scheme: dark)').matches
  const dark = theme === 'auto' ? systemDark : theme === 'dark'
  const isIos = /iphone|ipad/i.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches

  return (
    <>
      <a className="skip" href="#result" onClick={(e) => { e.preventDefault(); resultRef.current?.focus() }}>{t.skip}</a>
      <header className="top">
        <div className="brand">
          <img src="./icon.svg" alt="" width="36" height="36" />
          <div>
            <h1>Trip Calculator</h1>
            <p>{t.tagline}</p>
          </div>
        </div>
        <div className="prefs">
          <button type="button" className="theme" aria-label={dark ? t.toLight : t.toDark} title={dark ? t.toLight : t.toDark} onClick={() => setTheme(dark === systemDark ? (dark ? 'light' : 'dark') : 'auto')}>
            <Icon name={dark ? 'sun' : 'moon'} />
          </button>
          <div className="langs" role="group" aria-label={t.language}>
            <button type="button" lang="uk" aria-pressed={lang === 'uk'} aria-label="УКР, українська" onClick={() => setLang('uk')}>УКР</button>
            <button type="button" lang="en" aria-pressed={lang === 'en'} aria-label="ENG, English" onClick={() => setLang('en')}>ENG</button>
          </div>
        </div>
      </header>

      {guest && (
        <aside className="shared">
          {t.sharedBanner}{' '}
          <button type="button" className="link" onClick={() => { history.replaceState(null, '', location.pathname); location.reload() }}>{t.sharedExit}</button>
        </aside>
      )}

      <main>
        <div className="col inputs">
          <RoutePanel
            t={t} lang={lang} stops={stops} setStops={setStops} recent={recent}
            roundTrip={settings.roundTrip} directReturn={settings.directReturn}
            onRoundTrip={(roundTrip) => onSettings({ roundTrip })} onDirectReturn={(directReturn) => onSettings({ directReturn })}
            onLocate={locate} onPickOnMap={pickOnMap} onImport={(text) => void importLink(text)} message={message}
          />
          <CarPanel
            t={t} lang={lang} car={car} cars={cars} onCar={onCar} onSelect={setCarId}
            onAdd={() => {
              const next = emptyCar()
              setCars((all) => [...all, next])
              setCarId(next.id)
              setTimeout(() => document.getElementById('consumption')?.focus(), 50)
            }}
            onDelete={() => {
              const rest = cars.filter((c) => c.id !== car.id)
              setCars(rest)
              setCarId(rest[0].id)
            }}
            prices={prices} pricesFailed={pricesFailed} region={region} priceRegion={settings.priceRegion}
            onPriceRegion={(priceRegion) => onSettings({ priceRegion })} manual={settings.manualPrice}
            onManual={(fuel: Fuel, value) =>
              setSettings((s) => {
                const manualPrice = { ...s.manualPrice }
                if (value) manualPrice[fuel] = value
                else delete manualPrice[fuel]
                return { ...s, manualPrice }
              })
            }
          />
          <ExtrasPanel t={t} lang={lang} car={car} onCar={onCar} settings={settings} onSettings={onSettings} open={open} onOpen={(k, v) => setOpen((o) => (o[k] === v ? o : { ...o, [k]: v }))} />
        </div>

        <div className="col output">
          <MapView
            t={t} lang={lang} stops={stops} route={route} stations={visibleStations} focus={focus} picking={picking}
            onPick={(at) => { if (picking) setPoint(picking, at); setPicking(null) }}
            onCancelPick={() => setPicking(null)} onMove={setPoint} onAdd={addFromMap}
          />

          <section className="card result" id="result" ref={resultRef} tabIndex={-1} aria-label={t.result} aria-busy={routeState === 'loading'}>
            {cost && price ? (
              <Board t={t} lang={lang} cost={cost} people={settings.people} />
            ) : (
              <div className="board empty">
                <p>{!route ? (routeState === 'loading' ? t.routing : t.empty) : !car.consumption ? t.needConsumption : t.needPrice}</p>
                {!route && routeState === 'idle' && <button type="button" className="btn amber" onClick={example}>{t.example}</button>}
              </div>
            )}

            <div aria-live="polite">
              {routeState === 'loading' && route && <p className="note">{t.routing}</p>}
              {routeState === 'no-route' && <p className="note bad">{t.noRoute}</p>}
              {(routeState === 'network' || routeState === 'saved') && (
                <p className="note bad">
                  {routeState === 'saved' ? t.savedRoute : t.routeFailed}{' '}
                  <button type="button" className="link" onClick={() => setAttempt((a) => a + 1)}>{t.retry}</button>
                </p>
              )}
              {route && route.snapMeters > 1500 && <p className="note bad">{t.farFromRoad(km(route.snapMeters / 1000, lang))}</p>}
              {curfew && <p className="note bad" data-testid="curfew">{t.curfewWarn(settings.curfewFrom, settings.curfewTo)}{settings.roundTrip && ` ${t.curfewBack}`}</p>}
            </div>

            {route && names.length === route.outboundLegs + 1 && (
              <>
                <dl className="facts">
                  <div><dt>{t.distance}</dt><dd data-testid="distance">{km(distance, lang)}</dd></div>
                  <div><dt>{t.time}</dt><dd>{duration(minutes, lang)}</dd></div>
                  <div><dt>{t.arrival}</dt><dd>{clock(arrival, lang)}</dd></div>
                </dl>
                {routes.length > 1 && (
                  <fieldset className="variants">
                    <legend>{t.variants}</legend>
                    {routes.map((r, i) => (
                      <label key={i}>
                        <input type="radio" name="variant" checked={r === route} onChange={() => setVariant(i)} />
                        <span>
                          <b>{km(r.legs.reduce((s, l) => s + l.distanceKm, 0), lang)}</b> {duration(r.legs.reduce((s, l) => s + l.durationMin, 0), lang)}
                        </span>
                      </label>
                    ))}
                  </fieldset>
                )}
                <div className="signs">
                  <RoadSign t={t} lang={lang} title={settings.roundTrip ? t.there : undefined} names={names} legs={route.legs.slice(0, route.outboundLegs)} testId="sign-there" />
                  {route.legs.length > route.outboundLegs && <RoadSign t={t} lang={lang} title={t.back} names={backNames} legs={route.legs.slice(route.outboundLegs)} testId="sign-back" />}
                </div>
                <div className="actions">
                  {links.map((href, i) => (
                    <a key={href} className="btn" href={href} target="_blank" rel="noreferrer" data-testid="gmaps">
                      <Icon name="out" />
                      {links.length > 1 ? t.googlePart(i + 1) : t.openGoogle}
                    </a>
                  ))}
                  <button type="button" className="btn ghost" onClick={() => void share()}>
                    <Icon name="share" />
                    <span role="status">{copied ? t.copied : t.share}</span>
                  </button>
                </div>
                {links.length > 1 && <p className="hint">{t.googleSplit}</p>}
                <div className="details">
                  {cost && price && <Breakdown t={t} lang={lang} cost={cost} price={price} distanceKm={distance} settings={settings} />}
                  <Refuel t={t} lang={lang} car={car} price={price} refuel={refuel} advice={advice} onFill={openTank} onStation={showStation} />
                </div>
                <p className="hint">{t.mapNote}</p>
              </>
            )}
          </section>

          {route && stationsFailed && <p className="card">{t.stationsFailed}</p>}
          {route && stationFile && (
            <Stations t={t} lang={lang} all={allStations} visible={visibleStations} updated={stationFile.updated} fuel={car.fuel} brand={activeBrand} onBrand={setBrand} onlyFuel={onlyFuel} onOnlyFuel={setOnlyFuel} prices={prices} onStation={showStation} />
          )}
        </div>
      </main>

      <footer>
        {install && <button type="button" className="btn ghost" onClick={() => { void install.prompt(); setInstall(null) }}>{t.install}</button>}
        {isIos && <p>{t.installIos}</p>}
        <p>{t.privacy}</p>
        <p>
          {t.credits} <a href="https://index.minfin.com.ua/ua/markets/fuel/" target="_blank" rel="noreferrer">{lang === 'uk' ? 'Мінфін' : 'Minfin'}</a>.{' '}
          <a href="https://github.com/troyqa/trip-calculator" target="_blank" rel="noreferrer">{t.source}</a>
        </p>
      </footer>

      {cost && !resultVisible && (
        <button type="button" className="sticky" onClick={() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
          <span>{km(distance, lang)}</span>
          <strong>{money(cost.total, lang)}</strong>
          {settings.people > 1 && <span>{t.perPerson}: {money(cost.perPerson, lang)}</span>}
        </button>
      )}
    </>
  )
}

async function resolvePoint(p: ImportedPoint, lang: Lang): Promise<Place | null> {
  if (p.lat !== undefined && p.lng !== undefined) {
    const at = { lat: p.lat, lng: p.lng }
    if (p.name) return { ...at, name: p.name.split(',').slice(0, 2).join(',').replace(/,\s*(\S+\s+)?(область|oblast|region)$/i, ''), region: (await nearestPlace(at).catch(() => null))?.region }
    return describePoint(at)
  }
  return p.name ? findByName(p.name, lang) : null
}
