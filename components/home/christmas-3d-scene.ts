/**
 * Christmas 3D centrepiece for the homepage hero (plain three.js, no
 * React). Loaded with a dynamic import by ChristmasHero3D only while the
 * Christmas slide is showing, so three.js stays out of the main bundle.
 *
 * The piece: the Dermaspace mark in 3D. The crescent of the logo is woven
 * from faceted leaves and pearls, a pleated paper butterfly flutters in its
 * opening, a 1px hairline completes the moon's circle, and baubles, gifts,
 * a serum bottle and a candle float around it at different depths while
 * six-fold snow crystals tumble through the scene.
 *
 * Strict Dermaspace visual language:
 *   • Palette only: brand purple #7B2D8E, deep plum #5A1D6A, #9B4DB0,
 *     #D8B4FE, #E9D5FF, #F5ECF8 and white, on a transparent canvas.
 *   • Cel shading: every face is ONE flat palette colour picked from a
 *     3-step ramp by its angle to the light. ZERO gradients or smooth
 *     blends, ZERO shadows (no shadow map), ZERO glow, bloom or
 *     post-processing, no four-point star shapes (snow is six-fold).
 *
 * Performance: one draw call per material group (leaves, pearls and snow
 * are instanced), pixel ratio capped (1.5, 1.25 on phones), about 30 fps
 * on phones, the loop stops whenever setActive(false), and dispose()
 * frees every geometry, material and the WebGL context.
 */

import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LineBasicMaterial,
  LineLoop,
  Line,
  Matrix4,
  Mesh,
  Object3D,
  OctahedronGeometry,
  PerspectiveCamera,
  Quaternion,
  Scene,
  ShaderMaterial,
  DoubleSide,
  BoxGeometry,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
  LinearSRGBColorSpace,
  SRGBColorSpace,
  type Material,
} from 'three'
import {
  CRESCENT_END,
  CRESCENT_START,
  cappedPixelRatio,
  computeSceneLayout,
  crescentThickness,
  easeOutBack,
  easeOutCubic,
  frameIntervalMs,
  generateCrescentLeaves,
  generateSnowCrystals,
  wingOutline,
  wrapFall,
  type SceneLayout,
} from '@/lib/christmas-3d-math'

/* ------------------------------------------------------------------ */
/* Palette and cel-shaded ramp material                                */
/* ------------------------------------------------------------------ */

const PLUM = 0x5a1d6a
const PURPLE = 0x7b2d8e
const ORCHID = 0x9b4db0
const MAUVE = 0xd8b4fe
const LILAC = 0xe9d5ff
const MIST = 0xf5ecf8
const WHITE = 0xffffff

/** Shade, mid and light tone of one material, all palette colours. */
type Ramp = [number, number, number]

const RAMPS = {
  plum: [PLUM, PLUM, ORCHID] as Ramp,
  orchid: [PLUM, ORCHID, MAUVE] as Ramp,
  lilac: [ORCHID, MAUVE, LILAC] as Ramp,
  pearl: [MAUVE, MIST, WHITE] as Ramp,
  white: [LILAC, MIST, WHITE] as Ramp,
  purple: [PLUM, PURPLE, ORCHID] as Ramp,
}

// Raw sRGB values in, raw values out: the colour on screen is the exact hex.
const raw = (hex: number) => new Color().setHex(hex, LinearSRGBColorSpace)

const VERTEX = /* glsl */ `
varying vec3 vNormalView;
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  vNormalView = mat3(modelViewMatrix) * n;
  gl_Position = projectionMatrix * modelViewMatrix * p;
}
`

const FRAGMENT = /* glsl */ `
uniform vec3 uShade;
uniform vec3 uMid;
uniform vec3 uLight;
uniform vec3 uLightDir;
uniform vec2 uBands;
varying vec3 vNormalView;
void main() {
  vec3 n = normalize(vNormalView);
  if (!gl_FrontFacing) n = -n;
  float d = dot(n, uLightDir);
  // Hard steps, no blending: each face takes exactly one palette tone.
  vec3 c = d > uBands.y ? uLight : (d > uBands.x ? uMid : uShade);
  gl_FragColor = vec4(c, 1.0);
}
`

const LIGHT_DIR = new Vector3(-0.42, 0.62, 0.66).normalize()

function rampMaterial(ramp: Ramp, bands: [number, number] = [0.32, 0.74], doubleSided = false) {
  const mat = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uShade: { value: raw(ramp[0]) },
      uMid: { value: raw(ramp[1]) },
      uLight: { value: raw(ramp[2]) },
      uLightDir: { value: LIGHT_DIR },
      uBands: { value: bands },
    },
  })
  if (doubleSided) mat.side = DoubleSide
  return mat
}

/* ------------------------------------------------------------------ */
/* Faceted geometry builders                                           */
/* ------------------------------------------------------------------ */

