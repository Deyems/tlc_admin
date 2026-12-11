"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-reads the queue every 5 seconds while the tab is visible, so new submissions appear on their own. */
export function QueueRefresh() {
  const router = useRouter();
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(check, 5_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router]);
  return null;
}
