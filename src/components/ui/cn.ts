/**
 * Junta classes CSS ignorando valores falsos — evita depender de "clsx".
 * Ex.: cn('px-4', isActive && 'text-fg', undefined) → 'px-4 text-fg'
 */
export function cn(...parts: Array<string | false | null | undefined | 0>): string {
  let out = ''
  for (const part of parts) {
    if (part) out = out ? `${out} ${part}` : part
  }
  return out
}
