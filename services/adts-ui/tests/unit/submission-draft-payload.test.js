import { describe, expect, test } from '@jest/globals'
import {
  deserializeSubmissionDraft,
  serializeSubmissionDraft
} from '../../src/routes/submissionDraftPayload.js'

describe('LIMS submission draft payload conversion', () => {
  test('serializes saved form sections into LIMS draft fields', () => {
    const payload = serializeSubmissionDraft({
      submissionType: 'healthy',
      clientDetails: {
        name: 'Acme Farm',
        farmName: 'North Field',
        addressLine1: '1 Farm Road',
        addressLine2: 'North Town',
        postcode: 'AB1 2CD',
        county: 'Kent',
        cph: '12/345/6789',
        animalsAtClientAddress: 'no',
        animalAddressDetails: {
          farmName: 'South Field',
          addressLine1: '2 Farm Road',
          postcode: 'CD3 4EF',
          county: 'Sussex',
          cph: '98/765/4321'
        }
      },
      clinician: 'Dr Smith',
      resultsReadyConfirmationEmail: 'results@example.test',
      resultsReadyConfirmationPhoneNumber: '0123456789',
      animalDetails: {
        speciesId: 'SHEEP',
        breed: 'SUFFOLK',
        sex: 'FEMALE',
        ageCategory: 'ADULT',
        ageDetail: { value: 2, unit: 'years', isEstimate: true },
        organicAccreditation: 'ORGANIC',
        purpose: 'MEAT',
        keepingType: 'OUTDOOR',
        numberOfAnimals: 2,
        animalIds: ['EWE-1', 'EWE-2']
      },
      clinicalHistory: {
        sampleTakenDate: '2025-02-13',
        previousSubmissionReference: 'VI-25-123456',
        contactedAboutSameCase: 'yes',
        contactMethods: ['phone'],
        herdTotal: '20',
        herdBreedingTotal: '12',
        herdAffectedTotal: '3',
        herdAffectedIncDead: '1',
        herdDeadTotal: '1',
        clinicalSigns: ['LAMENESS', 'FEVER'],
        clinicalSignDurationId: 'DAYS_3',
        writtenHistory: 'Symptoms began three days ago.'
      },
      basket: {
        items: [{
          productId: 'TC0101',
          productType: 'TEST',
          isFOP: true,
          isSOP: false,
          sampleTypes: [{ packageProductId: 'PKG1', sampleId: 'SWAB' }],
          options: [{ packageProductId: 'PKG2', option: 'URGENT' }],
          samples: [
            { sampleId: 'SWAB', poolGroupId: '1' },
            { sampleId: 'SWAB', poolGroupId: '2' }
          ]
        }]
      },
      samplesWillSendToSeparateAddresses: true,
      canUseSurveillance: true,
      sendersReference: 'CLIENT-REF'
    }, 'draft-001')

    expect(payload).toMatchObject({
      draftSubmissionId: 'draft-001',
      submissionType: 'MONI',
      clientName: 'Acme Farm',
      clientFarm: 'North Field',
      clientAddress: '1 Farm Road, North Town',
      animalFarm: 'South Field',
      animalAddress: '2 Farm Road',
      animalSpeciesId: 'SHEEP',
      animalBreedId: 'SUFFOLK',
      animals: [{ id: 0, name: 'EWE-1' }, { id: 1, name: 'EWE-2' }],
      ageDetail: '2',
      ageIndicator: 'YEARS',
      dateSamplesTaken: '13/02/2025',
      previousSubmissionContactByPhone: true,
      previousSubmissionContactByAphaFarmVisit: false,
      clinicalSign1Id: 'LAMENESS',
      clinicalSign2Id: 'FEVER',
      products: [{
        productId: 'TC0101',
        productType: 'TEST',
        isFOP: true,
        isSOP: false,
        animalSamples: [
          { animalId: 0, animalName: 'EWE-1', sampleId: 'SWAB', poolGroup: 1 },
          { animalId: 1, animalName: 'EWE-2', sampleId: 'SWAB', poolGroup: 2 }
        ],
        sampleTypes: [{ packageProductId: 'PKG1', sampleType: 'SWAB' }],
        options: [{ packageProductId: 'PKG2', option: 'URGENT' }]
      }],
      samplesWillSendToSeparateAddresses: true,
      canUseSurveillance: true,
      sendersReference: 'CLIENT-REF'
    })
  })

  test('restores LIMS draft fields and infers the saved page', () => {
    const restored = deserializeSubmissionDraft({
      draftSubmissionId: 'draft-001',
      submissionType: 'MONI',
      clientName: 'Acme Farm',
      clientFarm: 'North Field',
      clientAddress: '1 Farm Road, North Town',
      clientPostcode: 'AB1 2CD',
      clientCounty: 'Kent',
      clientCPHH: '12/345/6789',
      areAnimalsAtFarmAddress: true,
      animalSpeciesId: 'SHEEP',
      animalAgeId: 'ADULT',
      animalPurposeId: 'MEAT',
      ageDetail: '2',
      ageIndicator: 'YEARS',
      ageIsEstimate: true,
      animals: [{ id: 0, name: 'EWE-1' }, { id: 1, name: 'EWE-2' }],
      dateSamplesTaken: '13/02/2025',
      previousSubmissionId: 'VI-25-123456',
      previousSubmissionContactByPhone: true,
      previousSubmissionContactByAphaFarmVisit: false,
      clinicalSign1Id: 'LAMENESS',
      clinicalHistory: 'Symptoms began three days ago.',
      products: [{
        productId: 'TC0101',
        productType: 'TEST',
        animalSamples: [{ animalId: 0, animalName: 'EWE-1', sampleId: 'SWAB', poolGroup: 1 }],
        sampleTypes: [{ packageProductId: 'PKG1', sampleType: 'SWAB' }]
      }]
    })

    expect(restored.lastSavedPage).toBe('basket')
    expect(restored.formData).toMatchObject({
      submissionType: 'healthy',
      clientDetails: {
        name: 'Acme Farm',
        farmName: 'North Field',
        addressLine1: '1 Farm Road',
        addressLine2: 'North Town',
        animalsAtClientAddress: 'yes'
      },
      animalDetails: {
        speciesId: 'SHEEP',
        numberOfAnimals: 2,
        animalIds: ['EWE-1', 'EWE-2'],
        ageDetail: { value: 2, unit: 'YEARS', isEstimate: true }
      },
      clinicalHistory: {
        sampleTakenDate: '2025-02-13',
        contactedAboutSameCase: 'yes',
        contactMethods: ['phone'],
        clinicalSigns: ['LAMENESS'],
        writtenHistory: 'Symptoms began three days ago.'
      },
      chooseTests: {
        tests: [{
          productId: 'TC0101',
          productType: 'TEST',
          sampleType: 'SWAB',
          samples: [{ sampleId: 'SWAB', poolGroupId: '1' }]
        }]
      }
    })
  })

  test('does not infer an unselected sample type from the available LIMS options', () => {
    const restored = deserializeSubmissionDraft({
      products: [{
        productId: 'TC0331',
        productType: 'TEST',
        sampleTypes: [
          { packageProductId: '', sampleType: 'CAECAL' },
          { packageProductId: '', sampleType: 'FAECES' }
        ],
        animalSamples: []
      }]
    })

    const restoredTest = restored.formData.chooseTests.tests[0]
    expect(restoredTest.sampleTypes.map(({ sampleId }) => sampleId))
      .toEqual(['CAECAL', 'FAECES'])
    expect(restoredTest).not.toHaveProperty('sampleType')
  })

  test('serializes without form data using empty draft defaults', () => {
    const payload = serializeSubmissionDraft()

    expect(payload).toMatchObject({
      draftSubmissionId: null,
      submissionType: 'DIAG',
      animals: [],
      products: []
    })
  })

  test('uses the legacy animals field when product samples are not provided', () => {
    const payload = serializeSubmissionDraft({
      basket: {
        items: [{
          productId: 'TC0101',
          animals: [{ animalId: 'EWE-1', sampleId: 'SWAB' }]
        }]
      }
    })

    expect(payload.products[0].animalSamples).toEqual([{
      animalId: 0,
      animalName: 'EWE-1',
      sampleId: 'SWAB',
      poolGroup: null
    }])
  })

  test.each([
    ['clinicalHistory', { animalSpeciesId: 'SHEEP', dateSamplesTaken: '13/02/2025' }],
    ['animalDetails', { animalSpeciesId: 'SHEEP', animalAgeId: 'ADULT' }]
  ])('infers the %s resume page from LIMS fields', (lastSavedPage, draft) => {
    expect(deserializeSubmissionDraft(draft).lastSavedPage).toBe(lastSavedPage)
  })

  test('restores an invalid LIMS sample date as an empty form value', () => {
    const restored = deserializeSubmissionDraft({ dateSamplesTaken: 'not-a-date' })

    expect(restored.formData.clinicalHistory.sampleTakenDate).toBe('')
  })
})
