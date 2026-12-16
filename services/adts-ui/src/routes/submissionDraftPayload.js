const ADDRESS_LINE_LIMIT = 3
const ANIMAL_NAME_WIDTH = 3

const text = (value) => typeof value === 'string' ? value.trim() : ''

const addressParts = (address) => text(address).split(', ').slice(0, ADDRESS_LINE_LIMIT)

const joinAddress = (details = {}) => [
  details.addressLine1,
  details.addressLine2,
  details.addressLine3
].map(text).filter(Boolean).join(', ')

const contactMethods = (value) => Array.isArray(value) ? value : []

const sampleTypeValue = (sampleType) => {
  const value = typeof sampleType === 'string'
    ? sampleType
    : sampleType?.sampleId ?? sampleType?.value ?? sampleType?.sampleType
  return text(value).replace(/_ISPOOLED$/, '')
}

const toPoolGroup = (value) => {
  const textValue = text(value)
  if (!textValue) {
    return null
  }
  const number = Number(textValue)
  return Number.isSafeInteger(number) && number >= 0 ? number : null
}

const getProductSamples = (product) => {
  if (Array.isArray(product.samples)) {
    return product.samples
  }
  if (Array.isArray(product.animals)) {
    return product.animals
  }
  return []
}

const fallbackAnimalName = (index) =>
  String(index + 1).padStart(ANIMAL_NAME_WIDTH, '0')

const toAnimalSamples = (product, animalDetails) =>
  getProductSamples(product).map((sample, index) => ({
    animalId: index,
    animalName: text(animalDetails.animalIds?.[index]) ||
      text(sample.animalId) ||
      fallbackAnimalName(index),
    sampleId: text(sample.sampleId),
    poolGroup: toPoolGroup(sample.poolGroupId)
  }))

const sampleTypesWithSelectedTypeFirst = (product) => {
  const sampleTypes = Array.isArray(product.sampleTypes) ? product.sampleTypes : []
  const selectedSampleType = sampleTypeValue(product.sampleType)
  if (!selectedSampleType) {
    return sampleTypes
  }

  const selectedIndex = sampleTypes.findIndex((sampleType) =>
    sampleTypeValue(sampleType) === selectedSampleType)
  return selectedIndex > 0
    ? [
        sampleTypes[selectedIndex],
        ...sampleTypes.slice(0, selectedIndex),
        ...sampleTypes.slice(selectedIndex + 1)
      ]
    : sampleTypes
}

const toProduct = (product, animalDetails) => ({
  productId: String(product.productId ?? ''),
  productType: text(product.productType) || text(product.type) || 'TEST',
  isFOP: product.isFOP === true,
  isSOP: product.isSOP === true,
  animalSamples: toAnimalSamples(product, animalDetails),
  sampleTypes: sampleTypesWithSelectedTypeFirst(product)
    .map((sampleType) => ({
      packageProductId: text(sampleType?.packageProductId),
      sampleType: sampleTypeValue(sampleType)
    })),
  options: (Array.isArray(product.options) ? product.options : [])
    .map((option) => ({
      packageProductId: text(option?.packageProductId),
      option: text(option?.option ?? option?.value)
    }))
})

const toDateSamplesTaken = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(value))
  if (!match) {
    return null
  }
  const [, year, month, day] = match
  return `${day}/${month}/${year}`
}

const toContactFlag = (clinicalHistory, method) => {
  if (clinicalHistory.contactedAboutSameCase === 'yes') {
    return contactMethods(clinicalHistory.contactMethods).includes(method)
  }
  return clinicalHistory.contactedAboutSameCase === 'no' ? false : null
}

const productsFromFormData = (formData) => {
  if (Array.isArray(formData.basket?.items)) {
    return formData.basket.items
  }
  if (Array.isArray(formData.chooseTests?.tests)) {
    return formData.chooseTests.tests
  }
  return []
}

