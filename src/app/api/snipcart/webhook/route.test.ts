import { POST } from './route'
import { printful } from '@lib/printful-client'

// The two network boundaries: Printful's client and Snipcart's validation URL.
jest.mock('@lib/printful-client', () => ({ printful: { post: jest.fn() } }))

const printfulPost = printful.post as jest.Mock
const fetchMock = jest.fn()

const SECRET = 'test-secret'
const TOKEN = 'acabda02-f7f4-45a5-a76d-e4cf9b866776'

const order = {
  invoiceNumber: 'SNIP-1',
  email: 'buyer@example.com',
  shippingAddress: { fullName: 'Test Buyer', country: 'US' },
  shippingRateUserDefinedId: 'STANDARD',
  items: [
    {
      id: 'shirt',
      quantity: 1,
      customFields: [{ name: 'PrintfulProduct', value: 'true' }],
    },
    {
      id: 'lp',
      quantity: 1,
      customFields: [{ name: 'PrintfulProduct', value: 'false' }],
    },
  ],
}

const send = (eventName: string, content: unknown, token?: string) =>
  POST(
    new Request('http://localhost/api/snipcart/webhook', {
      method: 'POST',
      headers: token ? { 'X-Snipcart-RequestToken': token } : {},
      body: JSON.stringify({ eventName, content }),
    })
  )

beforeEach(() => {
  jest.resetAllMocks()
  jest.spyOn(console, 'log').mockImplementation(() => {})
  jest.spyOn(console, 'error').mockImplementation(() => {})
  global.fetch = fetchMock
  process.env.SNIPCART_SECRET_API_KEY = SECRET
  fetchMock.mockResolvedValue(new Response(null, { status: 200 }))
  printfulPost.mockResolvedValue({ result: { id: 1 } })
})

afterAll(() => {
  delete process.env.SNIPCART_SECRET_API_KEY
})

describe('events the site does not act on', () => {
  it.each([
    'order.status.changed',
    'order.notification.created',
    'order.trackingNumber.changed',
  ])('acknowledges %s without creating an order', async (eventName) => {
    const res = await send(eventName, order, TOKEN)

    expect(res.status).toBe(200)
    expect(printfulPost).not.toHaveBeenCalled()
  })
})

describe('order.completed', () => {
  it('sends only the Printful items once Snipcart confirms the token', async () => {
    const res = await send('order.completed', order, TOKEN)

    expect(res.status).toBe(200)
    expect(printfulPost).toHaveBeenCalledTimes(1)
    expect(printfulPost).toHaveBeenCalledWith(
      'orders',
      expect.objectContaining({
        external_id: 'SNIP-1',
        items: [{ external_variant_id: 'shirt', quantity: 1 }],
      })
    )
  })

  it('checks the token with Snipcart using the secret key', async () => {
    await send('order.completed', order, TOKEN)

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`https://app.snipcart.com/api/requestvalidation/${TOKEN}`)
    expect(init.headers.Authorization).toBe(
      `Basic ${Buffer.from(`${SECRET}:`).toString('base64')}`
    )
  })

  it('rejects a request with no token', async () => {
    const res = await send('order.completed', order)

    expect(res.status).toBe(401)
    expect(printfulPost).not.toHaveBeenCalled()
  })

  it('rejects a token Snipcart does not recognise', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }))

    const res = await send('order.completed', order, 'forged')

    expect(res.status).toBe(401)
    expect(printfulPost).not.toHaveBeenCalled()
  })

  it('cannot be steered to another Snipcart URL by the token', async () => {
    await send('order.completed', order, '../orders?x=1')

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://app.snipcart.com/api/requestvalidation/..%2Forders%3Fx%3D1'
    )
  })

  it('reports a 500, not a forged request, when Snipcart is down', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 503 }))

    const res = await send('order.completed', order, TOKEN)

    expect(res.status).toBe(500)
    expect(printfulPost).not.toHaveBeenCalled()
  })

  it('still creates the order, loudly, while the secret key is unset', async () => {
    delete process.env.SNIPCART_SECRET_API_KEY

    const res = await send('order.completed', order, TOKEN)

    expect(res.status).toBe(200)
    expect(printfulPost).toHaveBeenCalledTimes(1)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('SNIPCART_SECRET_API_KEY')
    )
  })

  it("returns Printful's reason when it refuses the order", async () => {
    printfulPost.mockRejectedValue({
      code: 400,
      error: { reason: 'BadRequest', message: 'Item discontinued' },
    })

    const res = await send('order.completed', order, TOKEN)

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({
      errors: [{ key: 'BadRequest', message: 'Item discontinued' }],
    })
  })
})
