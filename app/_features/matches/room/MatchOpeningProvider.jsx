"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { createMatchOpening } from "./matchOpening";

export const MatchOpeningContext = createContext(null);
export const useMatchOpening = () => useContext(MatchOpeningContext);

// The layout survives the route change. Home and the lobby each supply a
// visual scene without pulling their components into the live game client.
export function MatchOpeningProvider({ children }) {
  const pathname = usePathname();
  const [scene, setScene] = useState(null);
  const opening = useMemo(() => createMatchOpening(setScene), []);

  useLayoutEffect(() => {
    if (!scene) opening.presented();
  }, [opening, scene]);

  // The live player marks the destination in its layout effect. A different
  // page (including recovery, errors and archives) must be visible immediately.
  useEffect(() => opening.route(pathname), [opening, pathname]);
  useEffect(() => {
    window.addEventListener("popstate", opening.cancel);
    window.addEventListener("pagehide", opening.cancel);
    return () => {
      window.removeEventListener("popstate", opening.cancel);
      window.removeEventListener("pagehide", opening.cancel);
      opening.cancel();
    };
  }, [opening]);
  useEffect(() => {
    if (!scene) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const check = () => { if (document.hidden || motion.matches) opening.skip(); };
    check();
    motion.addEventListener("change", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      motion.removeEventListener("change", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [scene, opening]);

  return <MatchOpeningContext.Provider value={opening}>{children}{scene}</MatchOpeningContext.Provider>;
}
