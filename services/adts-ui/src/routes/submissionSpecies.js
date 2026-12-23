import { getSpecies } from '../backend/species.js'
import {
  BAD_GATEWAY_STATUS,
  BAD_REQUEST_STATUS,
  loadClientSummary,
  safeLoad
} from './submissionViewHelpers.js'
import { DRAFT_SAVE_ERROR, persistSubmissionDraft } from './submissionDrafts.js'

const pageName = 'submission-02-species'
const VIEW_NAME = 'submission-species.njk'
const nextPageName = 'submission-02-animal-details'
const getSpeciesSelection = (selection) => {
  const errors = {}

  if (!selection) {
    errors.species = 'Select a species'
  }

  return { speciesName: selection, errors }
}

const findSelectedSpecies = async (speciesName, errors, request) => {
  if (!speciesName) {
    return undefined
  }

  const speciesResult = await safeLoad(() => getSpecies(request))
  const matchedSpecies = speciesResult.data?.find(({ name }) => name === speciesName)

  if (!matchedSpecies) {
    errors.species = speciesResult.error
      ? 'The species list is unavailable. Try again later'
      : 'Select a species from the list'
  }

  return matchedSpecies
}

const buildViewContext = async (submissionFormState, request, {
  selection,
  errors = {},
  saveError
} = {}) => {
  const [speciesResult, clientSummaryResult] = await Promise.all([
    safeLoad(() => getSpecies(request)),
    loadClientSummary(submissionFormState, request)
  ])
  const allSpecies = speciesResult.data || []
  const savedAnimalDetails = submissionFormState.formData?.animalDetails || {}
  const savedSpecies = savedAnimalDetails.species ||
    allSpecies.find(({ speciesId }) => speciesId === savedAnimalDetails.speciesId)?.name
  const currentSelection = selection ?? savedSpecies ?? ''

  return {
    submissionFormState,
    ...clientSummaryResult,
    speciesOptions: [
      { value: '', text: 'Select a species', selected: !currentSelection },
      ...allSpecies.map(({ name }) => ({
        value: name,
        text: name,
        selected: name === currentSelection
      }))
    ],
    selectedSpecies: currentSelection,
    errors,
    saveError,
    speciesListUnavailable: Boolean(speciesResult.error)
  }
}

const submissionSpecies = (server, submissionFormStateKey) => {
  server.route([
    {
      method: 'GET',
      path: `/${pageName}`,
      handler: async (request, h) => {
        const submissionFormState = request.yar.get(submissionFormStateKey) || {}
        const context = await buildViewContext(submissionFormState, request)
        const view = h.view(VIEW_NAME, context)

        return context.clientSummaryError ? view.code(BAD_GATEWAY_STATUS) : view
      }
    },
    {
      method: 'POST',
      path: `/${pageName}`,
      handler: async (request, h) => {
        const submissionFormState = request.yar.get(submissionFormStateKey) || {}
        const selection = request.payload?.species
        const { speciesName, errors } = getSpeciesSelection(selection)
        const matchedSpecies = await findSelectedSpecies(speciesName, errors, request)

        if (Object.keys(errors).length > 0) {
          const context = await buildViewContext(submissionFormState, request, { selection, errors })
          const view = h.view(VIEW_NAME, context)

          return context.clientSummaryError
            ? view.code(BAD_GATEWAY_STATUS)
            : view.code(BAD_REQUEST_STATUS)
        }

        const formData = submissionFormState.formData || {}
        const previous = formData.animalDetails
        // Changing species invalidates answers that depend on the previous species.
        const retained = previous?.speciesId === matchedSpecies.speciesId ? previous : {}

        const updatedFormData = {
          ...formData,
          animalDetails: {
            ...retained,
            speciesId: matchedSpecies.speciesId,
            species: matchedSpecies.name
          }
        }
        const saved = await persistSubmissionDraft(
          request,
          submissionFormStateKey,
          'species',
          updatedFormData
        )

        if (!saved) {
          const context = await buildViewContext(
            { ...submissionFormState, formData: updatedFormData },
            request,
            { selection, saveError: DRAFT_SAVE_ERROR }
          )
          return h.view(VIEW_NAME, context).code(BAD_GATEWAY_STATUS)
        }

        return h.redirect(`/${nextPageName}`)
      }
    }
  ])
}

export default submissionSpecies
