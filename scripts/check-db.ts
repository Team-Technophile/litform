import "dotenv/config";

import { db } from "../src/lib/db";

async function main() {
  const [users, forms, badges] = await Promise.all([
    db.user.count(),
    db.form.count(),
    db.badge.count(),
  ]);
  console.log(`ok — users=${users} forms=${forms} badges=${badges}`);
}

main()
  .catch((error: unknown) => {
    console.error("db check failed:", error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
