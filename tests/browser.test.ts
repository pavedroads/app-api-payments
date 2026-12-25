import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { request, type IncomingMessage } from 'node:http'
import { test } from 'node:test'
import { coffee, startPayments } from './company.ts'

const till = 'http://merchant-app.staging.pavedroads.localhost:7080', here = 'payments.staging.pavedroads.localhost:7080'

/** What a browser does. `fetch` would not let us say which address was typed. */
async function browser(address: string, method: string, headers: Record<string, string>, body?: object): Promise<IncomingMessage> {
  const call = request(`${address}/payments`, { method, headers: { host: here, ...headers } }).end(body && JSON.stringify(body))
  const [answer] = await once(call, 'response') as [IncomingMessage]
  answer.resume()
  return answer
}
const question = { 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type,idempotency-key' }

test('The till of a café', async t => {
  const { address } = await startPayments(t)
  const may = await browser(address, 'OPTIONS', { origin: till, ...question })
  assert.equal(may.statusCode, 204)
  assert.equal(may.headers['access-control-allow-origin'], till)
  assert.equal(may.headers['access-control-allow-headers'], 'content-type, idempotency-key')
  const sent = { origin: till, 'content-type': 'application/json', 'idempotency-key': randomUUID() }
  const paid = await browser(address, 'POST', sent, coffee)
  assert.equal(paid.statusCode, 201)
  assert.equal(paid.headers['access-control-allow-origin'], till)
  const no = await browser(address, 'POST', sent, { ...coffee, amount: 1 })
  assert.equal(no.statusCode, 409)
  assert.equal(no.headers['access-control-allow-origin'], till)
})

test("Somebody else's page", async t => {
  const { address } = await startPayments(t)
  const strangers = [
    'https://shop.example', 'null', 'http://merchant-app.development.pavedroads.localhost:7080', 'http://merchant-app.staging.pavedroads.localhost', `${till}.example`,
    'http://payments.staging.pavedroads.localhost:7080', 'http://refunds.staging.pavedroads.localhost:7080', 'http://a.merchant-app.staging.pavedroads.localhost:7080'
  ]
  for (const origin of strangers) {
    const may = await browser(address, 'OPTIONS', { origin, ...question })
    assert.equal(may.headers['access-control-allow-origin'], undefined, origin)
    assert.equal(may.headers.vary, 'origin')
  }
  // A page that comes with an address of its own making gets no yes for it either.
  const may = await browser(address, 'OPTIONS', { host: 'shop.example', origin: 'https://shop.example', ...question })
  assert.equal(may.headers['access-control-allow-origin'], undefined)
})
