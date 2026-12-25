// What a payment is, and what somebody has to send for one.
import { createHash, randomInt } from 'node:crypto'
import { Refused } from '../platform/callers.ts'
import { holdsCardNumber } from './card.ts'

/** What a customer wants. Money is a whole number of pence, `card` is the token that the card page made. */
export type Wish = { business: string; amount: number; currency: string; card: string }

/** asked: the card processor has not told us yet. taken and declined are for good. */
export type State = 'asked' | 'taken' | 'declined'

/** A row of the table payments. */
export type Payment = Wish & { payment: string; state: State; at: Date; charge: string | null; fee: number | null; wish: string }

/** Sixteen letters and digits after pay_, so nobody can guess the next one. */
export function newNumber(): string {
  const signs = 'abcdefghijklmnopqrstuvwxyz0123456789'
  return `pay_${Array.from({ length: 16 }, () => signs[randomInt(signs.length)]).join('')}`
}

// A list with one good word in it passes a pattern too, so each of these looks at the type first.
export const isPayment = (word: unknown): word is string => typeof word === 'string' && /^pay_[a-z0-9]{16}$/.test(word)
export const isBusiness = (word: unknown): word is string => typeof word === 'string' && /^biz_[a-z0-9]{16}$/.test(word)
const isToken = (word: unknown): word is string => typeof word === 'string' && /^tok_\w{1,100}$/.test(word)

/** All our apps write a time like this: 2026-12-25T03:10:00Z */
export const time = (at: Date) => `${at.toISOString().slice(0, 19)}Z`

/** Looks at all that came before a word of it is written down. No sentence repeats what somebody sent. */
export function wishIn(body: any, key: unknown, query: URLSearchParams): { key: string; wish: Wish } {
  if (holdsCardNumber([JSON.stringify(body), key, ...query].join(' '))) throw new Refused(422, 'This looks like the number of a real card. Nothing was taken, and we did not keep it. Send the token from the card page, never the number.')
  if (typeof key !== 'string' || !/^[\x21-\x7e]{8,200}$/.test(key)) throw new Refused(400, 'Send an Idempotency-Key with each payment, 8 to 200 random letters. Send the same one when you try again, so nobody pays twice.')
  const { business, amount, currency, card } = body ?? {}
  const wrong = !isBusiness(business) ? 'business is the number of a business: biz_ and 16 letters or digits.'
    : !Number.isInteger(amount) || amount < 1 || amount > 1_000_000 ? 'amount is a whole number of pence, from 1 to 1000000.'
    : currency !== 'GBP' ? 'currency is GBP. We take no other money yet.'
    : !isToken(card) ? 'card is the token from the card page. It begins with tok_.'
    : undefined
  if (wrong) throw new Refused(422, `Nothing was taken. ${wrong}`)
  return { key, wish: { business, amount, currency, card } }
}

/** Two calls want the same when this is the same. The key goes in like this too: it is free text from a stranger, and we only have to know it again. */
export const digestOf = (...words: (string | number)[]): string => createHash('sha256').update(JSON.stringify(words)).digest('hex')
