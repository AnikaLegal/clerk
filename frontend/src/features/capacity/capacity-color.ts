export type CapacityColor = 'blue' | 'green' | 'yellow' | 'orange' | 'red'

// A negative capacity means the user has no case capacity set.
export const capacityColor = (capacity: number): CapacityColor | null => {
  if (capacity < 0) return 'blue'
  if (capacity === 0) return null
  if (capacity < 50) return 'green'
  if (capacity < 75) return 'yellow'
  if (capacity < 100) return 'orange'
  return 'red'
}

export interface CapacityStyle {
  bg: string
  c: string
}

// Being at capacity is expected; being over it may mean moving a case, so
// it gets a deeper shade.
export const capacityStyle = (capacity: number): CapacityStyle | null => {
  if (capacity > 100) return { bg: 'red.2', c: 'red.9' }
  const color = capacityColor(capacity)
  if (!color) return null
  return { bg: `${color}.1`, c: `${color}.9` }
}
