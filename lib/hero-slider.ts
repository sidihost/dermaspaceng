/** Small, testable rules behind the homepage hero slider. */

const SWIPE_MIN_DISTANCE = 45

/**
 * Turns a finger movement into a slide step: 1 = next, -1 = previous,
 * 0 = leave it alone. Mostly vertical movement is the visitor scrolling.
 */
export function getSwipeStep(deltaX: number, deltaY: number): -1 | 0 | 1 {
  if (Math.abs(deltaX) < SWIPE_MIN_DISTANCE) return 0
  if (Math.abs(deltaX) < Math.abs(deltaY) * 1.5) return 0
  return deltaX < 0 ? 1 : -1
}

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

/**
 * Where the full photo has to start so that it sits exactly on its arch
 * thumbnail: scaled to the thumbnail's height, with the sides clipped to the
 * thumbnail's width. `clip` and `radius` are in the photo's own pixels.
 */
export function getThumbnailOrigin(thumb: Box, stage: Box) {
  if (!thumb.width || !thumb.height || !stage.width || !stage.height) return null
  const scale = Math.max(thumb.height / stage.height, thumb.width / stage.width)
  const clip = (stage.width - thumb.width / scale) / 2
  return {
    x: thumb.left - stage.left - clip * scale,
    y: thumb.top - stage.top,
    scale,
    clip,
    radius: thumb.width / scale / 2,
  }
}
