// Unit tests inject FirebaseAdminService or mock getAuth directly. Avoid loading
// the SDK's ESM-only JWT verification dependencies in Jest's CommonJS runtime.
module.exports = {
  getAuth: jest.fn(() => ({
    verifyIdToken: jest.fn(),
  })),
};
