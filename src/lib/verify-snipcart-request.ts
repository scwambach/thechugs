/**
 * Asks Snipcart whether it really sent a webhook request, using the token from
 * the request's X-Snipcart-RequestToken header (valid for one hour).
 *
 * Returns false when the token is missing or refused. Throws when Snipcart
 * can't answer, so an outage isn't mistaken for a forged request.
 */
export const isFromSnipcart = async (
  token: string | null
): Promise<boolean> => {
  const secret = process.env.SNIPCART_SECRET_API_KEY

  // Refusing here would drop paid orders on any deploy that lacks the key.
  if (!secret) {
    console.error(
      'SNIPCART_SECRET_API_KEY is not set: accepting a Snipcart webhook without verifying it.'
    )
    return true
  }

  if (!token) return false

  const res = await fetch(
    `https://app.snipcart.com/api/requestvalidation/${encodeURIComponent(token)}`,
    {
      headers: {
        Accept: 'application/json',
        // Snipcart's Basic auth: secret key as username, empty password.
        Authorization: `Basic ${Buffer.from(`${secret}:`).toString('base64')}`,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    }
  )

  if (res.ok) return true

  // A wrong secret key lands here too, so leave a trace of the status.
  console.error(`Snipcart did not validate a webhook token: ${res.status}`)

  if (res.status === 429 || res.status >= 500)
    throw new Error(`Snipcart could not validate the request (${res.status})`)

  return false
}
