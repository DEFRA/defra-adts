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

const defaultContext = {
  clientSummary: {
    name: 'Acme Farm',
    address: '1 Test Lane, Teston, ZZ1 1ZZ',
    cph: '12/345/6789'
  },
  speciesOptions: [
    { value: '', text: 'Select a species', selected: true },
    { value: 'Cattle', text: 'Cattle', selected: false },
    { value: 'Chicken', text: 'Chicken', selected: false }
  ],
  selectedSpecies: '',
  errors: {},
  saveError: '',
  clientSummaryError: false,
  speciesListUnavailable: false,
  submissionFormState: {}
}

const renderPage = (overrides = {}) => {
  const html = templateEnvironment.render('submission-species.njk', {
    ...defaultContext,
    ...overrides
  })
  const page = document.implementation.createHTMLDocument()

  page.open()
  page.write(html)
  page.close()

  return page
}

const errorState = {
  errors: { species: 'Select a species' }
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

describe('Species page accessibility', () => {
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

  it('has a single level one heading followed by a logical heading order', () => {
    const page = renderPage()
    const headings = [...page.querySelectorAll('main h1, main h2, main h3')]

    expect(page.querySelectorAll('h1')).toHaveLength(1)
    expect(headings[0].tagName).toBe('H1')
    expect(headings[0].textContent).toContain('2. Animal details')
    expect(headings.map((heading) => heading.tagName)).toEqual(['H1', 'H2'])
    expect(headings[1].textContent).toContain('Please note')
  })

  it('provides an accessible name for the species select and the continue button', () => {
    const page = renderPage()
    const select = page.querySelector('select#species')

    expect(page.querySelector('label[for="species"]')?.textContent).toContain('Species')
    expect(select?.getAttribute('name')).toBe('species')
    expect(select?.getAttribute('aria-describedby')).toBeNull()
    expect([...page.querySelectorAll('button')].some(
      (element) => element.textContent.trim() === 'Continue'
    )).toBe(true)
  })

  it('lists every species as a native option with a visible text label', () => {
    const page = renderPage()
    const options = [...page.querySelectorAll('select#species option')]

    expect(options.map((option) => option.textContent.trim()))
      .toEqual(['Select a species', 'Cattle', 'Chicken'])
    expect(options.every((option) => option.textContent.trim().length > 0)).toBe(true)
  })

  it('exposes the saved species as the default value for the autocomplete', () => {
    const page = renderPage({
      selectedSpecies: 'Cattle',
      speciesOptions: [
        { value: '', text: 'Select a species', selected: false },
        { value: 'Cattle', text: 'Cattle', selected: true }
      ]
    })

    expect(page.querySelector('select#species')?.getAttribute('data-default-value')).toBe('Cattle')
    expect(page.querySelector('select#species option[selected]')?.textContent).toBe('Cattle')
  })

  it('keeps controls in a logical keyboard focus order without positive tabindex values', () => {
    const page = renderPage()
    const focusableElements = getVisibleFocusableElements(page.body)
    const indexOf = (element) => focusableElements.indexOf(element)
    const backLink = page.querySelector('a.govuk-back-link')
    const select = page.querySelector('#species')
    const continueButton = [...page.querySelectorAll('button')]
      .find((element) => element.textContent.trim() === 'Continue')

    expect(focusableElements[0]).toBe(page.querySelector('a.govuk-skip-link'))
    expect(indexOf(backLink)).toBeLessThan(indexOf(select))
    expect(indexOf(select)).toBeLessThan(indexOf(continueButton))
    expect([...page.querySelectorAll('[tabindex]')].filter((element) => element.tabIndex > 0))
      .toHaveLength(0)
  })

  it('provides a back link with an accessible name that points to the previous step', () => {
    const page = renderPage()
    const backLink = page.querySelector('a.govuk-back-link')

    expect(backLink?.textContent.trim()).toBe('Back')
    expect(backLink?.getAttribute('href')).toBe('/submission-01-client-details')
  })

  it('presents the client summary as a description list with terms and details', () => {
    const page = renderPage()
    const terms = [...page.querySelectorAll('dl dt')].map((element) => element.textContent.trim())
    const details = [...page.querySelectorAll('dl dd')].map((element) => element.textContent.trim())

    expect(terms).toEqual(['Client', 'Address', 'CPH number'])
    expect(details).toEqual(['Acme Farm', '1 Test Lane, Teston, ZZ1 1ZZ', '12/345/6789'])
  })

  it('associates the validation error with the summary, the field, and the page title', () => {
    const page = renderPage(errorState)
    const errorSummary = page.querySelector('.govuk-error-summary')
    const select = page.querySelector('#species')

    expect(page.title).toMatch(/^Error:/)
    expect(errorSummary?.querySelector('[role="alert"] h2')?.textContent).toContain('There is a problem')
    expect(errorSummary?.querySelector('a[href="#species"]')?.textContent).toContain('Select a species')
    expect(page.querySelector('#species-error')?.textContent).toContain('Select a species')
    expect(page.querySelector('#species-error')?.textContent).toContain('Error:')
    expect(select?.getAttribute('aria-describedby')).toContain('species-error')
    expect(page.querySelector('.govuk-form-group--error')).not.toBeNull()
  })

  it('places the error summary before the page heading and its link target exists', () => {
    const page = renderPage(errorState)
    const summary = page.querySelector('.govuk-error-summary')
    const heading = page.querySelector('main h1')
    const targetId = summary.querySelector('a').getAttribute('href').slice(1)

    expect(summary.compareDocumentPosition(heading) & 4).toBeTruthy()
    expect(page.getElementById(targetId)).not.toBeNull()
  })

  it('exposes an important save error in a named notification region', () => {
    const page = renderPage({ saveError: 'We could not save your draft.' })
    const notification = page.querySelector('.govuk-notification-banner')
    const headingId = notification?.getAttribute('aria-labelledby')

    expect(page.title).toMatch(/^Error:/)
    expect(notification?.getAttribute('role')).toBe('region')
    expect(page.getElementById(headingId)?.textContent.trim()).toBe('Important')
    expect(notification?.textContent).toContain('We could not save your draft.')
  })

  it('exposes a client summary load error in a named notification region', () => {
    const page = renderPage({ clientSummaryError: true })
    const notification = page.querySelector('.govuk-notification-banner')
    const headingId = notification?.getAttribute('aria-labelledby')

    expect(page.title).toMatch(/^Error:/)
    expect(notification?.getAttribute('role')).toBe('region')
    expect(page.getElementById(headingId)?.textContent.trim()).toBe('Important')
    expect(notification?.textContent).toContain('Client details could not be loaded')
  })

  it('announces the unavailable species list with visually hidden warning text', () => {
    const page = renderPage({ speciesListUnavailable: true })
    const warning = page.querySelector('.govuk-warning-text')

    expect(warning?.querySelector('.govuk-warning-text__icon')?.getAttribute('aria-hidden')).toBe('true')
    expect(warning?.querySelector('.govuk-visually-hidden')?.textContent).toBe('Warning')
    expect(warning?.textContent).toContain('The list of species could not be loaded')
  })

  it('does not rely on colour alone to convey errors', () => {
    const page = renderPage(errorState)

    expect(page.querySelector('#species-error .govuk-visually-hidden')?.textContent).toContain('Error:')
    expect(page.querySelector('.govuk-error-summary__title')?.textContent).toContain('There is a problem')
  })

  it('loads the autocomplete script and styles needed for the enhanced select', () => {
    const page = renderPage()

    expect(page.querySelector('link[href="/assets/css/accessible-autocomplete.min.css"]')).not.toBeNull()
    expect(page.querySelector('script[type="module"][src="/assets/js/all.js"]')).not.toBeNull()
    expect(page.querySelector('select#species')).not.toBeNull()
  })

  it('has no axe violations in the main content for default, selected, error, and failure states', async () => {
    const states = [
      renderPage(),
      renderPage({ selectedSpecies: 'Cattle' }),
      renderPage(errorState),
      renderPage({ saveError: 'We could not save your draft.' }),
      renderPage({ clientSummaryError: true }),
      renderPage({ speciesListUnavailable: true, speciesOptions: [] })
    ]

    for (const page of states) {
      expect(await axe(page.querySelector('main'))).toHaveNoViolations()
    }
  })
})
