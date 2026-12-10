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
