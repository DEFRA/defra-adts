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

const formatPrice = (pence) => new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP'
}).format(pence / 100)

const buildAnimal = (index, overrides = {}) => ({
  index,
  sampleNumber: String(index + 1).padStart(3, '0'),
  animalId: String(index + 1).padStart(3, '0'),
  sampleId: '',
  poolGroupId: '',
  ...overrides
})

const buildItem = (overrides = {}) => {
  const base = {
    productId: 'TC0331',
    name: 'Brachyspira culture',
    code: 'TC0331',
    productType: 'Culture',
    maximumTurnaround: 7,
    averageTurnaround: 5,
    index: 0,
    sampleTypes: [
      { value: 'CAECAL', label: 'Caecal Contents', isPooled: true },
      { value: 'FAECES', label: 'Faeces', isPooled: false }
    ],
    selectedSampleType: '',
    selectedSampleTypeName: undefined,
    hasPooledSampleType: false,
    pricePence: 3720,
    quantity: 1
  }
  const merged = { ...base, ...overrides }
  const animals = overrides.animals ?? Array.from(
    { length: merged.quantity },
    (_, animalIndex) => buildAnimal(animalIndex)
  )

  return {
    ...merged,
    price: formatPrice(merged.pricePence),
    animals
  }
}

const singleSampleTypeItem = (overrides = {}) => buildItem({
  productId: 'TC0452',
  name: 'Salmonella test',
  code: 'TC0452',
  productType: '',
  maximumTurnaround: undefined,
  averageTurnaround: undefined,
  index: 1,
  sampleTypes: [{ value: 'FAECES', label: 'Faeces', isPooled: false }],
  selectedSampleType: 'FAECES',
  selectedSampleTypeName: 'Faeces',
  hasPooledSampleType: false,
  pricePence: 1010,
  ...overrides
})

const buildBasket = (items) => {
  const itemCount = items.reduce((total, item) => total + item.quantity, 0)
  const subtotalPence = items.reduce(
    (total, item) => total + (item.pricePence * item.quantity),
    0
  )
  const vatPence = Math.round(subtotalPence * 0.2)

  return {
    items,
    itemCount,
    subtotal: formatPrice(subtotalPence),
    vat: formatPrice(vatPence),
    total: formatPrice(subtotalPence + vatPence)
  }
}

const defaultContext = {
  submissionFormState: { displayReference: 'ADTS-123' },
  clientSummary: {
    name: 'Acme Farm',
    address: '1 Test Lane, Teston, ZZ1 1ZZ',
    cph: '12/345/6789'
  },
  clientSummaryError: false,
  addMoreTestsUrl: '/submission-04-tests',
  basket: buildBasket([buildItem(), singleSampleTypeItem()]),
  basketError: false,
  errors: [],
  saveError: ''
}

