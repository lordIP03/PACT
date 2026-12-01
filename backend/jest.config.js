/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests', '<rootDir>/src'],
  testMatch: ['**/*.test.ts'],
  testTimeout: 20000,
  moduleNameMapper: {
    '^@pact/shared$': '<rootDir>/../packages/shared/src',
  },
};
