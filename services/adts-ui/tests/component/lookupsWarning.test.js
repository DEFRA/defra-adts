/**
 * @jest-environment jsdom
 */

import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { initLookupUnsavedWarning } from '../../src/client/lookups.js'

const page = `
  <div class="govuk-notification-banner" tabindex="-1" data-unsaved-warning hidden>
    <button type="button" data-unsaved-stay>Stay</button>
    <button type="button" data-unsaved-leave>Leave</button>
  </div>
  <a href="/next" data-lookup-leave>Next</a>
  <form method="post" data-lookup-form><input id="field" name="field"><button>Save</button></form>`

describe('lookup unsaved changes warning', () => {
  let assign
  let fakeWindow

  beforeEach(() => {
    document.body.innerHTML = page
    assign = jest.fn()
    fakeWindow = { location: { assign }, addEventListener: jest.fn() }
  })

  const warning = () => document.querySelector('[data-unsaved-warning]')
  const click = (selector) => {
    const event = new window.MouseEvent('click', { bubbles: true, cancelable: true })
    document.querySelector(selector).dispatchEvent(event)
    return event
  }
  const edit = () => document.querySelector('#field').dispatchEvent(new window.Event('input', { bubbles: true }))

  it('does nothing without a lookup form', () => {
    document.body.innerHTML = '<p>none</p>'
    expect(() => initLookupUnsavedWarning(document, fakeWindow)).not.toThrow()
  })

  it('lets links work normally while nothing has been edited', () => {
    initLookupUnsavedWarning(document, fakeWindow)
    expect(click('a[data-lookup-leave]').defaultPrevented).toBe(false)
    expect(warning().hidden).toBe(true)
  })

  it('shows the warning with focus after an edit and blocks navigation', () => {
    initLookupUnsavedWarning(document, fakeWindow)
    edit()
    expect(click('a[data-lookup-leave]').defaultPrevented).toBe(true)
    expect(warning().hidden).toBe(false)
    expect(document.activeElement).toBe(warning())
    expect(assign).not.toHaveBeenCalled()
  })

  it('keeps the edits when the user stays', () => {
    initLookupUnsavedWarning(document, fakeWindow)
    edit()
    click('a[data-lookup-leave]')
    click('[data-unsaved-stay]')
    expect(warning().hidden).toBe(true)
    expect(assign).not.toHaveBeenCalled()
    expect(click('a[data-lookup-leave]').defaultPrevented).toBe(true)
  })

  it('navigates when the user chooses to leave', () => {
    initLookupUnsavedWarning(document, fakeWindow)
    edit()
    click('a[data-lookup-leave]')
    click('[data-unsaved-leave]')
    expect(assign).toHaveBeenCalledWith(expect.stringContaining('/next'))
  })

  it('prompts the browser on unload only when edited and not saving', () => {
    initLookupUnsavedWarning(document, fakeWindow)
    const handler = fakeWindow.addEventListener.mock.calls.find(([name]) => name === 'beforeunload')[1]
    const clean = { preventDefault: jest.fn() }
    handler(clean)
    expect(clean.preventDefault).not.toHaveBeenCalled()

    edit()
    const dirty = { preventDefault: jest.fn() }
    handler(dirty)
    expect(dirty.preventDefault).toHaveBeenCalled()

    document.querySelector('form[data-lookup-form]').dispatchEvent(new window.Event('submit', { cancelable: true }))
    const saving = { preventDefault: jest.fn() }
    handler(saving)
    expect(saving.preventDefault).not.toHaveBeenCalled()
  })
})
