
module.exports = {

  preset: 'jest-expo',

  roots: [
    '<rootDir>/tests',
  ],

  testMatch: [
    '**/*.test.ts',
    '**/*.test.tsx',
  ],

  testPathIgnorePatterns: [
    '/node_modules/',
    '/backups/',
    '/.expo/',
  ],

  clearMocks: true,

  restoreMocks: true,

  collectCoverageFrom: [
    'src/services/**/*.{ts,tsx}',
    'src/utils/**/*.{ts,tsx}',
    'src/navigation/routes.ts',
    'src/context/**/*.{ts,tsx}',
    'src/components/**/*.{ts,tsx}',
    '!**/*.d.ts',
    '!**/index.ts',
  ],

  coverageDirectory: 'coverage',

  coverageReporters: [
    'text',
    'text-summary',
    'html',
    'lcov',
  ],

  verbose: true,

};
