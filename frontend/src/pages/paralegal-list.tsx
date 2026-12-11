import {
  Alert,
  Anchor,
  Center,
  Collapse,
  Container,
  Grid,
  Group,
  Loader,
  Table,
  Text,
  Title,
} from '@mantine/core'
import { useToggle } from '@mantine/hooks'
import {
  IconAlertTriangle,
  IconCheck,
  IconExclamationCircle,
} from '@tabler/icons-react'
import {
  IssueRead,
  useGetAccountCapacityQuery,
  useGetCasesQuery,
  UserCapacityRead,
} from 'api'
import { SelectFilter, TextInputFilter } from 'comps/filter'
import { showNotification } from 'comps/notification'
import { capacityColor } from 'features/capacity'
import React, { useEffect, useState } from 'react'
import { ErrorResult, getAPIErrorMessage, mount } from 'utils'

const INTERN_OPTIONS = [
  { value: 'INTERN', label: 'Intern' },
  { value: 'VOLUNTEER', label: 'Volunteer' },
]

interface Filters {
  search: string | null
  intern: string | null
}

const matchesSearch = (user: UserCapacityRead, search: string | null) => {
  if (!search) return true
  const query = search.toLowerCase()
  return (
    user.full_name.toLowerCase().includes(query) ||
    user.email.toLowerCase().includes(query)
  )
}

const matchesIntern = (user: UserCapacityRead, intern: string | null) => {
  if (intern === 'INTERN') return user.is_intern
  if (intern === 'VOLUNTEER') return !user.is_intern
  return true
}

const App = () => {
  const [filters, setFilters] = useState<Filters>({
    search: null,
    intern: null,
  })

  const result = useGetAccountCapacityQuery()

  useEffect(() => {
    if (result.error) {
      const message = getAPIErrorMessage(result.error as ErrorResult)
      showNotification({ type: 'error', title: 'Error loading users', message })
    }
  }, [result.error])

  const handleFilterChange = (key: string, value: string | null) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  const lawyers = result.data?.lawyers ?? []
  const paralegals = (result.data?.paralegals ?? []).filter(
    (user) =>
      matchesSearch(user, filters.search) && matchesIntern(user, filters.intern)
  )

  return (
    <Container size="xl">
      <LawyerAsParalegalAlert />
      <Title order={1}>Lawyers</Title>
      <Text c="dimmed">All users who are lawyers</Text>
      <CapacityTable accounts={lawyers} result={result} />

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
      <CapacityTable accounts={paralegals} result={result} />
    </Container>
  )
}

const LawyerAsParalegalAlert = () => {
  const [hidden, setHidden] = useState(false)
  const [showCases, toggleCases] = useToggle()
  const result = useGetCasesQuery({
    isOpen: 'True',
    paralegalGroup: 'Lawyer',
    pageSize: -1,
  })

  if (hidden || result.isLoading) return null

  if (result.isError) {
    return (
      <Alert
        variant="light"
        color="red"
        icon={<IconExclamationCircle />}
        withCloseButton
        onClose={() => setHidden(true)}
        mb="xl"
      >
        Could not load the cases where a lawyer is the paralegal.
      </Alert>
    )
  }

  const cases: IssueRead[] = result.data?.results ?? []
  const message =
    cases.length > 1
      ? `${cases.length} open cases have a lawyer as their paralegal.`
      : cases.length === 1
        ? 'One open case has a lawyer as its paralegal.'
        : 'No open cases have a lawyer as their paralegal.'

  return (
    <Alert
      variant="light"
      color={cases.length > 0 ? 'orange' : 'green'}
      icon={cases.length > 0 ? <IconAlertTriangle /> : <IconCheck />}
      withCloseButton
      onClose={() => setHidden(true)}
      mb="xl"
    >
      <Group gap="xs">
        <Text size="sm">{message}</Text>
        {cases.length > 0 && (
          <Anchor component="button" size="sm" onClick={() => toggleCases()}>
            {showCases ? 'Hide cases' : 'View cases'}
          </Anchor>
        )}
      </Group>
      <Collapse in={showCases}>
        {/* Transparent so the table sits in the alert's tint, not the
            app-wide white table background. */}
        <Table fz="sm" mt="xs" verticalSpacing={4} bg="transparent">
          <Table.Thead bg="transparent">
            <Table.Tr>
              <Table.Th>File ref</Table.Th>
              <Table.Th>Topic</Table.Th>
              <Table.Th>Client</Table.Th>
              <Table.Th>Paralegal</Table.Th>
              <Table.Th>Stage</Table.Th>
              <Table.Th>Created</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {cases.map((issue) => (
              <Table.Tr key={issue.id}>
                <Table.Td>
                  {/* A new tab keeps this page open while finding a paralegal. */}
                  <Anchor href={issue.url} target="_blank" size="sm">
                    {issue.fileref}
                  </Anchor>
                </Table.Td>
                <Table.Td>{issue.topic_display}</Table.Td>
                <Table.Td>{issue.client.full_name}</Table.Td>
                <Table.Td>{issue.paralegal?.full_name}</Table.Td>
                <Table.Td>{issue.stage_display}</Table.Td>
                <Table.Td>{issue.created_at}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Collapse>
    </Alert>
  )
}

interface CapacityTableProps {
  accounts: UserCapacityRead[]
  result: ReturnType<typeof useGetAccountCapacityQuery>
}

const CapacityTable = ({ accounts, result }: CapacityTableProps) => (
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
      <TableBody accounts={accounts} result={result} />
    </Table.Tbody>
  </Table>
)

const TableBody = ({ accounts, result }: CapacityTableProps) => {
  if (result.isError) {
    return (
      <MessageRow>
        <Group justify="center" gap="xs" c="red">
          <IconExclamationCircle />
          <Text>Could not load users</Text>
        </Group>
      </MessageRow>
    )
  }
  if (result.isLoading) {
    return (
      <MessageRow>
        <Center>
          <Loader />
        </Center>
      </MessageRow>
    )
  }
  if (accounts.length < 1) {
    return (
      <MessageRow>
        <Center>No users found</Center>
      </MessageRow>
    )
  }
  return (
    <>
      {accounts.map((user) => (
        <CapacityRow key={user.id} user={user} />
      ))}
    </>
  )
}

const MessageRow = ({ children }: { children: React.ReactNode }) => (
  <Table.Tr>
    <Table.Td colSpan={99} p="sm">
      {children}
    </Table.Td>
  </Table.Tr>
)

const CapacityRow = ({ user }: { user: UserCapacityRead }) => {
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
