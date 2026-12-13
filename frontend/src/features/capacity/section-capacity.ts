import type { UserCapacity } from 'api'

export interface SectionCapacity {
  openCases: number
  caseCapacity: number
  // Rounded down, and -1 when no one has a case capacity, as the API does for
  // each user, so it can be coloured with capacityColor.
  capacity: number
  // New cases the section can take before anyone goes over their capacity.
  // Someone over capacity counts as no room, rather than taking room from
  // the others.
  spare: number
  // People with more open cases than their capacity.
  overCapacity: number
}

// Users with no case capacity are left out, open cases included, so the
// figure compares only the cases held by people who have room set.
export const sectionCapacity = (
  users: Pick<UserCapacity, 'open_cases' | 'case_capacity'>[]
): SectionCapacity => {
  const counted = users.filter((user) => user.case_capacity > 0)
  const openCases = counted.reduce((sum, user) => sum + user.open_cases, 0)
  const caseCapacity = counted.reduce(
    (sum, user) => sum + user.case_capacity,
    0
  )
  const capacity =
    caseCapacity > 0 ? Math.floor((100 * openCases) / caseCapacity) : -1
  const spare = counted.reduce(
    (sum, user) => sum + Math.max(user.case_capacity - user.open_cases, 0),
    0
  )
  const overCapacity = counted.filter(
    (user) => user.open_cases > user.case_capacity
  ).length
  return { openCases, caseCapacity, capacity, spare, overCapacity }
}
