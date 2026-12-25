"use client";

import { useEffect } from "react";

/**
 * A page opened by a link inside the site keeps the content policy of the page it
 * came from. The owner's pages want their own, so a visit that began on a public
 * page is loaded again once. A visit that began here never is.
 */
export function OwnDocument() {
  useEffect(() => {
    const [start] = performance.getEntriesByType("navigation");
    if (start && !/^\/admin(\/|$)/.test(new URL(start.name).pathname)) location.reload();
  }, []);
  return null;
}
