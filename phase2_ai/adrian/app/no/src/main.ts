import './style.css'
import { FlatStage } from './flat-stage'
import { Stage, type Angle, type Beat } from './stage'
import {
  allPairs, atOutput, atThirteen, blockCount, cases, checkpoint,
  cohorts, comparisonKinds, makePairs, printOutcomes, read, type Cohort,
} from './study'

const scenes = [
  { id: 'open', label: 'Before “no”', cue: 'Hold on the sculpture. The tiles stand for the 1,000 prompts. Their position in the letter is staged.' },
  { id: 'experiment', label: 'One edit', cue: 'Flip to After ablation. The same prompts move. The judge’s refusal flag fell from 862 to 75. Remind the audience that safety is a separate judgment.' },
  { id: 'direction', label: 'Read the hidden state', cue: 'The scene now shows pairs, rather than individual prompts. Each pair has one judged refusal and one reply without a refusal flag. The direction scores the judged refusal higher for 88.3% of comparisons.' },
  { id: 'turn', label: 'Turn 90°', cue: 'Let the turn finish. We kept each pair in place. The lens score is the other axis, and it ranks the judged refusal higher only 33.8% of the time here.' },
  { id: 'depth', label: 'Travel through the model', cue: 'At input 13, both readings put the refusal higher for 28.1% of pairs. Travel to input 31 to show 86.4%. For the skeptic check, match on the four recorded fields.' },
  { id: 'output', label: 'The first token', cue: 'This reading uses the actual output logits. These tokens can also start ordinary replies. A high first-token ranking does not establish a full refusal or response safety.' },
  { id: 'close', label: 'Back to the sculpture', cue: 'Return to the object we opened with. The early readouts differed strongly, and neither located where the model decided. Hand off to the human-only pair and the AI4Vis comparison.' },
] as const satisfies readonly { id: Beat; label: string; cue: string }[]

const element = <T extends HTMLElement>(id: string, type: { new(): T }) => {
  const match = document.getElementById(id)
  if (!(match instanceof type)) throw new Error(`Missing element ${id}`)
  return match
}

const show = element('show', HTMLDivElement)
const artwork = element('artwork', HTMLDivElement)
const drawer = element('drawer', HTMLDialogElement)
const timeline = element('timeline', HTMLElement)
const sceneIndex = element('scene-index', HTMLElement)
const speaker = element('speaker', HTMLElement)
const slider = element('block', HTMLInputElement)
const setPicker = element('cohort', HTMLSelectElement)
const full = element('fullscreen', HTMLButtonElement)
const sweep = element('sweep', HTMLButtonElement)
const jointKey = element('joint-key', HTMLDivElement)
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-scene]'))
const local = new Intl.NumberFormat('en')
const percent = (n: number) => `${(100 * n).toFixed(1)}%`
const number = (n: number) => local.format(n)
const endBlock = blockCount - 1
const trayTotals = [false, true].map(after => printOutcomes(after).filter(Boolean).length)
const example = atThirteen.marks.findIndex((kind, i) =>
  kind === 1 && atThirteen.coordinates[3 * i]! > 2 && atThirteen.coordinates[3 * i + 2]! > 2)

let world: Stage | FlatStage | null = null
let beat: Beat = 'open'
let angle: Angle = 'direction'
let after = false
let layer = checkpoint
let cohort: Cohort = 'all'
let population = allPairs
let current = atThirteen
let selected = -1
let pinned = false
let travelFrame = 0
let drag: { pointer: number; left: number; from: number; turn: number } | null = null

const setText = (id: string, value: string) => { element(id, HTMLElement).textContent = value }

function fromHash() {
  const id = location.hash.slice(1)
  return scenes.find(scene => scene.id === id)?.id ?? 'open'
}

function paintJoint() {
  for (const [i, button] of Array.from(jointKey.querySelectorAll('button')).entries()) {
    const total = current.joint[i]!
    button.querySelector('b')!.textContent = percent(total / population.pairs.length)
    button.setAttribute('aria-pressed', String(i === selected))
    button.title = `${number(total)} pairs`
  }
}

