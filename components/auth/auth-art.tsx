'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { FROND, FROND_STEM, LEAF, LEAF_VEINS } from '@/components/auth/auth-plants'

/**
 * Women traced from free-licence photos (the number is the Pexels photo id).
 * Every picture is 1300 units tall; `face` is where the middle of the face sits.
 * `bleeds` marks an arm that runs off the right edge, so it must touch the frame.
 */
const PEOPLE = {
  laughing: { src: '/images/auth/portrait.svg', width: 1040, face: 520 }, // 32707142
  joyful: { src: '/images/auth/joyful.svg', width: 938, face: 440 }, // 30796836
  smiling: { src: '/images/auth/smiling.svg', width: 1293, face: 620 }, // 38233743
  poised: { src: '/images/auth/poised.svg', width: 1040, face: 550 }, // 18124940
  skincare: { src: '/images/auth/skincare.svg', width: 1040, face: 520, bleeds: true }, // 34476746
  giggling: { src: '/images/auth/giggling.svg', width: 1054, face: 500 }, // 34608850
} satisfies Record<string, { src: string; width: number; face: number; bleeds?: boolean }>

/** The two wings from the Dermaspace logo, on a 100 by 100 grid. */
const WINGS = [
  'M29.21 2.12L28.74 2.47L28.39 3.42L27.33 8.83L27.09 17.67L28.03 23.91L29.68 29.45L33.22 36.63L37.22 42.05L41.93 46.64L47.94 51.00L47.11 51.47L41.22 52.30L35.22 54.42L29.56 57.83L25.68 61.48L25.44 62.19L25.91 62.78L27.68 63.84L31.10 65.37L35.10 66.55L38.87 67.14L43.46 67.26L46.41 67.02L50.18 66.31L54.42 65.02L57.95 63.37L61.84 60.90L66.20 56.77L66.78 55.48L68.08 48.29L68.20 40.99L67.49 35.45L65.14 27.80L62.54 22.61L59.13 17.67L55.95 14.13L50.77 9.78L45.70 6.71L39.93 4.24L32.98 2.47Z',
  'M92.82 2.36L85.16 4.00L80.21 5.65L76.56 7.30L72.79 9.42L69.26 11.90L65.02 15.90L63.96 17.31L64.19 18.61L66.67 22.38L68.79 26.86L70.67 33.10L71.61 38.40L71.85 41.58L71.73 49.71L71.97 49.94L72.67 49.47L76.21 44.17L78.68 38.63L78.80 36.98L76.91 36.98L75.74 36.04L75.50 35.45L75.50 34.16L75.85 33.45L77.27 32.16L78.56 32.04L79.74 32.98L80.45 34.75L80.45 37.22L79.62 40.16L78.68 42.29L73.85 50.06L74.09 50.41L80.57 49.00L85.98 46.88L90.22 44.29L91.99 42.05L92.46 40.40L92.11 39.22L90.93 38.40L88.93 38.52L87.87 39.34L87.40 40.40L87.63 41.81L89.16 42.87L88.69 43.70L84.10 46.29L78.92 48.17L77.50 48.17L83.27 42.40L85.63 39.46L88.93 34.16L91.17 29.09L92.93 23.09L93.99 15.55L93.99 10.25L93.52 3.30Z',
]

/** x runs from the middle of the picture, y from its top, both in portrait units. */
type Spot = { x: number; y: number; scale: number; turn?: number }
type Setting = { disc: Spot; frond: Spot; leaf: Spot; sprig: Spot; butterflies: [Spot, Spot, Spot] }
type Scene = { person: keyof typeof PEOPLE; ground: 'purple' | 'plum' | 'pale'; setting: Setting; y?: number; scale?: number }

