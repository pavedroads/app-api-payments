import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { holdsCardNumber } from '../src/payment/card.ts'
import { coffee, neighbour, startPayments, until } from './company.ts'

// The number that card companies give out for tests. It is made here, so that it stands in no file of ours either.
const number = '4242'.repeat(4), inGroups = (sign: string) => number.match(/..../g)!.join(sign)

test('Somebody types the number of their card', async t => {
  const collector = await neighbour(t, () => ({}))
  const { pay, ask, read, rows, lines, processor } = await startPayments(t, undefined, { OTEL_EXPORTER_OTLP_ENDPOINT: collector.url })
  const answers = [
    ...await Promise.all([number, Number(number), inGroups(' '), inGroups('-'), `tok_ok_${number}`].map(card => pay({ ...coffee, card }))),
    await pay({ ...coffee, business: number }),
    await pay({ ...coffee, note: `my card is ${inGroups(' ')}, thanks` }),
    await pay(coffee, number),
    await pay(coffee, `a-key-${inGroups('-')}`),
    await ask(`/payments?card=${inGroups('%20')}`, { method: 'POST', headers: { 'idempotency-key': randomUUID() }, body: JSON.stringify(coffee) })
  ]
  for (const { status, body } of answers) {
    assert.equal(status, 422)
    assert.match(body.message, /looks like the number of a real card. Nothing was taken/)
  }
  answers.push(await read(`/payments/${number}`, 'refunds'), await read(`/payments?business=${number}`, 'merchant-app'), await read(`/${number}`))
  assert.deepEqual(answers.slice(-3).map(({ status }) => status), [404, 422, 404])

  // Traces go out every two seconds. The last call has no route, so its trace has no address.
  await until(() => JSON.stringify(collector.asked).split(/"name":"(?:GET|POST) \/payments/).length === answers.length)
  const everything = JSON.stringify([answers, lines, collector.asked, await rows('select * from payments'), await rows('select * from outbox'), await rows('select * from answers')])
  for (const written of [number, inGroups(' '), inGroups('-')]) assert.ok(!everything.includes(written))
  assert.deepEqual(await rows('select * from payments'), [])
  assert.equal(processor.asked.length, 0)
})

test('what looks like a card and what does not', () => {
  const cards = [number, inGroups(' '), inGroups('-'), `"${number}"`, '3782 822463 10005', '6011'.padEnd(15, '1') + '7']
  const others = [
    '4242424242424241', '1766629800000', '20261225031000', 'pay_a1b2c3d4e5f6g7h8', 'biz_cornercafe000001', 'tok_ok_0000000000000001', JSON.stringify(coffee),
    `a${number}`, `${number}0000`, '0044 20 7946 0000'
  ]
  for (const card of cards) assert.ok(holdsCardNumber(card), card)
  for (const other of others) assert.ok(!holdsCardNumber(other), other)
  for (let times = 0; times < 20_000; times++) assert.ok(!holdsCardNumber(randomUUID()))          // the key of most callers
})
