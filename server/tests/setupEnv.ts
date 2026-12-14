// Runs before each test file is imported. Sets every variable the app reads,
// explicitly, so nothing falls back to values from a real server/.env.
import { APP_DB, dbUrl } from "./helpers/localDb.js";

process.env.NODE_ENV = "test";
process.env.DATABASE_URL = dbUrl(APP_DB);
process.env.DB_POOL_MAX = "3";
process.env.JWT_SECRET_KEY = "test-only-secret-at-least-32-characters-long";
process.env.JWT_EXPIRE_MINUTES = "60";
process.env.BCRYPT_ROUNDS = "4"; // fast tests; production default is 12
process.env.ADMIN_USER_IDS = "00000000-0000-4000-8000-0000000000ad";
process.env.CORS_ORIGINS = "http://localhost:3000,https://frontend.example.com";
