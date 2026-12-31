import { useState } from 'react'

export default function VesselMap() {
  const [zoom, setZoom] = useState(1)

  return (
    <figure className="vessel-map">
      <img
        src="/caribbean-map.png"
        alt="Caribbean map showing the sample route from Miami to St. Croix, with Florida, Puerto Rico, and the U.S. Virgin Islands"
        style={{ transform: `scale(${zoom})` }}
      />
      <div className="map-zoom">
        <button type="button" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(2.25, Number((value + 0.25).toFixed(2))))}>+</button>
        <button type="button" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(1, Number((value - 0.25).toFixed(2))))}>−</button>
      </div>
      <figcaption>© OpenStreetMap contributors</figcaption>
    </figure>
  )
}
