const text = (value) => typeof value === 'string' ? value.trim() : ''

const addressParts = (address) => text(address).split(', ').slice(0, 3)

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

const toAnimalSamples = (product, animalDetails) => {
  const samples = Array.isArray(product.samples)
    ? product.samples
    : Array.isArray(product.animals)
      ? product.animals
      : []

  return samples.map((sample, index) => ({
    animalId: index,
    animalName: text(animalDetails.animalIds?.[index]) ||
      text(sample.animalId) ||
      String(index + 1).padStart(3, '0'),
    sampleId: text(sample.sampleId),
    poolGroup: toPoolGroup(sample.poolGroupId)
  }))
}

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
  return match ? `${match[3]}/${match[2]}/${match[1]}` : null
}

const toContactFlag = (clinicalHistory, method) => {
  if (clinicalHistory.contactedAboutSameCase === 'yes') {
    return contactMethods(clinicalHistory.contactMethods).includes(method)
  }
  return clinicalHistory.contactedAboutSameCase === 'no' ? false : null
}

export const serializeSubmissionDraft = (formData = {}, draftId) => {
  const clientDetails = formData.clientDetails || {}
  const animalDetails = formData.animalDetails || {}
  const clinicalHistory = formData.clinicalHistory || {}
  const animalAddress = clientDetails.animalsAtClientAddress === 'no'
    ? clientDetails.animalAddressDetails || {}
    : clientDetails
  const clinicalSigns = Array.isArray(clinicalHistory.clinicalSigns)
    ? clinicalHistory.clinicalSigns
    : []
  const products = Array.isArray(formData.basket?.items)
    ? formData.basket.items
    : Array.isArray(formData.chooseTests?.tests)
      ? formData.chooseTests.tests
      : []
  const ageDetail = animalDetails.ageDetail
  const ageIndicator = text(ageDetail?.unit).toUpperCase()

  return {
    draftSubmissionId: draftId || null,
    submissionType: formData.submissionType === 'healthy' ? 'MONI' : 'DIAG',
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
    animalSubCounty: null,
    animalSpeciesId: text(animalDetails.speciesId),
    animalBreedId: text(animalDetails.breed),
    animals: Number.isSafeInteger(animalDetails.numberOfAnimals) &&
      animalDetails.numberOfAnimals > 0
      ? Array.from({ length: animalDetails.numberOfAnimals }, (_, id) => ({
        id,
        name: text(animalDetails.animalIds?.[id]) || String(id + 1).padStart(3, '0')
      }))
      : [],
    animalSexId: text(animalDetails.sex),
    animalAgeId: text(animalDetails.ageCategory),
    ageDetail: ageDetail?.value === undefined ? null : String(ageDetail.value),
    ageIndicator: ['DAYS', 'WEEKS', 'MONTHS', 'YEARS'].includes(ageIndicator)
      ? ageIndicator
      : null,
    ageIsEstimate: typeof ageDetail?.isEstimate === 'boolean' ? ageDetail.isEstimate : null,
    animalOrganicId: text(animalDetails.organicAccreditation),
    animalPurposeId: text(animalDetails.purpose),
    animalHousingId: text(animalDetails.keepingType),
    dateSamplesTaken: toDateSamplesTaken(clinicalHistory.sampleTakenDate),
    previousSubmissionId: text(clinicalHistory.previousSubmissionReference),
    previousSubmissionContactByPhone: toContactFlag(clinicalHistory, 'phone'),
    previousSubmissionContactByAphaFarmVisit: toContactFlag(clinicalHistory, 'farmVisit'),
    herdTotal: text(clinicalHistory.herdTotal),
    herdBreedingTotal: text(clinicalHistory.herdBreedingTotal),
    herdAffectedTotal: text(clinicalHistory.herdAffectedTotal),
    herdAffectedIncDead: text(clinicalHistory.herdAffectedIncDead),
    herdDeadTotal: text(clinicalHistory.herdDeadTotal),
    clinicalSign1Id: text(clinicalSigns[0]),
    clinicalSign2Id: text(clinicalSigns[1]),
    clinicalSign3Id: text(clinicalSigns[2]),
    clinicalSignDurationId: text(clinicalHistory.clinicalSignDurationId),
    clinicalHistory: text(clinicalHistory.writtenHistory),
    products: products.map((product) => toProduct(product, animalDetails)),
    samplesWillSendToSeparateAddresses:
      typeof formData.samplesWillSendToSeparateAddresses === 'boolean'
        ? formData.samplesWillSendToSeparateAddresses
        : null,
    canUseSurveillance: formData.canUseSurveillance === true,
    cancelSubmission: null,
    masterSubmissionId: null,
    linkedFirstOfPairSubmissionId: null,
    sendersReference: text(formData.sendersReference) || null
  }
}

