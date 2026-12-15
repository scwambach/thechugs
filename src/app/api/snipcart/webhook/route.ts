import createOrder from '@lib/create-order'
import { toSnipcartError } from '@lib/printful'
import { isFromSnipcart } from '@lib/verify-snipcart-request'

import { NextResponse } from 'next/server'

export async function POST(req: Request) {
  const { eventName, content } = await req.json()

  try {
    switch (eventName) {
      case 'order.completed':
        if (!(await isFromSnipcart(req.headers.get('x-snipcart-requesttoken'))))
          return NextResponse.json(
            {
              errors: [
                {
                  key: 'Not authorized',
                  message: 'Snipcart did not recognise this request token',
                },
              ],
            },
            { status: 401 }
          )

        await createOrder(content)
        break
      case 'customauth:customer_updated':
        return NextResponse.json(
          {
            errors: [
              {
                key: 'Success',
                message: 'Customer Updated',
              },
            ],
          },
          { status: 200 }
        )
      default:
        // Snipcart sends every order event here and logs anything but a 200 as
        // a failure, so acknowledge the ones the site has no use for.
        return NextResponse.json({}, { status: 200 })
    }

    return NextResponse.json(
      {
        errors: [
          {
            key: 'Success',
            message: 'Done',
          },
        ],
      },
      { status: 200 }
    )
  } catch (err) {
    // For order.completed this is usually Printful refusing the order in
    // create-order, so the customer has paid and nothing was sent to Printful.
    // Put Printful's reason in the response so Snipcart's webhook log shows it.
    console.log(err)
    return NextResponse.json(
      {
        errors: [
          toSnipcartError(err, {
            key: 'Error',
            message: 'Something went wrong',
          }),
        ],
      },
      { status: 500 }
    )
  }
}
