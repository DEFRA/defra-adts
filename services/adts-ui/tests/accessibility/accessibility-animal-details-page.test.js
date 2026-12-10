/**
 * @jest-environment jsdom
 */

import { describe, expect, it } from '@jest/globals'
import jestAxe from 'jest-axe'
import nunjucks from 'nunjucks'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const { configureAxe, toHaveNoViolations } = jestAxe
expect.extend(toHaveNoViolations)

const axe = configureAxe({
  runOnly: {
    type: 'tag',
    values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
  }
})

const testDirectory = path.dirname(fileURLToPath(import.meta.url))
const templateEnvironment = nunjucks.configure(
  [
    path.resolve(testDirectory, '../../src/views'),
    path.resolve(testDirectory, '../../node_modules/govuk-frontend/dist')
  ],
  { autoescape: true, throwOnUndefined: false }
)

const ageCategories = (selected = '') => [
  { value: 'neonatal', text: 'Neonatal (1 week old or less)', checked: selected === 'neonatal' },
  { value: 'pre-weaned', text: 'Pre weaned', checked: selected === 'pre-weaned' },
  { value: 'post-weaned', text: 'Post weaned', checked: selected === 'post-weaned' },
  { value: 'adult', text: 'Adult', checked: selected === 'adult' },
  { value: 'unknown', text: 'Unknown', checked: selected === 'unknown', attributes: { 'data-age-detail-excluded': 'true' } },
  { value: 'does-not-apply', text: "Doesn't apply", checked: selected === 'does-not-apply', attributes: { 'data-age-detail-excluded': 'true' } }
]

const defaultValues = {
  ageCategory: '',
  age: '',
  ageIndicator: '',
  isEstimate: false,
  purpose: '',
  keepingType: '',
  breed: '',
  sex: '',
  organicAccreditation: '',
  numberOfAnimals: 1,
  animalIds: ['']
}

const defaultContext = {
  clientSummary: {
    name: 'Acme Farm',
    address: '1 Test Lane, Teston, ZZ1 1ZZ',
    cph: '12/345/6789'
  },
  submissionFormState: {},
  species: 'Cattle',
  speciesPageUrl: '/submission-02-species',
  animalDetailsUnavailable: false,
  clientSummaryError: false,
  saveError: '',
  values: defaultValues,
  errors: {},
  breedItems: [
    { value: '', text: 'Select a breed', selected: true },
    { value: 'HOLSTEIN', text: 'Holstein', selected: false }
  ],
  ageCategoryItems: ageCategories(),
  showAgeDetails: true,
  ageIndicatorItems: [
    { value: '', text: 'Select an age indicator', selected: true },
    { value: 'DAYS', text: 'Days', selected: false },
    { value: 'MONTHS', text: 'Months', selected: false }
  ],
  ageError: '',
  ageIndicatorError: '',
  purposeItems: [
    { value: 'dairy', text: 'Dairy', checked: false },
    { value: 'suckler', text: 'Suckler', checked: false }
  ],
  keepingTypeItems: [
    { value: 'housed', text: 'Housed', checked: false },
    { value: 'outdoor', text: 'Outdoor', checked: false }
  ],
  sexItems: [
    { value: 'female', text: 'Female', checked: false },
    { value: 'male', text: 'Male', checked: false }
  ],
  showOrganicAccreditation: true,
  organicItems: [
    { value: 'yes', text: 'Yes', checked: false },
    { value: 'no', text: 'No', checked: false }
  ],
  numberOfAnimalsItems: Array.from({ length: 10 }, (_, index) => ({
    value: String(index + 1),
    text: String(index + 1),
    selected: index === 0
  })),
  animalIdInputs: [{ id: 'animalId1', index: 1, value: '', error: '' }]
}

const renderPage = (overrides = {}) => {
  const context = {
    ...defaultContext,
    ...overrides,
    values: { ...defaultValues, ...overrides.values },
    errors: { ...defaultContext.errors, ...overrides.errors }
  }
  const html = templateEnvironment.render('submission-animal-details.njk', context)
  const page = document.implementation.createHTMLDocument()

  page.open()
  page.write(html)
  page.close()

  return page
}

