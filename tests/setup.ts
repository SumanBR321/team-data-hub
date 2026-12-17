// Load .env for local test runs (CI sets the same variables itself).
try {
  process.loadEnvFile(".env");
} catch {
  // no .env file (e.g. in CI) — fine
}
