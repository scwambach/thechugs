import { DEFAULT_SHIPPING_RATE, selfShippedShippingCost } from './shipping'

describe('selfShippedShippingCost', () => {
  it('charges each product its own rate per unit', () => {
    expect(
      selfShippedShippingCost(
        [
          { id: 'vinyl', quantity: 2 },
          { id: 'poster', quantity: 1 },
        ],
        [
          { _id: 'vinyl', shippingRate: 8 },
          { _id: 'poster', shippingRate: 3.5 },
        ]
      )
    ).toBe(19.5)
  })

  it('uses the default rate when a product sets none', () => {
    expect(
      selfShippedShippingCost(
        [
          { id: 'unset', quantity: 2 },
          { id: 'missing', quantity: 1 },
        ],
        [{ _id: 'unset', shippingRate: null }]
      )
    ).toBe(Math.round(DEFAULT_SHIPPING_RATE * 3 * 100) / 100)
  })

  it('honours an explicit zero rate', () => {
    expect(
      selfShippedShippingCost(
        [{ id: 'sticker', quantity: 4 }],
        [{ _id: 'sticker', shippingRate: 0 }]
      )
    ).toBe(0)
  })

  it('rounds to cents', () => {
    expect(
      selfShippedShippingCost(
        [{ id: 'a', quantity: 3 }],
        [{ _id: 'a', shippingRate: 1.1 }]
      )
    ).toBe(3.3)
  })
})
