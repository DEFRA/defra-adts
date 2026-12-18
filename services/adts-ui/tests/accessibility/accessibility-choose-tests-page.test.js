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

const product = {
  productId: 'PC0385',
  name: 'Bov.Resp.Dis. Serol. Package B',
  formattedPrice: '76.20',
  productType: 'Package',
  sampleTypes: [{ sampleName: 'Serum' }]
}

const defaultContext = {
  submissionFormState: {
    displayReference: 'ADTS-123',
    formData: { submissionType: 'sick' }
  },
  clientSummary: {
    name: 'Acme Farm',
    address: '1 Test Lane, Teston, ZZ1 1ZZ',
    cph: '12/345/6789'
  },
  clientSummaryError: false,
  searchError: false,
  saveError: '',
  successMessage: '',
  errors: {},
  errorList: [],
  advice: 'no',
  searchTerm: '',
  results: [],
  hasSearched: false,
  mode: 'manual',
  clinicalCategory: '',
  sampleType: '',
  sampleTypeOptions: [],
  advisorContext: {
    speciesGroup: 'Cattle',
    categories: [{ value: 'RESPIRATORY', label: 'Respiratory' }]
  },
  advisorUnavailable: false,
  basket: [],
  basketSummary: { totalItems: 0, totalCost: '0.00' }
}

const renderPage = (overrides = {}) => {
  const html = templateEnvironment.render('submission-tests.njk', {
    ...defaultContext,
    ...overrides
  })
  const page = document.implementation.createHTMLDocument()

  page.open()
  page.write(html)
  page.close()

  return page
}

const manualResultsState = {
  advice: 'no',
  mode: 'manual',
  searchTerm: 'PC0385',
  hasSearched: true,
  results: [product]
}

const advisorResultsState = {
  advice: 'yes',
  mode: 'advisor',
  clinicalCategory: 'RESPIRATORY',
  sampleType: 'Serum',
  sampleTypeOptions: ['Serum'],
  hasSearched: true,
  results: [product]
}

describe('Choose tests page accessibility', () => {
  it('provides a page title, current progress step, named controls, and an empty basket summary', () => {
    const page = renderPage()

    expect(page.title).toBe('Choose tests – ADTS')
    expect(page.querySelector('a.govuk-skip-link')?.getAttribute('href')).toBe('#main-content')
    expect(page.querySelector('#main-content')?.tagName).toBe('MAIN')
    expect(page.querySelector('[aria-current="step"]')?.textContent).toContain('Choose tests')
    expect(page.querySelector('fieldset legend')?.textContent)
      .toContain('Do you need advice choosing tests?')
    expect(page.querySelector('label[for="searchTerm"]')?.textContent)
      .toContain('Enter any terms related to the tests you need')
    expect(page.querySelector('[data-test-continue-form] button[type="submit"]')
      ?.textContent.trim()).toBe('Continue')
    expect(page.querySelector('.app-basket-summary__list')?.textContent).toContain('Total items')
    expect(page.querySelector('.app-basket-summary__list')?.textContent).toContain('£0.00')
  })

  it('shows the PC0385 manual result with a named add-to-basket action', () => {
    const page = renderPage(manualResultsState)
    const results = page.querySelector('#test-results')

    expect(results?.getAttribute('aria-live')).toBe('polite')
    expect(results?.querySelector('h3')?.textContent).toContain(product.name)
    expect(results?.querySelector('button[type="submit"]')?.textContent.trim())
      .toBe('Add PC0385 to basket')
  })

  it('shows labeled advisor filters and the matching recommendation', () => {
    const page = renderPage(advisorResultsState)
    const results = page.querySelector('#test-results')

    expect(page.querySelector('label[for="clinicalCategory"]')?.textContent)
      .toBe('Clinical sign or disease category')
    expect(page.querySelector('label[for="sampleType"]')?.textContent)
      .toBe('Filter by sample type')
    expect(page.querySelector('#sampleType option[selected]')?.textContent).toBe('Serum')
    expect(results?.querySelector('h3')?.textContent).toContain(product.name)
    expect(results?.querySelector('button[type="submit"]')?.textContent.trim())
      .toBe('Add PC0385 to basket')
  })

  it('links the empty-basket validation error to the results region', () => {
    const errorText = 'Please add at least one test to the basket'
    const page = renderPage({ errors: { basket: errorText } })
    const errorSummary = page.querySelector('.govuk-error-summary')

    expect(page.title).toMatch(/^Error:/)
    expect(errorSummary?.querySelector('h2')?.textContent).toContain('There is a problem')
    expect(errorSummary?.querySelector('a[href="#test-results"]')?.textContent).toContain(errorText)
    expect(page.querySelector('#test-results')).not.toBeNull()
  })

  it('has no WCAG 2.2 AA axe violations in default, results, advisor, and validation states', async () => {
    const errorText = 'Please add at least one test to the basket'
    const states = [
      renderPage(),
      renderPage(manualResultsState),
      renderPage(advisorResultsState),
      renderPage({ errors: { basket: errorText } })
    ]

    for (const page of states) {
      expect(await axe(page.querySelector('main'))).toHaveNoViolations()
    }
  })
})