/** Three ways to dress the picture. Between scenes, everything travels to its new place. */
const LEFT: Setting = {
  disc: { x: 0, y: 520, scale: 1 },
  frond: { x: -470, y: 960, scale: 1.05, turn: -34 },
  leaf: { x: 520, y: 980, scale: 1, turn: 26 },
  sprig: { x: 600, y: 330, scale: 0.7, turn: 64 },
  butterflies: [
    { x: -560, y: 440, scale: 0.56, turn: -14 },
    { x: 570, y: 180, scale: 0.46, turn: 16 },
    { x: -700, y: 660, scale: 0.32, turn: 12 },
  ],
}
const RIGHT: Setting = {
  disc: { x: 20, y: 500, scale: 1.04 },
  frond: { x: 530, y: 980, scale: 1.1, turn: 24 },
  leaf: { x: -500, y: 990, scale: 1.05, turn: -38 },
  sprig: { x: -560, y: 380, scale: 0.62, turn: -58 },
  butterflies: [
    { x: 570, y: 170, scale: 0.5, turn: 14 },
    { x: -610, y: 520, scale: 0.46, turn: -16 },
    { x: -460, y: 690, scale: 0.3, turn: 10 },
  ],
}
const OPEN: Setting = {
  disc: { x: -10, y: 540, scale: 1.02 },
  frond: { x: -500, y: 900, scale: 0.92, turn: -58 },
  leaf: { x: -370, y: 1010, scale: 0.92, turn: -14 },
  sprig: { x: 540, y: 960, scale: 0.95, turn: 30 },
  butterflies: [
    { x: -580, y: 460, scale: 0.52, turn: 12 },
    { x: 560, y: 150, scale: 0.44, turn: -18 },
    { x: -760, y: 640, scale: 0.32, turn: -8 },
  ],
}

/** For the woman whose arm runs off the frame: she stands further right, so the disc is smaller. */
const CLOSE: Setting = {
  ...RIGHT,
  disc: { x: 90, y: 580, scale: 0.84 },
  sprig: { x: -420, y: 590, scale: 0.56, turn: -58 },
  butterflies: [RIGHT.butterflies[0], { x: -560, y: 330, scale: 0.4, turn: -16 }, RIGHT.butterflies[2]],
}

/** Leaves the top left clear for a heading on the picture itself. */
const ASIDE: Setting = {
  ...OPEN,
  disc: { x: 80, y: 560, scale: 0.86 },
  butterflies: [
    { x: -450, y: 610, scale: 0.46, turn: 12 },
    { x: 560, y: 150, scale: 0.44, turn: -18 },
    { x: -720, y: 700, scale: 0.3, turn: -8 },
  ],
}

const SCENES = {
  // Sign in
  hello: { person: 'laughing', ground: 'purple', setting: LEFT },
  products: { person: 'skincare', ground: 'plum', setting: CLOSE, y: 60, scale: 0.76 },
  calm: { person: 'smiling', ground: 'pale', setting: OPEN, y: 10 },
  signIn: { person: 'giggling', ground: 'purple', setting: RIGHT },
  // Sign up
  glow: { person: 'joyful', ground: 'purple', setting: RIGHT },
  poise: { person: 'poised', ground: 'pale', setting: LEFT, y: 50 },
  email: { person: 'giggling', ground: 'plum', setting: RIGHT },
  name: { person: 'laughing', ground: 'pale', setting: OPEN, y: 40 },
  password: { person: 'skincare', ground: 'purple', setting: CLOSE, y: 60, scale: 0.76 },
  about: { person: 'poised', ground: 'plum', setting: OPEN, y: 50 },
  terms: { person: 'smiling', ground: 'purple', setting: LEFT, y: 10 },
  code: { person: 'joyful', ground: 'pale', setting: LEFT },
  done: { person: 'laughing', ground: 'purple', setting: RIGHT, y: 40 },
  // Password reset and appeals
  forgot: { person: 'smiling', ground: 'purple', setting: ASIDE, y: 10 },
  sent: { person: 'giggling', ground: 'pale', setting: ASIDE },
  changed: { person: 'laughing', ground: 'purple', setting: ASIDE, y: 40 },
  appeal: {
    person: 'poised',
    ground: 'purple',
    setting: { ...RIGHT, butterflies: [{ x: -540, y: 200, scale: 0.42, turn: -14 }, RIGHT.butterflies[0], RIGHT.butterflies[2]] },
    y: 50,
  },
  reviewed: { person: 'poised', ground: 'plum', setting: ASIDE, y: 50 },
  welcomeIn: { person: 'joyful', ground: 'purple', setting: ASIDE },
} satisfies Record<string, Scene>

