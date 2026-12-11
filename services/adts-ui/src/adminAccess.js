const ADMIN_ACCESS_NONE = 'none'
const ADMIN_ACCESS_OIDC = 'oidc'

export const ADMIN_USER = 'unauthenticated'

// Admin routes are only available without sign-in outside production; super-admin OIDC is a later feature.
export const getAdminAccess = (env = process.env) => {
  const mode = env.ADMIN_ACCESS_MODE

  if (mode === ADMIN_ACCESS_OIDC) {
    throw new Error('super-admin OIDC not implemented')
  }

  return {
    mode: mode || undefined,
    enabled: mode === ADMIN_ACCESS_NONE && env.NODE_ENV !== 'production',
    user: ADMIN_USER
  }
}
