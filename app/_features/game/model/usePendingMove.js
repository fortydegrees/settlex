import { useCallback, useEffect, useRef, useState } from "react";

// A confirmation changes the key and immediately enables the next move.
// A dropped request can be retried against the same state after three seconds.
export function usePendingMove(key) {
  const pending = useRef(null);
  const [pendingKey, setPendingKey] = useState(null);

  useEffect(() => () => window.clearTimeout(pending.current?.timeout), []);

  const begin = useCallback(() => {
    if (key == null || pending.current?.key === key) return false;
    window.clearTimeout(pending.current?.timeout);
    const timeout = window.setTimeout(() => {
      pending.current = null;
      setPendingKey(null);
    }, 3000);
    pending.current = { key, timeout };
    setPendingKey(key);
    return true;
  }, [key]);

  return { isPending: key != null && pendingKey === key, begin };
}
