import { afterEach, describe, expect, test } from '@jest/globals'
import { getAdminAccess } from '../../src/adminAccess.js'

describe('getAdminAccess', () => {
  afterEach(() => {
    delete process.env.ADMIN_ACCESS_MODE
  })

  test('is enabled for mode none outside production', () => {
    expect(getAdminAccess({ ADMIN_ACCESS_MODE: 'none', NODE_ENV: 'development' })).toEqual({ enabled: true })
    expect(getAdminAccess({ ADMIN_ACCESS_MODE: 'none' })).toEqual({ enabled: true })
  })

  test.each([
    [{ NODE_ENV: 'production' }],
    [{ ADMIN_ACCESS_MODE: 'none', NODE_ENV: 'production' }],
    [{ NODE_ENV: 'development' }],
    [{ ADMIN_ACCESS_MODE: 'other', NODE_ENV: 'development' }]
  ])('is disabled for %j', (env) => {
    expect(getAdminAccess(env)).toEqual({ enabled: false })
  })

  test.each(['development', 'production'])('refuses to start in oidc mode (%s)', (NODE_ENV) => {
    expect(() => getAdminAccess({ ADMIN_ACCESS_MODE: 'oidc', NODE_ENV }))
      .toThrow('super-admin OIDC not implemented')
  })

  test('reads process.env by default', () => {
    process.env.ADMIN_ACCESS_MODE = 'oidc'
    expect(() => getAdminAccess()).toThrow('super-admin OIDC not implemented')
  })
})
