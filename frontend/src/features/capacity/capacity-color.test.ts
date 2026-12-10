import { describe, expect, it } from 'vitest'
import { capacityColor } from './capacity-color'

describe('capacityColor', () => {
  it('marks users with no capacity blue', () => {
    expect(capacityColor(-1)).toBe('blue')
  })

  it('leaves users with no open cases uncoloured', () => {
    expect(capacityColor(0)).toBeNull()
  })

  it.each([
    [1, 'green'],
    [49, 'green'],
    [50, 'yellow'],
    [74, 'yellow'],
    [75, 'orange'],
    [99, 'orange'],
    [100, 'red'],
    [150, 'red'],
  ])('colours %i%% capacity used %s', (capacity, color) => {
    expect(capacityColor(capacity)).toBe(color)
  })
})
