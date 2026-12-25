// The till is a page of merchant-app. It runs in the customer's browser and calls us from there, so no card ever passes through merchant-app.
// A browser lets a page call another address only when that address says yes (CORS). We say yes to this one page.
import { app } from '../platform/app.ts'
import { Refused } from '../platform/callers.ts'
import type { Call, Route } from '../platform/serve.ts'

/** merchant-app of the same environment answers at our own address, with its name in the place of ours. */
function yesTo({ headers: { origin = '', host = '' } }: Call): Record<string, string> {
  const isTheTill = host.startsWith(`${app.name}.`) && URL.parse(origin)?.host === host.replace(app.name, 'merchant-app')
  return { vary: 'origin', ...(isTheTill ? { 'access-control-allow-origin': origin } : {}) }
}

/** The browser asks before it sends a payment. */
export const browserAsks: Route = {
  action: 'anybody',
  answer: call => ({ status: 204, headers: { ...yesTo(call), 'access-control-allow-headers': 'content-type, idempotency-key', 'access-control-max-age': '3600' } })
}

/** The page may read what we answer. A no as well, because the customer has to see it. */
export const fromTill = ({ action, answer }: Route): Route => ({
  action,
  async answer(call) {
    try {
      return { ...await answer(call), headers: yesTo(call) }
    } catch (error) {
      if (!(error instanceof Refused)) throw error
      return { status: error.status, body: { message: error.message, page: error.page }, headers: yesTo(call) }
    }
  }
})
