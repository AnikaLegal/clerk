import { Alert, Button, Group, Select, TextInput } from '@mantine/core'
import { UseFormReturnType } from '@mantine/form'
import React from 'react'
import * as Yup from 'yup'

export type PersonFormValues = {
  full_name: string
  email: string
  address: string
  phone_number: string
  support_contact_preferences: string
}

export const PersonSchema: Yup.ObjectSchema<PersonFormValues> =
  Yup.object().shape({
    full_name: Yup.string()
      .max(256, 'Must be 256 characters or less')
      .required('Full name is required'),
    email: Yup.string()
      .email('Invalid email address')
      .max(150, 'Must be 150 characters or less')
      .defined(),
    address: Yup.string().max(256, 'Must be 256 characters or less').defined(),
    phone_number: Yup.string()
      .max(32, 'Must be 32 characters or less')
      .defined(),
    support_contact_preferences: Yup.string().defined(),
  })

const CONTACT_OPTIONS = [
  {
    value: '',
    label: '-',
  },
  {
    value: 'DIRECT_ONLY',
    label: 'Contact me directly instead of the renter',
  },
  {
    value: 'COPY_ME_IN',
    label: 'Contact the renter directly but copy me into every interaction',
  },
  {
    value: 'PERIODIC_UPDATE',
    label: 'Contact the renter directly but give me a fortnightly update',
  },
  {
    value: 'FINAL_UPDATE',
    label:
      'Contact the renter directly and give me an update only once the matter is finalised.',
  },
  {
    value: 'RENTER_MIA',
    label:
      "Contact the renter directly but you may contact me if you can't contact the renter.",
  },
]

interface PersonFormProps {
  create?: boolean
  editable?: boolean
  handleDelete?: (e: React.MouseEvent<HTMLButtonElement>) => void
  form: UseFormReturnType<PersonFormValues>
  onSubmit: (values: PersonFormValues) => void
}

export const PersonForm: React.FC<PersonFormProps> = ({
  create,
  editable,
  handleDelete,
  form,
  onSubmit,
}) => (
  <form autoComplete="off" onSubmit={form.onSubmit(onSubmit)}>
    <TextInput
      autoComplete="off"
      {...form.getInputProps('full_name')}
      key={form.key('full_name')}
      label="Full name"
      placeholder="Jane Doe"
      size="md"
      mt="md"
      disabled={!editable}
    />
    <TextInput
      autoComplete="off"
      {...form.getInputProps('email')}
      key={form.key('email')}
      label="Email"
      placeholder="jane.doe@example.com"
      size="md"
      mt="md"
      disabled={!editable}
    />
    <TextInput
      autoComplete="off"
      {...form.getInputProps('address')}
      key={form.key('address')}
      label="Address"
      placeholder="123 Fake Street"
      size="md"
      mt="md"
      disabled={!editable}
    />
    <TextInput
      autoComplete="off"
      {...form.getInputProps('phone_number')}
      key={form.key('phone_number')}
      label="Phone number"
      placeholder="04123456"
      size="md"
      mt="md"
      disabled={!editable}
    />
    <Select
      {...form.getInputProps('support_contact_preferences')}
      key={form.key('support_contact_preferences')}
      label="Contact preferences (support workers only)"
      placeholder="Select contact preferences"
      data={CONTACT_OPTIONS}
      size="md"
      mt="md"
      disabled={!editable}
      withCheckIcon={false}
      onChange={(value) =>
        form.setFieldValue('support_contact_preferences', value ?? '')
      }
    />
    {form.errors.non_field_errors && (
      <Alert color="red" mt="md">
        {form.errors.non_field_errors}
      </Alert>
    )}
    {editable && (
      <Group mt="md">
        <Button
          type="submit"
          disabled={form.submitting}
          loading={form.submitting}
        >
          {create ? 'Create person' : 'Update person'}
        </Button>
        {!create && (
          <Button
            color="red"
            disabled={form.submitting}
            loading={form.submitting}
            onClick={handleDelete}
          >
            Delete
          </Button>
        )}
      </Group>
    )}
  </form>
)
