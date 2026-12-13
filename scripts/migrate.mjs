// RUN_MIGRATIONS=true always runs, false always skips, and unset runs only in Vercel production.
import { execFileSync } from "node:child_process";

const { RUN_MIGRATIONS, VERCEL_ENV } = process.env;

if (RUN_MIGRATIONS === "false") {
  console.log("Skipping database migrations (RUN_MIGRATIONS=false)");
  process.exit(0);
}

if (RUN_MIGRATIONS !== "true" && VERCEL_ENV !== "production") {
  console.log("Skipping database migrations outside production");
  process.exit(0);
}

try {
  execFileSync("prisma", ["migrate", "deploy"], { stdio: "inherit" });
} catch (error) {
  console.error("Database migration failed", error);
  process.exit(1);
}
