import { useEffect, useState } from "react";

/** The current time in ms, refreshed every `intervalMs` so relative labels ("2 min ago") keep counting. */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
