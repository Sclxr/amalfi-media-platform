import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
let stopped = false;

process.on("SIGTERM", () => {
  stopped = true;
});
process.on("SIGINT", () => {
  stopped = true;
});

const appEnv = process.env.APP_ENV ?? "development";
const marketingEnabled = process.env.EMAIL_MARKETING_ENABLED === "true";
if (appEnv !== "production" || !marketingEnabled) {
  console.log("worker: marketing email is disabled in this environment");
}

const followUpAlertsEnabled = process.env.FOLLOW_UP_ALERTS_ENABLED === "true";
if (!followUpAlertsEnabled) {
  console.log("worker: follow-up email alerts are disabled");
}

async function maybeAlertFollowUps() {
  if (!followUpAlertsEnabled) return;
  if (appEnv !== "production") {
    console.log("worker: follow-up alerts stay off outside production");
    return;
  }
  const due = await prisma.reminder.count({
    where: { completedAt: null, dueAt: { lte: new Date() } },
  });
  console.log(`worker: ${due} due follow-up tasks (email hook is gated and does not send from this process yet)`);
}

await prisma.$queryRaw`SELECT 1`;
console.log("worker ready");

while (!stopped) {
  await new Promise((resolve) => setTimeout(resolve, 30_000));
  if (stopped) break;
  await prisma.$queryRaw`SELECT 1`;
  await maybeAlertFollowUps();
}

await prisma.$disconnect();
console.log("worker stopped");
