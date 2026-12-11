/**
 * @jest-environment jsdom
 */

import { describe, expect, it } from '@jest/globals'
import jestAxe from 'jest-axe'
import nunjucks from 'nunjucks'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const { axe, toHaveNoViolations } = jestAxe
expect.extend(toHaveNoViolations)

const testDirectory = path.dirname(fileURLToPath(import.meta.url))
const templateEnvironment = nunjucks.configure(
  [
    path.resolve(testDirectory, '../../src/views'),
    path.resolve(testDirectory, '../../node_modules/govuk-frontend/dist')
  ],
  { autoescape: true }
)

describe('Draft cancellation page accessibility', () => {
  it('renders the interruption page without axe violations', async () => {
    const html = templateEnvironment.render('draft-cancel.njk', {
      draftId: 'draft-001'
    })
    const page = document.implementation.createHTMLDocument()

    page.open()
    page.write(html)
    page.close()

    expect(await axe(page.querySelector('main'))).toHaveNoViolations()
  })
})
