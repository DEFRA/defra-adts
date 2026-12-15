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

const defaultValues = {
  day: '',
  month: '',
  year: '',
  contactedAboutSameCase: '',
  previousSubmissionReference: '',
  contactMethods: [],
  clinicalSigns: [],
  writtenHistory: '',
  clinicalSignDurationId: '',
  herdTotal: '',
  herdBreedingTotal: '',
  herdAffectedTotal: '',
  herdAffectedIncDead: '',
  herdDeadTotal: ''
}

const defaultContext = {
  submissionFormState: { formData: { submissionType: 'sick' } },
  clientSummary: {
    name: 'Acme Farm',
    address: '1 Test Lane, Teston, ZZ1 1ZZ',
    cph: '12/345/6789'
  },
  clientSummaryError: false,
  submissionReferencesError: false,
  clinicalSignsError: false,
  saveError: '',
  values: defaultValues,
  errors: {},
  errorList: [],
  isSick: true,
  durationItems: [
    { value: '0_3', text: '0 - 3 days', checked: false },
    { value: '4_14', text: '4 days - 2 weeks', checked: false }
  ],
  clinicalSignOptions: [
    { value: 'AB_FAEC', text: 'Abnormal faeces', checked: false },
    { value: 'EGG_DROP', text: 'Egg drop', checked: false }
  ],
  submissionReferenceItems: [
    { value: '', text: 'Start typing a submission reference', selected: true },
    { value: 'ADTS-123', text: 'ADTS-123', selected: false }
  ]
}

const renderPage = (overrides = {}) => {
  const values = { ...defaultValues, ...overrides.values }
  const references = overrides.submissionReferenceItems ?? defaultContext.submissionReferenceItems
  const html = templateEnvironment.render('submission-clinical-history.njk', {
    ...defaultContext,
    ...overrides,
    values,
    submissionReferenceItems: references.map((item) => ({
      ...item,
      selected: item.value === values.previousSubmissionReference
    })),
    errors: { ...defaultContext.errors, ...overrides.errors }
  })
  const page = document.implementation.createHTMLDocument()

  page.open()
  page.write(html)
  page.close()

  return page
}

describe('Clinical history page accessibility', () => {
  it('provides a page title, current progress step, and named form controls', () => {
    const page = renderPage()

    expect(page.title).toBe('Clinical history – ADTS')
    expect(page.querySelector('a.govuk-skip-link')?.getAttribute('href')).toBe('#main-content')
    expect(page.querySelector('#main-content')?.tagName).toBe('MAIN')
    expect(page.querySelector('[aria-current="step"]')?.textContent).toContain('Clinical history')
    expect(page.querySelector('fieldset legend')?.textContent).toContain('Date the sample was taken')
    expect(page.querySelector('label[for="sampleTakenDate-day"]')?.textContent).toContain('Day')
    expect(page.querySelector('label[for="writtenHistory"]')?.textContent)
      .toContain('Written clinical history')
    expect(page.querySelector('form[action="/submission-03-clinical-history"] button[type="submit"]')
      ?.textContent).toContain('Continue')
  })

  it('associates the sample date error with the summary and date input', () => {
    const errorText = 'Enter a real date for when the sample was taken'
    const page = renderPage({
      values: { day: '31', month: '2', year: '2025' },
      errors: { sampleTakenDate: errorText },
      errorList: [{ text: errorText, href: '#sampleTakenDate-day' }]
    })
    const errorSummary = page.querySelector('.govuk-error-summary')
    const dateFieldset = page.querySelector('fieldset[aria-describedby*="sampleTakenDate-error"]')

    expect(page.title).toMatch(/^Error:/)
    expect(errorSummary?.querySelector('a[href="#sampleTakenDate-day"]')?.textContent).toContain(errorText)
    expect(page.querySelector('#sampleTakenDate-error')?.textContent).toContain(errorText)
    expect(dateFieldset).not.toBeNull()
  })

  it('keeps conditional same-case controls hidden until Yes is selected', () => {
    const hiddenPage = renderPage()
    const revealedPage = renderPage({
      values: {
        contactedAboutSameCase: 'yes',
        previousSubmissionReference: 'ADTS-123',
        contactMethods: ['phone']
      }
    })

    expect(hiddenPage.querySelector('#previous-submission-reference')?.hasAttribute('hidden')).toBe(true)
    expect(revealedPage.querySelector('#previous-submission-reference')?.hasAttribute('hidden')).toBe(false)
    expect(revealedPage.querySelector('#previousSubmissionReference option[selected]')?.value).toBe('ADTS-123')
    expect(revealedPage.querySelector('input[name="contactMethods"][value="phone"]')?.checked).toBe(true)
  })

  it('has no WCAG 2.2 AA axe violations in default, conditional, and validation states', async () => {
    const errorText = 'Select how you got in touch'
    const states = [
      renderPage(),
      renderPage({
        values: { contactedAboutSameCase: 'yes', previousSubmissionReference: 'ADTS-123' }
      }),
      renderPage({
        values: { contactedAboutSameCase: 'yes' },
        errors: { contactMethods: errorText },
        errorList: [{ text: errorText, href: '#contactMethod' }]
      })
    ]

    for (const page of states) {
      expect(await axe(page.querySelector('main'))).toHaveNoViolations()
    }
  })
})
