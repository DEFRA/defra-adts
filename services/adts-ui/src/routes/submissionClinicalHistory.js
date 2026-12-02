import { format, isValid as isValidDate, parse } from 'date-and-time'
import {
  BAD_REQUEST_STATUS,
  BAD_GATEWAY_STATUS,
  loadClientSummary,
  safeLoad
} from './submissionViewHelpers.js'
import { DRAFT_SAVE_ERROR, persistSubmissionDraft } from './submissionDrafts.js'
import { getAnimalDetails } from '../backend/animalDetails.js'
import { getSubmissionReferences } from '../backend/submissionReferences.js'

const pageName = 'submission-03-clinical-history'
const nextPageName = 'submission-04-tests'
const text = (value) => (typeof value === 'string' ? value.trim() : '')
const DATE_ERROR = 'Enter a real date for when the sample was taken'
const REQUIRED_DATE_ERROR = 'Enter the date the sample was taken'
const FUTURE_DATE_ERROR = 'The sample date must be today or in the past'
const CONTACTED_ERROR = 'Select whether you have contacted us about the same case'
const CONTACT_METHOD_ERROR = 'Select how you got in touch'
const MAX_CLINICAL_SIGNS = 3
const NUMBER_ERROR = 'Enter a number that is 0 or more'
const asArray = (value) => Array.isArray(value) ? value : [value]
const asArrayOrEmpty = (value) => Array.isArray(value) ? value : []

const DURATION_OPTIONS = [
  { value: '0_3', text: '0 - 3 days' },
  { value: '4_14', text: '4 days - 2 weeks' },
  { value: 'over_2_weeks', text: '> 2 weeks' },
  { value: 'unknown', text: 'Unknown' }
]
const DURATION_ERROR = 'Select a duration of clinical signs from the list'
const IMPACT_FIELDS = [
  'herdTotal',
  'herdBreedingTotal',
  'herdAffectedTotal',
  'herdAffectedIncDead',
  'herdDeadTotal'
]
const isSick = (submissionFormState) => submissionFormState.formData?.submissionType !== 'healthy'

const today = () => new Date().toISOString().slice(0, 10)

const savedValues = (submissionFormState) => {
  const clinicalHistory = submissionFormState.formData?.clinicalHistory ?? {}
  const {
    sampleTakenDate = '',
    contactedAboutSameCase = '',
    previousSubmissionReference = '',
    contactMethods,
    clinicalSigns,
    writtenHistory = '',
    clinicalSignDurationId = '',
    herdTotal = '',
    herdBreedingTotal = '',
    herdAffectedTotal = '',
    herdAffectedIncDead = '',
    herdDeadTotal = ''
  } = clinicalHistory
  const [year = '', month = '', day = ''] = sampleTakenDate.split('-')
  return {
    day,
    month,
    year,
    contactedAboutSameCase,
    previousSubmissionReference,
    contactMethods: asArrayOrEmpty(contactMethods),
    clinicalSigns: asArrayOrEmpty(clinicalSigns),
    writtenHistory,
    clinicalSignDurationId,
    herdTotal,
    herdBreedingTotal,
    herdAffectedTotal,
    herdAffectedIncDead,
    herdDeadTotal
  }
}

const contactMethodOptions = ['phone', 'farmVisit']

const submissionReferenceItems = (references, selectedReference) => {
  const options = [...new Set([
    ...references,
    ...(selectedReference ? [selectedReference] : [])
  ])]

  return [
    { value: '', text: 'Start typing a submission reference', selected: !selectedReference },
    ...options.map((reference) => ({
      value: reference,
      text: reference,
      selected: reference === selectedReference
    }))
  ]
}

const selectedClinicalSigns = (payload) => {
  const selectedSigns = asArray(payload.clinicalSigns)
    .filter((sign) => typeof sign === 'string' && sign)
  const priorityOrder = text(payload.clinicalSignOrder).split(',').filter(Boolean)

  if (!priorityOrder.length) {
    return selectedSigns
  }

  return [
    ...priorityOrder.filter((sign) => selectedSigns.includes(sign)),
    ...selectedSigns.filter((sign) => !priorityOrder.includes(sign))
  ]
}

const submittedContactMethods = (payload) => asArray(payload.contactMethods)
  .filter((method) => contactMethodOptions.includes(method))

