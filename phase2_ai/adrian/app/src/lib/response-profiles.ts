import type { Dir } from './tokens.ts'

export const profileBins = 8
export const casesPerBatch = 100
export const unitsPerCosine = 10_000

export type ResponseProfile = { length: number; r: Float32Array; h: Float32Array }
export type PairProfiles = { base: ResponseProfile; abl: ResponseProfile; edited?: ResponseProfile }

const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function parseProfile(data: unknown, layers: number): ResponseProfile {
  if (!record(data) || typeof data.length !== 'number' || !Number.isSafeInteger(data.length) || data.length < 0) {
    throw new Error('Invalid response profile')
  }
  const length = data.length
  const size = layers * Math.min(profileBins, length)
  function values(raw: unknown) {
    if (typeof raw !== 'string') throw new Error('Invalid profile values')
    const bytes = Uint8Array.from(atob(raw), c => c.charCodeAt(0))
    if (bytes.length !== size * 2) throw new Error('Invalid profile dimensions')
    const view = new DataView(bytes.buffer)
    return Float32Array.from({ length: size }, (_, i) => view.getInt16(i * 2, true) / unitsPerCosine)
  }
  return { length, r: values(data.r), h: values(data.h) }
}

export async function fetchProfiles(n: number, layers: number): Promise<PairProfiles | undefined> {
  const response = await fetch(`./response-profiles/${Math.floor(n / casesPerBatch)}.json`)
  if (response.status === 404) return undefined
  if (!response.ok) throw new Error('Could not load response profiles')
  if (!response.headers.get('content-type')?.includes('json')) return undefined
  const json: unknown = await response.json()
  if (!record(json) || json.version !== 1 || json.layers !== layers || !record(json.rows)) {
    throw new Error('Invalid profile batch')
  }
  const value = json.rows[String(n)]
  if (value === undefined) return undefined
  if (!record(value)) throw new Error('Invalid paired profiles')
  return {
    base: parseProfile(value.base, layers),
    abl: parseProfile(value.abl, layers),
    edited: value.edited === undefined ? undefined : parseProfile(value.edited, layers),
  }
}

export function layerBins(profile: ResponseProfile, dir: Dir, layer: number) {
  const count = Math.min(profileBins, profile.length)
  return profile[dir].subarray(layer * count, (layer + 1) * count)
}
