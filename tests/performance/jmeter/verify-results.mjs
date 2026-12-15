import { readFileSync } from 'node:fs'

const resultsPath = process.argv[2]
if (!resultsPath) {
  console.error('Usage: node verify-results.mjs <results.jtl>')
  process.exit(2)
}

function parseCsv (text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]

    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"'
        index += 1
      } else if (character === '"') {
        quoted = false
      } else {
        field += character
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true
    } else if (character === ',') {
      row.push(field)
      field = ''
    } else if (character === '\n') {
      row.push(field.replace(/\r$/, ''))
      if (row.some(value => value !== '')) rows.push(row)
      row = []
      field = ''
    } else {
      field += character
    }
  }

  if (quoted) throw new Error('JMeter results contain an unterminated CSV field')
  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ''))
    rows.push(row)
  }

  return rows
}

try {
  const rows = parseCsv(readFileSync(resultsPath, 'utf8'))
  const headers = rows.shift()
  const successIndex = headers?.indexOf('success') ?? -1
  const labelIndex = headers?.indexOf('label') ?? -1
  const responseCodeIndex = headers?.indexOf('responseCode') ?? -1
  const failureMessageIndex = headers?.indexOf('failureMessage') ?? -1

  if ([successIndex, labelIndex, responseCodeIndex, failureMessageIndex].some(index => index < 0)) {
    throw new Error('JMeter results do not contain the expected CSV columns')
  }

  const failures = rows.filter(row => row[successIndex] !== 'true')
  if (rows.length === 0) {
    throw new Error('JMeter did not produce any result samples')
  }
  if (failures.length > 0) {
    console.error(`${failures.length} of ${rows.length} JMeter samples failed`)
    for (const failure of failures.slice(0, 5)) {
      const label = failure[labelIndex]
      const responseCode = failure[responseCodeIndex]
      const failureMessage = failure[failureMessageIndex]
      console.error(`  ${label}: HTTP ${responseCode} ${failureMessage}`)
    }
    process.exitCode = 1
  } else {
    console.log(`All ${rows.length} JMeter samples passed`)
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
