import type { NextApiRequest } from 'next'

import { printful } from '@lib/printful-client'
import { toSnipcartError } from '@lib/printful'
import type { PrintfulShippingItem } from '@utils/storeTypes'
import { isBeerFundItem } from '@utils/beerFund'
import { client } from '@utils/client'
import {
  selfShippedRatesQuery,
  selfShippedShippingCost,
  type ShippingRateDoc,
} from '@lib/shipping'
import { NextResponse } from 'next/server'

interface SnipcartRequest extends NextApiRequest {
  body: {
    eventName: string
    mode: string
    createdOn: string
    content: { [key: string]: any }
  }
}

export async function POST(req: Request) {
  const data = await req.json()
  const { eventName, content } = data

  if (eventName !== 'shippingrates.fetch' || content.items.length === 0) {
    return NextResponse.json({}, { status: 200 })
  }

  const {
    items: cartItems,
    shippingAddress1,
    shippingAddress2,
    shippingAddressCity,
    shippingAddressCountry,
    shippingAddressProvince,
    shippingAddressPostalCode,
    shippingAddressPhone,
  } = content

  const recipient = {
    ...(shippingAddress1 && { address1: shippingAddress1 }),
    ...(shippingAddress2 && { address2: shippingAddress2 }),
    ...(shippingAddressCity && { city: shippingAddressCity }),
    ...(shippingAddressCountry && { country_code: shippingAddressCountry }),
    ...(shippingAddressProvince && { state_code: shippingAddressProvince }),
    ...(shippingAddressPostalCode && { zip: shippingAddressPostalCode }),
    ...(shippingAddressPhone && { phone: shippingAddressPhone }),
  }

  // Tip items never ship, so they must not flag the cart as physical.
  const shippableItems = cartItems.filter(
    (item: any) => !isBeerFundItem(item.id)
  )

  if (shippableItems.length === 0) {
    return NextResponse.json(
      {
        rates: [
          {
            cost: 0,
            description: 'No shipping required',
            userDefinedId: 'NOSHIP',
          },
        ],
      },
      { status: 200 }
    )
  }

  const printfulItems: any[] = []
  const selfShippedItems: any[] = []

  shippableItems.forEach((item: any) => {
    item?.customFields?.forEach((field: any) => {
      if (field.name === 'PrintfulProduct') {
        if (field.value === 'true') printfulItems.push(item)
        if (field.value === 'false') selfShippedItems.push(item)
      }
    })
  })

  const printfulShippingItems: PrintfulShippingItem[] = printfulItems.map(
    (item: any): PrintfulShippingItem => ({
      external_variant_id: item.id,
      quantity: item.quantity,
    })
  )

  try {
    // Self-shipped items charge the per-unit rate set on their merch doc.
    let selfShippedCost = 0
    if (selfShippedItems.length > 0) {
      const docs: ShippingRateDoc[] = await client.fetch(
        selfShippedRatesQuery,
        {
          ids: selfShippedItems.map((item: any) => item.id),
        }
      )
      selfShippedCost = selfShippedShippingCost(
        selfShippedItems.map((item: any) => ({
          id: item.id,
          quantity: item.quantity,
        })),
        docs
      )
    }

    if (printfulShippingItems.length > 0) {
      const { result } = await printful.post('shipping/rates', {
        recipient,
        items: printfulShippingItems,
      })

      const rates = result.map((rate: any) => ({
        cost: roundShippingCost(Number(rate.rate) + selfShippedCost),
        description: rate.name,
        userDefinedId: rate.id,
        guaranteedDaysToDelivery: rate.maxDeliveryDays,
      }))

      return NextResponse.json({ rates: rates }, { status: 200 })
    } else {
      const rates = [
        {
          cost: selfShippedCost,
          description:
            selfShippedCost > 0 ? 'Standard Shipping' : 'Free Shipping',
          userDefinedId: 'SNAILMAIL',
          guaranteedDaysToDelivery: 10,
        },
      ]
      return NextResponse.json({ rates: rates }, { status: 200 })
    }
  } catch (error: any) {
    console.log(error)

    return NextResponse.json(
      {
        errors: [
          toSnipcartError(error, {
            key: 'shipping_error',
            message: 'We could not get shipping rates for this order.',
          }),
        ],
      },
      { status: 200 }
    )
  }
}

const roundShippingCost = (cost: number) =>
  (Math.round(cost * 100) / 100).toFixed(2)
