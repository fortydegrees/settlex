export const MAX_USERNAME_LENGTH = 16;
export const USERNAME_PATTERN = /^[A-Za-z0-9_]+$/;

// App Router can pass the encoded segment (e.g. Guest%204821) to pages.
// Decode at the route boundary, before lookup, canonical links or redirects.
export function usernameFromParam(value) {
  if (!value) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}