const serializeClientDetails = (formData, clientDetails) => {
  const animalAddress = clientDetails.animalsAtClientAddress === 'no'
    ? clientDetails.animalAddressDetails || {}
    : clientDetails

  return {
    pvsId: '',
    clientName: text(clientDetails.name),
    clientFarm: text(clientDetails.farmName) || text(clientDetails.addressLine1),
    clientAddress: joinAddress(clientDetails),
    clientPostcode: text(clientDetails.postcode),
    clientCounty: text(clientDetails.county),
    clientSubCounty: null,
    clientCPHH: text(clientDetails.cph),
    clinician: text(formData.clinician),
    resultsReadyConfirmationEmail: text(formData.resultsReadyConfirmationEmail),
    resultsReadyConfirmationPhoneNumber: text(formData.resultsReadyConfirmationPhoneNumber),
    areAnimalsAtFarmAddress: clientDetails.animalsAtClientAddress !== 'no',
    animalCPHH: text(animalAddress.cph) || null,
    animalFarm: text(animalAddress.farmName) || null,
    animalAddress: joinAddress(animalAddress),
    animalPostcode: text(animalAddress.postcode) || null,
    animalCounty: text(animalAddress.county) || null,
    animalSubCounty: null
  }
}

const serializeAnimalDetails = (animalDetails) => {
  const animalCount = Number.isSafeInteger(animalDetails.numberOfAnimals) &&
    animalDetails.numberOfAnimals > 0
    ? animalDetails.numberOfAnimals
    : 0
  const ageDetail = animalDetails.ageDetail
  const ageIndicator = text(ageDetail?.unit).toUpperCase()

  return {
    animalSpeciesId: text(animalDetails.speciesId),
    animalBreedId: text(animalDetails.breed),
    animals: Array.from({ length: animalCount }, (_, id) => ({
      id,
      name: text(animalDetails.animalIds?.[id]) || fallbackAnimalName(id)
    })),
    animalSexId: text(animalDetails.sex),
    animalAgeId: text(animalDetails.ageCategory),
    ageDetail: ageDetail?.value === undefined ? null : String(ageDetail.value),
    ageIndicator: ['DAYS', 'WEEKS', 'MONTHS', 'YEARS'].includes(ageIndicator)
      ? ageIndicator
      : null,
    ageIsEstimate: typeof ageDetail?.isEstimate === 'boolean' ? ageDetail.isEstimate : null,
    animalOrganicId: text(animalDetails.organicAccreditation),
    animalPurposeId: text(animalDetails.purpose),
    animalHousingId: text(animalDetails.keepingType)
  }
}

const serializeClinicalHistory = (clinicalHistory) => {
  const [firstClinicalSign, secondClinicalSign, thirdClinicalSign] =
    Array.isArray(clinicalHistory.clinicalSigns) ? clinicalHistory.clinicalSigns : []

  return {
    dateSamplesTaken: toDateSamplesTaken(clinicalHistory.sampleTakenDate),
    previousSubmissionId: text(clinicalHistory.previousSubmissionReference),
    previousSubmissionContactByPhone: toContactFlag(clinicalHistory, 'phone'),
    previousSubmissionContactByAphaFarmVisit: toContactFlag(clinicalHistory, 'farmVisit'),
    herdTotal: text(clinicalHistory.herdTotal),
    herdBreedingTotal: text(clinicalHistory.herdBreedingTotal),
    herdAffectedTotal: text(clinicalHistory.herdAffectedTotal),
    herdAffectedIncDead: text(clinicalHistory.herdAffectedIncDead),
    herdDeadTotal: text(clinicalHistory.herdDeadTotal),
    clinicalSign1Id: text(firstClinicalSign),
    clinicalSign2Id: text(secondClinicalSign),
    clinicalSign3Id: text(thirdClinicalSign),
    clinicalSignDurationId: text(clinicalHistory.clinicalSignDurationId),
    clinicalHistory: text(clinicalHistory.writtenHistory)
  }
}

