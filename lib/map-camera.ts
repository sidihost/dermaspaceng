export interface MapInsets {
  top: number
  right: number
  bottom: number
  left: number
}

interface Box {
  top: number
  left: number
  width: number
  height: number
}

/** How far in from the map edge the panel may sit and still count as docked. */
const GAP = 16

/**
 * The part of the map hidden by the directions panel. A panel that spans most
 * of the width is a bottom sheet; anything narrower is docked on the left.
 */
export function getPanelInsets(map: Box, panel: Box | null, topBar = 0): MapInsets {
  const insets: MapInsets = { top: topBar, right: 0, bottom: 0, left: 0 }
  if (!panel || map.width <= 0 || map.height <= 0) return insets
  if (panel.width > map.width * 0.6) {
    insets.bottom = Math.max(0, map.top + map.height - panel.top)
  } else {
    insets.left = Math.max(0, panel.left + panel.width - map.left)
  }
  return insets
}

/** Pixels to move the camera so a point lands in the middle of the visible area. */
export function getCameraOffset(insets: MapInsets): [number, number] {
  return [(insets.right - insets.left) / 2, (insets.bottom - insets.top) / 2]
}

/** Padding for fitting a route, never so large that no map is left to fit into. */
export function getRoutePadding(
  insets: MapInsets,
  size: { x: number; y: number },
): { paddingTopLeft: [number, number]; paddingBottomRight: [number, number] } {
  const fit = (start: number, end: number, total: number, extraStart: number, extraEnd: number) => {
    const a = start + extraStart
    const b = end + extraEnd
    const limit = total * 0.8
    const scale = a + b > limit ? limit / (a + b) : 1
    return [a * scale, b * scale] as const
  }
  // Extra room above and below for the pins and their name labels.
  const [left, right] = fit(insets.left, insets.right, size.x, GAP * 3, GAP * 4)
  const [top, bottom] = fit(insets.top, insets.bottom, size.y, GAP * 3, GAP * 2)
  return { paddingTopLeft: [left, top], paddingBottomRight: [right, bottom] }
}

/** Whether a followed point is well inside the uncovered map, clear of its edges. */
export function isInComfortableView(
  point: { x: number; y: number },
  insets: MapInsets,
  size: { x: number; y: number },
): boolean {
  const width = size.x - insets.left - insets.right
  const height = size.y - insets.top - insets.bottom
  const marginX = width * 0.1
  const marginY = height * 0.1
  return (
    point.x >= insets.left + marginX &&
    point.x <= size.x - insets.right - marginX &&
    point.y >= insets.top + marginY &&
    point.y <= size.y - insets.bottom - marginY
  )
}

/**
 * How far from the bottom of the map the floating chat button sits so it clears
 * a bottom panel, without climbing into the map controls. Null when the panel is
 * docked on the side and the button can stay where it normally is.
 */
export function getLauncherBottom(insets: MapInsets, mapHeight: number): number | null {
  if (insets.bottom <= 0) return null
  const button = 48
  const controls = 172
  return Math.round(Math.max(0, Math.min(insets.bottom + GAP, mapHeight - controls - button)))
}
