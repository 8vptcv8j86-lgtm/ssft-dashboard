import { useEffect, useRef } from 'react'
import L from 'leaflet'

const MIAMI: [number, number] = [25.7617, -80.1918]
const ST_CROIX: [number, number] = [17.7275, -64.7467]

export default function VesselMap() {
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!ref.current) return
    const map = L.map(ref.current, {
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: false,
    })
    map.fitBounds([MIAMI, ST_CROIX], { padding: [18, 18] })

    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 18,
    }).addTo(map)

    L.polyline([MIAMI, [22.4, -74.8], ST_CROIX], {
      color: '#2563eb',
      weight: 3,
      dashArray: '6 6',
    }).addTo(map)

    L.circleMarker(ST_CROIX, {
      radius: 7,
      color: '#ffffff',
      weight: 2,
      fillColor: '#16a34a',
      fillOpacity: 1,
    })
      .addTo(map)
      .bindTooltip('St. Croix', { permanent: true, direction: 'bottom', offset: [0, 8] })

    const resize = () => {
      map.invalidateSize()
      map.fitBounds([MIAMI, ST_CROIX], { padding: [18, 18] })
    }
    const timer = window.setTimeout(resize, 120)
    window.addEventListener('resize', resize)

    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('resize', resize)
      map.remove()
    }
  }, [])

  return <div ref={ref} className="vessel-map" />
}