const renderPage = (overrides = {}) => {
  const context = { ...defaultContext, ...overrides }
  const html = templateEnvironment.render('submission-basket.njk', context)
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

describe('Basket page accessibility', () => {
  it('declares the page language and a descriptive title', () => {
    const page = renderPage()

    expect(page.documentElement.getAttribute('lang')).toBe('en')
    expect(page.title).toBe('Your basket – ADTS')
  })

  it('provides a skip link, clear landmarks, and a current submission step', () => {
    const page = renderPage()

    expect(page.querySelector('a.govuk-skip-link')?.getAttribute('href')).toBe('#main-content')
    expect(page.querySelector('#main-content')?.tagName).toBe('MAIN')
    expect(page.querySelector('nav[aria-label="Submission progress"]')).not.toBeNull()
    expect(page.querySelector('[aria-current="step"]')?.textContent).toContain('Your basket')
    expect(page.querySelectorAll('[aria-current="step"]')).toHaveLength(1)
  })

  it('has a single level one heading and a logical heading order', () => {
    const page = renderPage()
    const headings = [...page.querySelectorAll('main h1, main h2, main h3')]

    expect(page.querySelectorAll('h1')).toHaveLength(1)
    expect(headings.map((heading) => heading.tagName)).toEqual(['H1', 'H2', 'H2', 'H2'])
    expect(headings[0].textContent).toContain('5. Your basket')
    expect(headings[1].textContent).toContain('Brachyspira culture')
    expect(headings[2].textContent).toContain('Salmonella test')
    expect(headings[3].textContent).toContain('Please note')
  })

  it('provides accessible names for the basket table, inputs, and actions', () => {
    const page = renderPage()

    expect(page.querySelector('caption')?.textContent).toContain('Tests selected and sample details')
    const headers = [...page.querySelectorAll('th[scope="col"]')].map((header) => header.textContent)
    expect(headers[0]).toContain('Tests selected')
    expect(headers[1]).toContain('Add sample ID')
    expect(headers[2]).toContain('Animal ID')
    expect(headers[3]).toContain('Pool group')
    expect(headers[4]).toContain('Price')

    expect(page.querySelector('label[for="sampleId-0-0"]')?.textContent)
      .toContain('Sample 001 for test TC0331')
    expect(page.querySelector('label[for="sampleType-0"]')?.textContent).toContain('Sample type')
    expect([...page.querySelectorAll('button.app-basket-remove')].map((button) => button.textContent.trim()))
      .toEqual(['Remove TC0331 from basket', 'Remove TC0452 from basket'])
    expect([...page.querySelectorAll('button')].some(
      (element) => element.textContent.trim() === 'Continue'
    )).toBe(true)
    expect(page.querySelector('a[href="/submission-04-tests"]:not(.govuk-back-link)')?.textContent)
      .toContain('Add another test')
  })

  it('presents the client summary and subtotal, VAT, and total', () => {
    const page = renderPage()
    const terms = [...page.querySelectorAll('dl dt')].map((element) => element.textContent.trim())
    const details = [...page.querySelectorAll('dl dd')].map((element) => element.textContent.trim())

    expect(page.querySelector('a.govuk-back-link')?.textContent.trim()).toBe('Back')
    expect(page.querySelector('a.govuk-back-link')?.getAttribute('href')).toBe('/submission-04-tests')
    expect(terms).toEqual(['Client', 'Address', 'CPH number'])
    expect(details).toEqual(['Acme Farm', '1 Test Lane, Teston, ZZ1 1ZZ', '12/345/6789'])
    expect(page.body.textContent).toContain('£37.20')
    expect(page.body.textContent).toContain('£10.10')
    expect(page.body.textContent).toContain('Subtotal (2 items): £47.30')
    expect(page.body.textContent).toContain('VAT: £9.46')
    expect(page.body.textContent).toContain('Total: £56.76')
  })

  it('keeps controls in a logical keyboard focus order without positive tabindex values', () => {
    const page = renderPage()
    const focusableElements = getVisibleFocusableElements(page.body)
    const indexOf = (element) => focusableElements.indexOf(element)
    const skipLink = page.querySelector('a.govuk-skip-link')
    const backLink = page.querySelector('a.govuk-back-link')
    const sampleTypeSelect = page.querySelector('#sampleType-0')
    const removeButtons = [...page.querySelectorAll('button.app-basket-remove')]
    const sampleId00 = page.querySelector('#sampleId-0-0')
    const sampleId10 = page.querySelector('#sampleId-1-0')
    const continueButton = [...page.querySelectorAll('button')]
      .find((element) => element.textContent.trim() === 'Continue')

    expect(focusableElements[0]).toBe(skipLink)
    expect(indexOf(backLink)).toBeLessThan(indexOf(sampleTypeSelect))
    expect(indexOf(sampleTypeSelect)).toBeLessThan(indexOf(removeButtons[0]))
    expect(indexOf(removeButtons[0])).toBeLessThan(indexOf(sampleId00))
    expect(indexOf(sampleId00)).toBeLessThan(indexOf(removeButtons[1]))
    expect(indexOf(removeButtons[1])).toBeLessThan(indexOf(sampleId10))
    expect(indexOf(sampleId10)).toBeLessThan(indexOf(continueButton))
    expect([...page.querySelectorAll('[tabindex]')].filter((element) => element.tabIndex > 0))
      .toHaveLength(0)
  })

  it('omits the sample type selector and shows a pool group input only for a selected pooled type', () => {
    const singleTypePage = renderPage({ basket: buildBasket([singleSampleTypeItem()]) })

    expect(singleTypePage.querySelector('#sampleType-1')).toBeNull()
    expect(singleTypePage.querySelector('input[name="sampleType1"][type="hidden"]')?.getAttribute('value'))
      .toBe('FAECES')
    const sampleTypeParagraph = [...singleTypePage.querySelectorAll('p')]
      .find((paragraph) => paragraph.querySelector('strong')?.textContent.trim() === 'Sample type')
    expect(sampleTypeParagraph?.textContent).toContain('Faeces')

    const unselectedPage = renderPage()
    expect(unselectedPage.querySelector('#poolGroup-0-0')).toBeNull()

    const pooledPage = renderPage({
      basket: buildBasket([
        buildItem({ selectedSampleType: 'CAECAL', selectedSampleTypeName: 'Caecal Contents', hasPooledSampleType: true }),
        singleSampleTypeItem()
      ])
    })
    expect(pooledPage.querySelector('label[for="poolGroup-0-0"]')?.textContent)
      .toContain('Pool group for test TC0331')
  })

  it('shows the empty-basket message and zero totals when the basket has no items', () => {
    const page = renderPage({ basket: buildBasket([]) })

    expect(page.querySelector('table')).toBeNull()
    expect(page.body.textContent).toContain('No tests in basket')
    expect(page.body.textContent).toContain('Subtotal (0 items): £0.00')
    expect(page.body.textContent).toContain('VAT: £0.00')
    expect(page.body.textContent).toContain('Total: £0.00')
  })

  it('associates a missing sample type error with the summary, select, and page title', () => {
    const errorText = 'Product TC0331 is in basket but no sample type is selected'
    const page = renderPage({
      basket: buildBasket([
        buildItem({ error: errorText }),
        singleSampleTypeItem()
      ]),
      errors: [{ text: errorText, href: '#sampleType-0', itemIndex: 0 }]
    })
    const errorSummary = page.querySelector('.govuk-error-summary')
    const select = page.querySelector('#sampleType-0')

    expect(page.title).toMatch(/^Error:/)
    expect(errorSummary?.querySelector('[role="alert"] h2')?.textContent).toContain('There is a problem')
    expect(errorSummary?.querySelector('a[href="#sampleType-0"]')?.textContent).toContain(errorText)
    expect(page.querySelector('#sampleType-0-error')?.textContent).toContain(errorText)
    expect(select?.getAttribute('aria-describedby')).toContain('sampleType-0-error')
    expect(select?.classList.contains('govuk-select--error')).toBe(true)
  })

  it('reports an empty-basket validation error when continuing without any tests', () => {
    const errorText = 'Add at least one test to your basket before continuing.'
    const page = renderPage({
      basket: buildBasket([]),
      errors: [{ text: errorText }]
    })
    const errorSummary = page.querySelector('.govuk-error-summary')

    expect(page.title).toMatch(/^Error:/)
    expect(errorSummary?.querySelector('[role="alert"] h2')?.textContent).toContain('There is a problem')
    expect(errorSummary?.textContent).toContain(errorText)
  })

  it('exposes service failures in named notification regions', () => {
    const clientSummaryErrorPage = renderPage({ clientSummaryError: true })
    const basketErrorPage = renderPage({
      basket: { error: 'The selected tests could not be loaded. Return to Choose tests and try again.' },
      basketError: 'The selected tests could not be loaded. Return to Choose tests and try again.'
    })
    const saveErrorPage = renderPage({ saveError: 'We could not save your draft. Try again.' })

    for (const [page, message] of [
      [clientSummaryErrorPage, 'Client details could not be loaded'],
      [basketErrorPage, 'The selected tests could not be loaded'],
      [saveErrorPage, 'We could not save your draft. Try again.']
    ]) {
      const notification = page.querySelector('.govuk-notification-banner')
      const headingId = notification?.getAttribute('aria-labelledby')

      expect(page.title).toMatch(/^Error:/)
      expect(notification?.getAttribute('role')).toBe('region')
      expect(page.getElementById(headingId)?.textContent.trim()).toBe('Important')
      expect(notification?.textContent).toContain(message)
    }
  })

  it('has no axe violations in default, empty, conditional-control, validation, and failure states', async () => {
    const errorText = 'Product TC0331 is in basket but no sample type is selected'
    const states = [
      renderPage(),
      renderPage({ basket: buildBasket([]) }),
      renderPage({ basket: buildBasket([singleSampleTypeItem()]) }),
      renderPage({
        basket: buildBasket([
          buildItem({ selectedSampleType: 'CAECAL', selectedSampleTypeName: 'Caecal Contents', hasPooledSampleType: true }),
          singleSampleTypeItem()
        ])
      }),
      renderPage({
        basket: buildBasket([buildItem({ error: errorText }), singleSampleTypeItem()]),
        errors: [{ text: errorText, href: '#sampleType-0', itemIndex: 0 }]
      }),
      renderPage({
        basket: buildBasket([]),
        errors: [{ text: 'Add at least one test to your basket before continuing.' }]
      }),
      renderPage({ clientSummaryError: true }),
      renderPage({
        basket: { error: 'The selected tests could not be loaded. Return to Choose tests and try again.' },
        basketError: 'The selected tests could not be loaded. Return to Choose tests and try again.'
      }),
      renderPage({ saveError: 'We could not save your draft. Try again.' })
    ]

    for (const page of states) {
      expect(await axe(page.querySelector('main'))).toHaveNoViolations()
    }
  })
})
