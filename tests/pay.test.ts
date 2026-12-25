import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { cardProcessor, coffee, startPayments } from './company.ts'

test('A coffee and a sandwich', async t => {
  const { pay, processor } = await startPayments(t)
  const { status, body } = await pay()
  assert.equal(status, 201)
  assert.match(body.payment, /^pay_[a-z0-9]{16}$/)
  assert.deepEqual(body, { payment: body.payment, state: 'taken' })
  const [{ path, headers, body: sent }] = processor.asked
  assert.equal(path, '/charges')
  assert.equal(headers.authorization, 'Bearer a-made-up-key')
  assert.equal(headers['idempotency-key'], body.payment)
  assert.deepEqual(sent, { amount: 1250, currency: 'GBP', token: coffee.card, reference: body.payment })
})

test('The bank says no', async t => {
  const { pay } = await startPayments(t)
  const { status, body } = await pay({ ...coffee, card: 'tok_declined_0000000000000001' })
  assert.equal(status, 201)
  assert.deepEqual(body, { payment: body.payment, state: 'declined', message: 'The bank of this card said no.' })
})

test('Pressed twice', async t => {
  const { charges, charge } = cardProcessor(), key = randomUUID()
  const { pay, rows } = await startPayments(t, charge)
  const answers = [...await Promise.all([pay(coffee, key), pay(coffee, key)]), await pay(coffee, key)]
  assert.equal(new Set(answers.map(({ body }) => body.payment)).size, 1)
  assert.deepEqual(answers.map(({ body }) => body.state), ['taken', 'taken', 'taken'])
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 200, 201])
  assert.equal(charges.size, 1)
  assert.equal((await rows('select * from outbox')).length, 1)
})

test('One key for two payments', async t => {
  const { charges, charge } = cardProcessor(), key = randomUUID()
  const { pay } = await startPayments(t, charge)
  await pay(coffee, key)
  const { status, body } = await pay({ ...coffee, amount: 9900 }, key)
  assert.equal(status, 409)
  assert.match(body.message, /belongs to another payment. Nothing was taken now/)
  assert.equal(charges.size, 1)
})

test('Half a penny', async t => {
  const { pay, processor, rows } = await startPayments(t)
  const wrong: [object, RegExp, string?][] = [
    [{ ...coffee, amount: 12.5 }, /amount/], [{ ...coffee, amount: undefined }, /amount/], [{ ...coffee, amount: '1250' }, /amount/],
    [{ ...coffee, amount: 0 }, /amount/], [{ ...coffee, amount: 1_000_001 }, /amount/], [{ ...coffee, currency: 'EUR' }, /currency/],
    [{ ...coffee, business: undefined }, /business/], [{ ...coffee, card: undefined }, /card/], [{ ...coffee, card: 'a card' }, /card/], [{}, /business/],
    [{ ...coffee, business: [coffee.business] }, /business/], [{ ...coffee, card: [coffee.card] }, /card/], [{ ...coffee, amount: [1250] }, /amount/], [[coffee], /business/],
    [coffee, /Idempotency-Key/, 'short']
  ]
  for (const [body, words, key] of wrong) {
    const { status, body: said } = await pay(body, key)
    assert.ok(status === 422 || status === 400, `${JSON.stringify(body)} gets ${status}`)
    assert.match(said.message, words)
    assert.ok(said.page)
  }
  assert.equal(processor.asked.length, 0)
  assert.deepEqual(await rows('select * from payments'), [])
})

test('The fee for a coffee', async t => {
  const { pay, rows } = await startPayments(t)
  for (const amount of [1250, 1, 1_000_000]) await pay({ ...coffee, amount })
  assert.deepEqual((await rows('select amount, fee from payments order by at')), [{ amount: 1250, fee: 22 }, { amount: 1, fee: 1 }, { amount: 1_000_000, fee: 14_005 }])
})

test('The topic is away', async t => {
  const { pay, rows } = await startPayments(t)
  const { status, body: { payment } } = await pay()
  assert.equal(status, 201)
  const [{ topic, key, message }] = await rows('select * from outbox')
  assert.deepEqual({ topic, key }, { topic: 'payment-made', key: payment })
  assert.match(message.at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/)
  assert.deepEqual(message, { payment, business: coffee.business, amount: 1250, fee: 22, currency: 'GBP', at: message.at })
})
