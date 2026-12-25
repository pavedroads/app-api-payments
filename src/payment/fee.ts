import { setting } from '../platform/settings.ts'

// Read when the program starts. A mistake in app.yaml then stops the new version before it takes a payment, and the old one goes on.
const [PER_THOUSAND, FIXED] = ['FEE_PER_THOUSAND', 'FEE_FIXED'].map(name => {
  const value = Number(setting(name))
  if (!(value >= 0)) throw new Error(`${name} in app.yaml has to be a number.`)
  return value
})

/** Our fee in pence: a share of the amount and a fixed part, rounded down, and never more than the amount itself. */
export const feeOf = (amount: number): number => Math.min(amount, Math.floor(amount * PER_THOUSAND / 1000 + FIXED))