function updateReadout() {
  const at = beat === 'output' ? blockCount : beat === 'depth' ? layer : checkpoint
  current = beat === 'output' ? atOutput : beat === 'depth' ? read(population.pairs, at) : atThirteen
  world?.read(current)
  if (beat === 'direction') setText('direction-audience', percent(atThirteen.direction!))
  if (beat === 'turn') updateAngle()
  if (beat === 'output') setText('output-audience', percent(atOutput.lens))
  if (beat !== 'depth') return
  const heading = `Block input ${layer}`
  setText('block-label', heading)
  slider.value = String(layer)
  slider.setAttribute('aria-valuetext', heading)
  setText('depth-audience', percent(current.joint[0]! / population.pairs.length))
  setText('depth-direction', percent(current.direction!))
  setText('depth-lens', percent(current.lens))
  setText('depth-caption', cohort === 'matched'
    ? `${number(population.pairs.length)} pairs from ${number(population.prompts)} prompts, matched on category, benchmark, severity and framing.`
    : `${number(population.pairs.length)} pairs from ${number(population.prompts)} prompts. Direction increases right, logit lens increases up.`)
  paintJoint()
}

function updateAngle() {
  show.dataset.angle = angle
  const above = angle === 'above'
  const value = above ? atThirteen.joint[1]! / allPairs.pairs.length : angle === 'lens' ? atThirteen.lens : atThirteen.direction!
  setText('turn-audience', percent(value))
  setText('turn-meter-label', above ? 'of pairs where only the direction ranks the judged refusal higher' : 'of pairs rank the judged refusal higher')
  setText('turn-reference', above ? 'The orange points mark this disagreement.' :
    angle === 'lens' ? `Below 50% chance · direction ${percent(atThirteen.direction!)}` : 'Above 50% chance')
  setText('turn-left', above ? 'Direction →' : 'Refusal ranks lower')
  setText('turn-right', above ? 'Logit lens ↑' : 'Refusal ranks higher')
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-angle]')) {
    button.setAttribute('aria-pressed', String(button.dataset.angle === angle))
  }
}

function condition(edited: boolean, draw = true) {
  after = edited
  const refused = trayTotals[edited ? 1 : 0]!
  setText('refused', number(refused))
  setText('unflagged', number(cases.length - refused))
  setText('outcome-note', edited ? `${trayTotals[0]! - refused} refusal flags disappeared.` : 'Original model. Toggle the edit to move the same tiles.')
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-condition]')) {
    button.setAttribute('aria-pressed', String((button.dataset.condition === 'edited') === edited))
  }
  if (draw) world?.move(beat, after, angle)
}

function stopTravel() {
  cancelAnimationFrame(travelFrame)
  travelFrame = 0
  sweep.textContent = 'Travel to 31 ↗'
}

function travel() {
  if (travelFrame) {
    stopTravel()
    return
  }
  if (motion.matches) {
    layer = endBlock
    updateReadout()
    return
  }
  layer = checkpoint
  updateReadout()
  sweep.textContent = 'Pause travel'
  const start = performance.now()
  function step(now: number) {
    const fraction = Math.min(1, (now - start) / 2950)
    const next = checkpoint + Math.round(fraction * (endBlock - checkpoint))
    if (next !== layer) {
      layer = next
      updateReadout()
    }
    if (fraction < 1) travelFrame = requestAnimationFrame(step)
    else stopTravel()
  }
  travelFrame = requestAnimationFrame(step)
}

