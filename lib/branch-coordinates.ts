/**
 * Where the two branches sit on the map. Single source for the map pins,
 * directions, arrival detection and Derma AI's location answer.
 *
 * Victoria Island matches the position already published in the site's
 * structured data (app/layout.tsx), on Muri Okunola Street. Ikoyi is the middle
 * of Agbeke Rotinwa Close as mapped by OpenStreetMap: right street, not yet the
 * exact door. Replace it with an on-site GPS reading when one is available.
 */
export const BRANCH_COORDINATES = {
  vi: { lat: 6.4318565, lng: 3.4367421 },
  ikoyi: { lat: 6.4564327, lng: 3.4178678 },
} as const
