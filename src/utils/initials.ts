/**
 * Up to two initials for an avatar: "Malcolm Keegan" → "MK",
 * "Aunt Kate" → "AK", "joe" → "J". Empty or missing names → "?".
 * Pure function so it can be unit-tested without rendering.
 */
export function initialsFor(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const letters = words.length === 1 ? [words[0][0]] : [words[0][0], words[words.length - 1][0]];
  return letters.join('').toUpperCase();
}