const submittedValues = (payload) => ({
  day: text(payload['sampleTakenDate-day']),
  month: text(payload['sampleTakenDate-month']),
  year: text(payload['sampleTakenDate-year']),
  contactedAboutSameCase: ['yes', 'no'].includes(payload.contactedAboutSameCase)
    ? payload.contactedAboutSameCase
    : '',
  previousSubmissionReference: text(payload.previousSubmissionReference),
  contactMethods: submittedContactMethods(payload),
  clinicalSigns: selectedClinicalSigns(payload),
  writtenHistory: typeof payload.writtenHistory === 'string' ? payload.writtenHistory : '',
  clinicalSignDurationId: text(payload.clinicalSignDurationId),
  herdTotal: text(payload.herdTotal),
  herdBreedingTotal: text(payload.herdBreedingTotal),
  herdAffectedTotal: text(payload.herdAffectedTotal),
  herdAffectedIncDead: text(payload.herdAffectedIncDead),
  herdDeadTotal: text(payload.herdDeadTotal)
})

const getSampleTakenDate = (values, maxDate, errors) => {
  const { day, month, year } = values
  if (!day && !month && !year) {
    errors.sampleTakenDate = REQUIRED_DATE_ERROR
    return ''
  }

  const dateString = `${year}-${month}-${day}`
  if (!day || !month || !year || !isValidDate(dateString, 'YYYY-M-D')) {
    errors.sampleTakenDate = DATE_ERROR
    return ''
  }

  const sampleTakenDate = format(parse(dateString, 'YYYY-M-D'), 'YYYY-MM-DD')
  if (sampleTakenDate > maxDate) {
    errors.sampleTakenDate = FUTURE_DATE_ERROR
  }
  return sampleTakenDate
}

const validateContactDetails = (values, errors) => {
  if (!values.contactedAboutSameCase) {
    errors.contactedAboutSameCase = CONTACTED_ERROR
  }
  if (values.contactedAboutSameCase === 'yes' && !values.contactMethods.length) {
    errors.contactMethods = CONTACT_METHOD_ERROR
  }
}

const validateClinicalSigns = (values, knownSigns, errors) => {
  const hasInvalidSigns = values.clinicalSigns.length < 1 ||
    values.clinicalSigns.length > MAX_CLINICAL_SIGNS ||
    values.clinicalSigns.length !== new Set(values.clinicalSigns).size ||
    values.clinicalSigns.some((sign) => !knownSigns.has(sign))

  if (hasInvalidSigns) {
    errors.clinicalSigns = 'Select between 1 and 3 clinical signs'
  }
}

const validateSickFields = (values, errors) => {
  const hasInvalidDuration = values.clinicalSignDurationId &&
    !DURATION_OPTIONS.some(({ value }) => value === values.clinicalSignDurationId)
  if (hasInvalidDuration) {
    errors.clinicalSignDurationId = DURATION_ERROR
  }
  for (const field of IMPACT_FIELDS) {
    if (values[field] && !/^\d+$/.test(values[field])) {
      errors[field] = NUMBER_ERROR
    }
  }
}

const validate = (values, maxDate, clinicalSignOptions, sick) => {
  const errors = {}
  const knownSigns = new Set(clinicalSignOptions.map(({ value }) => value))
  const sampleTakenDate = getSampleTakenDate(values, maxDate, errors)
  validateContactDetails(values, errors)
  validateClinicalSigns(values, knownSigns, errors)
  if (sick) {
    validateSickFields(values, errors)
  }
  return { values, sampleTakenDate, errors }
}

const loadAnimalDetails = (speciesId, request) => speciesId
  ? safeLoad(() => getAnimalDetails(speciesId, request), 'Error loading clinical signs:')
  : Promise.resolve({ data: null })

const updateClinicalHistory = (formData, values, sampleTakenDate, sick) => {
  const clinicalHistory = { ...formData.clinicalHistory }
  clinicalHistory.clinicalSigns = values.clinicalSigns.slice(0, MAX_CLINICAL_SIGNS)

  for (const field of ['writtenHistory', 'clinicalSignDurationId', ...IMPACT_FIELDS]) {
    if (values[field] && (sick || field === 'writtenHistory')) {
      clinicalHistory[field] = values[field]
    } else {
      delete clinicalHistory[field]
    }
  }

  if (sampleTakenDate) {
    clinicalHistory.sampleTakenDate = sampleTakenDate
  } else {
    delete clinicalHistory.sampleTakenDate
  }

  if (values.contactedAboutSameCase === 'yes') {
    clinicalHistory.contactedAboutSameCase = 'yes'
    clinicalHistory.previousSubmissionReference = values.previousSubmissionReference
    clinicalHistory.contactMethods = values.contactMethods
  } else {
    clinicalHistory.contactedAboutSameCase = 'no'
    delete clinicalHistory.previousSubmissionReference
    delete clinicalHistory.contactMethods
  }
  return clinicalHistory
}

