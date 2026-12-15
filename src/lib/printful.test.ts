import { isPrintfulVariantAvailable, toSnipcartError } from './printful'

const fallback = { key: 'tax_error', message: 'Could not calculate taxes' }

describe('toSnipcartError', () => {
  it('reads the reason and message Printful nests under error', () => {
    const printfulBody = {
      code: 400,
      result: 'Item 1: This item is discontinued.',
      error: {
        reason: 'BadRequest',
        message: 'Item 1: This item is discontinued.',
      },
    }

    expect(toSnipcartError(printfulBody, fallback)).toEqual({
      key: 'BadRequest',
      message: 'Item 1: This item is discontinued.',
    })
  })

  it('falls back to result when Printful sends no error object', () => {
    expect(
      toSnipcartError({ code: 401, result: 'Token invalid' }, fallback)
    ).toEqual({ key: 'printful_401', message: 'Token invalid' })
  })

  it('uses an ordinary Error message', () => {
    expect(toSnipcartError(new TypeError('boom'), fallback)).toEqual({
      key: 'tax_error',
      message: 'boom',
    })
  })

  it('never returns an empty error', () => {
    for (const thrown of [undefined, null, {}, 'oops', { error: {} }]) {
      expect(toSnipcartError(thrown, fallback)).toEqual(fallback)
    }
  })
})

describe('isPrintfulVariantAvailable', () => {
  it('rejects discontinued and out-of-stock variants', () => {
    expect(isPrintfulVariantAvailable({ availability_status: 'discontinued' })).toBe(false)
    expect(isPrintfulVariantAvailable({ availability_status: 'out_of_stock' })).toBe(false)
  })

  it('accepts active variants', () => {
    expect(isPrintfulVariantAvailable({ availability_status: 'active' })).toBe(true)
  })

  it('does not block on a missing or unfamiliar status', () => {
    expect(isPrintfulVariantAvailable({})).toBe(true)
    expect(isPrintfulVariantAvailable(undefined)).toBe(true)
    expect(isPrintfulVariantAvailable({ availability_status: 'temporary_out_of_stock' })).toBe(true)
  })
})
