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
  fw: number | undefined
}

// Being at capacity is expected; being over it may mean moving a case, so
// it gets a deeper shade and bold text.
export const overCapacityStyle: CapacityStyle = {
  bg: 'red.2',
  c: 'red.9',
  fw: 700,
}

export const capacityStyle = (capacity: number): CapacityStyle | null => {
  if (capacity > 100) return overCapacityStyle
  const color = capacityColor(capacity)
  if (!color) return null
  return { bg: `${color}.1`, c: `${color}.9`, fw: undefined }
}