const getVisibleFocusableElements = (container) =>
  [...container.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]'
  )].filter((element) =>
    element.tabIndex >= 0 &&
    !element.closest('[hidden]') &&
    !element.closest('[aria-hidden="true"]') &&
    !element.closest('footer')
  )

describe('Animal details page accessibility', () => {
  it('declares the page language and a descriptive title', () => {
    const page = renderPage()

    expect(page.documentElement.getAttribute('lang')).toBe('en')
    expect(page.title).toBe('Animal details – ADTS')
  })

  it('provides a skip link, clear landmarks, and a current submission step', () => {
    const page = renderPage()

    expect(page.querySelector('a.govuk-skip-link')?.getAttribute('href')).toBe('#main-content')
    expect(page.querySelector('#main-content')?.tagName).toBe('MAIN')
    expect(page.querySelector('nav[aria-label="Submission progress"]')).not.toBeNull()
    expect(page.querySelector('[aria-current="step"]')?.textContent).toContain('Animal details')
    expect(page.querySelectorAll('[aria-current="step"]')).toHaveLength(1)
  })

  it('has a single level one heading and a logical heading order', () => {
    const page = renderPage()
    const headings = [...page.querySelectorAll('main h1, main h2, main h3')]

    expect(page.querySelectorAll('h1')).toHaveLength(1)
    expect(headings.map((heading) => heading.tagName)).toEqual(['H1', 'H2', 'H2'])
    expect(headings[0].textContent).toContain('2. Animal details')
    expect(headings[1].textContent).toContain('Age detail (optional)')
    expect(headings[2].textContent).toContain('Please note')
  })

  it('provides accessible names and semantic groups for animal details', () => {
    const page = renderPage()

    expect(page.querySelector('label[for="breed"]')?.textContent).toContain('Breed')
    expect(page.querySelector('label[for="numberOfAnimals"]')?.textContent).toContain('Number of animals')
    expect(page.querySelector('label[for="animalId1"]')?.textContent).toContain('Animal 1')
    expect(page.querySelector('fieldset#animal-ids legend')?.textContent).toContain('Enter IDs')
    expect(page.querySelector('label[for="age"]')?.textContent).toContain('Age')
    expect(page.querySelector('label[for="ageIndicator"]')?.textContent).toContain('Age Indicator')
    expect([...page.querySelectorAll('fieldset legend')].map((legend) => legend.textContent.trim()))
      .toEqual([
        'Enter IDs, eg ear tag number (optional).',
        'Sex (optional)',
        'Age category',
        'Is the farm accredited organic? (optional)',
        'Purpose',
        'Where are they kept? (optional)'
      ])
    expect([...page.querySelectorAll('button')].some(
      (element) => element.textContent.trim() === 'Continue'
    )).toBe(true)
  })

  it('presents the species and client summary with meaningful text and links', () => {
    const page = renderPage()
    const terms = [...page.querySelectorAll('dl dt')].map((element) => element.textContent.trim())
    const details = [...page.querySelectorAll('dl dd')].map((element) => element.textContent.trim())

    expect(page.querySelector('p > strong')?.textContent).toBe('Cattle')
    expect(page.querySelector('a.govuk-back-link')?.textContent.trim()).toBe('Back')
    expect(page.querySelector('a.govuk-back-link')?.getAttribute('href')).toBe('/submission-02-species')
    expect(page.querySelector('a[href="/submission-02-species"]:not(.govuk-back-link)')
      ?.textContent).toContain('Change')
    expect(terms).toEqual(['Client', 'Address', 'CPH number'])
    expect(details).toEqual(['Acme Farm', '1 Test Lane, Teston, ZZ1 1ZZ', '12/345/6789'])
  })

  it('keeps controls in a logical keyboard focus order without positive tabindex values', () => {
    const page = renderPage()
    const focusableElements = getVisibleFocusableElements(page.body)
    const indexOf = (element) => focusableElements.indexOf(element)
    const skipLink = page.querySelector('a.govuk-skip-link')
    const backLink = page.querySelector('a.govuk-back-link')
    const breed = page.querySelector('#breed')
    const animalCount = page.querySelector('#numberOfAnimals')
    const animalId = page.querySelector('#animalId1')
    const age = page.querySelector('#age')
    const continueButton = [...page.querySelectorAll('button')]
      .find((element) => element.textContent.trim() === 'Continue')

    expect(focusableElements[0]).toBe(skipLink)
    expect(indexOf(backLink)).toBeLessThan(indexOf(breed))
    expect(indexOf(breed)).toBeLessThan(indexOf(animalCount))
    expect(indexOf(animalCount)).toBeLessThan(indexOf(animalId))
    expect(indexOf(animalId)).toBeLessThan(indexOf(age))
    expect(indexOf(age)).toBeLessThan(indexOf(continueButton))
    expect([...page.querySelectorAll('[tabindex]')].filter((element) => element.tabIndex > 0))
      .toHaveLength(0)
  })

  it('keeps hidden age details out of the keyboard focus order for excluded age categories', () => {
    const page = renderPage({
      values: { ageCategory: 'unknown' },
      ageCategoryItems: ageCategories('unknown'),
      showAgeDetails: false
    })
    const focusableElements = getVisibleFocusableElements(page.body)

    expect(page.getElementById('age-detail').hasAttribute('hidden')).toBe(true)
    expect(page.querySelector('input[name="ageCategory"]:checked')?.value).toBe('unknown')
    expect(focusableElements.some((element) => ['age', 'ageIndicator', 'isEstimate'].includes(element.id)))
      .toBe(false)
  })

  it('associates validation errors with the summary, relevant fields, and page title', () => {
    const ageError = 'Enter an age of 0 or more'
    const animalIdError = 'Animal 1 ID must be 50 characters or fewer'
    const page = renderPage({
      errors: { age: ageError, animalId1: animalIdError },
      ageError,
      values: { age: '-1', ageIndicator: 'DAYS' },
      animalIdInputs: [{ id: 'animalId1', index: 1, value: 'x'.repeat(51), error: animalIdError }]
    })
    const errorSummary = page.querySelector('.govuk-error-summary')
    const ageInput = page.querySelector('#age')
    const animalIdInput = page.querySelector('#animalId1')

    expect(page.title).toMatch(/^Error:/)
    expect(errorSummary?.querySelector('[role="alert"] h2')?.textContent).toContain('There is a problem')
    expect(errorSummary?.querySelector('a[href="#age"]')?.textContent).toContain(ageError)
    expect(errorSummary?.querySelector('a[href="#animalId1"]')?.textContent).toContain(animalIdError)
    expect(page.querySelector('#age-error')?.textContent).toContain(ageError)
    expect(ageInput?.getAttribute('aria-describedby')).toContain('age-error')
    expect(page.querySelector('#animalId1-error')?.textContent).toContain(animalIdError)
    expect(animalIdInput?.getAttribute('aria-describedby')).toContain('animalId1-error')
  })

  it('exposes service failures in named notification regions', () => {
    const saveErrorPage = renderPage({ saveError: 'The draft could not be saved.' })
    const unavailablePage = renderPage({ animalDetailsUnavailable: true })

    for (const [page, message] of [
      [saveErrorPage, 'The draft could not be saved.'],
      [unavailablePage, 'The animal details for this species could not be loaded']
    ]) {
      const notification = page.querySelector('.govuk-notification-banner')
      const headingId = notification?.getAttribute('aria-labelledby')

      expect(page.title).toMatch(/^Error:/)
      expect(notification?.getAttribute('role')).toBe('region')
      expect(page.getElementById(headingId)?.textContent.trim()).toBe('Important')
      expect(notification?.textContent).toContain(message)
    }

    expect(unavailablePage.querySelector('form[action="/submission-02-animal-details"]')).toBeNull()
  })

  it('has no axe violations in default, hidden-age, validation, and failure states', async () => {
    const states = [
      renderPage(),
      renderPage({
        values: { ageCategory: 'unknown' },
        ageCategoryItems: ageCategories('unknown'),
        showAgeDetails: false
      }),
      renderPage({
        errors: { age: 'Enter an age of 0 or more' },
        ageError: 'Enter an age of 0 or more',
        values: { age: '-1', ageIndicator: 'DAYS' }
      }),
      renderPage({ saveError: 'The draft could not be saved.' }),
      renderPage({ clientSummaryError: true }),
      renderPage({ animalDetailsUnavailable: true })
    ]

    for (const page of states) {
      expect(await axe(page.querySelector('main'))).toHaveNoViolations()
    }
  })
})
