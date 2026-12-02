/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/src/**/*.test.ts'],
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/src/lib/oneSignalAppId.test.ts'],
  modulePathIgnorePatterns: ['<rootDir>/docs/', '<rootDir>/modules/'],
};
