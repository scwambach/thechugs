import type { NextApiRequest, NextApiResponse } from 'next'
import { client } from '@utils/client'
import { printful } from '@lib/printful-client'
import { isPrintfulVariantAvailable } from '@lib/printful'
import dayjs from 'dayjs'
import { NextRequest, NextResponse } from 'next/server'
import { productsQuery } from '@utils/queries/products'

export async function GET(req: NextRequest) {
  const id = req.url.split('/')[req.url.split('/').length - 1]
  try {
    const today = dayjs(new Date()).format('YYYY-MM-DD')
    const sanityProducts = await client.fetch(productsQuery, { today })
    const sanityProduct = sanityProducts?.find((x: any) => x._id === id)
    if (sanityProduct) {
      return NextResponse.json(
        {
          id: id,
          price: sanityProduct.price,
          url: `/api/products/${id}`,
          customFields: [],
        },
        {
          status: 200,
        }
      )
    } else {
      const { result } = await printful.get(`store/variants/@${id}`)

      // Printful still returns a price for a discontinued variant, so without
      // this Snipcart would accept it and checkout would only fail later, at
      // the tax step. A 404 here makes Snipcart refuse the item up front.
      if (!isPrintfulVariantAvailable(result)) {
        console.log(
          `Printful variant @${id} is ${result?.availability_status}; refusing it`
        )
        return new Response(
          `This item is no longer available (${result?.availability_status}).`,
          { status: 404 }
        )
      }

      return NextResponse.json(
        {
          id: id,
          price: result.retail_price,
          url: `/api/products/${id}`,
          customFields: [],
        },
        {
          status: 200,
        }
      )
    }
  } catch (error: any) {
    console.log(error)
    return new Response(error?.message, {
      status: 404,
    })
  }
}
