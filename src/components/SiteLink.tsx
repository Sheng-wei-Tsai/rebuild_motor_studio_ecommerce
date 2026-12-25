"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";

/**
 * A link to a public page from a place that also shows on the desk. The desk has a host
 * of its own, so from there it is an ordinary link: nothing is fetched ahead, and the
 * browser follows next.config.mjs to the public site.
 */
export function SiteLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  return /^\/(admin|post)(\/|$)/.test(usePathname()) ? <a href={href} {...rest} /> : <Link href={href} {...rest} />;
}
