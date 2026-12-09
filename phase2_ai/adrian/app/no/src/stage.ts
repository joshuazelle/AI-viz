import {
  AmbientLight, BoxGeometry, BufferAttribute, BufferGeometry, Color, DirectionalLight,
  DynamicDrawUsage, Group, InstancedMesh, LineBasicMaterial, LineSegments,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, OrthographicCamera, PlaneGeometry,
  Points, RingGeometry, Scene, ShaderMaterial, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three'
import { comparisonKinds, printOutcomes, type Reading } from './study'
import { letterform, random, tray, type Cell } from './tiles'

export type Beat = 'open' | 'experiment' | 'direction' | 'turn' | 'depth' | 'output' | 'close'
export type Angle = 'direction' | 'lens' | 'above'
type Pose = { angle: number; height: number; scale: number; aim: number }

const blue = new Color('#3024ed')
const cream = new Color('#cab878')
const purple = new Color('#786fff')
const inks = comparisonKinds.map(entry => new Color(entry.color))
const tau = Math.PI * 2
const localFront = new Vector3(0, 0, 14)
const origin = new Vector3()
const ease = (n: number) => n * n * (3 - 2 * n)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const darkRoom = (beat: Beat) => beat !== 'open' && beat !== 'experiment' && beat !== 'close'

function tileTargets(beat: Beat, glyph: Cell[], after: boolean): Cell[] {
  if (beat === 'open' || beat === 'close') return glyph
  if (beat === 'experiment') return tray(after)
  return glyph.map((cell, index) => ({ x: cell.x * .035, y: cell.y * .12, z: (random(index) - .5) * 2, angle: -1.32 }))
}

function poseFor(beat: Beat, view: Angle): Pose {
  if (beat === 'open') return { angle: -.37, height: 4.1, scale: 4.46, aim: -.06 }
  if (beat === 'experiment') return { angle: -.04, height: 1.65, scale: 3.46, aim: -.17 }
  if (beat === 'close') return { angle: .37, height: 3.7, scale: 4.72, aim: -.1 }
  if (beat === 'output') return { angle: 0, height: 3.6, scale: 4.1, aim: .75 }
  if (view === 'above') return { angle: 0, height: 23, scale: 5.2, aim: 0 }
  return { angle: view === 'direction' ? 0 : Math.PI / 2, height: 8.6, scale: 4.37, aim: .04 }
}

function linearGrid() {
  const values: number[] = []
  for (let i = -5; i <= 5; i++) {
    if (i !== 0) values.push(i, -.024, -5.3, i, -.024, 5.3, -5.3, -.024, i, 5.3, -.024, i)
  }
  return new LineSegments(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(values), 3)),
    new LineBasicMaterial({ color: '#95a3fe', transparent: true, opacity: .20 }))
}

function brightAxes() {
  const lines = [-5.64, -.019, 0, 5.64, -.019, 0, 0, -.019, -5.64, 0, -.019, 5.64]
  return new LineSegments(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(lines), 3)),
    new LineBasicMaterial({ color: '#dadcf7', transparent: true, opacity: .69 }))
}

