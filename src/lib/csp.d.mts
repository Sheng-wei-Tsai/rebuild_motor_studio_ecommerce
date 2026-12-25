// csp.mjs is plain JavaScript because next.config.mjs reads it before anything is compiled.
type Header = { key: string; value: string };
export const headersForAll: Header[];
export const REVIEW_PICTURES: string;
export function publicPolicy(photos?: string): string;
export function deskPolicy(photos?: string): string;
export const OWN_WINDOW: Header;
export function ownerPolicy(nonce: string, photos?: string): string;
export function photoOrigin(env: Record<string, string | undefined>): string;
