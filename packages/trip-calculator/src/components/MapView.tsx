import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
import type { Dict } from '../i18n'
import type { Station } from '../lib/stations'
import type { Lang, LatLng, Route, Stop } from '../lib/types'
import { shown } from './PlaceInput'
import { stopLabel } from './RoutePanel'

interface Props {
  t: Dict
  lang: Lang
  stops: Stop[]
  route: Route | null
  stations: Station[]
  focus: { station: Station; at: number } | null
  picking: string | null
  onPick: (at: LatLng) => void
  onCancelPick: () => void
  onMove: (id: string, at: LatLng) => void
  onAdd: (role: 'from' | 'via' | 'to', at: LatLng) => void
}

const UKRAINE = L.latLngBounds([45.6, 22.5], [51.8, 39.6])

export function MapView(p: Props) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map>(null)
  const layers = useRef<{ route: L.LayerGroup; stations: L.LayerGroup; stops: L.LayerGroup }>(null)
  const latest = useRef(p)
  latest.current = p

  useEffect(() => {
    const m = L.map(box.current!, { zoomControl: false, preferCanvas: true, zoomSnap: 0.5, zoomDelta: 1 }).fitBounds(UKRAINE)
    map.current = m
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m)
    m.attributionControl.setPrefix(false)
    layers.current = { route: L.layerGroup().addTo(m), stations: L.layerGroup().addTo(m), stops: L.layerGroup().addTo(m) }
    m.on('click', (e: L.LeafletMouseEvent) => {
      const { t, picking, onPick, onAdd } = latest.current
      const at = { lat: e.latlng.lat, lng: e.latlng.wrap().lng }
      if (picking) return onPick(at)
      const menu = document.createElement('div')
      menu.className = 'map-menu'
      for (const [role, label] of [['from', t.setFrom], ['via', t.setVia], ['to', t.setTo]] as const) {
        const b = document.createElement('button')
        b.type = 'button'
        b.textContent = label
        b.onclick = () => {
          m.closePopup()
          onAdd(role, at)
        }
        menu.append(b)
      }
      L.popup({ closeButton: false }).setLatLng(e.latlng).setContent(menu).openOn(m)
    })
    const observer = new ResizeObserver(() => m.invalidateSize())
    observer.observe(box.current!)
    return () => {
      observer.disconnect()
      m.remove()
    }
  }, [])

  useEffect(() => {
    const zoom = L.control.zoom({ position: 'bottomright', zoomInTitle: p.t.zoomIn, zoomOutTitle: p.t.zoomOut }).addTo(map.current!)
    return () => void zoom.remove()
  }, [p.t])

  useEffect(() => {
    const group = layers.current!.stops.clearLayers()
    p.stops.forEach((s, i) => {
      if (!s.place) return
      const label = stopLabel(i, p.stops.length)
      const marker = L.marker([s.place.lat, s.place.lng], {
        draggable: true,
        keyboard: false,
        zIndexOffset: 1000,
        title: `${shown(s.place.name, p.lang)}. ${p.t.dragMarker}`,
        icon: L.divIcon({ className: `stop-marker ${i === 0 ? 'a' : i === p.stops.length - 1 ? 'b' : ''}`, html: `<span>${label}</span>`, iconSize: [32, 32], iconAnchor: [16, 16] }),
      })
      marker.on('dragend', () => {
        const { lat, lng } = marker.getLatLng()
        latest.current.onMove(s.id, { lat, lng })
      })
      group.addLayer(marker)
    })
    const placed = p.stops.flatMap((s) => (s.place ? [[s.place.lat, s.place.lng] as [number, number]] : []))
    if (!p.route && placed.length) map.current!.fitBounds(L.latLngBounds(placed), { maxZoom: 11, padding: [48, 48] })
  }, [p.stops, p.lang, p.t, p.route])

  useEffect(() => {
    const group = layers.current!.route.clearLayers()
    if (!p.route || p.route.path.length < 2) return
    const line = L.polyline(p.route.path, { color: '#fff', weight: 9, opacity: 0.85, interactive: false })
    group.addLayer(line)
    group.addLayer(L.polyline(p.route.path, { color: '#0b5fd0', weight: 5, interactive: false }))
    map.current!.fitBounds(line.getBounds(), { padding: [36, 36] })
  }, [p.route])

  useEffect(() => {
    const group = layers.current!.stations.clearLayers()
    for (const s of p.stations) {
      const dot = L.circleMarker([s.lat, s.lng], { radius: 6, color: '#151a18', weight: 1.5, fillColor: '#ffb81c', fillOpacity: 1, bubblingMouseEvents: false })
      dot.bindPopup(stationPopup(s, p.t))
      group.addLayer(dot)
    }
  }, [p.stations, p.t])

  useEffect(() => {
    if (!p.focus) return
    const { station } = p.focus
    map.current!.setView([station.lat, station.lng], 14)
    L.popup().setLatLng([station.lat, station.lng]).setContent(stationPopup(station, latest.current.t)).openOn(map.current!)
  }, [p.focus])

  const pickingIndex = p.stops.findIndex((s) => s.id === p.picking)
  return (
    <section className={`map${p.picking ? ' picking' : ''}`} aria-label={p.t.map}>
      <div className="map-box" ref={box} />
      {p.picking && (
        <div className="pick-banner" role="status">
          <span>{p.t.mapPick(stopLabel(pickingIndex, p.stops.length))}</span>
          <button type="button" className="btn small" onClick={p.onCancelPick}>{p.t.cancel}</button>
        </div>
      )}
    </section>
  )
}

function stationPopup(s: Station, t: Dict) {
  const el = document.createElement('div')
  const name = document.createElement('b')
  name.textContent = s.brand || t.noBrand
  const link = document.createElement('a')
  link.href = `https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`
  link.target = '_blank'
  link.rel = 'noreferrer'
  link.textContent = t.openGoogle
  el.append(name, document.createElement('br'), link)
  return el
}
