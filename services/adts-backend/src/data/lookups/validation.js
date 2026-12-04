import Joi from 'joi'
import { CODE_MAX_LENGTH, INDEX_MAX, TEXT_MAX_LENGTH, valueFields } from './definitions.js'

export const MAX_CREATE_ROWS = 10
export const MAX_UPDATE_ROWS = 50

const messages = {
  'any.required': '{{#label}} is required',
  'string.empty': '{{#label}} is required',
  'string.base': '{{#label}} must be text',
  'string.max': '{{#label}} must be {{#limit}} characters or fewer',
  'string.pattern.base': '{{#label}} must only contain letters, digits, hyphens, underscores and full stops',
  'boolean.base': '{{#label}} must be true or false',
  'number.base': '{{#label}} must be a whole number',
  'number.integer': '{{#label}} must be a whole number',
  'number.min': '{{#label}} must be between 0 and 9999',
  'number.max': '{{#label}} must be between 0 and 9999',
  'object.unknown': '{{#label}} is not allowed',
  'any.only': '{{#label}} is not valid'
}

const labels = { code: 'Code', description: 'Description', name: 'Name', index: 'Display order', speciesCode: 'Species' }

const requiredText = (max) => Joi.string().trim().min(1).max(max).required()

const fieldSchema = ({ input }) => {
  if (input === 'boolean') {
    return Joi.boolean().default(false)
  }
  if (input === 'integer') {
    return Joi.number().integer().min(0).max(INDEX_MAX).empty(['', null])
  }

  return requiredText(TEXT_MAX_LENGTH)
}

const codeSchema = requiredText(CODE_MAX_LENGTH).pattern(/^[A-Za-z0-9._-]+$/).label(labels.code)

const rowSchema = (type, mode) => Joi.object({
  code: codeSchema,
  ...(type.speciesScoped && { speciesCode: requiredText(CODE_MAX_LENGTH).label(labels.speciesCode) }),
  ...(mode === 'update' && { version: Joi.number().integer().min(0).required(), originalIndex: Joi.number().integer().min(0) }),
  values: Joi.object(Object.fromEntries(
    valueFields(type).map((field) => [field.name, fieldSchema(field).label(labels[field.name] ?? field.name)])
  )).required().label('Values')
}).messages(messages).label('Row')

const fieldOf = (path) => path[0] === 'values' ? path[1] : path[0]

const normaliseCode = (value) => String(value ?? '').trim().toLowerCase()

const isEmpty = (value) => String(value ?? '').trim() === ''

// Check boxes are ignored: an untouched row still carries unticked (false) values.
const isBlank = (row) => isEmpty(row?.code) &&
  isEmpty(row?.speciesCode) &&
  Object.values(row?.values ?? {}).every((value) => typeof value === 'boolean' || isEmpty(value))

// Rows are numbered from 1 in the submission, including ignored blank rows.
export const validateRows = (type, rows, { mode, speciesCodes = new Set() }) => {
  const schema = rowSchema(type, mode)
  const errors = []
  const valid = []

  rows.forEach((row, position) => {
    const number = position + 1
    if (mode === 'create' && isBlank(row)) {
      return
    }

    const { value, error } = schema.validate(row, { abortEarly: false, errors: { wrap: { label: false } } })
    if (error) {
      error.details.forEach((detail) => errors.push({ row: number, field: fieldOf(detail.path), message: detail.message }))
      return
    }

    if (mode === 'create' && type.speciesScoped && !speciesCodes.has(value.speciesCode)) {
      errors.push({ row: number, field: 'speciesCode', message: 'Species does not exist' })
      return
    }

    valid.push({ ...value, row: number })
  })

  return { errors, rows: valid }
}

const identity = (type, row) => type.speciesScoped
  ? `${normaliseCode(row.speciesCode)}|${normaliseCode(row.code)}`
  : normaliseCode(row.code)

const duplicateMessage = 'Code is already used'

// Reports codes repeated in the submission and, when `existing` is given, codes already stored.
const duplicateMessageFor = (key, seen, stored) => {
  if (seen.has(key)) {
    return `${duplicateMessage} in this submission`
  }
  return stored.has(key) ? duplicateMessage : null
}

export const findDuplicateCodes = (type, rows, existing) => {
  const stored = new Set((existing ?? []).map((item) => identity(type, item)))
  const seen = new Set()
  const errors = []

  rows.forEach((row) => {
    const key = identity(type, row)
    const message = duplicateMessageFor(key, seen, stored)
    if (message) {
      errors.push({ row: row.row, field: 'code', message })
    }
    seen.add(key)
  })

  return errors
}

export const submissionSchema = (max) => Joi.object({
  items: Joi.array().items(Joi.object().unknown(true)).min(1).max(max).required()
}).required()
