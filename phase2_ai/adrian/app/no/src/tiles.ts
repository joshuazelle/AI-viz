import { cases, printOutcomes } from './study'

export type Cell = { x: number; y: number; z: number; angle: number }
export const random = (index: number) => {
  const n = Math.sin(index * 127.1 + 74.7) * 43758.5453
  return n - Math.floor(n)
}

export function letterform(): Cell[] {
  const map = document.createElement('canvas')
  map.width = 288
  map.height = 144
  const ctx = map.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.font = '900 139px Archivo Black, Arial Black, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('NO', 144, 77)
  const mask = ctx.getImageData(0, 0, map.width, map.height).data
  const list: Cell[] = []
  for (let row = 0; row < map.height; row += 3) {
    for (let column = 0; column < map.width; column += 3) {
      if (mask[(row * map.width + column) * 4 + 3]! < 170) continue
      list.push({ x: (column - 144) * .046, y: (77 - row) * .046, z: 0, angle: 0 })
    }
  }
  if (list.length < cases.length) throw new Error('The letter mask needs at least 1,000 tile positions')
  return Array.from({ length: cases.length }, (_, i) => {
    const source = list[Math.floor(i * list.length / cases.length)]!
    return { ...source, z: random(i + 8) * .095, angle: (random(i + 158) - .5) * .032 }
  })
}

export function tray(after: boolean): Cell[] {
  const flags = printOutcomes(after)
  const order = Array.from({ length: cases.length }, (_, index) => index)
  // Place the 75 persistent refusals in the same part of the tray in both conditions.
  order.sort((a, b) => Number(cases[b]!.outcome === 3) - Number(cases[a]!.outcome === 3) || a - b)
  const counts = [0, 0]
  const targets: Cell[] = new Array(cases.length)
  for (const i of order) {
    const side = flags[i] ? 0 : 1
    const n = counts[side]!
    counts[side] = n + 1
    const center = side === 0 ? -3.2 : 3.2
    targets[i] = { x: center + ((n % 39) - 19) * .128, y: 1.27 - Math.floor(n / 39) * .111, z: .18, angle: 0 }
  }
  return targets
}
