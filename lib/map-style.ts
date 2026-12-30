import type {
  ExpressionSpecification,
  LayerSpecification,
  StyleSpecification,
} from 'maplibre-gl'

/**
 * The Dermaspace base map: OpenStreetMap data drawn in our own colours.
 *
 * Tiles, fonts and hosting come from OpenFreeMap, which needs no key. Because
 * the map is drawn in the browser it stays sharp on phone screens. When it
 * cannot run (no WebGL, blocked network) the component falls back to the image
 * tiles resolved by `lib/map-tiles.ts`.
 *
 * Interface elements stay plum and neutral; only the ground itself uses quiet
 * blues and greens, so water still reads as water and parks as parks.
 */
export const VECTOR_MAP_ATTRIBUTION =
  '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'

export const MAP_COLOURS = {
  land: '#F8F5F4',
  residential: '#F6F2EF',
  sand: '#F3ECDD',
  green: '#CDE3C6',
  water: '#B4D8EA',
  building: '#E0D3DF',
  buildingLine: '#CDBCCC',
  road: '#FFFFFF',
  roadLine: '#D2C5D3',
  mainRoad: '#F1E2F4',
  mainRoadLine: '#C9AFD0',
  text: '#5D5463',
  place: '#5A1D6A',
  waterText: '#3F7189',
  halo: '#FFFFFF',
} as const

const SOURCE = 'openmaptiles'
const c = MAP_COLOURS

const name: ExpressionSpecification = [
  'coalesce',
  ['get', 'name_en'],
  ['get', 'name:latin'],
  ['get', 'name'],
]

const roads = (...classes: string[]): ExpressionSpecification => [
  'match',
  ['get', 'class'],
  classes,
  true,
  false,
]

// These are MapLibre zoom levels, one lower than Leaflet's for the same view.
const widthByZoom = (stops: number[]): ExpressionSpecification =>
  ['interpolate', ['exponential', 1.5], ['zoom'], ...stops] as ExpressionSpecification

const MINOR = ['minor', 'service', 'track']
const MIDDLE = ['secondary', 'tertiary']
const MAIN = ['motorway', 'trunk', 'primary']

function roadPair(
  id: string,
  classes: string[],
  minzoom: number,
  colour: string,
  line: string,
  inner: number[],
  casing: number[],
): [LayerSpecification, LayerSpecification] {
  const base = {
    type: 'line' as const,
    source: SOURCE,
    'source-layer': 'transportation',
    minzoom,
    filter: roads(...classes),
    layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const },
  }
  return [
    { ...base, id: `${id}-line`, paint: { 'line-color': line, 'line-width': widthByZoom(casing) } },
    { ...base, id, paint: { 'line-color': colour, 'line-width': widthByZoom(inner) } },
  ]
}

const halo = { 'text-halo-color': c.halo, 'text-halo-width': 1.5 }

