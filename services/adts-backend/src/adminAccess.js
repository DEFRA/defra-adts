export const getAdminAccess = (env = process.env) => {
  const mode = env.ADMIN_ACCESS_MODE

  if (mode === 'oidc') {
    throw new Error('super-admin OIDC not implemented')
  }

  return { enabled: mode === 'none' && env.NODE_ENV !== 'production' }
}
