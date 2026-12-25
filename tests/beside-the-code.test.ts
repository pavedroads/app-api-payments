// What stands beside the code has to fit it: the played neighbours, the test data (`pave app run` uses both), and the page for a bad night.
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { test } from 'node:test'
import { makeTables } from '../src/platform/database.ts'
import { record } from '../src/recorder.ts'
import { business, cardProcessor, neighbour, startPayments, until, type Asked } from './company.ts'
import { startDatabase } from './database.ts'

const played = (name: string) => {
  const entries: { method: string; path: string; answer: { status: number; body: object } }[] = JSON.parse(readFileSync(`tests/stand-ins/${name}.json`, 'utf8'))
  return ({ path }: Asked) => entries.find(entry => entry.path === path)!.answer
}

test('payments runs on a laptop, with test data and without its neighbours', async t => {
  const { pay, read, rows } = await startPayments(t, played('card-processor'))
  await rows(readFileSync('tables/test-data.sql', 'utf8'))
  assert.equal((await read(`/payments?business=${business}`, 'merchant-app')).body.payments.length, 5)
  assert.equal((await pay()).body.state, 'taken')
  await until(async () => (await read('/payments/pay_000000000laptop7', 'refunds')).body.state === 'taken')

  process.env.LEDGER_URL = (await neighbour(t, played('ledger'))).url
  for (const { message } of await rows('select message from outbox')) await record(message)
})

test('the page for a bad night can send payments to ledger again', async t => {
  const DB_URL = process.env.DB_URL = await startDatabase(t), { pay, rows } = await startPayments(t, cardProcessor().charge, { DB_URL })
  await pay()
  const tables = mkdtempSync(`${tmpdir()}/tables-`)
  cpSync('tables', tables, { recursive: true })
  writeFileSync(`${tables}/0002-send-the-payments-again.sql`, /```sql\n([^]*?)```/.exec(readFileSync('docs/when-it-fails.md', 'utf8'))![1])
  await makeTables(tables)          // the next version starts
  await makeTables(tables)          // and so does its second copy
  const [first, again, ...more] = await rows('select topic, key, message from outbox order by id')
  assert.deepEqual([again, more], [first, []])
})