const serializeSubmissionOptions = (formData) => ({
  samplesWillSendToSeparateAddresses:
    typeof formData.samplesWillSendToSeparateAddresses === 'boolean'
      ? formData.samplesWillSendToSeparateAddresses
      : null,
  canUseSurveillance: formData.canUseSurveillance === true,
  cancelSubmission: null,
  masterSubmissionId: null,
  linkedFirstOfPairSubmissionId: null,
  sendersReference: text(formData.sendersReference) || null
})

export const serializeSubmissionDraft = (formData, draftId) => {
  const data = formData === undefined ? {} : formData
  const clientDetails = data.clientDetails || {}
  const animalDetails = data.animalDetails || {}
  const clinicalHistory = data.clinicalHistory || {}

  return {
    draftSubmissionId: draftId || null,
    submissionType: data.submissionType === 'healthy' ? 'MONI' : 'DIAG',
    ...serializeClientDetails(data, clientDetails),
    ...serializeAnimalDetails(animalDetails),
    ...serializeClinicalHistory(clinicalHistory),
    products: productsFromFormData(data).map((product) => toProduct(product, animalDetails)),
    ...serializeSubmissionOptions(data)
  }
}

const dateFromLims = (value) => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text(value))
  if (!match) {
    return ''
  }
  const [, day, month, year] = match
  return `${year}-${month}-${day}`
}

const toAddressDetails = (address, postcode, county, cph, farmName) => {
  const [addressLine1 = '', addressLine2 = '', addressLine3 = ''] = addressParts(address)
  return {
    cph: text(cph),
    farmName: text(farmName),
    addressLine1,
    addressLine2,
    addressLine3,
    county: text(county),
    postcode: text(postcode)
  }
}

const inferLastSavedPage = (draft) => {
  if (draft.products?.some(({ animalSamples }) => animalSamples?.length)) {
    return 'basket'
  }
  if (draft.products?.length) {
    return 'chooseTests'
  }
  if (draft.dateSamplesTaken || draft.clinicalSign1Id) {
    return 'clinicalHistory'
  }
  if (draft.animalAgeId || draft.animalPurposeId || draft.animals?.length) {
    return 'animalDetails'
  }
  return draft.animalSpeciesId ? 'species' : 'clientDetails'
}

const clientDetailsFromDraft = (draft) => {
  const clientDetails = toAddressDetails(
    draft.clientAddress,
    draft.clientPostcode,
    draft.clientCounty,
    draft.clientCPHH,
    draft.clientFarm
  )
  clientDetails.name = text(draft.clientName)
  clientDetails.animalsAtClientAddress = draft.areAnimalsAtFarmAddress ? 'yes' : 'no'

  if (!draft.areAnimalsAtFarmAddress) {
    clientDetails.animalAddressDetails = toAddressDetails(
      draft.animalAddress,
      draft.animalPostcode,
      draft.animalCounty,
      draft.animalCPHH,
      draft.animalFarm
    )
  }

  return clientDetails
}

const contactedAboutSameCaseFromDraft = (draft) => {
  if (
    draft.previousSubmissionContactByPhone === null ||
    draft.previousSubmissionContactByAphaFarmVisit === null
  ) {
    return ''
  }
  if (
    draft.previousSubmissionContactByPhone ||
    draft.previousSubmissionContactByAphaFarmVisit
  ) {
    return 'yes'
  }
  return 'no'
}

const optionalAnimalDetails = (draft, animals) => {
  const animalDetails = {}

  if (draft.animalBreedId) {
    animalDetails.breed = text(draft.animalBreedId)
  }
  if (draft.animalSexId) {
    animalDetails.sex = text(draft.animalSexId)
  }
  if (draft.animalAgeId) {
    animalDetails.ageCategory = text(draft.animalAgeId)
  }
  if (draft.animalPurposeId) {
    animalDetails.purpose = text(draft.animalPurposeId)
  }
  if (draft.animalHousingId) {
    animalDetails.keepingType = text(draft.animalHousingId)
  }
  if (draft.animalOrganicId) {
    animalDetails.organicAccreditation = text(draft.animalOrganicId)
  }
  if (animals.length) {
    animalDetails.animalIds = animals.map(({ name }) => text(name))
  }
  if (draft.ageDetail) {
    animalDetails.ageDetail = {
      value: Number(draft.ageDetail),
      unit: text(draft.ageIndicator),
      isEstimate: draft.ageIsEstimate === true
    }
  }

  return animalDetails
}

