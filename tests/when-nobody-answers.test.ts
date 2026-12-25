// What if the card processor answers late, or not at all, or twice, or if we fail ourselves? A payment is neither lost nor taken twice.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { cardProcessor, coffee, startPayments, until, type Asked } from './company.ts'
import { start } from './start.ts'

test('The answer comes late', async t => {
  const { charges, charge } = cardProcessor(), key = randomUUID()
  let awake = false
  // It takes the money at once, but we do not hear of it.
  const { pay } = await startPayments(t, asked => { const said = charge(asked); return awake ? said : 'nothing' })
  const before = Date.now(), first = await pay(coffee, key)
  assert.ok(Date.now() - before < 8000)          // five seconds, and a slow computer
  assert.equal(first.status, 202)
  assert.equal(first.body.state, 'asked')
  assert.match(first.body.message, /has not answered yet.*do not pay a second time/)
  awake = true
  assert.deepEqual(await pay(coffee, key), { status: 200, body: { payment: first.body.payment, state: 'taken' } })
  assert.equal(charges.size, 1)
})

test('The card processor refuses us', async t => {
  const { charge } = cardProcessor(), key = randomUUID()
  let knowsUs = false
  const { pay, lines } = await startPayments(t, asked => knowsUs ? charge(asked) : { status: 401, body: { message: 'Who are you?' } })
  const { status, body } = await pay(coffee, key)
  assert.deepEqual([status, body.state], [202, 'asked'])
  const { level, key: about, code } = lines.find(({ event }) => event === 'no answer about a payment yet')!
  assert.deepEqual([level, about, code], ['warning', body.payment, 401])
  knowsUs = true
  assert.equal((await pay(coffee, key)).body.state, 'taken')
})

test('The customer has left', async t => {
  const { charges, charge } = cardProcessor()
  let awake = false
  const { pay, processor, rows, read } = await startPayments(t, asked => awake ? charge(asked) : { status: 503, body: { message: 'closed for a while' } })
  const { status, body: { payment } } = await pay()
  assert.equal(status, 202)
  assert.equal((await read(`/payments/${payment}`, 'merchant-app')).body.state, 'asked')
  assert.equal((await rows('select card from payments'))[0].card, coffee.card)          // without it we could not ask again
  awake = true
  await rows('update payments set next_ask = now()')                                    // no test waits for fifteen seconds
  await until(async () => (await read(`/payments/${payment}`, 'merchant-app')).body.state === 'taken')
  assert.equal((await rows('select card from payments'))[0].card, null)
  assert.deepEqual(new Set(processor.asked.map(({ headers }) => headers['idempotency-key'])), new Set([payment]))
  assert.equal(charges.size, 1)
  assert.equal((await rows('select * from outbox')).length, 1)
})

test('The program ends in the middle', async t => {
  const { charges, charge } = cardProcessor()
  let kill: (() => void) | undefined
  const answer = (asked: Asked) => { const said = charge(asked); kill?.(); return kill ? 'nothing' : said }
  const { program, ended, pay, rows, environment } = await startPayments(t, answer)
  kill = () => program.kill('SIGKILL')
  await assert.rejects(pay())
  await ended
  kill = undefined
  assert.equal((await rows('select state from payments'))[0].state, 'asked')
  await start(t, 'api', environment)
  await rows('update payments set next_ask = now()')
  await until(async () => (await rows('select state from payments'))[0].state === 'taken')
  assert.equal(charges.size, 1)
  assert.equal((await rows('select * from outbox')).length, 1)
})

test('Two answers for one payment', async t => {
  const { charges, charge } = cardProcessor(), key = randomUUID()
  let atOnce = 0, together = () => {}
  const both = new Promise<void>(done => { together = done })
  const slow = async (asked: Asked) => { const said = charge(asked); if (++atOnce === 2) together(); await both; return said }
  const { pay, processor, rows, environment } = await startPayments(t, slow)
  const second = await start(t, 'api', environment)
  const answers = await Promise.all([pay(coffee, key), pay(coffee, key, second.address)])
  assert.equal(processor.asked.length, 2)
  assert.deepEqual(answers.map(({ body }) => body.state), ['taken', 'taken'])
  assert.equal(answers[0].body.payment, answers[1].body.payment)
  assert.equal(charges.size, 1)
  assert.equal((await rows('select * from payments')).length, 1)
  assert.equal((await rows('select * from outbox')).length, 1)
})

test('Our own database is away', async t => {
  const { pay, processor, rows } = await startPayments(t), key = randomUUID()
  await rows('alter table payments rename to away')
  const { status, body } = await pay(coffee, key)
  assert.equal(status, 503)
  assert.match(body.message, /try this payment again in a minute. The money is taken once at most/)
  assert.equal(processor.asked.length, 0)
  await rows('alter table away rename to payments')
  assert.equal((await pay(coffee, key)).status, 201)
})
