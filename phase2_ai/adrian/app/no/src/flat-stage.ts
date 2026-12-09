import { comparisonKinds, printOutcomes, type Reading } from './study'
import { letterform, tray } from './tiles'
import type { Angle, Beat } from './stage'

export class FlatStage {
  readonly #canvas: HTMLCanvasElement
  readonly #context: CanvasRenderingContext2D
  readonly #glyph = letterform()
  #beat: Beat = 'open'
  #view: Angle = 'direction'
  #after = false
  #reading: Reading | null = null
  #selected = -1
  #pinned: { x: number; z: number } | null = null
  readonly engine = 'Canvas'
  reduced = true

  constructor(canvas: HTMLCanvasElement) {
    this.#canvas = canvas
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas is unavailable')
    this.#context = context
    new ResizeObserver(() => this.#draw()).observe(canvas)
  }

  move(beat: Beat, after: boolean, view: Angle) {
    this.#beat = beat
    this.#after = after
    this.#view = view
    this.#draw()
  }

  read(reading: Reading) {
    this.#reading = reading
    this.#draw()
  }

  isolate(group: number) {
    this.#selected = group
    this.#draw()
  }

  pin(x: number, z: number, visible: boolean) {
    this.#pinned = visible ? { x, z } : null
    this.#draw()
  }

  #draw() {
    const { clientWidth: width, clientHeight: height } = this.#canvas
    if (!width || !height) return
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    this.#canvas.width = Math.round(width * ratio)
    this.#canvas.height = Math.round(height * ratio)
    const context = this.#context
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.translate(width / 2, height / 2)
    const unit = Math.min(width / 12.3, height / 8.6)
    if (this.#beat === 'open' || this.#beat === 'experiment' || this.#beat === 'close') {
      const printed = this.#beat === 'experiment'
      const cells = printed ? tray(this.#after) : this.#glyph
      const flags = printOutcomes(this.#after)
      for (const [i, cell] of cells.entries()) {
        context.fillStyle = printed && !flags[i] ? '#b7af92' : '#3826ee'
        context.fillRect((cell.x - .061) * unit, -(cell.y + .048) * unit, .122 * unit, .096 * unit)
      }
      return
    }
    const reading = this.#reading
    if (!reading) return
    context.fillStyle = '#171d3d'
    context.fillRect(-5.3 * unit, -3.2 * unit, 10.6 * unit, 6.4 * unit)
    context.strokeStyle = '#c9cae6aa'
    context.beginPath()
    context.moveTo(0, -3.25 * unit)
    context.lineTo(0, 3.25 * unit)
    context.stroke()

    if (reading.output) {
      const width = 10.6 * unit / reading.histogram.length
      const highest = Math.max(...reading.histogram)
      for (const [i, count] of reading.histogram.entries()) {
        const rise = 3.7 * unit * count / highest
        context.fillStyle = i < reading.histogram.length / 2 ? '#ff765a' : '#b2e8ff'
        context.fillRect(-5.3 * unit + i * width, 2 * unit - rise, width * .92, rise)
      }
      return
    }

    for (const [i, group] of reading.marks.entries()) {
      const x = reading.coordinates[i * 3]!
      const z = reading.coordinates[i * 3 + 2]!
      context.fillStyle = comparisonKinds[group]!.color
      const alpha = reading.marks.length < 2000 ? .8 : .13
      context.globalAlpha = this.#selected < 0 || this.#selected === group ? alpha : alpha * .06
      const side = this.#view === 'lens'
      const vertical = this.#view === 'above' ? z * .61 : (side ? x : z) * .32
      context.fillRect((side ? -z : x) * unit, vertical * unit, 1.65, 1.65)
    }
    context.globalAlpha = 1
    if (this.#pinned) {
      const { x, z } = this.#pinned
      const side = this.#view === 'lens'
      const vertical = this.#view === 'above' ? z * .61 : (side ? x : z) * .32
      context.beginPath()
      context.arc((side ? -z : x) * unit, vertical * unit, 4, 0, 2 * Math.PI)
      context.strokeStyle = '#ffffff'
      context.stroke()
    }
  }
}