export type AuthSceneName = keyof typeof SCENES

export const scenePicture = (scene: AuthSceneName) => PEOPLE[SCENES[scene].person].src

/** `bleeds` measures from the right edge of the frame instead of the middle of the picture. */
const place = ({ x, y, scale, turn = 0 }: Spot, bleeds?: boolean): React.CSSProperties => ({
  transform: `translate(calc(${bleeds ? `var(--edge) - var(--u) * ${Math.round(514 * scale)} + ` : ''}var(--u) * var(--spread) * ${x}), calc(var(--u) * ${y})) rotate(${turn}deg) scale(${scale})`,
})

/**
 * The illustration on the account pages: a woman in front of a disc and leaves.
 * Give it a size; it fits itself to that shape. Pass `children` for words on top.
 */
export function AuthArt({
  scene,
  layout,
  className,
  children,
}: {
  scene: AuthSceneName
  /** card, band: phones, words on the left and her head over the top edge. arch: small upright frame. panel, tall: desktop. */
  layout: 'card' | 'band' | 'arch' | 'panel' | 'tall'
  className?: string
  children?: React.ReactNode
}) {
  const { person, ground, setting, y = 0, scale = 1 }: Scene = SCENES[scene]
  // Everyone shown so far stays mounted, so one can sink away while the next rises.
  const [met, setMet] = useState([person])
  if (!met.includes(person)) setMet([...met, person])
  const bleeds = 'bleeds' in PEOPLE[person]

  return (
    <div className={cn('ds-art', className)} data-layout={layout} data-ground={ground}>
      <div className="ds-art-ground" aria-hidden="true">
        <div className="ds-art-stage">
          <div className="ds-art-spot" style={place(setting.disc, bleeds)}>
            <div className="ds-art-disc" />
          </div>
          {(['frond', 'sprig', 'leaf'] as const).map((plant, i) => (
            <div key={plant} className="ds-art-spot" style={place(setting[plant], bleeds)}>
              <svg className="ds-art-plant" data-n={i} viewBox="0 0 100 100">
                <path d={plant === 'frond' ? FROND : LEAF} fill={i === 2 ? 'var(--leaf-b)' : 'var(--leaf-a)'} />
                <path
                  d={plant === 'frond' ? FROND_STEM : LEAF_VEINS}
                  fill="none"
                  stroke="var(--ground)"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          ))}
        </div>
      </div>
      <div className="ds-art-front" aria-hidden="true">
        <div className="ds-art-stage">
          {met.map((name) => {
            const { src, width, face } = PEOPLE[name]
            const at = 'bleeds' in PEOPLE[name]
            return (
              <div key={name} className="ds-art-stand" style={place(name === person ? { x: 0, y, scale } : { x: 0, y: 40, scale: 1 }, at)}>
                <img
                  className="ds-art-portrait"
                  data-on={name === person}
                  src={src}
                  alt=""
                  style={{ '--pw': width, '--pf': face } as React.CSSProperties}
                />
              </div>
            )
          })}
          {setting.butterflies.map((spot, i) => (
            <div key={i} className="ds-art-spot" style={place(spot)}>
              <div className="ds-art-butterfly" data-n={i}>
                <svg viewBox="0 0 100 100" fill="currentColor">
                  {WINGS.map((d) => (
                    <path key={d} d={d} />
                  ))}
                </svg>
              </div>
            </div>
          ))}
        </div>
      </div>
      {children && <div className="ds-art-words">{children}</div>}
    </div>
  )
}
