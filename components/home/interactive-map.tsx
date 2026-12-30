'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Navigation,
  Clock,
  Car,
  ExternalLink,
  X,
  Loader2,
  Footprints,
  Bike,
  ArrowUp,
  ArrowUpRight,
  ArrowUpLeft,
  CornerUpRight,
  CornerUpLeft,
  RotateCcw,
  Flag,
  Crosshair,
  ChevronDown,
  ChevronUp,
  Plus,
  Minus,
  Phone,
} from 'lucide-react'
// Leaflet's base stylesheet — static import so Next.js bundles it at build time.
// The Leaflet JS itself is dynamic-imported below to keep the initial bundle slim.
import 'leaflet/dist/leaflet.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useAuth } from '@/hooks/use-auth'
import { BRANCH_COORDINATES } from '@/lib/branch-coordinates'
import {
  getCameraOffset,
  getPanelInsets,
  getRoutePadding,
  isInComfortableView,
} from '@/lib/map-camera'
import { getFallbackTileLayerConfig, type MapTileLayerConfig } from '@/lib/map-tiles'

// Escape user-supplied strings before they go into the marker's innerHTML.
function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// Builds the inner HTML for the "you are here" marker. When a customer is
// signed in we render their avatar (or initials) inside a white-ringed,
// pin-pointed bubble — the Snapchat-style personal marker — layered over the
// same pulsing halo. Logged-out visitors get the classic anonymous dot.
function buildUserMarkerHtml(authUser: {
  firstName?: string
  lastName?: string
  avatarUrl?: string
} | null): string {
  const pulse = `<span class="ds-user-pulse"></span>`
  const heading = `
    <span class="ds-user-heading" style="display:none">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="#7B2D8E" aria-hidden="true">
        <path d="M12 2 4 20l8-4 8 4z"/>
      </svg>
    </span>`

  if (authUser) {
    const name = `${authUser.firstName ?? ''} ${authUser.lastName ?? ''}`.trim()
    const initials =
      (`${authUser.firstName?.[0] ?? ''}${authUser.lastName?.[0] ?? ''}`.trim() || 'You')
        .toUpperCase()
    const inner = authUser.avatarUrl
      ? `<img class="ds-user-photo" src="${escapeHtml(authUser.avatarUrl)}" alt="${escapeHtml(name || 'You')}" referrerpolicy="no-referrer" />`
      : `<span class="ds-user-initials">${escapeHtml(initials)}</span>`
    return `
      <div class="ds-user-root ds-user-root--avatar" aria-label="${escapeHtml(name || 'Your location')}">
        ${pulse}
        ${heading}
        <span class="ds-user-bubble">${inner}</span>
        <span class="ds-user-stem"></span>
      </div>`
  }

  return `
    <div class="ds-user-root" aria-label="Your location">
      ${pulse}
      ${heading}
      <span class="ds-user-ring">
        <span class="ds-user-core"></span>
      </span>
    </div>`
}

// Coordinates for our two Lagos branches.
// Exposed so the parent can pass them down or tests can reference them.
export type BranchId = 'vi' | 'ikoyi'

export interface Branch {
  id: BranchId
  name: string
  address: string
  phone: string
  whatsapp: string
  hours: string
  lat: number
  lng: number
}

export const BRANCHES: Branch[] = [
  {
    id: 'vi',
    name: 'Victoria Island',
    address: '237B Muri Okunola Street, VI, Lagos',
    phone: '+234 906 183 6625',
    whatsapp: '+2349061836625',
    hours: 'Sun & Mon: 1pm – 7pm · Tue – Thu: 10am – 7pm · Fri & Sat: 10am – 10pm',
    ...BRANCH_COORDINATES.vi,
  },
  {
    id: 'ikoyi',
    name: 'Ikoyi',
    address: '9 Agbeke Rotinwa Cl, Dolphin Extension Estate, Ikoyi, Lagos 106104',
    phone: '+234 901 313 4945',
    whatsapp: '+2349013134945',
    hours: 'Tue – Thu: 10am – 7pm · Fri & Sat: 10am – 10pm (Closed Sun & Mon)',
    ...BRANCH_COORDINATES.ikoyi,
  },
]

// Close enough to show the branch's own street, its name and its neighbours.
const BRANCH_ZOOM = 16

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]'

type LatLng = { lat: number; lng: number }

// A single turn-by-turn instruction, modelled on OSRM's `RouteStep`. We keep
// just the fields we actually render so the UI is trivial to reason about.
export interface RouteStep {
  instruction: string   // Human-readable "Turn right onto Awolowo Road"
  distanceM: number     // Length of this step in metres
  durationS: number     // Duration of this step in seconds
  maneuver: string      // 'turn' | 'depart' | 'arrive' | 'continue' | …
  modifier?: string     // 'left' | 'right' | 'slight left' | …
  name?: string         // Street name for the step
  start: [number, number] // [lat, lng] — step's starting point
}

type RouteInfo = {
  distanceKm: number
  durationMin: number
  coords: [number, number][]
  steps: RouteStep[]
}

// Travel modes supported inside the map. OSRM's public demo only provides
// driving / walking / cycling profiles — motorcycle reuses the driving graph
// but applies a 0.85x duration multiplier to reflect how motorbikes weave
// through Lagos traffic, and deep-links to Google Maps with `two-wheeler`.
export type TravelMode = 'car' | 'walk' | 'bike' | 'motor'

interface ModeConfig {
  id: TravelMode
  label: string
  osrm: 'driving' | 'walking' | 'cycling'
  googleMode: 'driving' | 'walking' | 'bicycling' | 'two-wheeler'
  icon: typeof Car
  durationFactor: number
  // Fallback km/h for when OSRM is unreachable (for haversine estimates)
  fallbackKmh: number
  // Style for the fallback dashed polyline
  dashArray: string
}

const MODES: Record<TravelMode, ModeConfig> = {
  car: {
    id: 'car',
    label: 'Drive',
    osrm: 'driving',
    googleMode: 'driving',
    icon: Car,
    durationFactor: 1,
    fallbackKmh: 25,
    dashArray: '',
  },
  motor: {
    id: 'motor',
    label: 'Motorcycle',
    osrm: 'driving',
    googleMode: 'two-wheeler',
    icon: MotorcycleIcon,
    durationFactor: 0.85,
    fallbackKmh: 35,
    dashArray: '',
  },
  bike: {
    id: 'bike',
    label: 'Bike',
    osrm: 'cycling',
    googleMode: 'bicycling',
    icon: Bike,
    durationFactor: 1,
    fallbackKmh: 15,
    dashArray: '1,11',
  },
  walk: {
    id: 'walk',
    label: 'Walk',
    osrm: 'walking',
    googleMode: 'walking',
    icon: Footprints,
    durationFactor: 1,
    fallbackKmh: 5,
    dashArray: '1,11',
  },
}

const MODE_ORDER: TravelMode[] = ['car', 'motor', 'bike', 'walk']

// Lucide doesn't ship a motorcycle glyph, so we inline a compact SVG that
// matches the stroke-width of neighbouring icons. Typed loosely to share the
// `typeof Car` slot in MODES above.
function MotorcycleIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <circle cx="5.5" cy="17" r="3.5" />
      <circle cx="18.5" cy="17" r="3.5" />
      <path d="M15 6h3l2 4" />
      <path d="M5.5 17 8 10l4 4h4" />
      <path d="M8 10h5" />
    </svg>
  )
}

interface InteractiveMapProps {
  activeBranchId?: BranchId
  onSelectBranch?: (id: BranchId) => void
  height?: string
}

// Haversine fallback if OSRM is unreachable — distance as the crow flies (km)
function haversine(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const R = 6371
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(x))
}

