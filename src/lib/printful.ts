// Helpers for reading what the Printful API sends back.

export interface SnipcartError {
  key: string
  message: string
}

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value : undefined

/**
 * Turns anything thrown around a Printful call into the error Snipcart shows.
 *
 * printful-request throws Printful's JSON body as-is, which nests the details:
 * `{ code: 400, result: "Item 1: …", error: { reason, message } }`. Reading
 * `reason`/`message` off the top level gives `{}`, so Snipcart showed the
 * customer nothing. Ordinary Errors (network, bad JSON) still carry `message`.
 */
export const toSnipcartError = (
  error: unknown,
  fallback: SnipcartError
): SnipcartError => {
  const e = (error ?? {}) as any
  if (typeof e !== 'object') return fallback

  const key =
    text(e.error?.reason) ??
    text(e.reason) ??
    (typeof e.code === 'number' ? `printful_${e.code}` : undefined)

  const message =
    text(e.error?.message) ?? text(e.result) ?? text(e.message)

  return {
    key: key ?? fallback.key,
    message: message ?? fallback.message,
  }
}

/**
 * Statuses Printful will refuse to estimate or fulfil. Anything else, including
 * a status Printful adds later, is let through: blocking a sellable item would
 * cost a sale, and Printful still has the final say at the tax step.
 */
const UNAVAILABLE_STATUSES = ['discontinued', 'out_of_stock']

export const isPrintfulVariantAvailable = (
  variant?: { availability_status?: string | null } | null
): boolean =>
  !UNAVAILABLE_STATUSES.includes(variant?.availability_status ?? '')
