// What merchant-app and refunds may read.
import { Refused } from '../platform/callers.ts'
import { query } from '../platform/database.ts'
import { isBusiness, isPayment, time, type Payment } from './payment.ts'

/** `givenBack` is always 0: refunds keeps these sums, and may not tell us. */
const shown = ({ payment, business, amount, currency, state, at }: Payment) => ({ payment, business, amount, currency, state, at: time(at), givenBack: 0 })

/** One payment. It holds the card processor's number too, because refunds needs that to send the money back. */
export async function findPayment(number: string) {
  const [payment] = isPayment(number) ? await query('select * from payments where payment = $1', [number]) as Payment[] : []
  if (!payment) throw new Refused(404, 'There is no payment with this number.')
  return { ...shown(payment), charge: payment.charge }
}

/** The newest 50 of a business. `before` is the last payment that the caller has already: then the next 50 come. */
export async function newestOf(business: string | null, before: string | null) {
  if (!business || !isBusiness(business)) throw new Refused(422, 'Say whose payments you want to see: ?business=biz_ and 16 letters or digits.')
  if (before !== null && !isPayment(before)) throw new Refused(422, 'before is the number of the last payment that you have, such as pay_ and 16 letters or digits.')
  const payments = await query(`
    select * from payments
    where business = $1 and ($2::text is null or (at, payment) < (select at, payment from payments where payment = $2))
    order by at desc, payment desc limit 50`, [business, before]) as Payment[]
  return { payments: payments.map(shown) }
}