// Turn a raw OSRM maneuver into a short, readable instruction. We don't use
// the optional `osrm-text-instructions` lib because it'd pull ~60kB for what
// amounts to a small lookup table — this covers everything OSRM emits in
// driving / cycling / walking profiles.
function osrmStepToText(
  step: {
    name?: string
    maneuver: { type: string; modifier?: string }
  },
  destinationName: string,
): string {
  const { type, modifier } = step.maneuver
  const road = step.name?.trim()
  const onRoad = road ? ` onto ${road}` : ''
  const stayOn = road ? ` on ${road}` : ''
  const modLabel =
    modifier === 'slight left' ? 'slight left'
    : modifier === 'slight right' ? 'slight right'
    : modifier === 'sharp left' ? 'sharp left'
    : modifier === 'sharp right' ? 'sharp right'
    : modifier === 'left' ? 'left'
    : modifier === 'right' ? 'right'
    : modifier === 'straight' ? 'straight'
    : modifier === 'uturn' ? 'U-turn'
    : modifier || ''

  switch (type) {
    case 'depart':       return road ? `Head out on ${road}` : 'Start the route'
    case 'arrive':       return `Arrive at ${destinationName}`
    case 'turn':         return `Turn ${modLabel}${onRoad}`
    case 'new name':     return road ? `Continue on ${road}` : 'Continue'
    case 'continue':     return modLabel && modLabel !== 'straight' ? `Keep ${modLabel}${stayOn}` : `Continue${stayOn}`
    case 'merge':        return `Merge ${modLabel}${onRoad}`.trim()
    case 'on ramp':      return `Take the ramp${modLabel ? ` ${modLabel}` : ''}${onRoad}`
    case 'off ramp':     return `Take the exit${modLabel ? ` ${modLabel}` : ''}${onRoad}`
    case 'fork':         return `Keep ${modLabel || 'straight'}${onRoad}`.trim()
    case 'end of road':  return `At the end of the road, turn ${modLabel}${onRoad}`
    case 'roundabout':
    case 'rotary':       return `At the roundabout, take the exit${onRoad}`
    case 'roundabout turn': return `At the roundabout, turn ${modLabel}${onRoad}`
    case 'exit roundabout':
    case 'exit rotary':  return `Exit the roundabout${onRoad}`
    case 'notification': return road ? `Continue on ${road}` : 'Continue'
    default:             return modLabel ? `Turn ${modLabel}${onRoad}` : `Continue${stayOn}`
  }
}

// Human readable "0.5 km" / "120 m"
function formatDistance(metres: number): string {
  if (metres < 1000) return `${Math.max(10, Math.round(metres / 10) * 10)} m`
  return `${(metres / 1000).toFixed(metres < 10000 ? 1 : 0)} km`
}

// Render the right directional icon for a maneuver. Icons stay a clean 18px
// square so they line up with the fixed-size rounded squares around them.
function getManeuverIcon(maneuver: string, modifier?: string) {
  const cls = 'w-[18px] h-[18px]'
  if (maneuver === 'arrive') return <Flag className={cls} aria-hidden="true" />
  if (maneuver === 'depart') return <Navigation className={cls} aria-hidden="true" />
  if (maneuver === 'roundabout' || maneuver === 'rotary' || maneuver === 'roundabout turn') {
    return <RotateCcw className={cls} aria-hidden="true" />
  }
  const mod = modifier || ''
  if (mod === 'uturn') return <RotateCcw className={cls} aria-hidden="true" />
  if (mod.includes('sharp') && mod.includes('left')) return <CornerUpLeft className={cls} aria-hidden="true" />
  if (mod.includes('sharp') && mod.includes('right')) return <CornerUpRight className={cls} aria-hidden="true" />
  if (mod.includes('slight') && mod.includes('left')) return <ArrowUpLeft className={cls} aria-hidden="true" />
  if (mod.includes('slight') && mod.includes('right')) return <ArrowUpRight className={cls} aria-hidden="true" />
  if (mod === 'left') return <CornerUpLeft className={cls} aria-hidden="true" />
  if (mod === 'right') return <CornerUpRight className={cls} aria-hidden="true" />
  return <ArrowUp className={cls} aria-hidden="true" />
}

