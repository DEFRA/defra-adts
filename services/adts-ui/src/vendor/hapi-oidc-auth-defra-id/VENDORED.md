# Vendored: @defra/hapi-oidc-auth-defra-id

Copied from https://github.com/DEFRA/hapi-oidc-auth-defra-id at commit `716f76af852838c2af70aa48a76a2c31df32494f`
(version 0.1.0), licensed under the Open Government Licence v3.0 (see `LICENCE`).

It is vendored because the pipeline's npm refuses git and URL dependencies and the package is not published to a
registry. Only runtime source and views are included (no tests). Local changes from upstream:

- `index.js`: the plugin version is a constant instead of being read from `package.json`.

When the package is published, add it back as a normal dependency, delete this directory and point
`providers['defra-id'].moduleSpecifier` in `src/auth.js` back at `@defra/hapi-oidc-auth-defra-id`.
