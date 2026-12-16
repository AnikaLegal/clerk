import {
  Box,
  Center,
  Container,
  Group,
  Loader,
  Text,
  Title,
} from '@mantine/core'
import { useForm } from '@mantine/form'
import { IconExclamationCircle } from '@tabler/icons-react'
import {
  Person,
  useDeletePersonMutation,
  useGetCasesQuery,
  useGetPersonQuery,
  useUpdatePersonMutation,
} from 'api'
import { CaseListTable } from 'comps/case-table'
import { showNotification } from 'comps/notification'
import { PersonForm, PersonFormValues, PersonSchema } from 'forms/person'
import { yupResolver } from 'mantine-form-yup-resolver'
import { useSnackbar } from 'notistack'
import React, { useEffect } from 'react'
import { getAPIErrorMessage, getAPIFormErrors, mount } from 'utils'

interface DjangoContext {
  personId: number
  is_editable: boolean
  list_url: string
}

const TABLE_FIELDS = [
  'fileref',
  'topic',
  'client',
  'paralegal',
  'created_at',
  'stage',
  'provided_legal_services',
  'outcome',
]

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { personId, is_editable, list_url } = (window as any)
  .REACT_CONTEXT as DjangoContext

export const PersonInfo = ({ personId }: { personId: number }) => {
  const personQuery = useGetPersonQuery({ id: personId })

  if (personQuery.isLoading) {
    return (
      <Center>
        <Loader size="lg" />
      </Center>
    )
  }

  if (personQuery.isError) {
    // person_detail_page_view handles 403 and 404, so anything here is unexpected.
    throw personQuery.error
  }

  const currentPerson = personQuery.data
  if (!currentPerson) {
    return null
  }

  return <PersonDetailContent currentPerson={currentPerson} />
}

const PersonDetailContent = ({ currentPerson }: { currentPerson: Person }) => {
  const { enqueueSnackbar } = useSnackbar()
  const [deletePerson] = useDeletePersonMutation()
  const [updatePerson] = useUpdatePersonMutation()

  const form = useForm<PersonFormValues>({
    mode: 'uncontrolled',
    initialValues: {
      full_name: currentPerson.full_name,
      email: currentPerson.email,
      address: currentPerson.address,
      phone_number: currentPerson.phone_number,
      support_contact_preferences:
        currentPerson.support_contact_preferences?.value ?? '',
    },
    validate: yupResolver(PersonSchema),
  })

  useEffect(() => {
    form.setValues({
      full_name: currentPerson.full_name,
      email: currentPerson.email,
      address: currentPerson.address,
      phone_number: currentPerson.phone_number,
      support_contact_preferences:
        currentPerson.support_contact_preferences?.value ?? '',
    })
  }, [currentPerson])

  const handleDelete = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault()
    if (window.confirm('Are you sure you want to delete this person?')) {
      deletePerson({ id: currentPerson.id })
        .unwrap()
        .then(() => {
          window.location.href = list_url
        })
        .catch((err) => {
          enqueueSnackbar(getAPIErrorMessage(err, 'Failed to delete person'), {
            variant: 'error',
          })
        })
    }
  }

  const handleSubmit = (values: PersonFormValues) => {
    form.setSubmitting(true)
    updatePerson({ id: currentPerson.id, personCreate: values })
      .unwrap()
      .then(() => {
        enqueueSnackbar('Updated person', { variant: 'success' })
      })
      .catch((err) => {
        enqueueSnackbar(
          getAPIErrorMessage(err, 'Failed to update this person'),
          {
            variant: 'error',
          }
        )
        const requestErrors = getAPIFormErrors(err)
        if (requestErrors) {
          form.setErrors(requestErrors)
        }
      })
      .finally(() => {
        form.setSubmitting(false)
      })
  }

  return (
    <>
      <Title order={1}>{currentPerson.full_name}</Title>
      <Text c="dimmed">
        <a href={list_url}>Back to parties</a>
      </Text>
      <PersonForm
        form={form}
        onSubmit={handleSubmit}
        create={false}
        editable={is_editable}
        handleDelete={handleDelete}
      />
      <PersonCaseList personId={currentPerson.id} />
    </>
  )
}

interface ErrorStateProps {
  title: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  error: any
}

const ErrorState = ({ error, title }: ErrorStateProps) => {
  useEffect(() => {
    const message = getAPIErrorMessage(error)
    showNotification({ type: 'error', title: title, message: message })
  }, [error])

  return (
    <Group justify="center" gap="xs" m="sm" c="red">
      <IconExclamationCircle />
      <Text>{title}</Text>
    </Group>
  )
}

export const PersonCaseList = ({ personId }: { personId: number }) => {
  // Cases where this person is the support worker, tenancy agent or tenancy landlord.
  // A negative pageSize returns every case instead of the first 14.
  const cases = useGetCasesQuery({ person: personId, pageSize: -1 })

  if (cases.isError) {
    return <ErrorState error={cases.error} title="Could not load cases" />
  }

  if (cases.isLoading) {
    return (
      <Center mt="lg">
        <Loader size="lg" />
      </Center>
    )
  }

  if (!cases.data) {
    return null
  }

  return (
    <Box mt="lg">
      <CaseListTable issues={cases.data.results} fields={TABLE_FIELDS} />
    </Box>
  )
}

const App = () => {
  return (
    <Container size="xl">
      <PersonInfo personId={personId} />
    </Container>
  )
}

mount(App)