// Pick the step the user is currently on by finding the closest step start.
function nearestStepIndex(steps: RouteStep[], user: LatLng): number {
  if (steps.length === 0) return 0
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < steps.length; i++) {
    const d = haversine(user, { lat: steps[i].start[0], lng: steps[i].start[1] })
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

export default function InteractiveMap({
  activeBranchId = 'vi',
  onSelectBranch,
  height = '420px',
}: InteractiveMapProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  // We store Leaflet itself + the map instance + marker/route references in
  // refs to avoid re-renders when they change.
  const mapRef = useRef<import('leaflet').Map | null>(null)
  const LRef = useRef<typeof import('leaflet') | null>(null)
  const branchMarkersRef = useRef<Record<BranchId, import('leaflet').Marker | null>>({
    vi: null,
    ikoyi: null,
  })
  // User location uses a divIcon Marker now (for a proper pulsing halo look)
  // instead of a flat CircleMarker, so this ref is typed as a Marker.
  const userMarkerRef = useRef<import('leaflet').Marker | null>(null)
  // Signed-in customer — when present we render their avatar in the
  // "you are here" marker (Snapchat-style). Kept in a ref so the Leaflet
  // divIcon builder (which runs outside React's render) always reads the
  // latest value without re-subscribing.
  const { user: authUser } = useAuth()
  const authUserRef = useRef(authUser)
  authUserRef.current = authUser
  const routeLineRef = useRef<import('leaflet').Polyline | null>(null)
  // White "casing" polyline underneath the purple route line — gives the
  // route the crisp outlined look that Google Maps uses so the path stays
  // legible against any tile colour (roads, parks, water).
  const routeCasingRef = useRef<import('leaflet').Polyline | null>(null)

  // Counts route requests so a slow reply never replaces a newer choice.
  const routeRequestRef = useRef(0)
  // Following waits until the route overview has finished animating.
  const overviewUntilRef = useRef(0)

  const [mapReady, setMapReady] = useState(false)
  const [attribution, setAttribution] = useState('')
  const [userLocation, setUserLocation] = useState<LatLng | null>(null)
  const [userHeading, setUserHeading] = useState<number | null>(null)
  const [locating, setLocating] = useState(false)
  const [locateError, setLocateError] = useState<string | null>(null)
  const [route, setRoute] = useState<RouteInfo | null>(null)
  const [routing, setRouting] = useState(false)
  const [currentBranch, setCurrentBranch] = useState<BranchId>(activeBranchId)
  const [travelMode, setTravelMode] = useState<TravelMode>('car')

  // --- Full-page-only "Google Maps"-style state ------------------------
  // `followMode` keeps the map centred on the user as they move (toggled
  // off as soon as the user pans manually, just like Google Maps).
  // `stepsOpen` controls whether the turn-by-turn list is expanded in the
  // bottom card on the full-page variant.
  const [followMode, setFollowMode] = useState(false)
  const [stepsOpen, setStepsOpen] = useState(false)
  // Index of the active step — updated as the user moves along the route.
  const [activeStepIndex, setActiveStepIndex] = useState(0)
  // `watchId` is kept in a ref so the cleanup in `clearRoute` / unmount can
  // cancel the geolocation watcher deterministically.
  const watchIdRef = useRef<number | null>(null)

  // --- "You have arrived" detection -----------------------------------
  // When the live-tracked user is within ARRIVAL_RADIUS_M of any branch,
  // we pop a warm welcome banner — Google-Maps-style, but branded. The
  // banner only fires once per branch per session (via a ref-backed Set)
  // so walking around the lobby doesn't re-trigger it every few seconds.
  const [arrivedBranchId, setArrivedBranchId] = useState<BranchId | null>(null)
  const welcomedBranchesRef = useRef<Set<BranchId>>(new Set())

  // Ephemeral "Use two fingers to move the map" toast — only used on the
  // full-page variant when a touch user tries to single-finger drag.
  const [showTwoFingerHint, setShowTwoFingerHint] = useState(false)

  // Compact embeds (every home-page usage) should NOT hijack touch scrolling.
  // When a user's finger lands on the map while scrolling, Leaflet's default
  // single-finger drag would pan the map and "swallow" the page scroll,
  // making the map content appear to lap/slide around inside its box instead
  // of scrolling the page. Full-page usage (/locations, height="100%") keeps
  // the normal draggable behaviour — but on touch devices we still require
  // two fingers to pan so vertical page scroll is never hijacked there either.
  const isCompact = height !== '100%'

  // Keep internal currentBranch in sync with parent
  useEffect(() => {
    setCurrentBranch(activeBranchId)
  }, [activeBranchId])

  // Initialise Leaflet once on mount (client-only via dynamic import)
  useEffect(() => {
    let cancelled = false

    const init = async () => {
      const L = (await import('leaflet')).default
      if (cancelled || !containerRef.current) return

      LRef.current = L

      // Start centred directly on the active branch. Initialising with the
      // final centre (instead of a generic Lagos centre + animated flyTo)
      // avoids a race where Leaflet's flyTo animation runs before the
      // container has been measured — that race produced "Invalid LatLng
      // object: (NaN, NaN)" because unproject() against a 0×0 map returns
      // NaN. We still do a small animated zoom-in below once the map has
      // a valid size, so the opening still feels alive.
      const initialActive = BRANCHES.find((b) => b.id === activeBranchId) || BRANCHES[0]

      const map = L.map(containerRef.current, {
        center: [initialActive.lat, initialActive.lng],
        zoom: BRANCH_ZOOM,
        minZoom: 9,
        maxZoom: 19,
        zoomControl: false,
        attributionControl: false,
        // Subtle inertia for the premium feel
        inertia: true,
        worldCopyJump: false,
        scrollWheelZoom: false, // Avoid hijacking page scroll
        // On the compact home-page embed, disable single-finger drag so
        // vertical touch gestures scroll the page instead of panning the
        // map. Users can still zoom with the +/- buttons or tap "Open full
        // map" below for the fully interactive experience.
        dragging: !isCompact,
        touchZoom: !isCompact,
        doubleClickZoom: !isCompact,
        boxZoom: !isCompact,
        keyboard: !isCompact,
        tap: true,
      })
      mapRef.current = map

      // Image tiles: only used when the drawn map cannot run. The endpoint
      // checks any CARTO key first, so watermark tiles never show.
      const showImageTiles = async () => {
        let primaryConfig: MapTileLayerConfig = getFallbackTileLayerConfig('osm')
        let backupConfig: MapTileLayerConfig = getFallbackTileLayerConfig('esri')
        try {
          const tileRes = await fetch('/api/map/tile-config', {
            cache: 'no-store',
            signal: AbortSignal.timeout(3000),
          })
          if (tileRes.ok) {
            const data = (await tileRes.json()) as {
              primary?: MapTileLayerConfig
              backup?: MapTileLayerConfig
            }
            if (data?.primary?.url) primaryConfig = data.primary
            if (data?.backup?.url) backupConfig = data.backup
          }
        } catch {
          // Network timeout on config probe — continue with OSM + Esri backup.
        }
        if (cancelled || mapRef.current !== map) return

        const addTileLayer = (cfg: MapTileLayerConfig) => {
          setAttribution(cfg.attribution)
          return L.tileLayer(cfg.url, {
            ...(cfg.subdomains ? { subdomains: cfg.subdomains } : {}),
            maxZoom: cfg.maxZoom,
            className: 'ds-image-tiles',
          }).addTo(map)
        }

        const primaryLayer = addTileLayer(primaryConfig)
        if (primaryConfig.url === backupConfig.url) return
        let loaded = 0
        let failed = 0
        let switched = false
        primaryLayer.on('tileload', () => {
          loaded += 1
        })
        primaryLayer.on('tileerror', () => {
          failed += 1
          if (switched || loaded > 0 || failed < 2 || mapRef.current !== map) return
          switched = true
          map.removeLayer(primaryLayer)
          addTileLayer(backupConfig)
        })
      }

      // The Dermaspace map itself. Resolves false when it cannot be drawn
      // here: no WebGL, or the map data did not arrive in time.
      const showBrandMap = async (): Promise<boolean> => {
        const canvas = document.createElement('canvas')
        const probe = canvas.getContext('webgl2') || canvas.getContext('webgl')
        if (!probe) return false
        probe.getExtension('WEBGL_lose_context')?.loseContext()

        const [{ maplibreGL }, { getBranchMapStyle, VECTOR_MAP_ATTRIBUTION }] = await Promise.all([
          import('@maplibre/maplibre-gl-leaflet'),
          import('@/lib/map-style'),
        ])
        if (cancelled || mapRef.current !== map) return true

        const layer = maplibreGL({
          style: getBranchMapStyle(),
          interactive: false,
          attributionControl: false,
        })
        try {
          layer.addTo(map)
          const gl = layer.getMaplibreMap()
          const drawn = await new Promise<boolean>((resolve) => {
            const timer = setTimeout(() => resolve(false), 8000)
            const settle = (ok: boolean) => {
              clearTimeout(timer)
              resolve(ok)
            }
            gl.once('load', () => settle(true))
            gl.on('error', (e) => {
              // One missing tile is fine; a missing map index is not.
              if ('sourceId' in e && !('tile' in e)) settle(false)
            })
          })
          if (cancelled || mapRef.current !== map) return true
          if (drawn) {
            setAttribution(VECTOR_MAP_ATTRIBUTION)
            return true
          }
        } catch {
          if (cancelled || mapRef.current !== map) return true
          // Drawing failed half way: give Leaflet something safe to tear down.
          const partial = layer as unknown as { _glMap?: { remove: () => void } | null }
          partial._glMap ??= { remove: () => {} }
        }
        map.removeLayer(layer)
        return false
      }

      showBrandMap()
        .catch(() => false)
        .then((drawn) => (drawn || cancelled ? undefined : showImageTiles()))

      for (const branch of BRANCHES) {
        const icon = L.divIcon({
          className: 'dermaspace-marker',
          html: `
            <div class="ds-marker-root${branch.id === activeBranchId ? ' is-active' : ''}">
              <span class="ds-marker-pulse"></span>
              <svg class="ds-marker-pin" viewBox="0 0 48 58" aria-hidden="true">
                <path class="ds-marker-shape" d="M24 56C19 47 4 38 4 23a20 20 0 0 1 40 0c0 15-15 24-20 33z"/>
                <g class="ds-marker-flower">
                  <path d="M24 11c4 4 5.500 8 5.500 11.500S27.500 30 24 32c-3.500-2-5.500-6-5.500-9.500S20 15 24 11z"/>
                  <path d="M12.500 18.500c2.300.2 3.900.9 5 1.900-.5 4.600 1.300 8.900 4.500 11.800-5.700-.6-9.500-5.600-9.500-13.700z"/>
                  <path d="M35.500 18.500c-2.300.2-3.900.9-5 1.900.5 4.600-1.300 8.900-4.500 11.800 5.700-.6 9.500-5.600 9.500-13.700z"/>
                </g>
              </svg>
              <span class="ds-marker-label">${branch.name}</span>
            </div>
          `,
          iconSize: [48, 58],
          iconAnchor: [24, 56],
        })

        const marker = L.marker([branch.lat, branch.lng], { icon, title: branch.name })
          .addTo(map)
          .on('click', () => {
            setCurrentBranch(branch.id)
            onSelectBranch?.(branch.id)
          })
        branchMarkersRef.current[branch.id] = marker
      }

      // Leaflet needs a measured container before the camera can move.
      requestAnimationFrame(() => {
        if (cancelled || mapRef.current !== map) return
        map.invalidateSize()
        setMapReady(true)
      })
    }

    init()

    // --------------------------------------------------------------------
    // Two-finger-pan gate (full-page map, touch devices only).
    //
    // Even on the full-page /locations map, a single-finger touch should
    // never steal the user's vertical page-scroll gesture. We follow the
    // Google-Maps-embed convention: Leaflet's dragging is disabled by
    // default and only enabled while two or more fingers are on the map.
    // A quick hint toast flashes when the user tries to single-finger drag
    // so the affordance is obvious the first time.
    // --------------------------------------------------------------------
    let cleanupTouch: (() => void) | null = null
    const isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0)

    if (!isCompact && isTouchDevice && containerRef.current) {
      const container = containerRef.current
      let hintTimer: ReturnType<typeof setTimeout> | null = null

      const handleTouchStart = (e: TouchEvent) => {
        const map = mapRef.current
        if (!map) return
        if (e.touches.length >= 2) {
          // Multi-touch: allow panning / pinch-zooming.
          map.dragging.enable()
          setFollowMode(false)
          setShowTwoFingerHint(false)
          if (hintTimer) {
            clearTimeout(hintTimer)
            hintTimer = null
          }
        }
      }

      const handleTouchMove = (e: TouchEvent) => {
        const map = mapRef.current
        if (!map) return
        // Single-finger attempts to drag — flash the hint so the user knows
        // to use two fingers. We DON'T preventDefault, so the browser still
        // scrolls the page naturally.
        if (e.touches.length === 1 && !map.dragging.enabled()) {
          setShowTwoFingerHint(true)
          if (hintTimer) clearTimeout(hintTimer)
          hintTimer = setTimeout(() => setShowTwoFingerHint(false), 1400)
        }
      }

      const handleTouchEnd = (e: TouchEvent) => {
        const map = mapRef.current
        if (!map) return
        if (e.touches.length < 2) {
          map.dragging.disable()
        }
      }

      container.addEventListener('touchstart', handleTouchStart, { passive: true })
      container.addEventListener('touchmove', handleTouchMove, { passive: true })
      container.addEventListener('touchend', handleTouchEnd, { passive: true })
      container.addEventListener('touchcancel', handleTouchEnd, { passive: true })

      // Start in the "locked" state — dragging only turns on when the user
      // puts a second finger down.
      const waitForMap = () => {
        if (mapRef.current) {
          mapRef.current.dragging.disable()
        } else if (!cancelled) {
          setTimeout(waitForMap, 50)
        }
      }
      waitForMap()

      cleanupTouch = () => {
        container.removeEventListener('touchstart', handleTouchStart)
        container.removeEventListener('touchmove', handleTouchMove)
        container.removeEventListener('touchend', handleTouchEnd)
        container.removeEventListener('touchcancel', handleTouchEnd)
        if (hintTimer) clearTimeout(hintTimer)
      }
    }

    return () => {
      cancelled = true
      if (cleanupTouch) cleanupTouch()
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
      }
      LRef.current = null
      branchMarkersRef.current = { vi: null, ikoyi: null }
      userMarkerRef.current = null
      routeLineRef.current = null
      routeCasingRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Animate the camera to a target only if the map has a measured size.
  // Calling Leaflet's flyTo against a 0×0 map (e.g. inside a hidden tab,
  // or before layout has settled) produces "Invalid LatLng object:
  // (NaN, NaN)" because unproject() divides by the container size — so
  // we always size-check first and fall back to a non-animated setView.
  // Measured when the camera moves, so it follows whatever the panel shows.
  const measureInsets = () => {
    const root = rootRef.current?.getBoundingClientRect()
    const none = { top: 0, right: 0, bottom: 0, left: 0 }
    if (!root) return none
    const panel = panelRef.current?.getBoundingClientRect() ?? null
    return getPanelInsets(root, panel, isCompact ? 48 : 0)
  }

  // The camera centre that puts a point in the middle of the uncovered map.
  const visibleCentre = (latlng: [number, number], zoom: number): [number, number] => {
    const m = mapRef.current
    if (!m) return latlng
    const centre = m.unproject(m.project(latlng, zoom).add(getCameraOffset(measureInsets())), zoom)
    return [centre.lat, centre.lng]
  }

  const safeFlyTo = (latlng: [number, number], zoom: number, duration = 1) => {
    const m = mapRef.current
    if (!m) return
    const size = m.getSize()
    if (size.x > 0 && size.y > 0) {
      m.flyTo(visibleCentre(latlng, zoom), zoom, { duration })
    } else {
      m.setView(latlng, zoom)
    }
  }

  // When currentBranch changes, smoothly pan to it and highlight
  useEffect(() => {
    if (!mapReady || !mapRef.current) return
    const branch = BRANCHES.find((b) => b.id === currentBranch)
    if (!branch) return
    safeFlyTo([branch.lat, branch.lng], BRANCH_ZOOM, 1)

    // Swap classes on markers so the active one stands out
    for (const b of BRANCHES) {
      const m = branchMarkersRef.current[b.id]
      const el = m?.getElement()
      if (el) {
        const root = el.querySelector('.ds-marker-root') as HTMLElement | null
        if (root) root.classList.toggle('is-active', b.id === currentBranch)
      }
      m?.setZIndexOffset(b.id === currentBranch ? 1000 : 0)
    }
  }, [currentBranch, mapReady])

  // Request user location and draw route. On the full-page variant we
  // then start a `watchPosition` session so the user dot updates live as
  // they move — that's what makes the experience feel like Google Maps.
  const handleLocateAndRoute = async () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setLocateError('Your browser does not support location.')
      return
    }
    setLocating(true)
    setLocateError(null)

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const user: LatLng = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }
        setUserLocation(user)
        if (typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading)) {
          setUserHeading(pos.coords.heading)
        }
        setLocating(false)

        await drawRoute(user, currentBranch, travelMode)

        // Full-page variant gets live tracking. On the compact embed we
        // keep it cheap — one-shot position + static route is plenty.
        if (!isCompact) {
          setFollowMode(true)
          startWatch()
        }
      },
      (err) => {
        setLocating(false)
        setLocateError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Enable it and try again.'
            : 'Could not get your location.'
        )
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    )
  }

  // Start / stop the live geolocation watcher. We re-drive only the
  // user marker and (optionally) follow-mode camera — we don't re-hit
  // OSRM on every tick (that'd hammer the public demo router and
  // thrash the polyline). Re-routing happens only when the branch or
  // travel mode changes.
  const startWatch = () => {
    if (typeof window === 'undefined' || !navigator.geolocation) return
    if (watchIdRef.current !== null) return // already watching
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const next: LatLng = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }
        setUserLocation(next)
        if (typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading)) {
          setUserHeading(pos.coords.heading)
        }
      },
      () => { /* swallow transient errors — we keep the last-known position */ },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 },
    )
  }

  const stopWatch = () => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current)
    }
    watchIdRef.current = null
  }

  // Recenter the camera on the user and re-enable follow mode. Used by
  // the floating "my location" button on the full-page map.
  const recenterOnUser = () => {
    if (!mapRef.current || !userLocation) return
    setFollowMode(true)
    safeFlyTo([userLocation.lat, userLocation.lng], 16, 0.8)
  }

  // Re-route whenever the selected branch OR travel mode changes (if already located)
  useEffect(() => {
    if (userLocation) {
      drawRoute(userLocation, currentBranch, travelMode)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentBranch, travelMode])

  // Live-update the user marker as geolocation ticks come in. We only
  // move the existing marker here (it's created by `drawRoute` on first
  // fix). If follow mode is on, gently pan the camera to keep the dot
  // on screen — same UX pattern as Google Maps.
  useEffect(() => {
    if (!userLocation || !mapRef.current || !userMarkerRef.current) return
    userMarkerRef.current.setLatLng([userLocation.lat, userLocation.lng])

    if (followMode && Date.now() > overviewUntilRef.current) {
      // Leave the route overview alone while the dot is comfortably in view;
      // once it nears an edge or the panel, slide the map to bring it back.
      const map = mapRef.current
      const dot: [number, number] = [userLocation.lat, userLocation.lng]
      if (!isInComfortableView(map.latLngToContainerPoint(dot), measureInsets(), map.getSize())) {
        map.panTo(visibleCentre(dot, map.getZoom()), { animate: true, duration: 0.5 })
      }
    }

    // Advance the active step based on proximity to each step start.
    if (route && route.steps.length > 0) {
      const idx = nearestStepIndex(route.steps, userLocation)
      setActiveStepIndex(idx)
    }

    // Arrival detection — check every ping against every branch. The
    // threshold is deliberately generous (75m) so GPS drift + indoor fixes
    // still trigger the welcome when the customer walks through the door.
    const ARRIVAL_RADIUS_M = 75
    for (const b of BRANCHES) {
      const distKm = haversine(userLocation, { lat: b.lat, lng: b.lng })
      if (distKm * 1000 <= ARRIVAL_RADIUS_M && !welcomedBranchesRef.current.has(b.id)) {
        welcomedBranchesRef.current.add(b.id)
        setArrivedBranchId(b.id)
        // The banner auto-dismisses after 12s — long enough to read,
        // short enough to stay out of the way while they head inside.
        window.setTimeout(() => {
          setArrivedBranchId((cur) => (cur === b.id ? null : cur))
        }, 12000)
        break
      }
    }
  }, [userLocation, followMode, route])

  // Rotate the user marker's arrow glyph to match device heading (if we
  // got one from the Geolocation API). We touch the DOM directly because
  // the marker is a divIcon — cheaper than re-issuing `setIcon`.
  useEffect(() => {
    if (!userMarkerRef.current) return
    const el = userMarkerRef.current.getElement()
    const arrow = el?.querySelector<HTMLElement>('.ds-user-heading')
    if (!arrow) return
    if (userHeading === null) {
      arrow.style.display = 'none'
      return
    }
    arrow.style.display = ''
    arrow.style.transform = `rotate(${userHeading}deg)`
  }, [userHeading])

  // Any manual drag or zoom means the user took control, so we stop following.
  // This mirrors Google Maps, where pressing "my location" re-engages
  // follow mode via `recenterOnUser`.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    // Listed by gesture rather than Leaflet's `zoomstart`, which also fires
    // when we fit a route ourselves and used to cancel following straight away.
    const stopFollowing = () => setFollowMode(false)
    const gestures = 'dragstart dblclick boxzoomstart keydown'
    map.on(gestures, stopFollowing)
    return () => {
      map.off(gestures, stopFollowing)
    }
  }, [mapReady])

  // Stop watching when the component unmounts — critical on mobile so
  // we don't keep the GPS radio hot after the user leaves the page.
  useEffect(() => {
    return () => stopWatch()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // If the customer signs in (or changes their avatar) after the "you are
  // here" marker is already on the map, swap its icon so their face appears
  // without needing to re-locate. Reads from authUser (not the ref) so the
  // effect actually re-runs on auth changes.
  useEffect(() => {
    const L = LRef.current
    const marker = userMarkerRef.current
    if (!L || !marker) return
    const hasAvatar = !!authUser
    marker.setIcon(
      L.divIcon({
        className: 'dermaspace-user-marker',
        html: buildUserMarkerHtml(authUser),
        iconSize: hasAvatar ? [48, 58] : [28, 28],
        iconAnchor: hasAvatar ? [24, 56] : [14, 14],
      }),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.id, authUser?.avatarUrl, authUser?.firstName, authUser?.lastName])

  const drawRoute = async (user: LatLng, branchId: BranchId, mode: TravelMode) => {
    const L = LRef.current
    const map = mapRef.current
    if (!L || !map) return
    const branch = BRANCHES.find((b) => b.id === branchId)
    if (!branch) return

    const cfg = MODES[mode]
    const request = ++routeRequestRef.current
    setRouting(true)

    // Drop/update a user-location dot. We use a custom divIcon instead of a
    // flat circleMarker so we can layer a subtle pulsing halo behind a
    // crisp white-ringed center — the same visual language as iOS/Google
    // Maps, which everyone instantly recognises as "you are here".
    // Colour is Dermaspace brand purple; the round dot shape is already
    // clearly distinct from the teardrop branch pins so there's no ambiguity.
    const hasAvatar = !!authUserRef.current
    const userIcon = L.divIcon({
      className: 'dermaspace-user-marker',
      html: buildUserMarkerHtml(authUserRef.current),
      // The avatar bubble is larger and points downward at the location, so
      // it gets a taller box and a bottom anchor; the anonymous dot stays
      // centred on the point.
      iconSize: hasAvatar ? [48, 58] : [28, 28],
      iconAnchor: hasAvatar ? [24, 56] : [14, 14],
    })
    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng([user.lat, user.lng])
    } else {
      userMarkerRef.current = L.marker([user.lat, user.lng], {
        icon: userIcon,
        // Keep the user dot below branch pins so it never occludes a pin
        // when the user is standing right next to a branch.
        zIndexOffset: -100,
        keyboard: false,
      })
        .addTo(map)
        .bindTooltip('You are here', { direction: 'top', offset: [0, -8] })
    }

    // Ask OSRM (public demo) for a real route using the selected profile.
    // We opt into `steps=true` so we get turn-by-turn instructions we can
    // render Google-Maps-style in the bottom sheet on the full-page view.
    try {
      const url = `https://router.project-osrm.org/route/v1/${cfg.osrm}/${user.lng},${user.lat};${branch.lng},${branch.lat}?overview=full&geometries=geojson&steps=true&annotations=false`
      const res = await fetch(url)
      if (!res.ok) throw new Error('Route fetch failed')
      const data = await res.json()
      if (request !== routeRequestRef.current || mapRef.current !== map) return
      const leg = data?.routes?.[0]
      if (!leg) throw new Error('No route returned')
      const coords: [number, number][] = leg.geometry.coordinates.map(
        (c: [number, number]) => [c[1], c[0]]
      )
      const distanceKm = leg.distance / 1000
      // The public router times every profile as a car, so walking and cycling
      // come from their usual speed. Motorcycles filter through Lagos traffic.
      const drivingMin = leg.duration / 60
      const durationMin =
        cfg.osrm === 'driving'
          ? drivingMin * cfg.durationFactor
          : (distanceKm / cfg.fallbackKmh) * 60
      const stepTimeFactor = drivingMin > 0 ? durationMin / drivingMin : 1

      // Flatten OSRM's nested legs[].steps[] into our RouteStep[].
      type OsrmStep = {
        distance: number
        duration: number
        name?: string
        maneuver: {
          type: string
          modifier?: string
          location: [number, number]
        }
      }
      const steps: RouteStep[] = []
      for (const osrmLeg of (leg.legs || []) as { steps?: OsrmStep[] }[]) {
        for (const s of osrmLeg.steps || []) {
          steps.push({
            instruction: osrmStepToText(s, branch.name),
            distanceM: s.distance,
            durationS: s.duration * stepTimeFactor,
            maneuver: s.maneuver.type,
            modifier: s.maneuver.modifier,
            name: s.name,
            // OSRM returns [lng, lat] — our state keeps [lat, lng]
            start: [s.maneuver.location[1], s.maneuver.location[0]],
          })
        }
      }

      // Replace any prior polyline. We draw the route as two stacked
      // polylines — a thicker white "underline" and the purple route on
      // top — which is the classic Google Maps look and stays readable
      // over any tile colour.
      if (routeLineRef.current) {
        routeLineRef.current.remove()
        routeLineRef.current = null
      }
      if (routeCasingRef.current) {
        routeCasingRef.current.remove()
        routeCasingRef.current = null
      }
      const mainWeight = mode === 'walk' || mode === 'bike' ? 5 : 6
      routeCasingRef.current = L.polyline(coords, {
        color: '#ffffff',
        weight: mainWeight + 4,
        opacity: 0.95,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(map)
      routeLineRef.current = L.polyline(coords, {
        color: '#7B2D8E',
        weight: mainWeight,
        opacity: 0.98,
        lineCap: 'round',
        lineJoin: 'round',
        dashArray: cfg.dashArray || undefined,
        className: 'ds-route-line',
      }).addTo(map)

      setRoute({ distanceKm, durationMin, coords, steps })
      setActiveStepIndex(0)
    } catch {
      if (request !== routeRequestRef.current || mapRef.current !== map) return
      // Fallback: crow-flies estimate using the mode's fallback speed
      const km = haversine(user, { lat: branch.lat, lng: branch.lng }) * 1.3
      const durationMin = ((km / cfg.fallbackKmh) * 60) * cfg.durationFactor
      if (routeLineRef.current) {
        routeLineRef.current.remove()
        routeLineRef.current = null
      }
      if (routeCasingRef.current) {
        routeCasingRef.current.remove()
        routeCasingRef.current = null
      }
      routeLineRef.current = L.polyline(
        [
          [user.lat, user.lng],
          [branch.lat, branch.lng],
        ],
        {
          color: '#7B2D8E',
          weight: 4,
          opacity: 0.85,
          dashArray: '8,8',
          className: 'ds-route-line',
        }
      ).addTo(map)
      setRoute({ distanceKm: km, durationMin, coords: [], steps: [] })
      setActiveStepIndex(0)
    } finally {
      if (request === routeRequestRef.current) setRouting(false)
    }
  }

  // Fit the whole route into the uncovered map once the panel has its route
  // layout, so the sheet never hides part of it.
  useEffect(() => {
    const map = mapRef.current
    const line = routeLineRef.current
    if (!route || !map || !line) return
    overviewUntilRef.current = Date.now() + 1000
    map.fitBounds(line.getBounds(), {
      ...getRoutePadding(measureInsets(), map.getSize()),
      maxZoom: 16,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route])

  const clearRoute = () => {
    routeRequestRef.current += 1
    setRouting(false)
    if (routeLineRef.current) {
      routeLineRef.current.remove()
      routeLineRef.current = null
    }
    if (routeCasingRef.current) {
      routeCasingRef.current.remove()
      routeCasingRef.current = null
    }
    if (userMarkerRef.current) {
      userMarkerRef.current.remove()
      userMarkerRef.current = null
    }
    // Stop the live GPS watcher — important on mobile so the radio
    // doesn't stay hot after the user exits turn-by-turn.
    stopWatch()
    setRoute(null)
    setUserLocation(null)
    setUserHeading(null)
    setFollowMode(false)
    setStepsOpen(false)
    setActiveStepIndex(0)
    // Return focus to the current branch
    const branch = BRANCHES.find((b) => b.id === currentBranch)
    if (branch && mapRef.current) {
      safeFlyTo([branch.lat, branch.lng], BRANCH_ZOOM, 1)
    }
  }

  const activeBranch = BRANCHES.find((b) => b.id === currentBranch) || BRANCHES[0]
  const busy = locating || routing

  const zoomBy = (steps: number) => {
    setFollowMode(false)
    mapRef.current?.zoomIn(steps)
  }

  const selectBranch = (id: BranchId) => {
    setCurrentBranch(id)
    onSelectBranch?.(id)
  }

  const branchSwitch = (
    <div
      role="group"
      aria-label="Choose a branch"
      className={
        isCompact
          ? 'inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white p-1'
          : 'flex items-center gap-1 rounded-xl bg-derma-50 p-1'
      }
    >
      {BRANCHES.map((b) => (
        <button
          key={b.id}
          type="button"
          onClick={() => selectBranch(b.id)}
          aria-pressed={b.id === currentBranch}
          className={`whitespace-nowrap font-semibold transition-colors ${FOCUS_RING} ${
            isCompact ? 'h-8 rounded-full px-3 text-[11px]' : 'h-10 flex-1 rounded-lg px-3 text-[13px]'
          } ${
            b.id === currentBranch
              ? 'bg-[#7B2D8E] text-white'
              : 'text-gray-600 hover:text-[#7B2D8E]'
          }`}
        >
          {b.name}
        </button>
      ))}
    </div>
  )

  // Changing the mode re-routes straight away once we know where the user is.
  const modeTabs = (
    <div role="tablist" aria-label="Travel mode" className="grid grid-cols-4 gap-1.5">
      {MODE_ORDER.map((m) => {
        const cfg = MODES[m]
        const Icon = cfg.icon
        const isActive = travelMode === m
        return (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-label={cfg.label}
            onClick={() => setTravelMode(m)}
            disabled={routing}
            className={`flex items-center justify-center rounded-lg font-semibold transition-colors disabled:cursor-wait ${FOCUS_RING} ${
              isCompact
                ? 'h-8 gap-1.5 text-[11px]'
                : 'h-[52px] flex-col gap-1 text-[11px]'
            } ${
              isActive
                ? 'bg-[#7B2D8E]/10 text-[#7B2D8E]'
                : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
            }`}
          >
            <Icon className={isCompact ? 'h-4 w-4' : 'h-[18px] w-[18px]'} aria-hidden="true" />
            {!isCompact && <span>{cfg.label}</span>}
          </button>
        )
      })}
    </div>
  )

  const routeSummary = route && (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1" aria-live="polite">
        <p className="flex items-baseline gap-2 tabular-nums">
          <span className={`font-bold leading-none text-gray-900 ${isCompact ? 'text-lg' : 'text-2xl'}`}>
            {Math.max(1, Math.round(route.durationMin))} min
          </span>
          <span className="text-xs font-medium text-gray-500">{route.distanceKm.toFixed(1)} km</span>
          {routing && <Loader2 className="h-3.5 w-3.5 animate-spin self-center text-[#7B2D8E]" />}
        </p>
        <p className="mt-1 truncate text-xs text-gray-500">
          {route.steps.length === 0 ? 'Estimate to' : 'To'} {activeBranch.name}
        </p>
      </div>
      <a
        href={`https://www.google.com/maps/dir/?api=1&destination=${activeBranch.lat},${activeBranch.lng}&travelmode=${MODES[travelMode].googleMode}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Open in Google Maps"
        className={`inline-flex h-10 flex-shrink-0 items-center gap-1.5 rounded-full bg-[#7B2D8E] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#6B2278] ${FOCUS_RING}`}
      >
        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        Maps
      </a>
      <button
        type="button"
        onClick={clearRoute}
        aria-label="Exit directions"
        className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-700 transition-colors hover:bg-gray-200 ${FOCUS_RING}`}
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )

  const currentStep = route?.steps[Math.min(activeStepIndex, route.steps.length - 1)]

  const attributionText = (className: string) =>
    attribution ? (
      <p
        className={`ds-attribution w-fit rounded bg-white/85 px-1.5 py-0.5 text-[9px] leading-tight text-gray-600 ${className}`}
        // Our own constant or our tile-config endpoint, never user input.
        dangerouslySetInnerHTML={{ __html: attribution }}
      />
    ) : null

  return (
    // `@container` lets the controls adapt to the map's own width, because the
    // same component sits full-width on /locations and in a narrow chat panel.
    // `isolation` + `translateZ(0)` keep iOS Safari clipping the map to its
    // rounded corners during momentum scroll.
    <div
      ref={rootRef}
      className={`@container relative w-full overflow-hidden bg-[#F8F5F4] ${
        isCompact ? 'rounded-2xl border border-gray-200' : 'h-full'
      }`}
      style={{
        ...(isCompact ? { height } : {}),
        isolation: 'isolate',
        transform: 'translateZ(0)',
      }}
    >
      {/* `touchAction: pan-y` keeps vertical page scroll working over the map;
          the full-page map pans with two fingers (see the touch hook above). */}
      <div
        ref={containerRef}
        className="absolute inset-0 h-full w-full"
        style={{ touchAction: 'pan-y' }}
        aria-label="Interactive map of Dermaspace locations"
      />

      {!isCompact && (
        <div
          aria-hidden={!showTwoFingerHint}
          className={`pointer-events-none absolute inset-x-0 top-1/4 z-[600] flex justify-center transition-opacity duration-200 ${
            showTwoFingerHint ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <p className="rounded-full bg-[#5A1D6A] px-4 py-2 text-xs font-semibold text-white">
            Use two fingers to move the map
          </p>
        </div>
      )}

      {!mapReady && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#F8F5F4]">
          <div className="flex items-center gap-2 text-[#7B2D8E]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-xs font-medium">Loading map…</span>
          </div>
        </div>
      )}

      {isCompact && <div className="absolute left-3 top-3 z-[500]">{branchSwitch}</div>}

      {/* Arrival banner: shown when the tracked user walks up to a branch. */}
      {arrivedBranchId && (() => {
        const b = BRANCHES.find((x) => x.id === arrivedBranchId)
        if (!b) return null
        return (
          <div
            className="ds-welcome-pop absolute inset-x-3 top-3 z-[700] mx-auto max-w-[420px] rounded-2xl bg-[#7B2D8E] p-4 text-white"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-base font-bold leading-tight">
                  Welcome to Dermaspace {b.name}
                </p>
                <p className="mt-1 text-xs leading-snug text-white/85">
                  You&apos;ve arrived. Can&apos;t spot the entrance? We&apos;re at {b.address}.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={`tel:${b.phone.replace(/\s+/g, '')}`}
                    className="inline-flex h-9 items-center rounded-full bg-white px-3.5 text-xs font-semibold text-[#7B2D8E] transition-colors hover:bg-white/90"
                  >
                    Call front desk
                  </a>
                  <a
                    href={`https://wa.me/${b.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(`Hi! I've just arrived at Dermaspace ${b.name}.`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center rounded-full bg-white/15 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/25"
                  >
                    Say we&apos;re here
                  </a>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setArrivedBranchId(null)}
                aria-label="Dismiss welcome message"
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )
      })()}

      {/* Map controls, top right so neither the panel, the chat button nor the
          phone navigation bar can cover them. */}
      <div className="absolute right-3 top-3 z-[500] flex flex-col gap-2">
        {!isCompact && (
          <button
            type="button"
            onClick={() => {
              if (userLocation) {
                recenterOnUser()
              } else {
                handleLocateAndRoute()
              }
            }}
            aria-pressed={followMode}
            aria-label={
              followMode
                ? 'Following your location'
                : userLocation
                  ? 'Recenter on your location'
                  : 'Show my location'
            }
            disabled={locating}
            className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING} ${
              followMode
                ? 'border-[#7B2D8E] bg-[#7B2D8E] text-white hover:bg-[#6B2278]'
                : 'border-gray-200 bg-white text-[#7B2D8E] hover:bg-derma-50'
            }`}
          >
            {locating ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Crosshair className="h-5 w-5" />
            )}
          </button>
        )}
        <div className="flex flex-col divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200 bg-white">
          {([
            ['Zoom in', Plus, () => zoomBy(1)],
            ['Zoom out', Minus, () => zoomBy(-1)],
          ] as const).map(([label, Icon, onClick]) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              onClick={onClick}
              className={`flex items-center justify-center text-gray-700 transition-colors hover:bg-derma-50 hover:text-[#7B2D8E] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#7B2D8E] ${
                isCompact ? 'h-9 w-9' : 'h-11 w-11'
              }`}
            >
              <Icon className={isCompact ? 'h-4 w-4' : 'h-5 w-5'} />
            </button>
          ))}
        </div>
      </div>

      {locateError && (
        <div
          role="alert"
          className="absolute left-3 right-16 top-14 z-[600] max-w-sm rounded-xl border border-derma-500 bg-derma-100 px-3 py-2 text-xs font-semibold text-derma-950 @2xl:left-auto @2xl:right-20 @2xl:top-3"
        >
          {locateError}
        </div>
      )}

      {attributionText('absolute bottom-1 right-1 z-[500] hidden @2xl:block')}

      {/* Directions panel: a sheet along the bottom on narrow maps, a card
          docked on the left once the map is wide enough. */}
      <div
        className={`pointer-events-none absolute z-[500] ${
          isCompact
            ? 'inset-x-3 bottom-3 @2xl:right-auto @2xl:w-[380px]'
            : 'inset-x-0 bottom-0 @2xl:inset-x-auto @2xl:left-4 @2xl:top-4 @2xl:w-[368px]'
        }`}
      >
        {attributionText('pointer-events-auto mb-1 ml-1 @2xl:hidden')}
        <div
          ref={panelRef}
          className={`pointer-events-auto border-gray-200 bg-white ${
            isCompact
              ? 'space-y-2 rounded-xl border p-2.5'
              : 'ds-sheet space-y-3 rounded-t-2xl border-t p-4 @2xl:rounded-2xl @2xl:border'
          }`}
        >
          {!isCompact && branchSwitch}

          {isCompact ? (
            routeSummary || (
              <div className="flex items-center gap-3 pl-1">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold leading-tight text-gray-900">
                    {activeBranch.name}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-gray-500">{activeBranch.address}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLocateAndRoute}
                  disabled={busy}
                  className={`flex h-10 flex-shrink-0 items-center gap-1.5 rounded-full bg-[#7B2D8E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#6B2278] disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Navigation className="h-3.5 w-3.5" />
                  )}
                  {locating ? 'Locating' : routing ? 'Routing' : 'Directions'}
                </button>
              </div>
            )
          ) : route ? (
            <>
              {routeSummary}
              {currentStep && (
                <div className="flex items-center gap-3 rounded-xl bg-[#7B2D8E] p-3 text-white">
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-white/15">
                    {getManeuverIcon(currentStep.maneuver, currentStep.modifier)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-semibold leading-tight">
                      {currentStep.instruction}
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-white/80">
                      {formatDistance(currentStep.distanceM)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStepsOpen((v) => !v)}
                    aria-expanded={stepsOpen}
                    aria-label={stepsOpen ? 'Hide all steps' : 'Show all steps'}
                    className="inline-flex h-9 flex-shrink-0 items-center gap-1 rounded-full bg-white/15 px-3 text-xs font-semibold transition-colors hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"
                  >
                    Steps
                    {stepsOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              )}
              {stepsOpen && route.steps.length > 0 && (
                <ol className="max-h-44 divide-y divide-gray-100 overflow-y-auto @2xl:max-h-60">
                  {route.steps.map((step, idx) => {
                    const isCurrent = idx === activeStepIndex
                    return (
                      <li
                        key={idx}
                        aria-current={isCurrent ? 'step' : undefined}
                        className={`flex items-start gap-3 py-2.5 ${idx < activeStepIndex ? 'opacity-60' : ''}`}
                      >
                        <span
                          className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg ${
                            isCurrent ? 'bg-[#7B2D8E] text-white' : 'bg-derma-50 text-[#7B2D8E]'
                          }`}
                        >
                          {getManeuverIcon(step.maneuver, step.modifier)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className={`text-[13px] leading-snug text-gray-900 ${isCurrent ? 'font-semibold' : ''}`}>
                            {step.instruction}
                          </p>
                          <p className="mt-0.5 text-xs tabular-nums text-gray-500">
                            {formatDistance(step.distanceM)}
                            {' · '}
                            {Math.max(1, Math.round(step.durationS / 60))} min
                          </p>
                        </div>
                      </li>
                    )
                  })}
                </ol>
              )}
            </>
          ) : (
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold leading-tight text-gray-900">
                  Dermaspace {activeBranch.name}
                </p>
                <p className="mt-1 line-clamp-2 text-xs leading-snug text-gray-600">
                  {activeBranch.address}
                </p>
                <p className="mt-2 hidden text-xs leading-relaxed text-gray-500 @2xl:block">
                  {activeBranch.hours}
                </p>
              </div>
              <a
                href={`tel:${activeBranch.phone.replace(/\s+/g, '')}`}
                aria-label={`Call ${activeBranch.name}`}
                className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-[#7B2D8E]/10 text-[#7B2D8E] transition-colors hover:bg-[#7B2D8E]/20 ${FOCUS_RING}`}
              >
                <Phone className="h-[18px] w-[18px]" />
              </a>
            </div>
          )}

          {modeTabs}

          {!isCompact && !route && (
            <button
              type="button"
              onClick={handleLocateAndRoute}
              disabled={busy}
              className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#7B2D8E] text-sm font-semibold text-white transition-colors hover:bg-[#6B2278] disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Navigation className="h-4 w-4" />
              )}
              {locating ? 'Finding you…' : routing ? 'Building route…' : 'Get directions'}
            </button>
          )}
        </div>
      </div>

      {/* Component-scoped styles for custom markers + animated route dash */}
      <style jsx global>{`
        .dermaspace-marker,
        .dermaspace-user-marker {
          background: transparent !important;
          border: none !important;
        }

        /* ---------- User location dot (iOS / Google Maps style) ----------
           Three stacked elements:
             1. pulse  — a ring that scales out and fades, creating the
                soft heartbeat feel.
             2. ring   — a 22px white disc, feels like the rubber halo
                around the location blip on phone maps.
             3. core   — a small solid dot sitting centred in the ring.
           Kept in a cool blue so it's clearly distinct from our brand
           purple branch pins. */
        .ds-user-root {
          position: relative;
          width: 28px;
          height: 28px;
          pointer-events: auto;
        }
        .ds-user-pulse {
          position: absolute;
          inset: 0;
          margin: auto;
          width: 28px;
          height: 28px;
          border-radius: 9999px;
          /* Brand purple halo (was blue) — 7B2D8E at 35% alpha. */
          background: rgba(123, 45, 142, 0.35);
          transform: scale(0.5);
          animation: ds-user-pulse 2s ease-out infinite;
          pointer-events: none;
        }
        .ds-user-ring {
          position: absolute;
          inset: 0;
          margin: auto;
          width: 22px;
          height: 22px;
          border-radius: 9999px;
          background: #ffffff;
          border: 2px solid rgba(123, 45, 142, 0.25);
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .ds-user-core {
          width: 12px;
          height: 12px;
          border-radius: 9999px;
          /* Dermaspace brand purple core. */
          background: #7B2D8E;
        }
        /* ---------- Signed-in avatar marker (Snapchat-style) ----------
           A circular avatar bubble with a white ring sits above a small
           pointer that touches the exact location. The same pulse halo
           plays behind the bubble so it still reads as a live position. */
        .ds-user-root--avatar {
          width: 48px;
          height: 58px;
        }
        .ds-user-root--avatar .ds-user-pulse {
          inset: auto;
          top: 4px;
          left: 4px;
          width: 40px;
          height: 40px;
          margin: 0;
        }
        .ds-user-root--avatar .ds-user-heading {
          top: -4px;
        }
        .ds-user-bubble {
          position: absolute;
          top: 0;
          left: 50%;
          transform: translateX(-50%);
          width: 44px;
          height: 44px;
          border-radius: 9999px;
          background: #ffffff;
          border: 3px solid #ffffff;
          outline: 1px solid rgba(123, 45, 142, 0.35);
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
        }
        .ds-user-photo {
          width: 100%;
          height: 100%;
          object-fit: cover;
          border-radius: 9999px;
        }
        .ds-user-initials {
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 9999px;
          background: #7B2D8E;
          color: #ffffff;
          font-size: 15px;
          font-weight: 700;
          letter-spacing: 0.5px;
          font-family: ui-sans-serif, system-ui, sans-serif;
        }
        /* Downward pointer connecting the bubble to the precise location. */
        .ds-user-stem {
          position: absolute;
          bottom: 0;
          left: 50%;
          transform: translateX(-50%);
          width: 0;
          height: 0;
          border-left: 7px solid transparent;
          border-right: 7px solid transparent;
          border-top: 12px solid #ffffff;
        }
        /* Heading arrow — only shown when the Geolocation API supplies a
           compass bearing. Sits just above the white ring and rotates via
           inline transform so it always points in the direction of travel. */
        .ds-user-heading {
          position: absolute;
          left: 50%;
          top: -6px;
          margin-left: -5px;
          width: 10px;
          height: 10px;
          transform-origin: 5px 19px; /* pivot at centre of the dot below */
          pointer-events: none;
        }
        @keyframes ds-user-pulse {
          0% {
            transform: scale(0.5);
            opacity: 0.85;
          }
          75% {
            transform: scale(2);
            opacity: 0;
          }
          100% {
            transform: scale(2);
            opacity: 0;
          }
        }
        /* Welcome-to-Dermaspace banner entrance. Slides down + fades in
           so the arrival cue feels celebratory without being noisy. */
        .ds-welcome-pop {
          animation: ds-welcome-in 0.45s cubic-bezier(0.22, 1, 0.36, 1);
        }
        @keyframes ds-welcome-in {
          0% {
            transform: translateY(-14px) scale(0.98);
            opacity: 0;
          }
          100% {
            transform: translateY(0) scale(1);
            opacity: 1;
          }
        }
        @media (min-width: 640px) {
          .ds-welcome-pop {
            animation: ds-welcome-in-sm 0.45s cubic-bezier(0.22, 1, 0.36, 1);
          }
          @keyframes ds-welcome-in-sm {
            0% {
              transform: translate(-50%, -14px) scale(0.98);
              opacity: 0;
            }
            100% {
              transform: translate(-50%, 0) scale(1);
              opacity: 1;
            }
          }
        }
        .ds-marker-root {
          position: relative;
          width: 48px;
          height: 58px;
          pointer-events: auto;
        }
        .ds-marker-pulse {
          display: none;
          position: absolute;
          left: 50%;
          bottom: -8px;
          width: 56px;
          height: 20px;
          margin-left: -28px;
          border-radius: 9999px;
          background: rgba(123, 45, 142, 0.3);
          animation: ds-pulse 2.4s ease-out infinite;
          pointer-events: none;
        }
        .ds-marker-root.is-active .ds-marker-pulse {
          display: block;
        }
        .ds-marker-pin {
          position: absolute;
          inset: 0;
          width: 48px;
          height: 58px;
          transform: scale(0.76);
          transform-origin: 50% 97%;
          transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .ds-marker-shape {
          fill: #ffffff;
          stroke: #7b2d8e;
          stroke-width: 2.5;
          transition: fill 180ms ease;
        }
        .ds-marker-flower {
          fill: #7b2d8e;
          transition: fill 180ms ease;
        }
        .ds-marker-root:hover .ds-marker-pin {
          transform: scale(0.84);
        }
        .ds-marker-root.is-active .ds-marker-pin {
          transform: scale(1);
        }
        .ds-marker-root.is-active .ds-marker-shape {
          fill: #7b2d8e;
          stroke: #ffffff;
        }
        .ds-marker-root.is-active .ds-marker-flower {
          fill: #ffffff;
        }
        .ds-marker-label {
          position: absolute;
          left: 50%;
          top: 100%;
          margin-top: 4px;
          transform: translateX(-50%);
          padding: 2px 8px;
          border: 1px solid #d9cdd8;
          border-radius: 9999px;
          background: #ffffff;
          color: #5a1d6a;
          font-size: 11px;
          font-weight: 600;
          line-height: 16px;
          white-space: nowrap;
        }
        .ds-marker-root.is-active .ds-marker-label {
          border-color: #7b2d8e;
        }
        .dermaspace-marker:focus-visible {
          outline: 2px solid #7b2d8e;
          outline-offset: 4px;
          border-radius: 12px;
        }
        @keyframes ds-pulse {
          0% {
            transform: scale(0.35);
            opacity: 1;
          }
          80%,
          100% {
            transform: scale(1.3);
            opacity: 0;
          }
        }
        /* Fades in only: animating the dash itself would replace the dotted
           walking and cycling pattern and cut long routes short. */
        .ds-route-line {
          animation: ds-route-in 0.5s ease-out;
        }
        @keyframes ds-route-in {
          from {
            opacity: 0;
          }
        }
        .ds-attribution a {
          color: inherit;
          text-decoration: underline;
        }
        /* Image tiles are only the fallback; quiet them to match our map. */
        .ds-image-tiles {
          filter: saturate(0.55) brightness(1.05) contrast(0.94);
        }
        @media (prefers-reduced-motion: reduce) {
          .ds-marker-pulse,
          .ds-user-pulse,
          .ds-route-line,
          .ds-welcome-pop {
            animation: none;
          }
          .ds-marker-pin {
            transition: none;
          }
        }
        /* Keep the sheet's button clear of the iPhone home indicator. */
        .ds-sheet {
          padding-bottom: max(1rem, env(safe-area-inset-bottom));
        }
        .leaflet-container {
          font-family: inherit;
          background: #f8f5f4 !important;
        }
        .leaflet-tooltip {
          border-radius: 8px;
          border: 1px solid rgba(0, 0, 0, 0.1);
          box-shadow: none;
          padding: 4px 8px;
          font-size: 11px;
          font-weight: 600;
          color: #111827;
        }
        .leaflet-tooltip-top:before {
          border-top-color: #fff;
        }
      `}</style>
    </div>
  )
}