/** Builds a flat-shaded triangle soup; each triangle is wound to face `up`. */
class Facets {
  positions: number[] = []
  tri(a: number[], b: number[], c: number[], up?: number[]) {
    if (up) {
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
      const n = [
        ab[1] * ac[2] - ab[2] * ac[1],
        ab[2] * ac[0] - ab[0] * ac[2],
        ab[0] * ac[1] - ab[1] * ac[0],
      ]
      if (n[0] * up[0] + n[1] * up[1] + n[2] * up[2] < 0) {
        const t = b
        b = c
        c = t
      }
    }
    this.positions.push(...a, ...b, ...c)
  }
  build(): BufferGeometry {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    g.computeVertexNormals()
    return g
  }
}

/** A folded leaf: lies along +x, faces +z, length 1, with a raised midrib. */
function leafGeometry(): BufferGeometry {
  const f = new Facets()
  const B = [-0.5, 0, 0]
  const T = [0.5, 0, 0.02]
  const l1 = [-0.18, 0.17, 0]
  const l2 = [0.2, 0.13, 0]
  const r1 = [-0.18, -0.17, 0]
  const r2 = [0.2, -0.13, 0]
  const m1 = [-0.16, 0, 0.1]
  const m2 = [0.22, 0, 0.08]
  const up = [0, 0, 1]
  const down = [0, 0, -1]
  // Upper side: two planes folded along the midrib, split in 4 facets per side.
  f.tri(B, l1, m1, up)
  f.tri(l1, l2, m2, up)
  f.tri(l1, m2, m1, up)
  f.tri(l2, T, m2, up)
  f.tri(B, m1, r1, up)
  f.tri(r1, m1, m2, up)
  f.tri(r1, m2, r2, up)
  f.tri(r2, m2, T, up)
  // Underside.
  f.tri(B, l1, r1, down)
  f.tri(l1, l2, r1, down)
  f.tri(r1, l2, r2, down)
  f.tri(l2, T, r2, down)
  return f.build()
}

/**
 * One folded-paper wing: the lens outline from wingOutline, folded along
 * the crease from the root to the tip, so each half is one flat plane
 * (one tone each). `outerSteps` = points on the outer side before the tip.
 */
function wingGeometry(outline: Array<[number, number]>, outerSteps: number, fold: number): BufferGeometry {
  const f = new Facets()
  const root = [0, 0, 0]
  const tipIndex = outerSteps
  const tip = outline[tipIndex]
  const len = Math.hypot(tip[0], tip[1])
  const ux = tip[0] / len
  const uy = tip[1] / len
  const pts = outline.map(([x, y], i) => {
    // Distance from the crease; the outer half lifts, the inner half stays flat.
    const d = Math.abs(-uy * x + ux * y)
    const z = i < tipIndex ? d * fold : i === tipIndex ? 0 : -d * fold * 0.25
    return [x, y, z]
  })
  for (let i = 0; i < pts.length - 1; i++) {
    f.tri(root, pts[i], pts[i + 1], [0, 0, 1])
  }
  return f.build()
}

