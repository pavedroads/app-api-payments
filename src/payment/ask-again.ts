// Payments whose answer never came: the card processor was silent, or the program ended in the middle. The customer may have left, so we ask by ourselves.
import { query } from '../platform/database.ts'
import { print, printError } from '../platform/lines.ts'
import { beforeStop } from '../platform/stop.ts'
import type { Payment } from './payment.ts'
import { ask } from './take.ts'

const AT_ONCE = 10

/**
 * Asks about ten of them, and says whether more may wait behind these.
 * The pause grows with the time that a payment has waited, from ten seconds to ten minutes. Another copy leaves a payment alone that we ask about.
 */
async function askAgain(): Promise<boolean> {
  const waiting = await query(`
    update payments set next_ask = now() + least(greatest(now() - at, interval '10 seconds'), interval '10 minutes')
    where payment in (select payment from payments where state = 'asked' and next_ask <= now() order by next_ask limit ${AT_ONCE} for update skip locked)
    returning *`) as Payment[]
  if (waiting.length === 0) return false
  const after = await Promise.all(waiting.map(ask))
  print('asked again about payments without an answer', { count: waiting.length })
  return after.length === AT_ONCE && after.every(payment => payment.state !== 'asked')
}

/** Looks every five seconds. When the card processor is back after a while, it goes on at once until nobody waits. */
export function keepAsking(): void {
  let stopping = false, turn: Promise<void> | undefined
  const look = async () => { while (!stopping && await askAgain()); }
  const clock = setInterval(() => { turn ??= look().catch(error => printError('could not ask again', error)).finally(() => { turn = undefined }) }, 5000)
  beforeStop(async () => { stopping = true; clearInterval(clock); await turn })
}
