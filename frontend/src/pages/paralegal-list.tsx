import {
  Anchor,
  Center,
  Container,
  Grid,
  Table,
  Text,
  Title,
} from '@mantine/core'
import { UserRead } from 'api'
import { SelectFilter, TextInputFilter } from 'comps/filter'
import { capacityColor } from 'features/capacity'
import React, { useState } from 'react'
import { mount } from 'utils'

interface AnnotatedUser extends UserRead {
  latest_issue_created_at: string
  capacity: number
  open_cases: number
  open_repairs: number
  open_bonds: number
  open_eviction: number
  total_cases: number
}

interface DjangoContext {
  lawyers: AnnotatedUser[]
  paralegals: AnnotatedUser[]
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const CONTEXT = (window as any).REACT_CONTEXT as DjangoContext

const { lawyers, paralegals } = CONTEXT

const INTERN_OPTIONS = [
  { value: 'INTERN', label: 'Intern' },
  { value: 'VOLUNTEER', label: 'Volunteer' },
]

interface Filters {
  search: string | null
  intern: string | null
}

const matchesSearch = (user: AnnotatedUser, search: string | null) => {
  if (!search) return true
  const query = search.toLowerCase()
  return (
    user.full_name.toLowerCase().includes(query) ||
    user.email.toLowerCase().includes(query)
  )
}

const matchesIntern = (user: AnnotatedUser, intern: string | null) => {
  if (intern === 'INTERN') return user.is_intern
  if (intern === 'VOLUNTEER') return !user.is_intern
  return true
}

const App = () => {
  const [filters, setFilters] = useState<Filters>({
    search: null,
    intern: null,
  })

  const handleFilterChange = (key: string, value: string | null) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  const paralegalResults = paralegals.filter(
    (user) =>
      matchesSearch(user, filters.search) && matchesIntern(user, filters.intern)
  )

  return (
    <Container size="xl">
      <Title order={1}>Lawyers</Title>
      <Text c="dimmed">All users who are lawyers</Text>
      <CapacityTable accounts={lawyers} />

      <Title order={1} mt="xl">
        Paralegals
      </Title>
      <Text c="dimmed">All users who are paralegals or coordinators</Text>
      <Grid mt="md">
        <Grid.Col span={6}>
          <TextInputFilter
            name="search"
            label="Search"
            placeholder="Find paralegals by name or email"
            onFilterChange={handleFilterChange}
          />
        </Grid.Col>
        <Grid.Col span={6}>
          <SelectFilter
            name="intern"
            label="Intern status"
            placeholder="Filter by intern status"
            data={INTERN_OPTIONS}
            value={filters.intern}
            onFilterChange={handleFilterChange}
          />
        </Grid.Col>
      </Grid>
      <CapacityTable accounts={paralegalResults} />
    </Container>
  )
}

interface CapacityTableProps {
  accounts: AnnotatedUser[]
}

const CapacityTable = ({ accounts }: CapacityTableProps) => (
  <Table withColumnBorders withTableBorder verticalSpacing="xs" fz="md" mt="lg">
    <Table.Thead>
      <Table.Tr>
        <Table.Th>Name</Table.Th>
        <Table.Th ta="center">Latest case</Table.Th>
        <Table.Th ta="center">Capacity (%)</Table.Th>
        <Table.Th ta="center">
          Total
          <br />
          open
        </Table.Th>
        <Table.Th ta="center">
          Repairs
          <br />
          open
        </Table.Th>
        <Table.Th ta="center">
          Bonds
          <br />
          open
        </Table.Th>
        <Table.Th ta="center">
          Eviction
          <br />
          open
        </Table.Th>
        <Table.Th ta="center">Total cases</Table.Th>
      </Table.Tr>
    </Table.Thead>
    <Table.Tbody>
      {accounts.length < 1 && (
        <Table.Tr>
          <Table.Td colSpan={99}>
            <Center m="sm">No users found</Center>
          </Table.Td>
        </Table.Tr>
      )}
      {accounts.map((user) => (
        <CapacityRow key={user.id} user={user} />
      ))}
    </Table.Tbody>
  </Table>
)

const CapacityRow = ({ user }: { user: AnnotatedUser }) => {
  const color = capacityColor(user.capacity)
  return (
    <Table.Tr>
      <Table.Td>
        <Anchor href={user.url}>
          {user.full_name}
          {user.is_intern && ' (intern)'}
        </Anchor>
      </Table.Td>
      <Table.Td ta="center">{user.latest_issue_created_at}</Table.Td>
      <Table.Td
        ta="center"
        bg={color ? `${color}.1` : undefined}
        c={color ? `${color}.9` : undefined}
      >
        {user.capacity < 0 ? 'No capacity' : user.capacity}
      </Table.Td>
      <Table.Td ta="center">{user.open_cases}</Table.Td>
      <Table.Td ta="center">{user.open_repairs}</Table.Td>
      <Table.Td ta="center">{user.open_bonds}</Table.Td>
      <Table.Td ta="center">{user.open_eviction}</Table.Td>
      <Table.Td ta="center">{user.total_cases}</Table.Td>
    </Table.Tr>
  )
}

mount(App)