export function getBranchMapStyle(): StyleSpecification {
  const minor = roadPair('road-minor', MINOR, 12, c.road, c.roadLine, [12, 0.8, 15, 7, 18, 26], [12, 1.4, 15, 8.4, 18, 28])
  const middle = roadPair('road-middle', MIDDLE, 10, c.road, c.roadLine, [10, 1, 13, 4, 15, 11, 18, 34], [10, 1.8, 13, 5.4, 15, 12.8, 18, 36])
  const main = roadPair('road-main', MAIN, 8, c.mainRoad, c.mainRoadLine, [8, 1, 11, 2.6, 13, 5.5, 15, 13, 18, 40], [8, 1.6, 11, 4, 13, 7, 15, 15, 18, 42])

  const layers: LayerSpecification[] = [
    { id: 'land', type: 'background', paint: { 'background-color': c.land } },
    {
      id: 'residential', type: 'fill', source: SOURCE, 'source-layer': 'landuse',
      filter: ['==', ['get', 'class'], 'residential'],
      paint: { 'fill-color': c.residential },
    },
    {
      id: 'sand', type: 'fill', source: SOURCE, 'source-layer': 'landcover',
      filter: ['==', ['get', 'class'], 'sand'],
      paint: { 'fill-color': c.sand },
    },
    {
      id: 'green', type: 'fill', source: SOURCE, 'source-layer': 'landcover',
      filter: ['match', ['get', 'class'], ['grass', 'wood', 'wetland'], true, false],
      paint: { 'fill-color': c.green },
    },
    {
      id: 'park', type: 'fill', source: SOURCE, 'source-layer': 'park',
      paint: { 'fill-color': c.green },
    },
    {
      id: 'water', type: 'fill', source: SOURCE, 'source-layer': 'water',
      paint: { 'fill-color': c.water },
    },
    {
      id: 'waterway', type: 'line', source: SOURCE, 'source-layer': 'waterway', minzoom: 12,
      paint: { 'line-color': c.water, 'line-width': widthByZoom([12, 1, 17, 5]) },
    },
    {
      id: 'path', type: 'line', source: SOURCE, 'source-layer': 'transportation', minzoom: 14,
      filter: roads('path', 'pier'),
      paint: { 'line-color': c.roadLine, 'line-width': 1.2, 'line-dasharray': [2, 2] },
    },
    // Edges first, then fills, so junctions join up cleanly.
    minor[0], middle[0], main[0], minor[1], middle[1], main[1],
    {
      id: 'rail', type: 'line', source: SOURCE, 'source-layer': 'transportation', minzoom: 12,
      filter: roads('rail', 'transit'),
      paint: { 'line-color': c.mainRoadLine, 'line-width': 1.5, 'line-dasharray': [4, 2] },
    },
    {
      id: 'building', type: 'fill', source: SOURCE, 'source-layer': 'building', minzoom: 13,
      paint: {
        'fill-color': c.building,
        'fill-outline-color': c.buildingLine,
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1],
      },
    },
    {
      id: 'water-name', type: 'symbol', source: SOURCE, 'source-layer': 'water_name',
      layout: {
        'text-field': name, 'text-font': ['Noto Sans Italic'], 'text-size': 13,
        'text-max-width': 8, 'text-letter-spacing': 0.05,
      },
      paint: { 'text-color': c.waterText, 'text-halo-color': c.water, 'text-halo-width': 1 },
    },
    {
      id: 'road-name', type: 'symbol', source: SOURCE, 'source-layer': 'transportation_name', minzoom: 12,
      filter: roads(...MAIN, ...MIDDLE, 'minor'),
      layout: {
        'symbol-placement': 'line', 'text-field': name, 'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 12, 10.5, 16, 13],
        'symbol-spacing': 320, 'text-padding': 6,
      },
      paint: { 'text-color': c.text, ...halo },
    },
    {
      id: 'landmark', type: 'symbol', source: SOURCE, 'source-layer': 'poi', minzoom: 14,
      filter: ['all', ['has', 'name'], ['<', ['get', 'rank'], 12]],
      layout: {
        'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 11,
        'text-max-width': 8, 'text-padding': 14,
      },
      paint: { 'text-color': '#857A8B', ...halo },
    },
    {
      id: 'place', type: 'symbol', source: SOURCE, 'source-layer': 'place', maxzoom: 16.5,
      filter: ['match', ['get', 'class'], ['city', 'town', 'suburb', 'quarter', 'neighbourhood', 'village'], true, false],
      layout: {
        'text-field': name, 'text-font': ['Noto Sans Bold'],
        'text-size': ['match', ['get', 'class'], ['city', 'town'], 17, 'suburb', 14, 12],
        'text-max-width': 8, 'text-padding': 8,
      },
      paint: { 'text-color': c.place, ...halo },
    },
  ]

  return {
    version: 8,
    name: 'Dermaspace',
    sources: {
      [SOURCE]: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
    },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    layers,
  }
}
