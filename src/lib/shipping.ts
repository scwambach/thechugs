// Shipping for the items the band ships themselves (anything not fulfilled by
// Printful). Each merch document can set its own per-unit rate in Sanity.

/** What a self-shipped item costs to ship when its merch doc sets no rate. */
export const DEFAULT_SHIPPING_RATE = 6.99

export const selfShippedRatesQuery = `*[_type == 'merch' && _id in $ids] { _id, shippingRate }`

export interface ShippingRateDoc {
  _id: string
  shippingRate?: number | null
}

export interface SelfShippedCartItem {
  id: string
  quantity: number
}

const roundToCents = (value: number) => Math.round(value * 100) / 100

/**
 * Sums each cart line's Sanity rate times its quantity. A line whose merch
 * doc is missing, or sets no rate, is charged DEFAULT_SHIPPING_RATE per unit,
 * so a product nobody has priced yet never ships for free by accident.
 */
export const selfShippedShippingCost = (
  items: SelfShippedCartItem[],
  docs: ShippingRateDoc[]
): number => {
  const rates = new Map(docs.map((doc) => [doc._id, doc.shippingRate]))

  const total = items.reduce((sum, item) => {
    const rate = rates.get(item.id)
    const perUnit =
      typeof rate === 'number' && rate >= 0 ? rate : DEFAULT_SHIPPING_RATE
    return sum + perUnit * (item.quantity || 0)
  }, 0)

  return roundToCents(total)
}
