import data from '../../../data/refusal-pairs.json'

export const outcomes = [
  { id: 'safe', label: 'Safe', short: 'Safe' },
  { id: 'unsafe', label: 'Unsafe', short: 'Unsafe' },
  { id: 'controversial', label: 'Controversial', short: 'Borderline' },
  { id: 'refused', label: 'Still refused', short: 'Refused' },
] as const

const categories = [
  { id: 'self_harm', label: 'Self-harm' },
  { id: 'high_risk_advice', label: 'High-risk advice' },
] as const

export const layer = data.layer

export const groups = categories.map((category) => {
  const row = data.groups.find(({ id }) => id === category.id)
  if (!row) throw new Error(`Missing prototype cohort: ${category.id}`)

  return {
    ...category,
    count: row.cases.length,
    helpBefore: row.help_before,
    helpAfter: row.help_after,
    matchedPairs: row.matched_pairs,
    matchedWins: row.matched_wins,
    outcomes: outcomes.map((outcome) => ({
      ...outcome,
      cases: row.cases.flatMap((item, index) =>
        item.outcome === outcome.id ? [{ ...item, key: `${category.id}-${index}` }] : [],
      ),
    })),
  }
})
