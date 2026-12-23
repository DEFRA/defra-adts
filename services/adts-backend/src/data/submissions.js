const DAYS_IN_WEEK = 7
const DAYS_IN_FORTNIGHT = 14
const MONTHS_IN_HALF_YEAR = 6
const MONTHS_IN_EIGHTEEN_MONTHS = 18

const subtractUtcMonths = (date, months) => {
  const day = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() - months)

  const lastDayOfMonth = new Date(Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    0
  )).getUTCDate()

  date.setUTCDate(Math.min(day, lastDayOfMonth))
}

export const dateCutoff = (period, now = new Date()) => {
  if (!period) {
    return undefined
  }

  const cutoff = new Date(now)
  const periods = {
    '1_day': () => cutoff.setUTCDate(cutoff.getUTCDate() - 1),
    '1_week': () => cutoff.setUTCDate(cutoff.getUTCDate() - DAYS_IN_WEEK),
    '14_days': () => cutoff.setUTCDate(cutoff.getUTCDate() - DAYS_IN_FORTNIGHT),
    '1_month': () => subtractUtcMonths(cutoff, 1),
    '6_months': () => subtractUtcMonths(cutoff, MONTHS_IN_HALF_YEAR),
    '1_year': () => cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1),
    '18_months': () => subtractUtcMonths(cutoff, MONTHS_IN_EIGHTEEN_MONTHS)
  }

  if (!Object.hasOwn(periods, period)) {
    throw new Error(`Unsupported submitted-date filter: ${period}`)
  }

  periods[period]()
  return cutoff
}

export const matchesText = (value, filter) =>
  !filter || String(value ?? '').toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase())

export const formatDate = (value) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return '---'
  }

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${day}/${months[date.getUTCMonth()]}/${date.getUTCFullYear()}`
}
