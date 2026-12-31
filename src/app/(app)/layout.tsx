import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth";

// Sends signed-out visitors to the sign-in page before loading.tsx starts streaming, so it stays a real redirect.
// Every page still checks the user itself: a layout does not run again when moving between pages.
export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireUser();
  return children;
}
