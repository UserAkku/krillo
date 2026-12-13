import { execFileSync } from "node:child_process";

if (process.env.VERCEL_ENV !== "production") {
  console.log("Skipping Prisma migrations for previews and other non-production builds.");
} else {
  execFileSync("prisma", ["migrate", "deploy"], { stdio: "inherit" });
}
