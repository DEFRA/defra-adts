import { afterAll, beforeEach, describe, expect, jest, test } from '@jest/globals'

const initAll = jest.fn()
const enhanceSelectElement = jest.fn()
const observe = jest.fn()
const mutationObserver = jest.fn(() => ({ observe }))

jest.unstable_mockModule('govuk-frontend', () => ({ initAll }))
jest.unstable_mockModule('accessible-autocomplete', () => ({
  default: { enhanceSelectElement }
}))

const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document')
const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window')

const createSearchResults = (sampleTypeOptions = []) => ({
  setAttribute: jest.fn(),
  replaceChildren: jest.fn(),
  replaceWith: jest.fn(),
  querySelectorAll: jest.fn(() => sampleTypeOptions)
})

const createSearchPage = ({
  mode = 'manual',
  searchTerm = 'smear',
  category = 'ENTERIC',
  sampleType = 'Swab',
  updatedResults = createSearchResults()
} = {}) => {
  const results = createSearchResults()
  const input = { value: searchTerm, addEventListener: jest.fn() }
  const continueSearchTermInput = { value: '' }
  const continueClinicalCategoryInput = { value: '' }
  const continueSampleTypeInput = { value: '' }
  const continueForm = { addEventListener: jest.fn() }
  const searchForm = {
    dataset: { resultsUrl: '/submission-04-tests/results' },
    querySelector: jest.fn((selector) => {
      if (selector === '[data-test-search-input]') return input
      return null
    }),
    addEventListener: jest.fn()
  }
  const advisorCategory = { value: category, addEventListener: jest.fn() }
  const advisorSampleType = {
    value: sampleType,
    addEventListener: jest.fn(),
    replaceChildren: jest.fn(),
    add: jest.fn()
  }
  const advisorForm = {
    dataset: { resultsUrl: '/submission-04-tests/results' },
    querySelector: jest.fn((selector) => {
      if (selector === '[data-advisor-category]') return advisorCategory
      if (selector === '[data-advisor-sample-type]') return advisorSampleType
      return null
    }),
    addEventListener: jest.fn()
  }
  const template = {
    content: { querySelector: jest.fn(() => updatedResults) }
  }
  const createdElements = []

  globalThis.document = {
    body: {},
    querySelector: jest.fn((selector) => {
      if (selector === '[data-test-search-form]') {
        return mode === 'manual' ? searchForm : null
      }
      if (selector === '[data-advisor-form]') {
        return mode === 'advisor' ? advisorForm : null
      }
      if (selector === '[data-continue-search-term]') return continueSearchTermInput
      if (selector === '[data-continue-clinical-category]') return continueClinicalCategoryInput
      if (selector === '[data-continue-sample-type]') return continueSampleTypeInput
      if (selector === '[data-test-continue-form]') return continueForm
      if (selector === '[data-test-results]') return results
      return null
    }),
    querySelectorAll: jest.fn().mockReturnValue([]),
    createElement: jest.fn((tagName) => {
      if (tagName === 'template') return template
      const element = { className: '', textContent: '' }
      createdElements.push(element)
      return element
    })
  }
  globalThis.window.fetch = jest.fn().mockResolvedValue({
    ok: true,
    text: jest.fn().mockResolvedValue('<div data-test-results></div>')
  })

  return {
    results,
    updatedResults,
    input,
    continueSearchTermInput,
    continueClinicalCategoryInput,
    continueSampleTypeInput,
    continueForm,
    searchForm,
    advisorCategory,
    advisorSampleType,
    advisorForm,
    createdElements
  }
}

