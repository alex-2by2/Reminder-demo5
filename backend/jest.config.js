module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testRegex: '.*\\.spec\\.ts$',
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.spec.ts', '!src/main.ts'],
  clearMocks: true,
  moduleNameMapper: {
    '^firebase-admin/auth$': '<rootDir>/test/mocks/firebase-admin-auth.js',
  },
};
