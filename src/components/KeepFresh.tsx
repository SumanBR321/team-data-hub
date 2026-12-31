"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// While a scan is running, reloads the page's data every 4 seconds so its result appears by itself.
// Gives up after 2 minutes, in case a scan was cut off and never finished.
export function KeepFresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    let left = 30;
    const timer = setInterval(() => (left-- > 0 ? router.refresh() : clearInterval(timer)), 4000);
    return () => clearInterval(timer);
  }, [active, router]);
  return null;
}
