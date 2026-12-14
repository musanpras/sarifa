// Unit tests run without a database. Integration tests (*.int.test.ts) use TEST_DATABASE_URL.
process.env.AUTH_SECRET ??= "test-secret-test-secret-test-secret-0123";
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