/** Closed outline (root + lens) for the wing's 1px hairline. */
function wingEdgeGeometry(outline: Array<[number, number]>, outerSteps: number, fold: number): BufferGeometry {
  const tip = outline[outerSteps]
  const len = Math.hypot(tip[0], tip[1])
  const ux = tip[0] / len
  const uy = tip[1] / len
  const pos: number[] = [0, 0, 0]
  outline.forEach(([x, y], i) => {
    const d = Math.abs(-uy * x + ux * y)
    const z = i < outerSteps ? d * fold : i === outerSteps ? 0 : -d * fold * 0.25
    pos.push(x, y, z + 0.004)
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  return g
}

/**
 * The body of the crescent: a faceted tube along the arc whose thickness
 * follows crescentThickness, six facets around, so it reads as one solid
 * moon under the leaves.
 */
function crescentCoreGeometry(segments: number, sides: number, scale: number): BufferGeometry {
  const f = new Facets()
  const rings: number[][][] = []
  const centres: number[][] = []
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    const th = CRESCENT_START + (CRESCENT_END - CRESCENT_START) * t
    const w = Math.max(0.012, crescentThickness(t) * scale)
    const c = [Math.cos(th), Math.sin(th), 0]
    centres.push(c)
    const ring: number[][] = []
    for (let k = 0; k < sides; k++) {
      const phi = (k / sides) * Math.PI * 2 + Math.PI / sides
      const r = Math.cos(phi) * w
      const z = Math.sin(phi) * w * 0.9
      ring.push([c[0] + Math.cos(th) * r, c[1] + Math.sin(th) * r, z])
    }
    rings.push(ring)
  }
  const cap = (i: number, j: number) => {
    const th = CRESCENT_START + (CRESCENT_END - CRESCENT_START) * (i / segments)
    const tipPt = [Math.cos(th + j * 0.04), Math.sin(th + j * 0.04), 0]
    for (let k = 0; k < sides; k++) {
      const a = rings[i][k]
      const b = rings[i][(k + 1) % sides]
      const out = [tipPt[0] - centres[i][0], tipPt[1] - centres[i][1], (a[2] + b[2]) / 2]
      f.tri(a, b, tipPt, out)
    }
  }
  // Triangles in order along the arc (start tip, tube, end tip), so a draw
  // range reveals the moon from one tip to the other.
  cap(0, -1)
  for (let i = 0; i < segments; i++) {
    for (let k = 0; k < sides; k++) {
      const a = rings[i][k]
      const b = rings[i][(k + 1) % sides]
      const c = rings[i + 1][k]
      const d = rings[i + 1][(k + 1) % sides]
      const mid = [(centres[i][0] + centres[i + 1][0]) / 2, (centres[i][1] + centres[i + 1][1]) / 2, 0]
      const out = [(a[0] + d[0]) / 2 - mid[0], (a[1] + d[1]) / 2 - mid[1], (a[2] + d[2]) / 2 - mid[2]]
      f.tri(a, b, d, out)
      f.tri(a, d, c, out)
    }
  }
  cap(segments, 1)
  return f.build()
}

/** A six-fold snow crystal: six faceted arms with a pair of side branches each. */
function snowCrystalGeometry(): BufferGeometry {
  const f = new Facets()
  const arm = (angle: number, len: number, width: number, cx: number, cy: number) => {
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    const px = -dy
    const py = dx
    const a = [cx, cy, 0]
    const b = [cx + dx * len, cy + dy * len, 0]
    const mid = [cx + dx * len * 0.45, cy + dy * len * 0.45]
    const s1 = [mid[0] + px * width, mid[1] + py * width, 0]
    const s2 = [mid[0] - px * width, mid[1] - py * width, 0]
    const ridge = [mid[0], mid[1], width * 0.9]
    const under = [mid[0], mid[1], -width * 0.9]
    f.tri(a, s1, ridge, [0, 0, 1])
    f.tri(s1, b, ridge, [0, 0, 1])
    f.tri(b, s2, ridge, [0, 0, 1])
    f.tri(s2, a, ridge, [0, 0, 1])
    f.tri(a, s1, under, [0, 0, -1])
    f.tri(s1, b, under, [0, 0, -1])
    f.tri(b, s2, under, [0, 0, -1])
    f.tri(s2, a, under, [0, 0, -1])
  }
  for (let k = 0; k < 6; k++) {
    const ang = (k * Math.PI) / 3 + Math.PI / 2
    arm(ang, 1, 0.09, 0, 0)
    const bx = Math.cos(ang) * 0.55
    const by = Math.sin(ang) * 0.55
    arm(ang + Math.PI / 3.2, 0.32, 0.05, bx, by)
    arm(ang - Math.PI / 3.2, 0.32, 0.05, bx, by)
  }
  return f.build()
}

/** Non-indexed copy with per-face normals, so every face is one flat tone. */
function flat<T extends BufferGeometry>(g: T): BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g
  n.deleteAttribute('uv')
  n.computeVertexNormals()
  if (n !== g) g.dispose()
  return n
}

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

export interface ChristmasSceneHandle {
  setActive(active: boolean): void
  dispose(): void
}

export interface ChristmasSceneOptions {
  onReady?: () => void
  onFail?: (reason: string) => void
}

interface Orbiter {
  obj: Object3D
  /** Also shown on phones (where hanging baubles replace the orbiting ones). */
  phone?: boolean
  radius: number
  angle: number
  speed: number
  tilt: number
  lift: number
  spin: Vector3
  delay: number
  baseScale: number
}

const ENTRANCE_SEC = 2.6

