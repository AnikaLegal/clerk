import React, { useState } from 'react'
import { Formik } from 'formik'
import {
  Header,
  Form,
  Button,
  Message,
  Segment,
  Dropdown,
} from 'semantic-ui-react'
import * as Yup from 'yup'
import { useSnackbar } from 'notistack'

import { CaseDetailFormProps } from 'types'
import { getAPIErrorMessage, getAPIFormErrors } from 'utils'
import { useUpdateCaseMutation } from 'api'
import { STAGES } from 'consts'

const STAGE_OPTIONS = Object.entries(STAGES)
  .filter(([k, v]) => k !== 'CLOSED')
  .map(([k, v]) => ({
    key: k,
    value: k,
    text: v,
  }))

const FormSchema = Yup.object().shape({
  stage: Yup.string().required('Required'),
})

export const ReopenForm: React.FC<CaseDetailFormProps> = ({
  issue,
  onCancel,
}) => {
  const [isSuccess, setSuccess] = useState(false)
  const [updateCase] = useUpdateCaseMutation()
  const { enqueueSnackbar } = useSnackbar()

  const onSubmit = (values, { setSubmitting, setErrors }) => {
    updateCase({
      id: issue.id,
      issueUpdate: values as any,
    })
      .unwrap()
      .then(() => {
        setSubmitting(false)
        setSuccess(true)
        enqueueSnackbar('Case reopened', { variant: 'success' })
      })
      .catch((err) => {
        enqueueSnackbar(getAPIErrorMessage(err, 'Case reopen failed'), {
          variant: 'error',
        })
        const requestErrors = getAPIFormErrors(err)
        if (requestErrors) {
          setErrors(requestErrors)
        }
        setSubmitting(false)
      })
  }
  return (
    <Segment>
      <Header>Reopen the case</Header>
      <Formik
        initialValues={{
          is_open: true,
          stage: '',
        }}
        validationSchema={FormSchema}
        onSubmit={onSubmit}
      >
        {({
          values,
          errors,
          handleChange,
          handleSubmit,
          isSubmitting,
          setFieldValue,
        }) => (
          <Form
            autoComplete="off"
            onSubmit={handleSubmit}
            success={isSuccess}
            error={Object.keys(errors).length > 0}
          >
            <Dropdown
              fluid
              selection
              search
              value={values.stage}
              style={{ margin: '1em 0' }}
              loading={isSubmitting}
              placeholder="Select a case stage"
              options={STAGE_OPTIONS}
              onChange={(e, { value }) => setFieldValue('stage', value, false)}
            />
            {Object.entries(errors).map(([k, v]) => (
              <Message error key={k}>
                <div className="header">{k}</div>
                <p>{v}</p>
              </Message>
            ))}
            <Button
              loading={isSubmitting}
              disabled={isSubmitting}
              positive
              type="submit"
            >
              Reopen case
            </Button>
            <Button disabled={isSubmitting} onClick={onCancel}>
              Close
            </Button>
            <Message success>Case reopened</Message>
          </Form>
        )}
      </Formik>
    </Segment>
  )
}
