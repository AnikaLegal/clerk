import type { UserCapacity } from 'api'

export interface SectionCapacity {
  // Every user's open cases, including users with no case capacity.
  openCases: number
  caseCapacity: number
  // Open cases as a percentage of case capacity. Rounded down, and -1 when no
  // one has a case capacity, as the API does for each user, so it can be
  // coloured with capacityColor.
  capacity: number
  // New cases the section can take before anyone goes over their capacity.
  // Someone over capacity counts as no room, rather than taking room from
  // the others, so there can be room in a section that is over 100%.
  spare: number
}

export const sectionCapacity = (
  users: Pick<UserCapacity, 'open_cases' | 'case_capacity'>[]
): SectionCapacity => {
  const openCases = users.reduce((sum, user) => sum + user.open_cases, 0)
  const caseCapacity = users.reduce((sum, user) => sum + user.case_capacity, 0)
  const capacity =
    caseCapacity > 0 ? Math.floor((100 * openCases) / caseCapacity) : -1
  const spare = users.reduce(
    (sum, user) => sum + Math.max(user.case_capacity - user.open_cases, 0),
    0
  )
  return { openCases, caseCapacity, capacity, spare }
}
