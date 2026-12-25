// The component `recorder`: writes each payment into the books. The ledger takes an entry once by its name, so a message that comes twice changes nothing.
import { call, NoAnswer } from './platform/calls.ts'
import { work } from './platform/topic.ts'
import { entryOf, type PaymentMade } from './payment/entry.ts'

export async function record(payment: PaymentMade): Promise<void> {
  const entry = entryOf(payment)
  const { status } = await call('ledger', 'POST /entries', { body: entry, key: entry.entry })
  if (status === 200 || status === 201) return
  // Only these two are about this entry. Every other no is about us, such as a pass that does not count right now: then the message waits.
  if (status !== 409 && status !== 422) throw new NoAnswer(`The ledger does not let us in: ${status}.`, 'ledger')
  throw Object.assign(new Error(`The ledger refused an entry with ${status}.`), { code: status })
}

export const start = () => work('payment-made', record)
