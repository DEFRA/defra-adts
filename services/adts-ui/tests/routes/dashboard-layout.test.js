/**
 * Route-level tests for the Dashboard page layout.
 *
 * Verifies the GOV.UK service header (AC1) and the "New submission" section
 * (AC5) render correctly on the Dashboard route (GET /).
 *
 * Not covered here:
 * - AC2 (Home link in service header) — not implemented in current template.
 * - AC3 (Home link navigation) — blocked by AC2.
 * - AC4 (Post-login → Dashboard) — auth strategy not yet registered on the
 *   server. Will be added once auth is wired.
 *
 * @story DASH-01
 * @acs AC1, AC5
 */

import { afterAll, beforeAll, describe, expect, jest, test } from '@jest/globals'
import path from 'node:path'
import * as sass from 'sass'
import createServer from '../../src/app.js'

const getCookieHeader = (response) => {
  const setCookieHeader = response.headers['set-cookie']
  return setCookieHeader?.[0]?.split(';')[0] || ''
}

describe('Dashboard Layout', () => {
  let server
  let html

  beforeAll(async () => {
    process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters'
    process.env.BACKEND_SERVICE_URL = 'http://localhost:3200'
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify([]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    }))
    server = await createServer()

    const response = await server.inject({
      method: 'GET',
      url: '/'
    })

    expect(response.statusCode).toBe(200)
    html = response.payload
  })

  afterAll(async () => {
    jest.restoreAllMocks()
    await server.stop()
  })

  describe('GOV.UK service header', () => {
    test('renders the GOV.UK header element', () => {
      expect(html).toMatch(/<(?:header|div)[^>]*class="[^"]*govuk-header/)
    })

    test('renders the GOV.UK logo (logotype)', () => {
      // GOV.UK Frontend 6.x emits either a .govuk-header__logotype class
      // or an SVG inside .govuk-header__logo
      expect(html).toMatch(/govuk-header__logotype|govuk-header__logo/)
    })

    test('keeps the GOV.UK header background black', () => {
      const { css } = sass.compile(
        path.join(process.cwd(), 'src/assets/scss/application.scss'),
        { loadPaths: [path.join(process.cwd(), 'node_modules')], style: 'compressed', quietDeps: true, silenceDeprecations: ['import', 'global-builtin', 'color-functions'] }
      )

      expect(css).toMatch(/\.govuk-header\{[^}]*background-color:#0b0c0c/)
    })

    test('displays the service name "Animal Disease Testing Service"', () => {
      expect(html).toMatch(
        /class="[^"]*govuk-service-navigation__service-name[^"]*"[^>]*>\s*<a[^>]*>\s*Animal Disease Testing Service\s*</
      )
    })

    test('renders sign out as a service navigation item', () => {
      expect(html).toMatch(
        /<li class="govuk-service-navigation__item">\s*<form class="app-sign-out" method="post" action="\/auth\/sign-out"><button type="submit" class="govuk-link">Sign out<\/button><\/form><\/li>/
      )
    })
  })

  describe('Homepage links', () => {
    test('renders the page heading and new submission guidance', () => {
      expect(html).toMatch(/<h1[^>]*>\s*New submission\s*<\/h1>/)
      expect(html).toMatch(/<main[^>]*>[\s\S]*<h1[^>]*>/)
      expect(html).toContain('Start a new sick animal submission or healthy animal submission.')
      expect(html).not.toContain('>Clients<')
    })

    describe('Result card styles', () => {
      test('uses the accessible text colour for metadata labels', () => {
        const { css } = sass.compile(
          path.join(process.cwd(), 'src/assets/scss/application.scss'),
          { loadPaths: [path.join(process.cwd(), 'node_modules')], style: 'compressed', quietDeps: true, silenceDeprecations: ['import', 'global-builtin', 'color-functions'] }
        )

        expect(css).toMatch(
          /\.app-result-card__meta-label\{[^}]*color:var\(--govuk-text-colour,\s*#0b0c0c\)/
        )
      })
    })

    test('renders the submission actions as GOV.UK styled link buttons', () => {
      const actions = [...html.matchAll(/<a\b[^>]*href="\/submission-01-client-details\/start\?type=(?:sick|healthy)"[^>]*>[\s\S]*?<\/a>/g)]
        .map(([link]) => link)

      expect(actions).toHaveLength(2)
      for (const action of actions) {
        expect(action).toContain('role="button"')
        expect(action).toContain('draggable="false"')
        expect(action).toContain('data-module="govuk-button"')
        expect(action).toMatch(/class="[^"]*\bgovuk-button\b/)
        expect(action).toContain('govuk-button--start')
        expect(action).toContain('govuk-button__start-icon')
        expect(action).not.toContain('class="govuk-link"')
      }
      for (const { text, className } of [
        { text: 'Sick animal submission', className: 'app-button--sick' },
        { text: 'Healthy animal submission', className: 'app-button--healthy' }
      ]) {
        const action = actions.find((link) => link.includes(text))
        expect(action).toContain(className)
      }
      expect(html).toMatch(/<div class="app-button-stack">\s*<a[^>]*app-button--sick/)
    })

    test('styles both submission actions with the brand colour', () => {
      const { css } = sass.compile(
        path.join(process.cwd(), 'src/assets/scss/application.scss'),
        { loadPaths: [path.join(process.cwd(), 'node_modules')], style: 'compressed', quietDeps: true, silenceDeprecations: ['import', 'global-builtin', 'color-functions'] }
      )

      expect(css).toMatch(/\.app-button--healthy,.app-button--sick\{background-color:var\(--govuk-brand-colour,\s*#1d70b8\);color:#fff/)
    })

    test('stacks the submission buttons vertically', () => {
      const { css } = sass.compile(
        path.join(process.cwd(), 'src/assets/scss/application.scss'),
        { loadPaths: [path.join(process.cwd(), 'node_modules')], style: 'compressed', quietDeps: true, silenceDeprecations: ['import', 'global-builtin', 'color-functions'] }
      )

      expect(css).toMatch(/\.app-button-stack\{display:flex;flex-direction:column;align-items:flex-start/)
    })

    test('both submission links navigate to the client details page', async () => {
      for (const [linkText, type] of [['Sick animal submission', 'sick'], ['Healthy animal submission', 'healthy']]) {
        const link = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)]
          .find(([, , content]) => content.includes(linkText))

        expect(link).toBeDefined()
        expect(link[1]).toContain(`href="/submission-01-client-details/start?type=${type}"`)
      }

      const destinationResponse = await server.inject({
        method: 'GET',
        url: '/submission-01-client-details/start'
      })

      expect(destinationResponse.statusCode).toBe(302)
      expect(destinationResponse.headers.location).toBe('/submission-01-client-details')
    })

    test('starting a submission clears previously entered form details', async () => {
      const partialSubmission = await server.inject({
        method: 'POST',
        url: '/submission-01-client-details',
        payload: {
          name: 'Previous client',
          addressLine1: '1 Previous Road'
        }
      })
      const startResponse = await server.inject({
        method: 'GET',
        url: '/submission-01-client-details/start',
        headers: { cookie: getCookieHeader(partialSubmission) }
      })
      const clientDetailsResponse = await server.inject({
        method: 'GET',
        url: startResponse.headers.location,
        headers: { cookie: getCookieHeader(startResponse) || getCookieHeader(partialSubmission) }
      })

      expect(clientDetailsResponse.statusCode).toBe(200)
      expect(clientDetailsResponse.request.response.source.context.submissionFormState).toEqual({
        formData: { submissionType: 'sick' }
      })
      expect(clientDetailsResponse.payload).not.toContain('Previous client')
      expect(clientDetailsResponse.payload).not.toContain('1 Previous Road')
    })

    test('renders the completed and draft submissions subheading', () => {
      expect(html).toMatch(/<h2[^>]*>\s*View completed submissions or edit draft submissions\s*<\/h2>/)
    })

    test('does not render standalone client create or update links', () => {
      expect(html).not.toContain('href="/create-client"')
      expect(html).not.toContain('href="/update-client"')
      expect(html).not.toContain('govuk-!-font-size-24')
      expect(html).not.toContain('govuk-list--bullet')
      expect(html).not.toContain('govuk-link--no-underline')
    })
  })
})
