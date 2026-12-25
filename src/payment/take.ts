// Takes a payment so that it can't get lost and can't be taken twice, also when the card processor is late, silent, or asked again.
//   1. Write down that we ask.   2. Ask, with the payment's number as the key.   3. Write down what it said, together with the message about it.
// When the program ends between two of these steps, the row still says `asked`, and somebody asks again with the same key.
import { Refused } from '../platform/callers.ts'
import { query, together } from '../platform/database.ts'
import { printError } from '../platform/lines.ts'
import { sendLater } from '../platform/outbox.ts'
import { charge, type Settled } from './card-processor.ts'
import type { PaymentMade } from './entry.ts'
import { feeOf } from './fee.ts'
import { digestOf, newNumber, time, type Payment, type Wish } from './payment.ts'

/** The payment behind this key. It is new when nobody has sent the key before. */
export async function take(key: string, wish: Wish): Promise<{ payment: Payment; isNew: boolean }> {
  const { business, amount, currency, card } = wish, digest = digestOf(business, amount, currency, card)
  const [written] = await query(
    'insert into payments (payment, business, amount, currency, card, key, wish) values ($1, $2, $3, $4, $5, $6, $7) on conflict (key) do nothing returning *',
    [newNumber(), business, amount, currency, card, digestOf(key), digest]) as Payment[]
  const payment = written ?? (await query('select * from payments where key = $1', [digestOf(key)]) as Payment[])[0]
  if (payment.wish !== digest) throw new Refused(409, 'This Idempotency-Key belongs to another payment. Nothing was taken now. Take a new key for a new payment.')
  return { payment: payment.state === 'asked' ? await ask(payment) : payment, isNew: written !== undefined }
}

/** Asks the card processor and writes down what it said. When anything fails here the money may be taken, so we never say "it did not work". The payment stays `asked`. */
export async function ask(payment: Payment): Promise<Payment> {
  try {
    return await settle(payment, await charge(payment))
  } catch (error) {
    printError('no answer about a payment yet', error, { level: 'warning', key: payment.payment })
    return payment
  }
}

/** The first answer counts. A second one finds nothing to change, so it makes no second message either. */
const settle = ({ payment, business, amount, currency, at }: Payment, { state, charge }: Settled): Promise<Payment> => together(async query => {
  const [settled] = await query("update payments set state = $2, charge = $3, fee = $4, card = null where payment = $1 and state = 'asked' returning *",
    [payment, state, charge, state === 'taken' ? feeOf(amount) : null]) as Payment[]
  if (!settled) return (await query('select * from payments where payment = $1', [payment]) as Payment[])[0]
  if (settled.fee !== null) await sendLater(query, 'payment-made', payment, { payment, business, amount, fee: settled.fee, currency, at: time(at) } satisfies PaymentMade)
  return settled
})
