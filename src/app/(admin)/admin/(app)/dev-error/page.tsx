import { getEnv } from "@/server/env";
import { notFound } from "next/navigation";

export default function DevErrorPage() {
  const env = getEnv();
  if (env.APP_ENV !== "development" && env.APP_ENV !== "test") notFound();
  throw new Error("Phase 2 error boundary smoke");
}