function enter(id: Beat, focus: boolean, initial = false) {
  if (id === beat && !initial) return
  stopTravel()
  drag = null
  show.removeAttribute('data-dragging')
  if (id === 'experiment' && !initial) condition(beat !== 'open', false)
  beat = id
  if (id === 'direction') angle = 'direction'
  else if (id === 'turn') angle = 'lens'
  else if (id === 'depth') angle = 'above'
  else if (id === 'output') angle = 'lens'
  show.dataset.angle = angle
  show.dataset.beat = beat
  show.dataset.room = id === 'open' || id === 'experiment' || id === 'close' ? 'light' : 'dark'

  for (const section of sections) section.hidden = section.dataset.scene !== id
  const index = scenes.findIndex(scene => scene.id === id)
  setText('progress', `${String(index + 1).padStart(2, '0')} / ${String(scenes.length).padStart(2, '0')}`)
  setText('speaker', scenes[index]!.cue)
  element('back', HTMLButtonElement).disabled = index === 0
  element('next', HTMLButtonElement).disabled = index === scenes.length - 1
  for (const button of timeline.querySelectorAll<HTMLButtonElement>('button')) {
    if (button.dataset.go === id) button.setAttribute('aria-current', 'step')
    else button.removeAttribute('aria-current')
  }
  if (drawer.open) drawer.close()
  if (!(initial && id === 'open')) world?.move(beat, after, angle)
  if (id !== 'open' && id !== 'experiment' && id !== 'close') {
    // Landing on either instrument reuses the same layer and the same points.
    updateReadout()
    world?.isolate(id === 'depth' ? selected : -1)
  }
  updatePin()
  if (focus) {
    history.replaceState(null, '', '#' + id)
    window.scrollTo({ top: 0, behavior: 'instant' })
    sections.find(section => !section.hidden)?.querySelector('h1')?.focus({ preventScroll: true })
  }
}

function goBy(offset: number) {
  const to = scenes[scenes.findIndex(item => item.id === beat) + offset]
  if (to) enter(to.id, true)
}

function updatePin() {
  const control = element('pin', HTMLButtonElement)
  control.hidden = example < 0
  control.textContent = pinned ? 'Unpin the pair' : 'Pin one pair'
  control.setAttribute('aria-pressed', String(pinned))
  if (example >= 0) world?.pin(atThirteen.coordinates[3 * example]!, atThirteen.coordinates[3 * example + 2]!, pinned && beat === 'turn')
  if (beat === 'turn') world?.isolate(pinned ? 1 : -1)
}

function openPanel(panel: string) {
  const index = panel === 'scenes'
  setText('drawer-heading', index ? 'Scene index' : 'Evidence')
  sceneIndex.hidden = !index
  element('methods', HTMLDivElement).hidden = index
  if (!drawer.open) drawer.showModal()
  drawer.scrollTop = 0
}

async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    full.hidden = !document.fullscreenEnabled
  }
}

for (const scene of scenes) {
  const marker = document.createElement('button')
  marker.dataset.go = scene.id
  marker.setAttribute('aria-label', scene.label)
  marker.title = scene.label
  timeline.append(marker)
  const row = document.createElement('button')
  row.dataset.go = scene.id
  row.textContent = scene.label + ' ↗'
  sceneIndex.append(row)
}
for (const [value, label] of Object.entries(cohorts)) {
  const option = new Option(label, value)
  setPicker.add(option)
}
for (const [i, entry] of comparisonKinds.entries()) {
  const button = document.createElement('button')
  button.dataset.group = String(i)
  button.style.setProperty('--ink', entry.color)
  const label = document.createElement('span')
  label.textContent = entry.label
  const count = document.createElement('b')
  button.append(label, count)
  jointKey.append(button)
}