describe('client initialization', () => {
  beforeEach(() => {
    jest.resetModules()
    jest.clearAllMocks()
    globalThis.window = { MutationObserver: mutationObserver }
  })

  afterAll(() => {
    if (documentDescriptor) {
      Object.defineProperty(globalThis, 'document', documentDescriptor)
    } else {
      delete globalThis.document
    }

    if (windowDescriptor) {
      Object.defineProperty(globalThis, 'window', windowDescriptor)
    } else {
      delete globalThis.window
    }
  })

  test('enhances client and animal address lookups with selection-specific edit controls', async () => {
    const clientOption = { value: '101', textContent: 'Acme Farm', selected: false }
    const animalAddressOption = { value: '102', textContent: 'Green Acres', selected: false }
    const clientInput = { value: '', addEventListener: jest.fn(), dispatchEvent: jest.fn() }
    const animalAddressInput = { value: '', addEventListener: jest.fn(), dispatchEvent: jest.fn() }
    const clientSelect = {
      dataset: { defaultValue: 'Acme Farm' },
      options: [clientOption],
      previousElementSibling: { querySelector: jest.fn(() => clientInput) }
    }
    const animalAddressSelect = {
      dataset: { defaultValue: 'Green Acres' },
      options: [animalAddressOption],
      previousElementSibling: { querySelector: jest.fn(() => animalAddressInput) }
    }
    Object.defineProperty(clientSelect, 'value', {
      get: () => clientOption.selected ? '101' : '',
      set: (value) => { clientOption.selected = value === '101' }
    })
    Object.defineProperty(animalAddressSelect, 'value', {
      get: () => animalAddressOption.selected ? '102' : '',
      set: (value) => { animalAddressOption.selected = value === '102' }
    })
    const speciesSelect = { dataset: { defaultValue: 'Sheep' } }
    const editButton = { dataset: {}, hidden: false }
    const animalAddressEditButton = { dataset: { manualAddress: 'false' }, hidden: false }
    const hint = { setAttribute: jest.fn() }
    globalThis.document = {
      body: {},
      querySelector: jest.fn((selector) => {
        if (selector === 'select#client') return clientSelect
        if (selector === 'select#animalAddress') return animalAddressSelect
        if (selector === 'select#species') return speciesSelect
        if (selector === '[data-client-edit-button]') return editButton
        if (selector === '[data-animal-address-edit-button]') return animalAddressEditButton
        return null
      }),
      querySelectorAll: jest.fn((selector) => selector === '.autocomplete__hint' ? [hint] : [])
    }
    clientSelect.addEventListener = jest.fn()
    animalAddressSelect.addEventListener = jest.fn()

    await import('../../src/client/all.js')

    expect(initAll).toHaveBeenCalledTimes(1)
    expect(globalThis.document.querySelector).toHaveBeenCalledWith('select#client')
    expect(enhanceSelectElement).toHaveBeenCalledWith({
      defaultValue: 'Acme Farm',
      selectElement: clientSelect,
      onConfirm: expect.any(Function)
    })
    expect(enhanceSelectElement).toHaveBeenCalledWith({
      defaultValue: 'Green Acres',
      selectElement: animalAddressSelect,
      onConfirm: expect.any(Function)
    })
    expect(enhanceSelectElement).toHaveBeenCalledWith({
      defaultValue: 'Sheep',
      inputClasses: 'govuk-!-width-one-half',
      selectElement: speciesSelect
    })
    expect(editButton.hidden).toBe(true)
    expect(animalAddressEditButton.hidden).toBe(true)
    expect(clientSelect.addEventListener).toHaveBeenCalledWith('change', expect.any(Function))
    expect(clientInput.addEventListener).toHaveBeenCalledWith('input', expect.any(Function))
    expect(globalThis.document.querySelector).not.toHaveBeenCalledWith('[data-clear-client]')
    expect(globalThis.document.querySelector).not.toHaveBeenCalledWith('[data-clear-animal-address]')
    expect(animalAddressInput.addEventListener).toHaveBeenCalledWith('input', expect.any(Function))
    expect(hint.setAttribute).toHaveBeenCalledWith('aria-hidden', 'true')
    expect(mutationObserver).toHaveBeenCalledWith(expect.any(Function))
    expect(observe).toHaveBeenCalledWith(globalThis.document.body, { childList: true, subtree: true })

    const clientLookupConfig = enhanceSelectElement.mock.calls.find(([config]) =>
      config.selectElement === clientSelect
    )[0]
    clientLookupConfig.onConfirm('Acme Farm')
    expect(clientOption.selected).toBe(true)
    expect(clientInput.value).toBe('Acme Farm')
    expect(editButton.hidden).toBe(false)
    clientInput.value = ''
    clientInput.addEventListener.mock.calls[0][1]({ target: clientInput })
    expect(clientOption.selected).toBe(false)
    expect(editButton.hidden).toBe(true)
    clientLookupConfig.onConfirm('Acme Farm')
    clientInput.value = 'Acme'
    clientInput.addEventListener.mock.calls[0][1]({ target: clientInput })
    expect(clientOption.selected).toBe(false)

    const animalAddressLookupConfig = enhanceSelectElement.mock.calls.find(([config]) =>
      config.selectElement === animalAddressSelect
    )[0]
    animalAddressLookupConfig.onConfirm('Green Acres')
    expect(animalAddressOption.selected).toBe(true)
    expect(animalAddressEditButton.hidden).toBe(false)
    animalAddressLookupConfig.onConfirm('Green Acres')
    expect(animalAddressOption.selected).toBe(true)
    expect(animalAddressInput.value).toBe('Green Acres')
    expect(animalAddressEditButton.hidden).toBe(false)
    animalAddressInput.value = ''
    animalAddressInput.addEventListener.mock.calls[0][1]({ target: animalAddressInput })
    expect(animalAddressOption.selected).toBe(false)
    expect(animalAddressEditButton.hidden).toBe(true)

    clientOption.selected = false
    clientSelect.addEventListener.mock.calls[0][1]()
    expect(editButton.hidden).toBe(true)
  })

  test('does not enhance a client select when it is not present', async () => {
    globalThis.document = {
      body: {},
      querySelector: jest.fn().mockReturnValue(null),
      querySelectorAll: jest.fn().mockReturnValue([])
    }

    await import('../../src/client/all.js')

    expect(initAll).toHaveBeenCalledTimes(1)
    expect(globalThis.document.querySelector).toHaveBeenCalledWith('select#client')
    expect(enhanceSelectElement).not.toHaveBeenCalled()
  })

  test('shows same-case details only when Yes is selected', async () => {
    const listeners = new Map()
    const radios = ['no', 'yes'].map((value) => ({
      value,
      checked: value === 'no',
      addEventListener: jest.fn((type, listener) => listeners.set(value, listener))
    }))
    const contactMethod = { hidden: false }
    const previousSubmissionReference = { hidden: true }
    globalThis.document = {
      body: {},
      querySelector: jest.fn((selector) => {
        if (selector === '#contact-method') return contactMethod
        if (selector === '#previous-submission-reference') return previousSubmissionReference
        return null
      }),
      querySelectorAll: jest.fn((selector) => {
        if (selector === 'input[name="contactedAboutSameCase"]') return radios
        return []
      })
    }

    await import('../../src/client/all.js')

    expect(contactMethod.hidden).toBe(true)
    expect(previousSubmissionReference.hidden).toBe(true)

    radios[0].checked = false
    radios[1].checked = true
    listeners.get('yes')()

    expect(contactMethod.hidden).toBe(false)
    expect(previousSubmissionReference.hidden).toBe(false)
  })

  test('tracks clinical-sign priority and disables choices after three are selected', async () => {
    const makeRank = () => ({
      dataset: {},
      setAttribute: jest.fn(),
      hidden: false,
      textContent: ''
    })
    const makeCheckbox = (value, checked, existingRank, hasLabel = true) => {
      let rank = existingRank
      const label = {
        querySelector: jest.fn(() => rank),
        prepend: jest.fn((newRank) => { rank = newRank })
      }
      const checkbox = {
        value,
        checked,
        disabled: false,
        closest: jest.fn(() => hasLabel
          ? { querySelector: jest.fn(() => label) }
          : null),
        addEventListener: jest.fn()
      }
      return { checkbox, getRank: () => rank }
    }

    const first = makeCheckbox('sign-a', true, makeRank())
    const second = makeCheckbox('sign-b', true)
    const third = makeCheckbox('sign-c', false)
    const noLabel = makeCheckbox('sign-d', false, null, false)
    const checkboxes = [first, second, third, noLabel].map(({ checkbox }) => checkbox)
    const clinicalSignOrder = { value: 'sign-b,sign-a' }
    globalThis.document = {
      body: {},
      querySelector: jest.fn((selector) =>
        selector === '#clinicalSignOrder' ? clinicalSignOrder : null
      ),
      querySelectorAll: jest.fn((selector) =>
        selector === '.app-clinical-signs input[type="checkbox"]' ? checkboxes : []
      ),
      createElement: jest.fn(makeRank)
    }

    await import('../../src/client/all.js')

    expect(first.getRank().textContent).toBe('2 ')
    expect(second.getRank().textContent).toBe('1 ')
    expect(third.getRank().hidden).toBe(true)
    expect(noLabel.checkbox.closest).toHaveBeenCalled()
    expect(clinicalSignOrder.value).toBe('sign-b,sign-a')

    third.checkbox.checked = true
    third.checkbox.addEventListener.mock.calls[0][1]()
    expect(clinicalSignOrder.value).toBe('sign-b,sign-a,sign-c')
    expect(third.getRank().textContent).toBe('3 ')
    expect(noLabel.checkbox.disabled).toBe(true)

    first.checkbox.addEventListener.mock.calls[0][1]()
    expect(clinicalSignOrder.value).toBe('sign-b,sign-a,sign-c')

    third.checkbox.checked = false
    third.checkbox.addEventListener.mock.calls[0][1]()
    expect(clinicalSignOrder.value).toBe('sign-b,sign-a')
    expect(third.getRank().hidden).toBe(true)
    expect(noLabel.checkbox.disabled).toBe(false)
  })

  test('updates the written-history character counter on input', async () => {
    const writtenHistory = {
      value: '',
      getAttribute: jest.fn(() => '1000'),
      addEventListener: jest.fn()
    }
    const counter = { textContent: '' }
    globalThis.document = {
      body: {},
      querySelector: jest.fn((selector) => {
        if (selector === '#writtenHistory') return writtenHistory
        if (selector === '#writtenHistory-counter') return counter
        return null
      }),
      querySelectorAll: jest.fn().mockReturnValue([])
    }

    await import('../../src/client/all.js')

    expect(counter.textContent).toBe('1000 characters remaining.')
    writtenHistory.value = 'some clinical history'
    writtenHistory.addEventListener.mock.calls[0][1]()
    expect(counter.textContent).toBe('979 characters remaining.')
  })

  test('restores native maximum length after GOV.UK character-count initialization', async () => {
    const textarea = { maxLength: -1 }
    const characterCount = {
      dataset: { maxlength: '1000' },
      querySelector: jest.fn(() => textarea)
    }
    initAll.mockImplementationOnce(() => {
      textarea.maxLength = -1
    })
    globalThis.document = {
      body: {},
      querySelector: jest.fn(() => null),
      querySelectorAll: jest.fn((selector) =>
        selector === '.govuk-character-count[data-maxlength]' ? [characterCount] : []
      )
    }

    await import('../../src/client/all.js')

    expect(initAll).toHaveBeenCalledTimes(1)
    expect(textarea.maxLength).toBe(1000)
  })

  test('formats CPH input while typing and preserves deletion at separators', async () => {
    const createCphInput = () => {
      const listeners = {}
      const input = {
        value: '',
        selectionStart: 0,
        selectionEnd: 0,
        addEventListener: jest.fn((type, listener) => {
          listeners[type] = listener
        }),
        setSelectionRange: jest.fn(function (start, end) {
          this.selectionStart = start
          this.selectionEnd = end
        }),
        dispatch: (type, event) => listeners[type]({
          target: event.target || input,
          ...event
        })
      }
      return input
    }
    const clientCphInput = createCphInput()
    const animalAddressCphInput = createCphInput()
    globalThis.document = {
      querySelector: jest.fn().mockReturnValue(null),
      querySelectorAll: jest.fn((selector) => selector === '[data-cph-input]'
        ? [clientCphInput, animalAddressCphInput]
        : [])
    }

    await import('../../src/client/all.js')

    clientCphInput.value = '1'
    clientCphInput.selectionStart = 1
    clientCphInput.dispatch('input', {})
    expect(clientCphInput.value).toBe('1')
    expect(clientCphInput.selectionStart).toBe(1)

    clientCphInput.value = '12'
    clientCphInput.selectionStart = 2
    clientCphInput.dispatch('input', {})
    expect(clientCphInput.value).toBe('12/')
    expect(clientCphInput.selectionStart).toBe(3)

    clientCphInput.value = '12/345'
    clientCphInput.selectionStart = 6
    clientCphInput.dispatch('input', {})
    expect(clientCphInput.value).toBe('12/345/')
    expect(clientCphInput.selectionStart).toBe(7)

    animalAddressCphInput.value = '12/345/6789'
    animalAddressCphInput.selectionStart = 11
    animalAddressCphInput.dispatch('input', {})
    expect(animalAddressCphInput.value).toBe('12/345/6789')

    clientCphInput.value = '12/345/'
    clientCphInput.selectionStart = 7
    clientCphInput.selectionEnd = 7
    const backspaceEvent = { key: 'Backspace', preventDefault: jest.fn() }
    clientCphInput.dispatch('keydown', backspaceEvent)
    expect(backspaceEvent.preventDefault).toHaveBeenCalled()
    expect(clientCphInput.value).toBe('12/34')
    expect(clientCphInput.selectionStart).toBe(5)

    clientCphInput.value = '12/345'
    clientCphInput.selectionStart = 2
    clientCphInput.selectionEnd = 2
    const deleteEvent = { key: 'Delete', preventDefault: jest.fn() }
    clientCphInput.dispatch('keydown', deleteEvent)
    expect(deleteEvent.preventDefault).toHaveBeenCalled()
    expect(clientCphInput.value).toBe('12/45')

    clientCphInput.value = '/12'
    clientCphInput.selectionStart = 1
    clientCphInput.selectionEnd = 1
    const invalidBackspaceEvent = { key: 'Backspace', preventDefault: jest.fn() }
    clientCphInput.dispatch('keydown', invalidBackspaceEvent)
    expect(invalidBackspaceEvent.preventDefault).not.toHaveBeenCalled()
    expect(clientCphInput.value).toBe('/12')

    clientCphInput.value = '12/345'
    clientCphInput.selectionStart = 3
    clientCphInput.selectionEnd = 4
    const selectionEvent = { key: 'Backspace', preventDefault: jest.fn() }
    clientCphInput.dispatch('keydown', selectionEvent)
    expect(selectionEvent.preventDefault).not.toHaveBeenCalled()

    const regularKeyEvent = { key: 'a', preventDefault: jest.fn() }
    clientCphInput.dispatch('keydown', regularKeyEvent)
    expect(regularKeyEvent.preventDefault).not.toHaveBeenCalled()
  })

  test('preserves the client selection before opening the new client address page', async () => {
    let attachedInput
    const createdInput = { dataset: {} }
    const form = {
      querySelector: jest.fn(() => attachedInput),
      appendChild: jest.fn((input) => { attachedInput = input }),
      submit: jest.fn()
    }
    const createClientAddressLink = {
      addEventListener: jest.fn(),
      closest: jest.fn().mockReturnValue(form)
    }
    globalThis.document = {
      querySelector: jest.fn((selector) => selector === '[data-create-client-address-link]'
        ? createClientAddressLink
        : null),
      querySelectorAll: jest.fn().mockReturnValue([]),
      createElement: jest.fn().mockReturnValue(createdInput)
    }

    await import('../../src/client/all.js')

    const clickHandler = createClientAddressLink.addEventListener.mock.calls[0][1]
    const event = { preventDefault: jest.fn() }
    clickHandler(event)
    clickHandler(event)

    expect(event.preventDefault).toHaveBeenCalled()
    expect(form.action).toBe('/submission-01-client-address/start')
    expect(createdInput).toMatchObject({
      type: 'hidden',
      name: 'intent',
      value: 'newClientAddress',
      dataset: { addressStartIntent: 'true' }
    })
    expect(form.appendChild).toHaveBeenCalledTimes(1)
    expect(form.submit).toHaveBeenCalledTimes(2)
  })

  test('does not intercept create-address clicks when there is no containing form', async () => {
    const createClientAddressLink = {
      addEventListener: jest.fn(),
      closest: jest.fn().mockReturnValue(null)
    }
    const createAnimalAddressLink = {
      addEventListener: jest.fn(),
      closest: jest.fn().mockReturnValue(null)
    }
    globalThis.document = {
      querySelector: jest.fn((selector) => {
        if (selector === '[data-create-client-address-link]') return createClientAddressLink
        if (selector === '[data-create-animal-address-link]') return createAnimalAddressLink
        return null
      }),
      querySelectorAll: jest.fn().mockReturnValue([])
    }

    await import('../../src/client/all.js')

    const clientEvent = { preventDefault: jest.fn() }
    createClientAddressLink.addEventListener.mock.calls[0][1](clientEvent)
    expect(clientEvent.preventDefault).not.toHaveBeenCalled()

    const animalAddressEvent = { preventDefault: jest.fn() }
    createAnimalAddressLink.addEventListener.mock.calls[0][1](animalAddressEvent)
    expect(animalAddressEvent.preventDefault).not.toHaveBeenCalled()
  })

  test('opens the manual animal-address form from its create link', async () => {
    let attachedInput
    const createdInput = { dataset: {} }
    const form = {
      querySelector: jest.fn(() => attachedInput),
      appendChild: jest.fn((input) => { attachedInput = input }),
      submit: jest.fn()
    }
    const createAnimalAddressLink = {
      addEventListener: jest.fn(),
      closest: jest.fn().mockReturnValue(form)
    }
    globalThis.document = {
      querySelector: jest.fn((selector) => selector === '[data-create-animal-address-link]'
        ? createAnimalAddressLink
        : null),
      querySelectorAll: jest.fn().mockReturnValue([]),
      createElement: jest.fn().mockReturnValue(createdInput)
    }

    await import('../../src/client/all.js')

    const clickHandler = createAnimalAddressLink.addEventListener.mock.calls[0][1]
    const event = { preventDefault: jest.fn() }
    clickHandler(event)
    clickHandler(event)

    expect(event.preventDefault).toHaveBeenCalled()
    expect(form.action).toBe('/submission-01-animal-address/start')
    expect(createdInput).toMatchObject({
      type: 'hidden',
      name: 'intent',
      value: 'newAnimalAddress',
      dataset: { addressStartIntent: 'true' }
    })
    expect(form.appendChild).toHaveBeenCalledTimes(1)
    expect(form.submit).toHaveBeenCalledTimes(2)
  })

  test('shows the animal-address selection only when animals are at another address', async () => {
    const yesRadio = {
      checked: false,
      value: 'yes',
      addEventListener: jest.fn()
    }
    const noRadio = {
      checked: false,
      value: 'no',
      addEventListener: jest.fn()
    }
    const selection = { hidden: false }
    globalThis.document = {
      querySelector: jest.fn((selector) => selector === '#animal-address-selection' ? selection : null),
      querySelectorAll: jest.fn((selector) => selector === 'input[name="animalsAtClientAddress"]'
        ? [yesRadio, noRadio]
        : [])
    }

    await import('../../src/client/all.js')

    expect(selection.hidden).toBe(true)
    const syncVisibility = noRadio.addEventListener.mock.calls[0][1]
    noRadio.checked = true
    syncVisibility()
    expect(selection.hidden).toBe(false)

    noRadio.checked = false
    yesRadio.checked = true
    yesRadio.addEventListener.mock.calls[0][1]()
    expect(selection.hidden).toBe(true)
  })

  test('reveals the contact method only when the same case was already reported', async () => {
    const yesRadio = { checked: false, value: 'yes', addEventListener: jest.fn() }
    const noRadio = { checked: false, value: 'no', addEventListener: jest.fn() }
    const contactMethod = { hidden: false }
    const previousSubmissionReference = { hidden: false }
    globalThis.document = {
      querySelector: jest.fn((selector) => {
        if (selector === '#contact-method') return contactMethod
        if (selector === '#previous-submission-reference') return previousSubmissionReference
        return null
      }),
      querySelectorAll: jest.fn((selector) => selector === 'input[name="contactedAboutSameCase"]'
        ? [noRadio, yesRadio]
        : [])
    }

    await import('../../src/client/all.js')

    expect(contactMethod.hidden).toBe(true)
    expect(previousSubmissionReference.hidden).toBe(true)
    yesRadio.checked = true
    yesRadio.addEventListener.mock.calls[0][1]()
    expect(contactMethod.hidden).toBe(false)
    expect(previousSubmissionReference.hidden).toBe(false)

    yesRadio.checked = false
    noRadio.checked = true
    noRadio.addEventListener.mock.calls[0][1]()
    expect(contactMethod.hidden).toBe(true)
    expect(previousSubmissionReference.hidden).toBe(true)
  })

  test('enhances each county select using its own default value', async () => {
    const countySelect = { dataset: { defaultValue: 'Dorset' } }
    const animalAddressCountySelect = { dataset: { defaultValue: 'Argyll and Bute' } }
    globalThis.document = {
      querySelector: jest.fn().mockReturnValue(null),
      querySelectorAll: jest.fn((selector) => selector === 'select#county, select#animalAddressCounty'
        ? [countySelect, animalAddressCountySelect]
        : [])
    }

    await import('../../src/client/all.js')

    expect(globalThis.document.querySelectorAll).toHaveBeenCalledWith('select#county, select#animalAddressCounty')
    expect(enhanceSelectElement).toHaveBeenCalledTimes(2)
    expect(enhanceSelectElement).toHaveBeenCalledWith({
      defaultValue: 'Dorset',
      inputClasses: 'govuk-!-width-one-half',
      selectElement: countySelect
    })
    expect(enhanceSelectElement).toHaveBeenCalledWith({
      defaultValue: 'Argyll and Bute',
      inputClasses: 'govuk-!-width-one-half',
      selectElement: animalAddressCountySelect
    })
  })

  test('enhances the species select at half width without a default value', async () => {
    const speciesSelect = { dataset: { defaultValue: '' } }
    globalThis.document = {
      querySelector: jest.fn((selector) => selector === 'select#species' ? speciesSelect : null),
      querySelectorAll: jest.fn().mockReturnValue([])
    }

    await import('../../src/client/all.js')

    expect(enhanceSelectElement).toHaveBeenCalledWith({
      defaultValue: '',
      inputClasses: 'govuk-!-width-one-half',
      selectElement: speciesSelect
    })
  })

  test('submits the advice selection when its radio choice changes', async () => {
    const adviceRadios = [
      { addEventListener: jest.fn() },
      { addEventListener: jest.fn() }
    ]
    const adviceForm = {
      querySelectorAll: jest.fn(() => adviceRadios),
      requestSubmit: jest.fn()
    }
    globalThis.document = {
      querySelector: jest.fn((selector) => selector === '#advice-form' ? adviceForm : null),
      querySelectorAll: jest.fn().mockReturnValue([])
    }

    await import('../../src/client/all.js')

    expect(adviceForm.querySelectorAll).toHaveBeenCalledWith('input[name="advice"]')
    adviceRadios[1].addEventListener.mock.calls[0][1]()
    expect(adviceForm.requestSubmit).toHaveBeenCalledTimes(1)
  })

  test('enhances the breed select without a default value', async () => {
    const breedSelect = { dataset: {} }
    globalThis.document = {
      querySelector: jest.fn((selector) => selector === 'select#breed' ? breedSelect : null),
      querySelectorAll: jest.fn().mockReturnValue([])
    }

    await import('../../src/client/all.js')

    expect(enhanceSelectElement).toHaveBeenCalledWith({
      defaultValue: '',
      inputClasses: 'govuk-!-width-one-half',
      selectElement: breedSelect
    })
  })

  test('enhances the previous submission reference select for autocomplete', async () => {
    const submissionReferenceSelect = {
      dataset: { defaultValue: 'Start typing a submission reference' }
    }
    globalThis.document = {
      querySelector: jest.fn((selector) => selector === 'select#previousSubmissionReference'
        ? submissionReferenceSelect
        : null),
      querySelectorAll: jest.fn().mockReturnValue([])
    }

    await import('../../src/client/all.js')

    expect(enhanceSelectElement).toHaveBeenCalledWith({
      defaultValue: 'Start typing a submission reference',
      inputClasses: 'govuk-!-width-one-half',
      selectElement: submissionReferenceSelect
    })
  })

  test('shows only the animal ID inputs matching the selected number of animals', async () => {
    const numberOfAnimals = {
      value: '1',
      addEventListener: jest.fn()
    }
    const animalIdInputs = Array.from({ length: 10 }, (_, index) => ({
      dataset: { animalIndex: String(index + 1) },
      hidden: false
    }))
    globalThis.document = {
      body: {},
      querySelector: jest.fn((selector) => selector === '#numberOfAnimals' ? numberOfAnimals : null),
      querySelectorAll: jest.fn((selector) => selector === '.app-animal-id' ? animalIdInputs : [])
    }

    await import('../../src/client/all.js')

    expect(animalIdInputs[0].hidden).toBe(false)
    expect(animalIdInputs.slice(1).every((input) => input.hidden)).toBe(true)

    numberOfAnimals.value = '3'
    numberOfAnimals.addEventListener.mock.calls[0][1]()

    expect(animalIdInputs.slice(0, 3).every((input) => !input.hidden)).toBe(true)
    expect(animalIdInputs.slice(3).every((input) => input.hidden)).toBe(true)
  })

  test('debounces manual test searches and replaces the results fragment', async () => {
    const page = createSearchPage()
    await import('../../src/client/all.js')

    jest.useFakeTimers()
    try {
      page.input.addEventListener.mock.calls[0][1]()
      await jest.advanceTimersByTimeAsync(250)
    } finally {
      jest.useRealTimers()
    }

    expect(globalThis.window.fetch).toHaveBeenCalledWith(
      '/submission-04-tests/results?searchTerm=smear&advice=no',
      { headers: { Accept: 'text/html' } }
    )
    expect(page.results.replaceWith).toHaveBeenCalledWith(page.updatedResults)
    expect(page.updatedResults.setAttribute).toHaveBeenCalledWith('aria-busy', 'false')
    expect(page.continueSearchTermInput.value).toBe('smear')

    page.input.value = 'last search'
    page.continueForm.addEventListener.mock.calls[0][1]()
    expect(page.continueSearchTermInput.value).toBe('last search')
  })

  test('clears empty manual searches and displays an error for an invalid fragment', async () => {
    const emptySearchPage = createSearchPage({ searchTerm: '  ' })
    await import('../../src/client/all.js')
    const submitHandler = emptySearchPage.searchForm.addEventListener.mock.calls
      .find(([event]) => event === 'submit')[1]
    submitHandler({ preventDefault: jest.fn() })

    expect(globalThis.window.fetch).toHaveBeenCalledWith(
      '/submission-04-tests/results?searchTerm=&advice=no',
      { headers: { Accept: 'text/html' } }
    )
    expect(emptySearchPage.results.replaceChildren).toHaveBeenCalledWith()
    expect(emptySearchPage.results.setAttribute).toHaveBeenCalledWith('aria-busy', 'false')
    expect(emptySearchPage.continueSearchTermInput.value).toBe('')

    jest.resetModules()
    jest.clearAllMocks()
    globalThis.window = { MutationObserver: mutationObserver }
    const invalidFragmentPage = createSearchPage({ updatedResults: null })
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {})
    await import('../../src/client/all.js')
    const invalidSubmitHandler = invalidFragmentPage.searchForm.addEventListener.mock.calls
      .find(([event]) => event === 'submit')[1]
    invalidSubmitHandler({ preventDefault: jest.fn() })
    await new Promise((resolve) => setImmediate(resolve))

    expect(invalidFragmentPage.results.replaceChildren).toHaveBeenCalledWith(
      expect.objectContaining({
        className: 'govuk-error-message',
        textContent: 'Tests could not be loaded. Please try again later or contact ADTS.'
      })
    )
    expect(logError).toHaveBeenCalledWith(
      'Error searching tests:',
      'Test search returned an invalid response'
    )
    logError.mockRestore()
  })

  test('loads advisor recommendations and updates available sample types', async () => {
    const swabOption = { dataset: { sampleTypeOption: 'Swab' } }
    const bloodOption = { dataset: { sampleTypeOption: 'Blood' } }
    const updatedResults = createSearchResults([swabOption, bloodOption])
    const page = createSearchPage({ mode: 'advisor', updatedResults })
    await import('../../src/client/all.js')

    const submitHandler = page.advisorForm.addEventListener.mock.calls
      .find(([event]) => event === 'submit')[1]
    submitHandler({ preventDefault: jest.fn() })
    await new Promise((resolve) => setImmediate(resolve))

    expect(globalThis.window.fetch).toHaveBeenCalledWith(
      '/submission-04-tests/results?advice=yes&clinicalCategory=ENTERIC&sampleType=Swab',
      { headers: { Accept: 'text/html' } }
    )
    expect(page.advisorSampleType.replaceChildren).toHaveBeenCalledWith(
      expect.objectContaining({ textContent: 'All sample types', value: '' })
    )
    expect(page.advisorSampleType.add).toHaveBeenCalledTimes(2)
    expect(page.advisorSampleType.value).toBe('Swab')
    expect(page.results.replaceWith).toHaveBeenCalledWith(updatedResults)
    expect(updatedResults.setAttribute).toHaveBeenCalledWith('aria-busy', 'false')

    page.advisorCategory.value = 'RESPIRATORY'
    page.advisorSampleType.value = 'Blood'
    page.continueForm.addEventListener.mock.calls[0][1]()
    expect(page.continueClinicalCategoryInput.value).toBe('RESPIRATORY')
    expect(page.continueSampleTypeInput.value).toBe('Blood')
  })

  test('clears advisor results without a category and shows a fetch error', async () => {
    const emptyCategoryPage = createSearchPage({ mode: 'advisor', category: '' })
    await import('../../src/client/all.js')
    const submitHandler = emptyCategoryPage.advisorForm.addEventListener.mock.calls
      .find(([event]) => event === 'submit')[1]
    submitHandler({ preventDefault: jest.fn() })

    expect(globalThis.window.fetch).not.toHaveBeenCalled()
    expect(emptyCategoryPage.results.replaceChildren).toHaveBeenCalledWith()
    expect(emptyCategoryPage.results.setAttribute).toHaveBeenCalledWith('aria-busy', 'false')

    jest.resetModules()
    jest.clearAllMocks()
    globalThis.window = { MutationObserver: mutationObserver }
    const failedPage = createSearchPage({ mode: 'advisor' })
    globalThis.window.fetch.mockRejectedValue(new Error('offline'))
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {})
    await import('../../src/client/all.js')
    const failedSubmitHandler = failedPage.advisorForm.addEventListener.mock.calls
      .find(([event]) => event === 'submit')[1]
    failedSubmitHandler({ preventDefault: jest.fn() })
    await new Promise((resolve) => setImmediate(resolve))

    expect(failedPage.results.replaceChildren).toHaveBeenCalledWith(
      expect.objectContaining({
        className: 'govuk-error-message',
        textContent: 'Tests could not be loaded. Please try again later or contact ADTS.'
      })
    )
    expect(logError).toHaveBeenCalledWith('Error loading recommendations:', 'offline')
    logError.mockRestore()
  })
})
