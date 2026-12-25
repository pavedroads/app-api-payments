// The component `api`: takes payments from everybody, and tells merchant-app and refunds what became of them.
import { Refused } from './platform/callers.ts'
import { printError } from './platform/lines.ts'
import { serve, type Answer, type Call } from './platform/serve.ts'
import { keepAsking } from './payment/ask-again.ts'
import { browserAsks, fromTill } from './payment/browser.ts'
import { findPayment, newestOf } from './payment/find.ts'
import { wishIn, type State } from './payment/payment.ts'
import { take } from './payment/take.ts'

/** What the customer reads. When we do not know yet, we say so. */
const MESSAGE: Record<State, string | undefined> = {
  taken: undefined,
  declined: 'The bank of this card said no.',
  asked: 'The bank of this card has not answered yet. Please wait, and do not pay a second time. The money is taken once at most.'
}

async function pay({ body, headers, query }: Call): Promise<Answer> {
  const { key, wish } = wishIn(body, headers['idempotency-key'], query)
  const { payment: { payment, state }, isNew } = await take(key, wish).catch(notNow)
  return { status: state === 'asked' ? 202 : isNew ? 201 : 200, body: { payment, state, message: MESSAGE[state] } }
}

/** Our own database is away. Perhaps the payment was written down and perhaps not, so we don't say "it did not work". The same key makes the next try safe. */
function notNow(error: unknown): never {
  if (error instanceof Refused) throw error
  printError('could not write a payment down', error)
  throw new Refused(503, 'Something is wrong on our side. Please try this payment again in a minute. The money is taken once at most.')
}

export async function start(): Promise<void> {
  await serve({
    'POST /payments': fromTill({ action: 'pay', answer: pay }),
    'OPTIONS /payments': browserAsks,
    'GET /payments': { action: 'read', answer: async ({ query }) => ({ body: await newestOf(query.get('business'), query.get('before')) }) },
    'GET /payments/:payment': { action: 'read', answer: async ({ path }) => ({ body: await findPayment(path.payment) }) }
  })
  keepAsking()
}
