import assert from 'node:assert/strict'
import { after, test, type TestContext } from 'node:test'
import type { PaymentMade } from '../src/payment/entry.ts'
import { NoAnswer } from '../src/platform/calls.ts'
import { record } from '../src/recorder.ts'
import { business, neighbour } from './company.ts'

const payment: PaymentMade = { payment: 'pay_a1b2c3d4e5f6g7h8', business, amount: 1250, fee: 22, currency: 'GBP', at: '2026-12-25T03:10:00Z' }
after(() => { delete process.env.LEDGER_URL })

async function ledger(t: TestContext, ...statuses: number[]) {
  const { asked, url } = await neighbour(t, () => ({ status: statuses.shift() ?? 200, body: {} }))
  process.env.LEDGER_URL = url
  return asked
}

test('A payment goes into the books', async t => {
  const asked = await ledger(t, 201)
  await record(payment)
  assert.equal(asked[0].path, '/entries')
  assert.equal(asked[0].headers['idempotency-key'], 'payment:pay_a1b2c3d4e5f6g7h8')
  assert.deepEqual(asked[0].body, {
    entry: 'payment:pay_a1b2c3d4e5f6g7h8', at: '2026-12-25T03:10:00Z',
    lines: [{ account: 'bank', amount: 1250 }, { account: business, amount: -1228 }, { account: 'fees', amount: -22 }]
  })
  // A penny is all fee, so there is no line for the business.
  await record({ ...payment, amount: 1, fee: 1 })
  assert.deepEqual(asked[1].body.lines, [{ account: 'bank', amount: 1 }, { account: 'fees', amount: -1 }])
  for (const { body } of asked) assert.equal(body.lines.reduce((sum: number, line: { amount: number }) => sum + line.amount, 0), 0)
})

test('The same message twice', async t => {
  const asked = await ledger(t, 201, 200)
  await record(payment)
  await record(payment)
  assert.deepEqual(asked[1].body, asked[0].body)
  assert.equal(asked[1].headers['idempotency-key'], asked[0].headers['idempotency-key'])
})

test('The ledger is down for a while', async t => {
  await ledger(t, 503, 201)
  await assert.rejects(record(payment), NoAnswer)          // `work` of the platform holds the message and asks again
  await record(payment)
})

test('The ledger says no', async t => {
  await ledger(t, 409)
  await assert.rejects(record(payment), error => !(error instanceof NoAnswer) && !(error as Error).message.includes(business))
})

test('The ledger does not let us in for a while', async t => {
  await ledger(t, 401, 403, 404, 201)
  // `work` of the platform holds the message after a NoAnswer without a mistake, however long it takes. Everything else is put aside after five times.
  for (const no of [401, 403, 404]) await assert.rejects(record(payment), error => error instanceof NoAnswer && !error.mistake, `${no}`)
  await record(payment)
})
