import { clsx } from 'clsx'

/** Join class names conditionally. */
export function cn(...inputs) {
  return clsx(inputs)
}
