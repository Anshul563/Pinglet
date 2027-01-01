// BlurHash uses a fixed base83 alphabet. Accepting only those characters keeps
// the placeholder safe to hand straight to the client's image decoder.
const BLURHASH_ALPHABET = new Set(
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~"
);

const MIN_BLURHASH_LENGTH = 6;
const MAX_BLURHASH_LENGTH = 200;

/** Return a valid BlurHash string, or null when the value cannot be used. */
export function normalizeBlurhash(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (
    trimmed.length < MIN_BLURHASH_LENGTH ||
    trimmed.length > MAX_BLURHASH_LENGTH
  ) {
    return null;
  }
  for (const character of trimmed) {
    if (!BLURHASH_ALPHABET.has(character)) return null;
  }
  return trimmed;
}
