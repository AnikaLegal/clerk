import { Anchor, Table, TableProps } from '@mantine/core'
import { IconCheck, IconX } from '@tabler/icons-react'
import { Issue } from 'api'
import React from 'react'

interface Column {
  label: string
  render: (issue: Issue, compact: boolean) => React.ReactNode
}

const COLUMNS = {
  fileref: {
    label: 'File ref',
    // Compact tables sit in alerts, so a new tab keeps the page open.
    render: (issue, compact) => (
      <Anchor href={issue.url} target={compact ? '_blank' : undefined} inherit>
        {issue.fileref}
      </Anchor>
    ),
  },
  topic: { label: 'Topic', render: (issue) => issue.topic_display },
  client: { label: 'Client', render: (issue) => issue.client.full_name },
  paralegal: {
    label: 'Paralegal',
    render: (issue) => issue.paralegal?.full_name,
  },
  stage: { label: 'Stage', render: (issue) => issue.stage_display },
  created_at: { label: 'Created', render: (issue) => issue.created_at },
  is_conflict_check: {
    label: 'Conflict check',
    render: (issue) => <CheckIcon done={issue.is_conflict_check} />,
  },
  is_eligibility_check: {
    label: 'Eligibility check',
    render: (issue) => <CheckIcon done={issue.is_eligibility_check} />,
  },
} satisfies Record<string, Column>

export type CaseColumn = keyof typeof COLUMNS

export interface CaseTableProps extends Omit<TableProps, 'children'> {
  issues: Issue[]
  columns: CaseColumn[]
  // Borderless and transparent, to sit inside an alert.
  compact?: boolean
}

export const CaseTable = ({
  issues,
  columns,
  compact = false,
  ...tableProps
}: CaseTableProps) => {
  const style: TableProps = compact
    ? { fz: 'sm', verticalSpacing: 4, bg: 'transparent' }
    : {
        fz: 'md',
        verticalSpacing: 'xs',
        withTableBorder: true,
        withColumnBorders: true,
      }
  return (
    <Table {...style} {...tableProps}>
      {/* The app-wide header background would show through an alert's tint. */}
      <Table.Thead bg={compact ? 'transparent' : undefined}>
        <Table.Tr>
          {columns.map((column) => (
            <Table.Th key={column}>{COLUMNS[column].label}</Table.Th>
          ))}
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {issues.map((issue) => (
          <Table.Tr key={issue.id}>
            {columns.map((column) => (
              <Table.Td key={column}>
                {COLUMNS[column].render(issue, compact)}
              </Table.Td>
            ))}
          </Table.Tr>
        ))}
        {issues.length === 0 && (
          <Table.Tr>
            <Table.Td colSpan={columns.length}>No cases found</Table.Td>
          </Table.Tr>
        )}
      </Table.Tbody>
    </Table>
  )
}

const CheckIcon = ({ done }: { done: boolean | null }) =>
  done ? (
    <IconCheck size={16} stroke={3} color="var(--mantine-color-green-7)" />
  ) : (
    <IconX size={16} stroke={3} color="var(--mantine-color-orange-7)" />
  )
