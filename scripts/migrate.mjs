import { execFileSync } from "node:child_process";

if (process.env.VERCEL_ENV !== "production") {
  console.log("Skipping database migrations outside production");
  process.exit(0);
}

try {
  execFileSync("prisma", ["migrate", "deploy"], { stdio: "inherit" });
} catch (error) {
  console.error("Database migration failed", error);
  process.exit(1);
}
