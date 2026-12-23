// ESLint flat config (ESLint 9). Next.js 16 removed `next lint`: run
// `npm run lint`, which lints the whole repository.
import nextVitals from 'eslint-config-next/core-web-vitals';
import prettier from 'eslint-config-prettier';

const config = [
  ...nextVitals,
  // Turn off the formatting rules Prettier handles.
  prettier,
  {
    // The files eslint-config-next sets up, where the react and @next/next
    // plugins are loaded. ESLint also lints .cjs files, which have neither, and
    // a rule set for a plugin a file lacks stops the whole run.
    files: ['**/*.{js,jsx,mjs,ts,tsx,mts,cts}'],
    rules: {
      'react/no-unescaped-entities': 'warn',
      '@next/next/no-img-element': 'off',
    },
  },
  {
    // eslint-config-next already ignores .next, out, build and next-env.d.ts.
    ignores: [
      'out/**',
      '.next/**',
      'public/files/nextImageExportOptimizer/**',
      // Claude Code's worktrees: other checkouts of this repository, with
      // their own builds. Unlike .eslintrc, ESLint 9 lints dot-directories.
      '.claude/worktrees/**',
    ],
  },
];

export default config;