const dateFromLims = (value) => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text(value))
  return match ? `${match[3]}-${match[2]}-${match[1]}` : ''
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

export const deserializeSubmissionDraft = (draft) => {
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

  const animals = Array.isArray(draft.animals) ? draft.animals : []
  const products = Array.isArray(draft.products) ? draft.products : []
  const contactedAboutSameCase =
    draft.previousSubmissionContactByPhone === null ||
    draft.previousSubmissionContactByAphaFarmVisit === null
      ? ''
      : draft.previousSubmissionContactByPhone ||
        draft.previousSubmissionContactByAphaFarmVisit
        ? 'yes'
        : 'no'

  return {
    lastSavedPage: inferLastSavedPage(draft),
    formData: {
      submissionType: draft.submissionType === 'MONI' ? 'healthy' : 'sick',
      clientDetails,
      ...(draft.animalSpeciesId && {
        animalDetails: {
          speciesId: text(draft.animalSpeciesId),
          species: text(draft.animalSpeciesId),
          ...(draft.animalBreedId && { breed: text(draft.animalBreedId) }),
          ...(draft.animalSexId && { sex: text(draft.animalSexId) }),
          ...(draft.animalAgeId && { ageCategory: text(draft.animalAgeId) }),
          ...(draft.animalPurposeId && { purpose: text(draft.animalPurposeId) }),
          ...(draft.animalHousingId && { keepingType: text(draft.animalHousingId) }),
          ...(draft.animalOrganicId && {
            organicAccreditation: text(draft.animalOrganicId)
          }),
          numberOfAnimals: animals.length || 1,
          ...(animals.length && { animalIds: animals.map(({ name }) => text(name)) }),
          ...(draft.ageDetail && {
            ageDetail: {
              value: Number(draft.ageDetail),
              unit: text(draft.ageIndicator),
              isEstimate: draft.ageIsEstimate === true
            }
          })
        }
      }),
      ...(draft.dateSamplesTaken || draft.clinicalSign1Id || draft.clinicalHistory
        ? {
            clinicalHistory: {
              sampleTakenDate: dateFromLims(draft.dateSamplesTaken),
              contactedAboutSameCase,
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
        : {}),
      ...(products.length && {
        chooseTests: {
          tests: products.map((product) => ({
            productId: String(product.productId ?? ''),
            name: String(product.productId ?? ''),
            productType: text(product.productType) || 'TEST',
            sampleTypes: (product.sampleTypes || []).map(({ sampleType }) => ({
              sampleId: text(sampleType),
              sampleName: text(sampleType),
              isPooled: false
            })),
            ...(product.animalSamples?.length && product.sampleTypes?.[0]?.sampleType && {
              sampleType: text(product.sampleTypes[0].sampleType)
            }),
            samples: (product.animalSamples || []).map(({ sampleId, poolGroup }) => ({
              sampleId: text(sampleId),
              poolGroupId: poolGroup === null || poolGroup === undefined
                ? ''
                : String(poolGroup)
            }))
          }))
        }
      })
    }
  }
}
