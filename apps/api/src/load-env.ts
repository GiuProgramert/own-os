import { existsSync } from 'node:fs';
import { join } from 'node:path';

// Loads the repo-root .env into process.env. Imported first in main.ts so the
// values exist before any other module reads them. Variables already set in
// the environment win over the file. Path is relative to dist/ (apps/api/dist).
const envFile = join(__dirname, '..', '..', '..', '.env');

if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}