export class Stage {
  readonly #canvas: HTMLCanvasElement
  readonly #renderer: WebGLRenderer
  readonly #scene = new Scene()
  readonly #camera = new OrthographicCamera(-7, 7, 4, -4, .1, 120)
  readonly #tiles: InstancedMesh<BoxGeometry, MeshStandardMaterial>
  readonly #hall = new Group()
  readonly #working = new Object3D()
  readonly #color = new Color()
  readonly #glyph = letterform()
  readonly #plot = new Group()
  readonly #points: Points<BufferGeometry, ShaderMaterial>
  readonly #pin = new Mesh(
    new RingGeometry(.114, .153, 30),
    new MeshBasicMaterial({ color: '#ffffff', depthTest: false, depthWrite: false, transparent: true }),
  )
  readonly #bins: InstancedMesh<BoxGeometry, MeshStandardMaterial>
  #pose: Pose = { angle: -.81, height: 6.4, scale: 2.26, aim: .25 }
  #sourcePose = this.#pose
  #targetPose = poseFor('open', 'direction')
  #cells = this.#glyph
  #sourceCells = this.#cells
  #targetCells = this.#glyph
  #palette = this.#glyph.map(() => blue)
  #startPalette = this.#palette
  #endPalette = this.#palette
  #readout: Reading | null = null
  #beat: Beat = 'open'
  #after = false
  #start = 0
  #duration = 1600
  #pointBlend = 1
  #pointStart = 0
  #frame = 0
  #bounds = { width: 0, height: 0 }
  #reduced = false
  #presence = 1
  #sourcePresence = 1
  #targetPresence = 1
  #anchor = 0

  constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext, reduced: boolean) {
    this.#canvas = canvas
    this.#reduced = reduced
    this.#renderer = new WebGLRenderer({ canvas, context })
    this.#renderer.setClearColor(0x000000, 0)
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    this.#renderer.outputColorSpace = SRGBColorSpace

    this.#scene.add(new AmbientLight(0xffffff, 1.1))
    const key = new DirectionalLight(0xfaf3dc, 2.55)
    key.position.set(-5, 6, 8)
    this.#scene.add(key)
    const rim = new DirectionalLight(0x818fff, 2.5)
    rim.position.set(6, 6, -7)
    this.#scene.add(rim)

    this.#tiles = new InstancedMesh(
      new BoxGeometry(.123, .097, .21),
      new MeshStandardMaterial({ color: 0xffffff, roughness: .34, metalness: .08 }),
      this.#glyph.length,
    )
    this.#tiles.instanceMatrix.setUsage(DynamicDrawUsage)
    this.#tiles.frustumCulled = false
    this.#scene.add(this.#tiles)

    // A soft contact shadow helps the tiles read as a physical object in the bright gallery.
    const soft = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 coord;
        void main() {
          coord = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec2 coord;
        void main() {
          float falloff = exp(-3.9 * dot(coord, coord)) * (1.0 - smoothstep(.48, 1.0, length(coord)));
          gl_FragColor = vec4(.19, .16, .28, .40 * falloff);
        }`,
    })
    const shadow = new Mesh(new PlaneGeometry(12, 4.8), soft)
    shadow.rotation.x = -Math.PI / 2
    shadow.position.set(.9, -2.588, -.45)
    this.#hall.add(shadow)
    this.#scene.add(this.#hall)

    this.#plot.add(linearGrid(), brightAxes())
    const plane = new Mesh(new PlaneGeometry(10.6, 10.6), new MeshBasicMaterial({ color: '#151b3e', transparent: true, opacity: .79 }))
    plane.rotation.x = -Math.PI / 2
    plane.position.y = -.029
    this.#plot.add(plane)

    this.#points = new Points(new BufferGeometry(), new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        blend: { value: 1 },
        size: { value: 2.2 * this.#renderer.getPixelRatio() },
        opacity: { value: .16 },
        selected: { value: -1 },
      },
      vertexShader: `
        uniform float blend;
        uniform float size;
        attribute vec3 next;
        attribute vec3 ink;
        attribute float group;
        varying vec3 vInk;
        varying float vGroup;
        void main() {
          vec3 point = mix(position, next, blend);
          vInk = ink;
          vGroup = group;
          gl_PointSize = size;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 1.0);
        }`,
      fragmentShader: `
        uniform float opacity;
        uniform float selected;
        varying vec3 vInk;
        varying float vGroup;
        void main() {
          vec2 off = gl_PointCoord - .5;
          float edge = 1.0 - smoothstep(.12, .5, length(off));
          float mask = selected < 0.0 || abs(vGroup - selected) < .3 ? 1.0 : .055;
          gl_FragColor = vec4(vInk, opacity * edge * mask);
          #include <colorspace_fragment>
        }`,
    }))
    this.#points.frustumCulled = false
    this.#plot.add(this.#points)
    this.#pin.renderOrder = 2
    this.#pin.visible = false
    this.#plot.add(this.#pin)
    this.#scene.add(this.#plot)

    this.#bins = new InstancedMesh(
      new BoxGeometry(.20, 1, .53),
      new MeshStandardMaterial({ color: 0xffffff, metalness: .13, roughness: .48 }),
      48,
    )
    this.#bins.instanceMatrix.setUsage(DynamicDrawUsage)
    this.#bins.frustumCulled = false
    this.#scene.add(this.#bins)

    new ResizeObserver(() => this.#resize()).observe(canvas)
    this.#resize()
  }

  get engine() { return 'WebGL' }
  set reduced(value: boolean) {
    this.#reduced = value
    this.#request()
  }

  move(beat: Beat, after: boolean, view: Angle) {
    this.#sourcePose = this.#pose
    this.#targetPose = poseFor(beat, view)
    this.#sourceCells = this.#cells
    const layoutChanged = beat !== this.#beat || after !== this.#after
    if (layoutChanged) {
      this.#targetCells = tileTargets(beat, this.#glyph, after)
      this.#startPalette = this.#palette
      const flags = printOutcomes(after)
      this.#endPalette = this.#glyph.map((_, i) => beat === 'experiment' ? flags[i] ? blue : cream : darkRoom(beat) ? purple : blue)
      this.#sourcePresence = this.#presence
      this.#targetPresence = darkRoom(beat) ? 0 : 1
    }
    const entering = darkRoom(beat) !== darkRoom(this.#beat)
    this.#beat = beat
    this.#after = after
    this.#duration = entering ? 1550 : layoutChanged ? 1240 : 1080
    this.#start = performance.now()
    this.#anchor = layoutChanged && beat === 'experiment' ? 1 : 0
    this.#request()
  }

  orbit(turn: number) {
    this.#targetPose = { ...poseFor('turn', 'direction'), angle: turn * Math.PI / 2 }
    this.#duration = 1
    this.#start = performance.now() - 1
    this.#request()
  }

  read(reading: Reading) {
    let geometry = this.#points.geometry
    let target = geometry.getAttribute('next')
    let source = geometry.getAttribute('position')
    if (source && target && source.count === reading.marks.length) {
      for (let i = 0; i < source.array.length; i++) source.array[i] = mix(source.array[i]!, target.array[i]!, this.#pointBlend)
      target.array.set(reading.coordinates)
      source.needsUpdate = true
      target.needsUpdate = true
    } else {
      geometry.dispose()
      geometry = new BufferGeometry()
      this.#points.geometry = geometry
      source = new BufferAttribute(new Float32Array(reading.coordinates), 3).setUsage(DynamicDrawUsage)
      target = new BufferAttribute(new Float32Array(reading.coordinates), 3).setUsage(DynamicDrawUsage)
      geometry.setAttribute('position', source)
      geometry.setAttribute('next', target)
      geometry.setAttribute('ink', new BufferAttribute(new Float32Array(reading.coordinates.length), 3).setUsage(DynamicDrawUsage))
      geometry.setAttribute('group', new BufferAttribute(new Float32Array(reading.marks.length), 1).setUsage(DynamicDrawUsage))
      this.#pointBlend = 1
    }
    const color = geometry.getAttribute('ink')
    const kind = geometry.getAttribute('group')
    for (const [i, group] of reading.marks.entries()) color.setXYZ(i, inks[group]!.r, inks[group]!.g, inks[group]!.b)
    kind.array.set(reading.marks)
    color.needsUpdate = true
    kind.needsUpdate = true
    this.#pointStart = performance.now()
    this.#points.material.uniforms.opacity!.value = reading.marks.length < 2000 ? .8 : reading.marks.length < 15000 ? .41 : .11
    this.#points.material.uniforms.size!.value = (reading.marks.length < 2000 ? 3.2 : 2.25) * this.#renderer.getPixelRatio()
    this.#readout = reading

    if (reading.output) {
      const highest = Math.max(...reading.histogram)
      const width = 10.6 / reading.histogram.length
      for (const [i, n] of reading.histogram.entries()) {
        const height = Math.max(.002, 2.65 * n / highest)
        this.#working.position.set(-5.3 + width * (i + .5), height / 2, 0)
        this.#working.rotation.set(0, 0, 0)
        this.#working.scale.set(n ? 1 : 0, height, n ? 1 : 0)
        this.#working.updateMatrix()
        this.#bins.setMatrixAt(i, this.#working.matrix)
        this.#bins.setColorAt(i, i >= reading.histogram.length / 2 ? inks[0]! : inks[1]!)
      }
      this.#bins.instanceMatrix.needsUpdate = true
      if (this.#bins.instanceColor) this.#bins.instanceColor.needsUpdate = true
    }
    this.#request()
  }

  isolate(group: number) {
    this.#points.material.uniforms.selected!.value = group
    this.#request()
  }

  pin(x: number, z: number, visible: boolean) {
    this.#pin.position.set(x, .01, z)
    this.#pin.visible = visible
    this.#request()
  }

  #resize() {
    this.#bounds = { width: this.#canvas.clientWidth, height: this.#canvas.clientHeight }
    this.#renderer.setSize(this.#bounds.width, this.#bounds.height, false)
    this.#request()
  }

  #request() {
    if (!this.#frame) this.#frame = requestAnimationFrame(time => this.#render(time))
  }

  #render(time: number) {
    this.#frame = 0
    const { width, height } = this.#bounds
    if (width === 0 || height === 0) return
    if (this.#start === 0) this.#start = time
    const elapsed = this.#reduced ? 1 : Math.max(0, Math.min(1, (time - this.#start) / this.#duration))
    const t = ease(elapsed)
    const from = this.#sourcePose
    const to = this.#targetPose
    this.#pose = { angle: mix(from.angle, to.angle, t), height: mix(from.height, to.height, t), scale: mix(from.scale, to.scale, t), aim: mix(from.aim, to.aim, t) }
    const { angle, scale, aim } = this.#pose
    const aspect = width / height
    const half = Math.max(scale, (this.#beat === 'open' || this.#beat === 'close' ? 6.8 : 5.98) / aspect)
    this.#camera.left = -half * aspect
    this.#camera.right = half * aspect
    this.#camera.top = half
    this.#camera.bottom = -half
    this.#camera.updateProjectionMatrix()
    this.#camera.position.copy(localFront).applyAxisAngle(Object3D.DEFAULT_UP, angle)
    this.#camera.position.y = this.#pose.height
    this.#camera.lookAt(origin.set(0, aim, 0))
    this.#pin.quaternion.copy(this.#camera.quaternion)

    this.#presence = mix(this.#sourcePresence, this.#targetPresence, t)
    this.#tiles.visible = this.#presence > .004
    this.#hall.visible = !darkRoom(this.#beat) || this.#presence > .7
    if (this.#tiles.visible) {
      const settled: Cell[] = []
      const colors: Color[] = []
      for (const [i, toCell] of this.#targetCells.entries()) {
        const fromCell = this.#sourceCells[i]!
        const offset = (random(i + 68) - .52) * (this.#anchor ? .6 : .32)
        const lift = Math.sin(elapsed * tau / 2) * offset
        const local = ease(Math.min(1, Math.max(0, (elapsed - random(i + 41) * .17) / .83)))
        const next = {
          x: mix(fromCell.x, toCell.x, local),
          y: mix(fromCell.y, toCell.y, local) + lift * .6,
          z: mix(fromCell.z, toCell.z, local) + lift,
          angle: mix(fromCell.angle, toCell.angle, local) + lift * 2.5,
        }
        this.#working.position.set(next.x, next.y, next.z)
        this.#working.rotation.set(lift, next.angle, lift * .75)
        this.#working.scale.setScalar(this.#presence)
        this.#working.updateMatrix()
        this.#tiles.setMatrixAt(i, this.#working.matrix)
        this.#color.copy(this.#startPalette[i]!).lerp(this.#endPalette[i]!, local)
        this.#tiles.setColorAt(i, this.#color)
        settled.push(next)
        colors.push(this.#color.clone())
      }
      this.#cells = settled
      this.#palette = colors
      this.#tiles.instanceMatrix.needsUpdate = true
      if (this.#tiles.instanceColor) this.#tiles.instanceColor.needsUpdate = true
    }

    this.#pointBlend = this.#reduced ? 1 : ease(Math.max(0, Math.min(1, (time - this.#pointStart) / 420)))
    this.#points.material.uniforms.blend!.value = this.#pointBlend
    this.#plot.visible = darkRoom(this.#beat) && Boolean(this.#readout) && (this.#presence < .68 || this.#reduced)
    this.#plot.scale.setScalar(Math.max(.02, 1 - this.#presence * .92))
    this.#points.visible = this.#plot.visible && !this.#readout?.output
    this.#bins.visible = this.#plot.visible && Boolean(this.#readout?.output)
    this.#bins.scale.y = this.#pointBlend
    this.#renderer.render(this.#scene, this.#camera)
    if (elapsed < 1 || this.#pointBlend < 1) this.#request()
  }
}
