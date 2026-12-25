// The partner that takes the money from the card.
import { call } from '../platform/calls.ts'
import { setting } from '../platform/settings.ts'
import type { Payment } from './payment.ts'

/** How a payment ended, with the card processor's own number for it when the money was taken. */
export type Settled = { state: 'taken'; charge: string } | { state: 'declined'; charge: null }

const KEY = setting('CARD_PROCESSOR_KEY')

/** So long a customer stands at the till. Every bank answers sooner on a good day, and the door in front of us gives up after 15 seconds. */
const PATIENCE = 5000

/**
 * Asks for the money. The key is the payment's own number, so it is taken once, however often we ask.
 * Only `taken` and `declined` say something about the payment. After every other answer we do not know, and this throws.
 */
export async function charge({ payment, amount, currency, card }: Payment): Promise<Settled> {
  const { status, body } = await call('card-processor', 'POST /charges', {
    body: { amount, currency, token: card, reference: payment }, key: payment, secret: KEY, within: PATIENCE
  })
  if (status < 300 && body?.state === 'taken' && body.charge) return { state: 'taken', charge: body.charge }
  if (status < 300 && body?.state === 'declined') return { state: 'declined', charge: null }
  throw Object.assign(new Error(`The card processor said ${status}, and not how the payment ended.`), { code: status })
}
