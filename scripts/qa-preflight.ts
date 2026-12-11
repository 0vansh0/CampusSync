import { assertQaEnvironment } from '../apps/api/src/config/qa-safety.js'

assertQaEnvironment()
process.stdout.write(JSON.stringify({
  environment: process.env.QA_ENVIRONMENT,
  testRunId: process.env.QA_TEST_RUN_ID ?? null,
  database: process.env.QA_DATABASE_NAME,
  role: process.env.QA_DB_USER,
  loopbackPort: process.env.QA_DB_PORT,
}) + '\n')