export function createChristmasScene(host: HTMLElement, opts: ChristmasSceneOptions = {}): ChristmasSceneHandle {
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  } catch (err) {
    opts.onFail?.('webgl')
    return { setActive() {}, dispose() {} }
  }
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = SRGBColorSpace
  const canvas = renderer.domElement
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.style.display = 'block'
  host.appendChild(canvas)

  const geometries: BufferGeometry[] = []
  const materials: Material[] = []
  const g = <T extends BufferGeometry>(x: T) => (geometries.push(x), x)
  const m = <T extends Material>(x: T) => (materials.push(x), x)

  const mats = {
    plum: m(rampMaterial(RAMPS.plum)),
    orchid: m(rampMaterial(RAMPS.orchid)),
    lilac: m(rampMaterial(RAMPS.lilac)),
    pearl: m(rampMaterial(RAMPS.pearl)),
    white: m(rampMaterial(RAMPS.white)),
    purple: m(rampMaterial(RAMPS.purple)),
    wingFore: m(rampMaterial(RAMPS.white, [0.2, 0.62], true)),
    wingHind: m(rampMaterial(RAMPS.pearl, [0.2, 0.62], true)),
    snow: m(rampMaterial(RAMPS.pearl, [0.35, 0.82], true)),
  }

  const scene = new Scene()
  const camera = new PerspectiveCamera(28, 1, 0.1, 100)
  const root = new Group() // parallax + idle sway
  const piece = new Group() // the crescent and butterfly
  scene.add(root)
  root.add(piece)

  let layout: SceneLayout = computeSceneLayout(host.clientWidth || 390, host.clientHeight || 500)

  /* --- Crescent wreath ------------------------------------------------ */
  const leafGeo = g(leafGeometry())
  const leafSpecs = generateCrescentLeaves(layout.leaves)
  const toneMats = [mats.plum, mats.orchid, mats.lilac]
  const coreGeo = g(crescentCoreGeometry(40, 6, 0.62))
  const coreVertices = coreGeo.getAttribute('position').count
  const core = new Mesh(coreGeo, mats.purple)
  piece.add(core)
  const leafMeshes = toneMats.map((mat, tone) => {
    const specs = leafSpecs.filter((s) => s.tone === tone)
    const mesh = new InstancedMesh(leafGeo, mat, Math.max(1, specs.length))
    mesh.count = specs.length
    piece.add(mesh)
    return { mesh, specs, base: specs.map(() => new Matrix4()) }
  })

  const tmpM = new Matrix4()
  const tmpQ = new Quaternion()
  const tmpS = new Vector3()
  const tmpP = new Vector3()
  const ax = new Vector3()
  const ay = new Vector3()
  const az = new Vector3()

  for (const group of leafMeshes) {
    group.specs.forEach((s, i) => {
      const radialDir = new Vector3(Math.cos(s.theta), Math.sin(s.theta), 0)
      const tangent = new Vector3(-Math.sin(s.theta), Math.cos(s.theta), 0)
      const pos = radialDir.clone().multiplyScalar(1 + s.radial).add(new Vector3(0, 0, s.depth))
      // Leaf normal: around the wreath's tube, from the viewer (+z) to the sides.
      az.set(0, 0, 1).multiplyScalar(Math.cos(s.tube)).addScaledVector(radialDir, Math.sin(s.tube)).normalize()
      // Leaf direction: along the arc (towards the top end), twisted.
      ax.copy(tangent).multiplyScalar(-1).applyAxisAngle(az, s.twist)
      ax.addScaledVector(az, -ax.dot(az)).normalize()
      ay.crossVectors(az, ax)
      tmpM.makeBasis(ax, ay, az)
      tmpQ.setFromRotationMatrix(tmpM)
      tmpS.setScalar(s.scale)
      group.base[i].compose(pos, tmpQ, tmpS)
      group.mesh.setMatrixAt(i, group.base[i])
    })
    group.mesh.instanceMatrix.needsUpdate = true
  }

  /* --- Pearls along the crescent --------------------------------------- */
  const pearlGeo = g(flat(new IcosahedronGeometry(1, 0)))
  const CLUSTERS = 8
  const pearlCount = CLUSTERS * 3
  const pearls = new InstancedMesh(pearlGeo, mats.white, pearlCount)
  const pearlBase: Matrix4[] = []
  const pearlT: number[] = []
  const pearlAxis = new Vector3(0.3, 1, 0.2).normalize()
  for (let i = 0; i < pearlCount; i++) {
    const cluster = Math.floor(i / 3)
    const j = i % 3
    const t = 0.14 + (cluster / (CLUSTERS - 1)) * 0.74
    const theta = CRESCENT_START + (CRESCENT_END - CRESCENT_START) * t + (j - 1) * 0.035
    const w = crescentThickness(t)
    const off = (j === 1 ? 0.18 : -0.12) * w
    tmpP.set(Math.cos(theta) * (1 + off), Math.sin(theta) * (1 + off), w * 0.95)
    tmpQ.setFromAxisAngle(pearlAxis, i * 1.7)
    tmpS.setScalar((0.026 + 0.026 * (w / 0.325)) * (j === 1 ? 1.15 : 0.9))
    pearlBase.push(new Matrix4().compose(tmpP.clone(), tmpQ.clone(), tmpS.clone()))
    pearlT.push(t)
    pearls.setMatrixAt(i, pearlBase[i])
  }
  piece.add(pearls)

  /* --- Hairline that completes the moon's circle ----------------------- */
  const circlePts: number[] = []
  for (let i = 0; i < 160; i++) {
    const a = (i / 160) * Math.PI * 2
    circlePts.push(Math.cos(a), Math.sin(a), -0.04)
  }
  const circleGeo = g(new BufferGeometry())
  circleGeo.setAttribute('position', new Float32BufferAttribute(circlePts, 3))
  const hairMat = m(new LineBasicMaterial({ color: MAUVE, transparent: true, opacity: 0.5 }))
  const hairline = new LineLoop(circleGeo, hairMat)
  piece.add(hairline)

  /* --- Butterfly --------------------------------------------------------- */
  const butterfly = new Group()
  const FORE_STEPS = 7
  const HIND_STEPS = 5
  const foreOutline = wingOutline((106 * Math.PI) / 180, 1.0, 0.4, 0.2, FORE_STEPS)
  const hindOutline = wingOutline((212 * Math.PI) / 180, 0.66, 0.24, 0.15, HIND_STEPS)
  const foreGeo = g(wingGeometry(foreOutline, FORE_STEPS, 0.5))
  const hindGeo = g(wingGeometry(hindOutline, HIND_STEPS, 0.45))
  const foreEdge = g(wingEdgeGeometry(foreOutline, FORE_STEPS, 0.5))
  const hindEdge = g(wingEdgeGeometry(hindOutline, HIND_STEPS, 0.45))
  const edgeMat = m(new LineBasicMaterial({ color: PLUM, transparent: true, opacity: 0.7 }))
  const makeSide = (sign: 1 | -1) => {
    const side = new Group()
    const fore = new Mesh(foreGeo, mats.wingFore)
    const hind = new Mesh(hindGeo, mats.wingHind)
    const foreLine = new LineLoop(foreEdge, edgeMat)
    const hindLine = new LineLoop(hindEdge, edgeMat)
    fore.position.set(0, 0.05, 0)
    foreLine.position.copy(fore.position)
    hind.position.set(0, -0.02, 0)
    hindLine.position.copy(hind.position)
    side.add(fore, hind, foreLine, hindLine)
    // The wing geometry points left (-x); mirror for the right side.
    side.scale.set(sign === 1 ? 1 : -1, 1, 1)
    return side
  }
  const wingL = makeSide(1)
  const wingR = makeSide(-1)
  const bodyGeo = g(flat(new OctahedronGeometry(1, 0)))
  const body = new Mesh(bodyGeo, mats.purple)
  body.scale.set(0.075, 0.42, 0.075)
  body.position.y = -0.06
  const antennaGeo = g(flat(new CylinderGeometry(0.012, 0.012, 0.32, 4, 1)))
  const tipGeo = g(flat(new IcosahedronGeometry(0.04, 0)))
  const antennae = new Group()
  for (const s of [-1, 1]) {
    const a = new Mesh(antennaGeo, mats.plum)
    a.position.set(s * 0.05, 0.42, 0)
    a.rotation.z = -s * 0.42
    const tip = new Mesh(tipGeo, mats.purple)
    tip.position.set(s * 0.115, 0.555, 0)
    antennae.add(a, tip)
  }
  butterfly.add(wingL, wingR, body, antennae)
  const butterflyHome = new Vector3(0.18, 0.16, 0.35)
  butterfly.position.copy(butterflyHome)
  butterfly.scale.setScalar(0.82)
  piece.add(butterfly)

  /* --- Floating objects ---------------------------------------------- */
  const orbiters: Orbiter[] = []
  const addOrbiter = (obj: Object3D, o: Omit<Orbiter, 'obj' | 'baseScale'> & { scale?: number }) => {
    const baseScale = o.scale ?? 1
    root.add(obj)
    orbiters.push({ obj, baseScale, ...o })
  }

  const baubleGeo = g(flat(new IcosahedronGeometry(1, 1)))
  const capGeo = g(flat(new CylinderGeometry(0.28, 0.32, 0.3, 6, 1)))
  const loopGeo = g(flat(new TorusGeometry(0.16, 0.045, 3, 8)))
  const bauble = (mat: ShaderMaterial, capMat: ShaderMaterial) => {
    const b = new Group()
    const ball = new Mesh(baubleGeo, mat)
    const cap = new Mesh(capGeo, capMat)
    cap.position.y = 1.02
    const loop = new Mesh(loopGeo, capMat)
    loop.position.y = 1.26
    b.add(ball, cap, loop)
    return b
  }

  const boxGeo = g(flat(new BoxGeometry(1, 1, 1)))
  const bowGeo = g(flat(new OctahedronGeometry(1, 0)))
  const gift = (bodyMat: ShaderMaterial, ribbonMat: ShaderMaterial) => {
    const gr = new Group()
    const box = new Mesh(boxGeo, bodyMat)
    const band1 = new Mesh(boxGeo, ribbonMat)
    band1.scale.set(1.02, 1.02, 0.2)
    const band2 = new Mesh(boxGeo, ribbonMat)
    band2.scale.set(0.2, 1.02, 1.02)
    const lid = new Mesh(boxGeo, bodyMat)
    lid.scale.set(1.08, 0.2, 1.08)
    lid.position.y = 0.5
    const lidBand1 = new Mesh(boxGeo, ribbonMat)
    lidBand1.scale.set(1.1, 0.22, 0.2)
    lidBand1.position.y = 0.5
    const lidBand2 = new Mesh(boxGeo, ribbonMat)
    lidBand2.scale.set(0.2, 0.22, 1.1)
    lidBand2.position.y = 0.5
    const bowL = new Mesh(bowGeo, ribbonMat)
    bowL.scale.set(0.3, 0.17, 0.12)
    bowL.position.set(-0.2, 0.7, 0)
    bowL.rotation.z = 0.5
    const bowR = bowL.clone()
    bowR.position.x = 0.2
    bowR.rotation.z = -0.5
    gr.add(box, band1, band2, lid, lidBand1, lidBand2, bowL, bowR)
    return gr
  }

  const bottleGeo = g(flat(new CylinderGeometry(0.42, 0.48, 1.3, 6, 1)))
  const shoulderGeo = g(flat(new CylinderGeometry(0.2, 0.42, 0.22, 6, 1)))
  const collarGeo = g(flat(new CylinderGeometry(0.2, 0.2, 0.22, 6, 1)))
  const bulbGeo = g(flat(new CylinderGeometry(0.12, 0.16, 0.42, 6, 1)))
  const serum = () => {
    const s = new Group()
    const b = new Mesh(bottleGeo, mats.pearl)
    const sh = new Mesh(shoulderGeo, mats.pearl)
    sh.position.y = 0.76
    const label = new Mesh(bottleGeo, mats.purple)
    label.scale.set(1.04, 0.28, 1.04)
    label.position.y = -0.05
    const c = new Mesh(collarGeo, mats.orchid)
    c.position.y = 0.98
    const bulb = new Mesh(bulbGeo, mats.plum)
    bulb.position.y = 1.3
    s.add(b, sh, label, c, bulb)
    return s
  }

  const candleGeo = g(flat(new CylinderGeometry(0.3, 0.3, 1.2, 8, 1)))
  const flameGeo = g(flat(new OctahedronGeometry(1, 0)))
  const flames: Mesh[] = []
  const candle = () => {
    const c = new Group()
    const body = new Mesh(candleGeo, mats.white)
    const ring = new Mesh(candleGeo, mats.lilac)
    ring.scale.set(1.04, 0.08, 1.04)
    ring.position.y = 0.3
    const flame = new Mesh(flameGeo, mats.pearl)
    flame.scale.set(0.12, 0.28, 0.12)
    flame.position.y = 0.92
    flames.push(flame)
    c.add(body, ring, flame)
    return c
  }

  // Orbits: different radii, depths and speeds, so objects pass in front of
  // and behind the crescent.
  addOrbiter(bauble(mats.pearl, mats.lilac), { radius: 1.85, angle: 2.0, speed: 0.1, tilt: 0.42, lift: 0.15, spin: new Vector3(0, 0.5, 0), delay: 0.7, scale: 0.17 })
  addOrbiter(bauble(mats.purple, mats.lilac), { radius: 1.75, angle: 4.0, speed: 0.085, tilt: 0.36, lift: -0.05, spin: new Vector3(0, -0.4, 0), delay: 0.9, scale: 0.13 })
  addOrbiter(bauble(mats.lilac, mats.white), { radius: 2.0, angle: 0.5, speed: 0.07, tilt: 0.5, lift: 0.3, spin: new Vector3(0, 0.6, 0), delay: 1.1, scale: 0.1 })
  addOrbiter(gift(mats.white, mats.purple), { phone: true, radius: 1.95, angle: 5.3, speed: 0.075, tilt: 0.4, lift: -0.1, spin: new Vector3(0.18, 0.35, 0.1), delay: 1.0, scale: 0.26 })
  addOrbiter(gift(mats.purple, mats.white), { radius: 1.8, angle: 1.25, speed: 0.09, tilt: 0.46, lift: 0.2, spin: new Vector3(-0.15, -0.3, 0.12), delay: 1.2, scale: 0.19 })
  addOrbiter(serum(), { phone: true, radius: 1.9, angle: 3.1, speed: 0.08, tilt: 0.38, lift: 0.05, spin: new Vector3(0.1, 0.45, -0.08), delay: 1.3, scale: 0.2 })
  addOrbiter(candle(), { phone: true, radius: 1.98, angle: 6.0, speed: 0.065, tilt: 0.33, lift: -0.15, spin: new Vector3(0.06, -0.3, 0.05), delay: 1.4, scale: 0.16 })

  /* --- Hanging baubles (phones): on 1px strings from the top edge, in the
     free column beside the headline. Pixel positions, set in applyLayout. */
  const HANG = [
    { px: 344, py: 120, r: 16, mat: mats.pearl, cap: mats.lilac, phase: 0 },
    { px: 378, py: 62, r: 11, mat: mats.purple, cap: mats.lilac, phase: 1.7 },
    { px: 312, py: 40, r: 9, mat: mats.lilac, cap: mats.white, phase: 3.1 },
  ]
  const stringMat = m(new LineBasicMaterial({ color: LILAC, transparent: true, opacity: 0.8 }))
  const hangers = HANG.map((h) => {
    const pivot = new Group()
    const ball = bauble(h.mat, h.cap)
    const stringGeo = g(new BufferGeometry())
    stringGeo.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, -1, 0], 3))
    const string = new Line(stringGeo, stringMat)
    pivot.add(string, ball)
    scene.add(pivot)
    return { ...h, pivot, ball, stringGeo, length: 1, scale: 0.1 }
  })

  /* --- Snow crystals --------------------------------------------------- */
  const snowGeo = g(snowCrystalGeometry())
  const snowSpecs = generateSnowCrystals(layout.snow, 2512, layout.snowSpanX, layout.snowSpanY, 1.3)
  const snow = new InstancedMesh(snowGeo, mats.snow, snowSpecs.length)
  root.add(snow)

  /* ------------------------------------------------------------------ */
  /* Layout, resize                                                     */
  /* ------------------------------------------------------------------ */

  let width = 0
  let height = 0
  const applyLayout = () => {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    layout = computeSceneLayout(width, height)
    renderer.setPixelRatio(cappedPixelRatio(window.devicePixelRatio || 1, layout.compact))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    // Distance so that one world unit (the wreath radius) is layout.radius px.
    const fovRad = (camera.fov * Math.PI) / 180
    camera.position.set(0, 0, height / (2 * Math.tan(fovRad / 2) * layout.radius))
    camera.lookAt(0, 0, 0)
    // Shift the lens (not the camera) so the piece sits at (cx, cy) on axis.
    camera.setViewOffset(width, height, width / 2 - layout.cx, height / 2 - layout.cy, width, height)
    camera.updateProjectionMatrix()
    // Hanging baubles: pixel positions to world units on the z = 0 plane.
    const phone = width < 640
    for (const h of hangers) {
      h.pivot.visible = phone
      if (!phone) continue
      const px = width - (390 - h.px) // anchored to the right edge
      h.scale = h.r / layout.radius
      h.length = (h.py + 6) / layout.radius
      h.pivot.position.set((px - layout.cx) / layout.radius, (layout.cy + 6) / layout.radius, 0)
      h.ball.scale.setScalar(h.scale)
      h.ball.position.y = -h.length
      const pos = h.stringGeo.getAttribute('position') as Float32BufferAttribute
      pos.setY(1, -h.length + h.scale * 1.4)
      pos.needsUpdate = true
    }
    for (const o of orbiters) o.obj.visible = !phone || !!o.phone
  }
  applyLayout()
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => applyLayout()) : null
  ro?.observe(host)

  /* ------------------------------------------------------------------ */
  /* Input: cursor parallax (desktop), device tilt (Android only)        */
  /* ------------------------------------------------------------------ */

  const target = { x: 0, y: 0 }
  const look = { x: 0, y: 0 }
  const finePointer = window.matchMedia?.('(pointer: fine)').matches ?? false
  const onPointer = (e: PointerEvent) => {
    target.x = (e.clientX / window.innerWidth) * 2 - 1
    target.y = (e.clientY / window.innerHeight) * 2 - 1
  }
  let tiltBase: { b: number; g: number } | null = null
  const onTilt = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return
    if (!tiltBase) tiltBase = { b: e.beta, g: e.gamma }
    target.x = Math.max(-1, Math.min(1, (e.gamma - tiltBase.g) / 25))
    target.y = Math.max(-1, Math.min(1, (e.beta - tiltBase.b) / 25))
  }
  // iOS asks for permission before sending orientation: skip it there.
  const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: unknown } }).DeviceOrientationEvent
  const tiltAllowed = !finePointer && !!DOE && typeof DOE.requestPermission !== 'function'
  let listening = false
  const listen = (on: boolean) => {
    if (on === listening) return
    listening = on
    if (finePointer) {
      if (on) window.addEventListener('pointermove', onPointer, { passive: true })
      else window.removeEventListener('pointermove', onPointer)
    } else if (tiltAllowed) {
      if (on) window.addEventListener('deviceorientation', onTilt)
      else window.removeEventListener('deviceorientation', onTilt)
    }
  }

  /* ------------------------------------------------------------------ */
  /* Animation                                                          */
  /* ------------------------------------------------------------------ */

  let clock = 0 // idle time, seconds, only advances while rendering
  let entrance = 0 // seconds since the slide became active
  let raf = 0
  let last = 0
  let lastDraw = 0
  let running = false
  let disposed = false
  let readySent = false
  const minFrame = () => frameIntervalMs(layout.compact)

  const animateLeaves = (e: number) => {
    // The crescent weaves itself from the top end to the bottom end.
    const done = e > ENTRANCE_SEC + 0.6
    for (const group of leafMeshes) {
      group.specs.forEach((s, i) => {
        if (done) {
          group.mesh.setMatrixAt(i, group.base[i])
          return
        }
        const k = easeOutBack((e - 0.1 - s.t * 1.3) / 0.55)
        group.base[i].decompose(tmpP, tmpQ, tmpS)
        tmpS.multiplyScalar(Math.max(0.0001, k))
        tmpM.compose(tmpP, tmpQ, tmpS)
        group.mesh.setMatrixAt(i, tmpM)
      })
      group.mesh.instanceMatrix.needsUpdate = true
    }
    pearlBase.forEach((b, i) => {
      const k = done ? 1 : easeOutBack((e - 0.6 - pearlT[i] * 1.3) / 0.45)
      b.decompose(tmpP, tmpQ, tmpS)
      tmpS.multiplyScalar(Math.max(0.0001, k))
      tmpM.compose(tmpP, tmpQ, tmpS)
      pearls.setMatrixAt(i, tmpM)
    })
    pearls.instanceMatrix.needsUpdate = true
  }

  const snowObj = new Object3D()
  const update = (dt: number) => {
    clock += dt
    const prevEntrance = entrance
    entrance += dt
    const e = entrance
    const t = clock

    if (prevEntrance <= ENTRANCE_SEC + 0.7) {
      animateLeaves(e)
      // The moon draws itself along the arc, just ahead of the leaves.
      const drawn = Math.min(1, Math.max(0, easeOutCubic(e / 1.3)))
      coreGeo.setDrawRange(0, Math.ceil((coreVertices * drawn) / 3) * 3)
    }

    // Hairline draws its opacity up after the leaves.
    hairMat.opacity = 0.5 * easeOutCubic((e - 1.2) / 1)

    // Parallax eases towards the pointer / tilt.
    look.x += (target.x - look.x) * Math.min(1, dt * 2.5)
    look.y += (target.y - look.y) * Math.min(1, dt * 2.5)

    // Whole piece: arrives with a turn, then sways and floats.
    const arrive = easeOutCubic(e / 2.2)
    root.rotation.y = (1 - arrive) * -0.9 + Math.sin(t * 0.32) * 0.2 + look.x * 0.32
    root.rotation.x = Math.sin(t * 0.23) * 0.06 + look.y * 0.18
    root.rotation.z = Math.sin(t * 0.18) * 0.025
    root.position.y = Math.sin(t * 0.7) * 0.035

    // Butterfly flies in from the lower left, then hovers in the opening.
    const fly = easeOutCubic((e - 0.5) / 1.9)
    butterfly.position.set(
      butterflyHome.x + (1 - fly) * -1.6 + Math.sin(t * 0.9) * 0.025,
      butterflyHome.y + (1 - fly) * -1.1 + Math.sin(t * 1.3) * 0.04,
      butterflyHome.z + (1 - fly) * 0.8,
    )
    butterfly.scale.setScalar(0.82 * (0.35 + 0.65 * fly))
    butterfly.rotation.y = -0.55 + Math.sin(t * 0.45) * 0.18
    butterfly.rotation.x = 0.2
    butterfly.rotation.z = -0.12 + Math.sin(t * 0.6) * 0.04
    const flapSpeed = 2.3 + (1 - fly) * 9
    const flap = 0.5 + 0.42 * Math.sin(t * flapSpeed)
    wingL.rotation.y = flap
    wingR.rotation.y = -flap

    // Floating objects.
    for (const o of orbiters) {
      o.angle += o.speed * dt
      const a = o.angle
      const r = o.radius
      // One shared, tilted orbit plane (front passes low, back passes high),
      // so objects sweep in front of the crescent's base and behind its top,
      // never through the butterfly.
      const x = Math.cos(a) * r * layout.orbitX
      const y = (o.lift - Math.sin(a) * r * Math.sin(o.tilt)) * layout.orbitY + Math.sin(t * 0.8 + a * 3) * 0.04
      const z = Math.sin(a) * r * Math.cos(o.tilt) * 0.8
      o.obj.position.set(x, y, z)
      o.obj.rotation.x += o.spin.x * dt
      o.obj.rotation.y += o.spin.y * dt
      o.obj.rotation.z += o.spin.z * dt
      const k = easeOutBack((e - o.delay) / 0.7)
      o.obj.scale.setScalar(o.baseScale * Math.max(0.0001, k))
    }
    hangers.forEach((h) => {
      if (!h.pivot.visible) return
      const drop = easeOutBack((e - 0.3 - h.phase * 0.12) / 0.9)
      h.pivot.rotation.z = Math.sin(t * 0.9 + h.phase) * 0.05 + look.x * 0.04
      h.ball.position.y = -h.length - (1 - drop) * 0.6
      h.ball.rotation.y = t * 0.35 + h.phase
      h.ball.scale.setScalar(h.scale * Math.max(0.0001, Math.min(1.2, drop)))
    })
    flames.forEach((f, i) => {
      const fl = 1 + Math.sin(t * 9 + i) * 0.08 + Math.sin(t * 13.7) * 0.05
      f.scale.set(0.12 / fl, 0.28 * fl, 0.12 / fl)
    })

    // Snow tumbles down through the depth of the scene.
    const snowIn = easeOutCubic(e / 1.5)
    snowSpecs.forEach((s, i) => {
      const y = wrapFall(s.y - s.fall * t, layout.snowSpanY)
      snowObj.position.set(s.x + Math.sin(t * 0.5 + s.phase) * 0.12, y, s.z)
      // Mostly face the viewer while turning, with a slow tumble in depth.
      snowObj.rotation.set(Math.sin(s.phase + t * s.spinX) * 0.7, Math.sin(s.phase * 0.5 + t * s.spinY) * 0.8, s.phase + t * s.spinX * 0.5)
      snowObj.scale.setScalar(s.size * 0.85 * snowIn)
      snowObj.updateMatrix()
      snow.setMatrixAt(i, snowObj.matrix)
    })
    snow.instanceMatrix.needsUpdate = true
  }

  const frame = (now: number) => {
    if (!running || disposed) return
    raf = requestAnimationFrame(frame)
    if (now - lastDraw < minFrame()) return
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60)
    last = now
    lastDraw = now
    update(dt)
    renderer.render(scene, camera)
    if (!readySent) {
      readySent = true
      opts.onReady?.()
    }
  }

  const onLost = (ev: Event) => {
    ev.preventDefault()
    running = false
    cancelAnimationFrame(raf)
    opts.onFail?.('context-lost')
  }
  canvas.addEventListener('webglcontextlost', onLost)

  // Compile shaders up front so the first visible frame does not hitch.
  try {
    renderer.compile(scene, camera)
  } catch {
    opts.onFail?.('compile')
  }

  return {
    setActive(active: boolean) {
      if (disposed || active === running) return
      running = active
      listen(active)
      if (active) {
        entrance = 0 // replay the entrance each time the slide comes in
        last = 0
        lastDraw = 0
        raf = requestAnimationFrame(frame)
      } else {
        cancelAnimationFrame(raf)
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      running = false
      cancelAnimationFrame(raf)
      listen(false)
      ro?.disconnect()
      canvas.removeEventListener('webglcontextlost', onLost)
      geometries.forEach((x) => x.dispose())
      materials.forEach((x) => x.dispose())
      leafMeshes.forEach((l) => l.mesh.dispose())
      pearls.dispose()
      snow.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
