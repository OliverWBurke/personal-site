// One job: colours live in tokens.css and nowhere else.
const message = 'Use a colour token from src/styles/tokens.css.'

export default {
  extends: ['stylelint-config-html/astro'],
  rules: {
    'color-no-hex': [true, { message }],
    'color-named': ['never', { message }],
    'function-disallowed-list': [
      ['/^(rgb|hsl)a?$/', '/^(ok)?l(ab|ch)$/', 'hwb', '/^color/', 'light-dark'],
      { message },
    ],
  },
  overrides: [
    {
      files: ['src/styles/tokens.css'],
      rules: { 'function-disallowed-list': null },
    },
  ],
}
