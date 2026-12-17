import neostandard from 'neostandard'

export default [
  { ignores: ['src/public/**', 'src/vendor/**', 'dist/**', 'build/**', 'coverage/**', '**/*.min.js'] },
  ...neostandard()
]
