import {
  Alert,
  Anchor,
  Collapse,
  Container,
  Group,
  Table,
  Text,
  Title,
} from '@mantine/core'
import { useToggle } from '@mantine/hooks'
import { IconAlertTriangle, IconCheck, IconX } from '@tabler/icons-react'
import { Issue } from 'api'
import { CaseListTable } from 'comps/case-table'
import { UserSelect } from 'comps/user-select'
import React, { useState } from 'react'
import { mount } from 'utils'

interface DjangoContext {
  issues: Issue[]
}

const CONTEXT = (window as any).REACT_CONTEXT as DjangoContext

const TABLE_FIELDS = [
  'fileref',
  'topic',
  'client',
  'paralegal',
  'lawyer',
  'next_review',
  'created_at',
  'stage',
  'provided_legal_services',
]

const App = () => {
  const issues = CONTEXT.issues
  const [lawyer, setLawyer] = useState<number | null>(null)
  const issuesByLawyer = issues.filter(
    (i) => !lawyer || i.lawyer?.id === lawyer
  )
  return (
    <Container size="xl">
      <MissingChecksAlert issues={issues} />
      <Title order={1} mt="xl">
        Case Review Queue
        <Text c="dimmed">
          All open and assigned cases, sorted by next review date.
        </Text>
      </Title>
      <UserSelect
        label="Lawyer"
        placeholder="Only show the cases supervised by the selected lawyer"
        onChange={(value) => setLawyer(Number(value) || null)}
        usersQuery={{
          group: 'Lawyer',
          sort: 'email',
        }}
        mt="md"
      />
      <CaseListTable issues={issuesByLawyer} fields={TABLE_FIELDS} />
    </Container>
  )
}

interface MissingChecksAlertProps {
  issues: Issue[]
}

const MissingChecksAlert = ({ issues }: MissingChecksAlertProps) => {
  const [hidden, setHidden] = useState(false)
  const [showCases, toggleCases] = useToggle()

  if (hidden) return null

  const cases = issues
    .filter((i) => i.stage !== 'UNSTARTED')
    .filter((i) => i.paralegal)
    .filter((i) => !(i.is_conflict_check && i.is_eligibility_check))
  const message =
    cases.length > 1
      ? `${cases.length} active cases are missing a conflict or eligibility check.`
      : cases.length === 1
        ? 'One active case is missing a conflict or eligibility check.'
        : 'No active cases are missing a conflict or eligibility check.'

  return (
    <Alert
      variant="light"
      color={cases.length > 0 ? 'orange' : 'green'}
      icon={cases.length > 0 ? <IconAlertTriangle /> : <IconCheck />}
      withCloseButton
      onClose={() => setHidden(true)}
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
              <Table.Th>Conflict check</Table.Th>
              <Table.Th>Eligibility check</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {cases.map((issue) => (
              <Table.Tr key={issue.id}>
                <Table.Td>
                  {/* A new tab keeps the review queue open. */}
                  <Anchor href={issue.url} target="_blank" size="sm">
                    {issue.fileref}
                  </Anchor>
                </Table.Td>
                <Table.Td>{issue.topic_display}</Table.Td>
                <Table.Td>{issue.client.full_name}</Table.Td>
                <Table.Td>{issue.paralegal?.full_name}</Table.Td>
                <Table.Td>{issue.stage_display}</Table.Td>
                <Table.Td>
                  <CheckIcon done={issue.is_conflict_check} />
                </Table.Td>
                <Table.Td>
                  <CheckIcon done={issue.is_eligibility_check} />
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Collapse>
    </Alert>
  )
}

const CheckIcon = ({ done }: { done: boolean | null }) =>
  done ? (
    <IconCheck size={16} color="var(--mantine-color-green-7)" />
  ) : (
    <IconX size={16} color="var(--mantine-color-orange-7)" />
  )

mount(App)