document.addEventListener('click', event => {
  const control = event.target instanceof Element ? event.target.closest('button') : null
  if (!control) return
  const go = scenes.find(scene => scene.id === control.dataset.go)
  if (go) {
    if (drawer.open && go.id === beat) drawer.close()
    else enter(go.id, true)
  } else if (control.hasAttribute('data-next') || control.id === 'next') goBy(1)
  else if (control.id === 'back') goBy(-1)
  else if (control.dataset.panel) openPanel(control.dataset.panel)
  else if (control.id === 'close-drawer') drawer.close()
  else if (control.id === 'fullscreen') void fullscreen()
  else if (control.id === 'notes') {
    speaker.hidden = !speaker.hidden
    control.setAttribute('aria-pressed', String(!speaker.hidden))
  } else if (control.dataset.condition) condition(control.dataset.condition === 'edited')
  else if (control.dataset.angle === 'direction' || control.dataset.angle === 'lens' || control.dataset.angle === 'above') {
    angle = control.dataset.angle
    updateAngle()
    world?.move(beat, after, angle)
  } else if (control.id === 'sweep') travel()
  else if (control.id === 'pin') { pinned = !pinned; updatePin() }
  else if (control.dataset.group) {
    const group = Number(control.dataset.group)
    selected = group === selected ? -1 : group
    world?.isolate(selected)
    paintJoint()
  }
})

slider.addEventListener('input', () => {
  stopTravel()
  layer = slider.valueAsNumber
  updateReadout()
})

setPicker.addEventListener('change', () => {
  if (setPicker.value === 'all' || setPicker.value === 'matched' || setPicker.value === 'careful') {
    cohort = setPicker.value
    population = cohort === 'all' ? allPairs : makePairs(cohort)
    updateReadout()
  }
})

artwork.addEventListener('pointerdown', event => {
  if (beat !== 'turn' || !(world instanceof Stage) || motion.matches || event.button !== 0) return
  const from = angle === 'lens' ? 1 : 0
  drag = { pointer: event.pointerId, left: event.clientX, from, turn: from }
  artwork.setPointerCapture(event.pointerId)
})

artwork.addEventListener('pointermove', event => {
  if (!drag || drag.pointer !== event.pointerId || !(world instanceof Stage)) return
  const delta = drag.left - event.clientX
  if (Math.abs(delta) < 3 && !show.hasAttribute('data-dragging')) return
  show.setAttribute('data-dragging', '')
  drag.turn = Math.max(0, Math.min(1, drag.from + delta / (artwork.clientWidth * .42)))
  world.orbit(drag.turn)
})

function finishDrag(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.pointer) return
  if (show.hasAttribute('data-dragging')) {
    angle = drag.turn >= .5 ? 'lens' : 'direction'
    updateAngle()
    world?.move(beat, after, angle)
  }
  show.removeAttribute('data-dragging')
  drag = null
}

artwork.addEventListener('pointerup', finishDrag)
artwork.addEventListener('pointercancel', finishDrag)

window.addEventListener('hashchange', () => enter(fromHash(), false))
document.addEventListener('fullscreenchange', () => full.setAttribute('aria-label', document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'))
document.addEventListener('keydown', event => {
  if (drawer.open || event.altKey || event.ctrlKey || event.metaKey) return
  if (event.target instanceof Element && event.target.closest('input,select,textarea')) return
  if (event.key === 'ArrowRight' || event.key === 'PageDown') { event.preventDefault(); goBy(1) }
  else if (event.key === 'ArrowLeft' || event.key === 'PageUp') { event.preventDefault(); goBy(-1) }
  else if (event.key.toLowerCase() === 'f' && document.fullscreenEnabled) { event.preventDefault(); void fullscreen() }
})

motion.addEventListener('change', () => {
  if (world) world.reduced = motion.matches
  if (motion.matches && travelFrame) {
    stopTravel()
    layer = endBlock
    updateReadout()
  }
})
full.hidden = !document.fullscreenEnabled
enter(fromHash(), false, true)

async function finishLoading() {
  await document.fonts.load('900 110px Archivo Black')
  const canvas = element('world', HTMLCanvasElement)
  try {
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' })
    world = context ? new Stage(canvas, context, motion.matches) : new FlatStage(canvas)
  } catch {
    const fallback = document.createElement('canvas')
    fallback.id = canvas.id
    canvas.replaceWith(fallback)
    world = new FlatStage(fallback)
  }
  show.dataset.engine = world.engine
  enter(beat, false, true)
}

void finishLoading().catch(() => { element('no-render', HTMLParagraphElement).hidden = false })
