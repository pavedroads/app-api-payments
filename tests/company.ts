// Plays the rest of the company for one test: the card processor, the apps that call us, and a customer who pays.
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto'
import { once } from 'node:events'
import { createServer, type IncomingHttpHeaders } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { TestContext } from 'node:test'
import pg from 'pg'
import { startDatabase } from './database.ts'
import { start } from './start.ts'

export type Asked = { path: string; headers: IncomingHttpHeaders; body: any }
type Said = { status?: number; body?: unknown } | 'nothing'

/** Another program. The test decides what it answers, and sees what it was asked. */
export async function neighbour(t: TestContext, answer: (asked: Asked) => Said | Promise<Said>) {
  const asked: Asked[] = []
  const server = createServer(async (request, reply) => {
    const parts: Buffer[] = []
    for await (const part of request) parts.push(part)
    asked.push({ path: request.url!, headers: request.headers, body: JSON.parse(Buffer.concat(parts).toString()) })
    const said = await answer(asked.at(-1)!)
    if (said !== 'nothing') reply.writeHead(said.status ?? 200, { 'content-type': 'application/json' }).end(JSON.stringify(said.body))
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close(); server.closeAllConnections() })
  return { asked, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }
}

/** The card processor as we agreed with it: it takes the money once for each key, and then always says the same about it. */
export function cardProcessor() {
  const charges = new Map<string, object>()
  const charge = ({ headers, body }: Asked) => {
    const key = String(headers['idempotency-key'])
    if (!charges.has(key)) charges.set(key, body.token.startsWith('tok_declined_') ? { state: 'declined' } : { charge: `ch_${body.reference.slice(4)}`, state: 'taken' })
    return { status: 201, body: charges.get(key) }
  }
  return { charges, charge }
}

const cluster = generateKeyPairSync('rsa', { modulusLength: 2048 })
/** The pass that the cluster gives to another app for a call to us. */
export function passOf(caller: string): string {
  const says = { aud: ['payments'], exp: Math.floor(Date.now() / 1000) + 3600, 'kubernetes.io': { namespace: `dp-pavedroads-${caller}-staging-0a1b2c3d`, serviceaccount: { name: `${caller}.api` } } }
  const text = [{ alg: 'RS256', kid: 'one' }, says].map(part => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.')
  return `Bearer ${text}.${sign('RSA-SHA256', Buffer.from(text), cluster.privateKey).toString('base64url')}`
}

export const business = 'biz_cornercafe000001'
export const coffee = { business, amount: 1250, currency: 'GBP', card: 'tok_ok_0000000000000001' }

/** `api` with a database of its own. Nobody answers at the topic, so every message waits in the outbox, where a test can see it. */
export async function startPayments(t: TestContext, charge: (asked: Asked) => Said | Promise<Said> = cardProcessor().charge, more: Record<string, string> = {}) {
  const processor = await neighbour(t, charge)
  const environment = {
    DB_URL: await startDatabase(t), PAYMENT_MADE_URL: 'nats://nobody:none@127.0.0.1:9', CARD_PROCESSOR_URL: processor.url, CARD_PROCESSOR_KEY: 'a-made-up-key',
    FEE_PER_THOUSAND: '14', FEE_FIXED: '5', CALLER_KEYS: JSON.stringify({ keys: [{ ...cluster.publicKey.export({ format: 'jwk' }), kid: 'one' }] }), ...more
  }
  const api = await start(t, 'api', environment)

  async function ask(path: string, { address = api.address, ...options }: RequestInit & { address?: string } = {}) {
    const answer = await fetch(address + path, options)
    return { status: answer.status, body: await answer.json() as any }
  }
  return {
    ...api, processor, environment, ask,
    pay: (body: object = coffee, key: string = randomUUID(), address?: string) =>
      ask('/payments', { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': key }, body: JSON.stringify(body), address }),
    read: (path: string, caller?: string) => ask(path, { headers: caller ? { authorization: passOf(caller) } : {} }),
    async rows(sql: string): Promise<any[]> {
      const database = new pg.Client(environment.DB_URL)
      await database.connect()
      try { return (await database.query(sql)).rows } finally { await database.end() }
    }
  }
}

/** Looks again and again until it is so, for twenty seconds at most. */
export async function until(isSo: () => Promise<boolean> | boolean): Promise<void> {
  for (let tries = 0; tries < 200; tries++) {
    if (await isSo()) return
    await new Promise(done => setTimeout(done, 100))
  }
  throw new Error('It did not happen within twenty seconds.')
}
