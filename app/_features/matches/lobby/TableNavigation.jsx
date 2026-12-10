"use client";

import { Fragment, createContext, useCallback, useContext, useLayoutEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";

const TableNavigation = createContext(null);

// A known destination can mount on the click. Keep that instance when Next
// commits the URL so a second click there keeps its request and local state.
export function TableNavigationProvider({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [navigating, startNavigation] = useTransition();
  const [destination, setDestination] = useState(null);
  if (destination && pathname !== destination.path &&
      !(navigating && pathname === destination.from)) {
    // The player went elsewhere, including Back during the pending navigation.
    setDestination(null);
  }

  useLayoutEffect(() => {
    if (destination) window.scrollTo({ top: 0, behavior: "instant" });
  }, [destination]);

  const open = useCallback((path, screen, { replace = false } = {}) => {
    setDestination({ from: pathname, path, screen });
    startNavigation(() => {
      if (replace) router.replace(path);
      else router.push(path);
    });
  }, [pathname, router]);

  return <TableNavigation.Provider value={open}>
    {destination ? <Fragment key={destination.path}>{destination.screen}</Fragment> : children}
  </TableNavigation.Provider>;
}

export const useTableNavigation = () => useContext(TableNavigation);
