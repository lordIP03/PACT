/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests', '<rootDir>/src'],
  testMatch: ['**/*.test.ts'],
  testTimeout: 40000,
  moduleNameMapper: {
    '^@pact/shared$': '<rootDir>/../packages/shared/src',
  },
};
