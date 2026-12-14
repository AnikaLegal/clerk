import { describe, expect, it } from 'vitest'
import { sectionCapacity } from './section-capacity'

describe('sectionCapacity', () => {
  it('sums open cases and case capacity across users', () => {
    const users = [
      { open_cases: 3, case_capacity: 4 },
      { open_cases: 5, case_capacity: 6 },
    ]
    expect(sectionCapacity(users)).toEqual({
      openCases: 8,
      caseCapacity: 10,
      capacity: 80,
      spare: 2,
      overCapacity: 0,
    })
  })

  it('leaves out users with no case capacity, and their open cases', () => {
    const users = [
      { open_cases: 2, case_capacity: 4 },
      { open_cases: 7, case_capacity: 0 },
    ]
    expect(sectionCapacity(users)).toEqual({
      openCases: 2,
      caseCapacity: 4,
      capacity: 50,
      spare: 2,
      overCapacity: 0,
    })
  })

  it('counts spare places only for users below their capacity', () => {
    const users = [
      { open_cases: 6, case_capacity: 3 },
      { open_cases: 1, case_capacity: 4 },
    ]
    expect(sectionCapacity(users).spare).toBe(3)
  })

  it("counts the open cases beyond each user's capacity", () => {
    const users = [
      { open_cases: 6, case_capacity: 3 },
      { open_cases: 4, case_capacity: 3 },
      { open_cases: 3, case_capacity: 3 },
      { open_cases: 5, case_capacity: 0 },
    ]
    expect(sectionCapacity(users).overCapacity).toBe(4)
  })

  it('rounds the percentage down', () => {
    const users = [{ open_cases: 2, case_capacity: 3 }]
    expect(sectionCapacity(users).capacity).toBe(66)
  })

  it('marks a section where no one has a case capacity with -1', () => {
    const users = [{ open_cases: 3, case_capacity: 0 }]
    expect(sectionCapacity(users)).toEqual({
      openCases: 0,
      caseCapacity: 0,
      capacity: -1,
      spare: 0,
      overCapacity: 0,
    })
  })

  it('marks an empty section with -1', () => {
    expect(sectionCapacity([]).capacity).toBe(-1)
  })
})
