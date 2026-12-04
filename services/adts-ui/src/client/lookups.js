// Warns before unsaved edits on a lookup page are discarded. Without JavaScript there is no warning.
export const initLookupUnsavedWarning = (doc = document, win = window) => {
  const form = doc.querySelector('[data-lookup-form]')
  const warning = doc.querySelector('[data-unsaved-warning]')
  if (!form || !warning) {
    return
  }

  let dirty = false
  let submitting = false
  let pending
  let opener

  const markDirty = () => {
    dirty = true
  }
  form.addEventListener('input', markDirty)
  form.addEventListener('change', markDirty)
  form.addEventListener('submit', () => {
    submitting = true
  })

  const showWarning = (action) => {
    pending = action
    opener = doc.activeElement
    warning.hidden = false
    warning.focus()
  }

  const hideWarning = () => {
    warning.hidden = true
    pending = undefined
    opener?.focus?.()
  }

  doc.querySelectorAll('a[data-lookup-leave]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (dirty) {
        event.preventDefault()
        showWarning(() => {
          dirty = false
          win.location.assign(link.href)
        })
      }
    })
  })

  warning.querySelector('[data-unsaved-stay]').addEventListener('click', hideWarning)
  warning.querySelector('[data-unsaved-leave]').addEventListener('click', () => pending?.())

  win.addEventListener('beforeunload', (event) => {
    if (dirty && !submitting) {
      event.preventDefault()
      event.returnValue = ''
    }
  })
}