const updateFormDataWithClinicalHistory = (formData, clinicalHistory) => {
  const updatedFormData = { ...formData }
  if (Object.keys(clinicalHistory).length) {
    updatedFormData.clinicalHistory = clinicalHistory
  } else {
    delete updatedFormData.clinicalHistory
  }
  return updatedFormData
}

const saveClinicalHistory = async (
  request,
  h,
  submissionFormStateKey,
  submissionFormState,
  values,
  updatedFormData
) => {
  const saved = await persistSubmissionDraft(
    request,
    submissionFormStateKey,
    'clinicalHistory',
    updatedFormData
  )

  if (!saved) {
    return renderPage(
      request,
      h,
      { ...submissionFormState, formData: updatedFormData },
      values,
      { saveError: DRAFT_SAVE_ERROR }
    )
  }
  return h.redirect(`/${nextPageName}`)
}

const handleClinicalHistoryPost = async (request, h, submissionFormStateKey) => {
  const submissionFormState = request.yar.get(submissionFormStateKey) || { formData: {} }
  const values = submittedValues(request.payload || {})
  const speciesId = submissionFormState.formData?.animalDetails?.speciesId
  const animalDetailsResult = await loadAnimalDetails(speciesId, request)
  const clinicalSignOptions = animalDetailsResult.data?.clinicalSigns || []
  const { sampleTakenDate, errors } = validate(
    values,
    today(),
    clinicalSignOptions,
    isSick(submissionFormState)
  )

  if (Object.keys(errors).length) {
    return renderPage(request, h, submissionFormState, values, { errors })
  }

  const formData = submissionFormState.formData || {}
  const clinicalHistory = updateClinicalHistory(
    formData,
    values,
    sampleTakenDate,
    isSick(submissionFormState)
  )
  const updatedFormData = updateFormDataWithClinicalHistory(formData, clinicalHistory)
  return saveClinicalHistory(
    request,
    h,
    submissionFormStateKey,
    submissionFormState,
    values,
    updatedFormData
  )
}

const renderPage = async (request, h, submissionFormState, values, { errors = {}, saveError } = {}) => {
  const speciesId = submissionFormState.formData?.animalDetails?.speciesId
  const [clientSummaryResult, referencesResult, animalDetailsResult] = await Promise.all([
    loadClientSummary(
      submissionFormState,
      request,
      'Error loading client summary:'
    ),
    safeLoad(
      () => getSubmissionReferences(submissionFormState.formData?.clientDetails),
      'Error loading previous submission references:'
    ),
    loadAnimalDetails(speciesId, request)
  ])
  const references = referencesResult.data || []
  const clinicalSignOptions = animalDetailsResult.data?.clinicalSigns || []
  const errorList = Object.entries(errors).map(([field, message]) => ({
    text: message,
    href: `#${{
      sampleTakenDate: 'sampleTakenDate-day',
      contactMethods: 'contactMethod'
    }[field] || field}`
  }))

  const view = h.view('submission-clinical-history.njk', {
    submissionFormState,
    ...clientSummaryResult,
    values,
    errors,
    isSick: isSick(submissionFormState),
    durationItems: DURATION_OPTIONS.map((option) => ({
      ...option,
      checked: values.clinicalSignDurationId === option.value
    })),
    clinicalSignOptions: clinicalSignOptions.map(({ value, label }) => ({
      value,
      text: label,
      checked: values.clinicalSigns.includes(value)
    })),
    saveError,
    submissionReferenceItems: submissionReferenceItems(references, values.previousSubmissionReference),
    submissionReferencesError: Boolean(referencesResult.error),
    clinicalSignsError: Boolean(animalDetailsResult.error),
    errorList
  })

  if (clientSummaryResult.clientSummaryError || referencesResult.error || animalDetailsResult.error) {
    return view.code(BAD_GATEWAY_STATUS)
  }

  if (Object.keys(errors).length) {
    return view.code(BAD_REQUEST_STATUS)
  }

  if (saveError) {
    return view.code(BAD_GATEWAY_STATUS)
  }

  return view
}

const submissionClinicalHistory = (server, submissionFormStateKey) => {
  server.route([
    {
      method: 'GET',
      path: `/${pageName}`,
      handler: (request, h) => {
        const submissionFormState = request.yar.get(submissionFormStateKey) || { formData: {} }
        return renderPage(request, h, submissionFormState, savedValues(submissionFormState))
      }
    },
    {
      method: 'POST',
      path: `/${pageName}`,
      handler: (request, h) => handleClinicalHistoryPost(request, h, submissionFormStateKey)
    }
  ])
}

export default submissionClinicalHistory
