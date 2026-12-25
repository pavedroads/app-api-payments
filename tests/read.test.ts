import assert from 'node:assert/strict'
import { test } from 'node:test'
import { business, coffee, startPayments } from './company.ts'

test('Refunds asks about a payment', async t => {
  const { pay, read } = await startPayments(t)
  const { body: { payment } } = await pay()
  const { status, body } = await read(`/payments/${payment}`, 'refunds')
  assert.equal(status, 200)
  assert.match(body.at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/)
  assert.deepEqual(body, { payment, business, amount: 1250, currency: 'GBP', state: 'taken', at: body.at, givenBack: 0, charge: `ch_${payment.slice(4)}` })
  assert.equal((await read('/payments/pay_nobodyhasthis000', 'refunds')).status, 404)
})

test('A stranger wants to read', async t => {
  const { pay, read } = await startPayments(t)
  const { body: { payment } } = await pay()
  for (const path of [`/payments/${payment}`, `/payments?business=${business}`]) {
    const { status, body } = await read(path)
    assert.equal(status, 403)
    assert.match(body.message, /came without a pass, so payments does not know who wants to "read"/)
  }
  assert.equal((await read(`/payments/${payment}`, 'payouts')).status, 403)
})

test('Sixty payments', async t => {
  const { pay, read, rows } = await startPayments(t)
  await pay({ ...coffee, business: 'biz_anothercafe00001' })
  // All within three seconds, so many of them have the same time.
  await rows(`insert into payments (payment, business, amount, currency, state, at, key, wish)
    select 'pay_' || lpad(n::text, 16, '0'), '${business}', n, 'GBP', 'taken', now() - n % 3 * interval '1 second', n, n from generate_series(1, 60) n`)
  const first = (await read(`/payments?business=${business}`, 'merchant-app')).body.payments
  const next = (await read(`/payments?business=${business}&before=${first.at(-1).payment}`, 'merchant-app')).body.payments
  assert.deepEqual([first.length, next.length], [50, 10])
  assert.equal(new Set([...first, ...next].map(one => one.payment)).size, 60)
  const times = [...first, ...next].map(one => one.at)
  assert.deepEqual(times, times.toSorted().reverse())
  assert.deepEqual(Object.keys(first[0]), ['payment', 'business', 'amount', 'currency', 'state', 'at', 'givenBack'])
  assert.deepEqual(await read('/payments?business=biz_nobodyhasthis000', 'merchant-app'), { status: 200, body: { payments: [] } })
  assert.equal((await read('/payments', 'merchant-app')).status, 422)
})
