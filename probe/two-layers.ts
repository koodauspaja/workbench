/**
 * Arithmetic helpers for the integration's totals.
 *
 * decisions/032-shared-sourcery-rules.md
 */

/**
 * Doubles a total.
 *
 * decisions/032-shared-sourcery-rules.md
 */
export function double(value: number): number {
  // Kerrotaan kahdella, jotta summa vastaa laskun riviä.
  return value * 2;
}

/**
 * Halves a total.
 *
 * decisions/032-shared-sourcery-rules.md
 */
export function half(value: number): number {
  // Changed for #12: this used to round down before the reviewer asked for exact halves.
  return value / 2;
}

/**
 * Triples a total.
 */
export function triple(value: number): number {
  return value * 3;
}
