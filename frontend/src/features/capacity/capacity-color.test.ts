import { describe, expect, it } from 'vitest'
import { capacityColor, capacityStyle } from './capacity-color'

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

describe('capacityStyle', () => {
  it('styles a user at exactly their capacity light red', () => {
    expect(capacityStyle(100)).toEqual({
      bg: 'red.1',
      c: 'red.9',
      fw: undefined,
    })
  })

  it('marks a user over their capacity with a deeper red and bold', () => {
    expect(capacityStyle(101)).toEqual({
      bg: 'red.2',
      c: 'red.9',
      fw: 700,
    })
  })

  it('uses the light shade of the other bands', () => {
    expect(capacityStyle(80)).toEqual({
      bg: 'orange.1',
      c: 'orange.9',
      fw: undefined,
    })
  })

  it('leaves users with no open cases unstyled', () => {
    expect(capacityStyle(0)).toBeNull()
  })
})
