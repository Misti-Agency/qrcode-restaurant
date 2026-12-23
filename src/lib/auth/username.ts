export const USERNAME_REGEX = /^[a-z0-9][a-z0-9._-]{2,29}$/;

export const SYNTHETIC_EMAIL_DOMAIN = "@users.mistiorders.local";

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return USERNAME_REGEX.test(username);
}

export function buildSyntheticAuthEmail(username: string): string {
  return `${normalizeUsername(username)}${SYNTHETIC_EMAIL_DOMAIN}`;
}

export function isSyntheticAuthEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.toLowerCase().endsWith(SYNTHETIC_EMAIL_DOMAIN));
}