const animalDetailsFromDraft = (draft, animals) => {
  if (!draft.animalSpeciesId) {
    return null
  }

  const animalDetails = {
    speciesId: text(draft.animalSpeciesId),
    species: text(draft.animalSpeciesId),
    numberOfAnimals: animals.length || 1,
    ...optionalAnimalDetails(draft, animals)
  }

  return animalDetails
}

const clinicalHistoryFromDraft = (draft) => {
  if (!draft.dateSamplesTaken && !draft.clinicalSign1Id && !draft.clinicalHistory) {
    return null
  }

  return {
    sampleTakenDate: dateFromLims(draft.dateSamplesTaken),
    contactedAboutSameCase: contactedAboutSameCaseFromDraft(draft),
    previousSubmissionReference: text(draft.previousSubmissionId),
    contactMethods: [
      ...(draft.previousSubmissionContactByPhone === true ? ['phone'] : []),
      ...(draft.previousSubmissionContactByAphaFarmVisit === true ? ['farmVisit'] : [])
    ],
    clinicalSigns: [
      draft.clinicalSign1Id,
      draft.clinicalSign2Id,
      draft.clinicalSign3Id
    ].map(text).filter(Boolean),
    writtenHistory: text(draft.clinicalHistory),
    clinicalSignDurationId: text(draft.clinicalSignDurationId),
    herdTotal: text(draft.herdTotal),
    herdBreedingTotal: text(draft.herdBreedingTotal),
    herdAffectedTotal: text(draft.herdAffectedTotal),
    herdAffectedIncDead: text(draft.herdAffectedIncDead),
    herdDeadTotal: text(draft.herdDeadTotal)
  }
}

const productFromDraft = (product) => {
  const animalSamples = product.animalSamples || []
  const restoredProduct = {
    productId: String(product.productId ?? ''),
    name: String(product.productId ?? ''),
    productType: text(product.productType) || 'TEST',
    sampleTypes: (product.sampleTypes || []).map(({ sampleType }) => ({
      sampleId: text(sampleType),
      sampleName: text(sampleType),
      isPooled: false
    })),
    samples: animalSamples.map(({ sampleId, poolGroup }) => ({
      sampleId: text(sampleId),
      poolGroupId: poolGroup === null || poolGroup === undefined
        ? ''
        : String(poolGroup)
    }))
  }

  if (animalSamples.length && product.sampleTypes?.[0]?.sampleType) {
    restoredProduct.sampleType = text(product.sampleTypes[0].sampleType)
  }

  return restoredProduct
}

const testsFromDraft = (products) => {
  if (!products.length) {
    return {}
  }
  return {
    chooseTests: {
      tests: products.map(productFromDraft)
    }
  }
}

export const deserializeSubmissionDraft = (draft) => {
  const animals = Array.isArray(draft.animals) ? draft.animals : []
  const products = Array.isArray(draft.products) ? draft.products : []
  const animalDetails = animalDetailsFromDraft(draft, animals)
  const clinicalHistory = clinicalHistoryFromDraft(draft)

  return {
    lastSavedPage: inferLastSavedPage(draft),
    formData: {
      submissionType: draft.submissionType === 'MONI' ? 'healthy' : 'sick',
      clientDetails: clientDetailsFromDraft(draft),
      ...(animalDetails && { animalDetails }),
      ...(clinicalHistory && { clinicalHistory }),
      ...testsFromDraft(products)
    }
  }
}
