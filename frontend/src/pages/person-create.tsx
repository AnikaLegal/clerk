import { Container, Title } from '@mantine/core'
import { useForm } from '@mantine/form'
import { useCreatePersonMutation } from 'api'
import { PersonForm, PersonFormValues, PersonSchema } from 'forms/person'
import { yupResolver } from 'mantine-form-yup-resolver'
import { useSnackbar } from 'notistack'
import React from 'react'
import { getAPIErrorMessage, getAPIFormErrors, mount } from 'utils'

const App = () => {
  const [createPerson] = useCreatePersonMutation()
  const { enqueueSnackbar } = useSnackbar()

  const form = useForm<PersonFormValues>({
    mode: 'uncontrolled',
    initialValues: {
      full_name: '',
      email: '',
      address: '',
      phone_number: '',
      support_contact_preferences: '',
    },
    validate: yupResolver(PersonSchema),
  })

  const handleSubmit = (values: PersonFormValues) => {
    form.setSubmitting(true)
    createPerson({ personCreate: values })
      .unwrap()
      .then((person) => {
        window.location.href = person.url
      })
      .catch((err) => {
        enqueueSnackbar(
          getAPIErrorMessage(err, 'Failed to create a new person'),
          {
            variant: 'error',
          }
        )
        const requestErrors = getAPIFormErrors(err)
        if (requestErrors) {
          form.setErrors(requestErrors)
        }
        form.setSubmitting(false)
      })
  }

  return (
    <Container size="xl">
      <Title order={1}>Create a new person</Title>
      <PersonForm form={form} onSubmit={handleSubmit} create editable />
    </Container>
  )
}

mount(App)
