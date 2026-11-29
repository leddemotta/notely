/**
 * Rough password strength score from 0 (very weak) to 4 (very strong), based on length and
 * character variety. It is a UX hint only; the vault accepts any password above the minimum length.
 */
export function passwordStrength(password: string): number {
  if (password.length === 0) return 0
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((pattern) =>
    pattern.test(password)
  ).length
  const unique = new Set(password).size
  let score = 0
  if (password.length >= 8) score++
  if (password.length >= 12) score++
  if (password.length >= 16 && unique >= 8) score++
  if (classes >= 3) score++
  if (unique < 4) score = Math.min(score, 1)
  return Math.min(score, 4)
}
