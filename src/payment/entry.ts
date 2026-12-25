/** What the topic payment-made says about one payment. */
export type PaymentMade = { payment: string; business: string; amount: number; fee: number; currency: string; at: string }

/** How the books see a payment: the money lies at the bank, we owe it to the business, and the fee is ours. The lines add up to nought. */
export function entryOf({ payment, business, amount, fee, at }: PaymentMade) {
  const lines = [
    { account: 'bank', amount },
    { account: business, amount: fee - amount },
    { account: 'fees', amount: -fee }
  ]
  return { entry: `payment:${payment}`, at, lines: lines.filter(line => line.amount !== 0) }
}
