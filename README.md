# payments

Takes a customer's payment. The app belongs to the team Checkout of Paved Roads, a payments company that we invented.

A customer pays on a page of merchant-app. Their card becomes a token there, and the browser sends us the token, never the card. `api` writes the payment down, asks the card processor for the money, and tells the customer how it went. Then `recorder` writes it into the books of ledger.

```mermaid
flowchart LR
  browser["the customer's browser"] -- pay --> api
  merchant-app -- read --> api
  refunds -- read --> api
  api --> card-processor
  api -- payment-made --> recorder
  recorder -- write --> ledger
```

## Who may call it

[app.yaml](app.yaml) says it. A calling app shows its pass, and each route needs one action.

| Call | Action | Answer |
|---|---|---|
| `POST /payments` `{"business": "biz_…", "amount": 1250, "currency": "GBP", "card": "tok_…"}`, with an `Idempotency-Key` | `pay`, open to everybody | 201 `{"payment": "pay_…", "state": "taken"}` |
| `GET /payments/pay_…` | `read` | the payment, with `charge`, the card processor's number for it. `givenBack` is always 0: refunds knows what went back |
| `GET /payments?business=biz_…` | `read` | `{"payments": […]}`, the newest 50. `&before=pay_…` gives the 50 before that one |

An amount is a whole number of pence. A payment is `asked`, and then `taken` or `declined` for good. Our fee stands in the settings of `app.yaml`: 14 of 1000 pence, and 5 pence.

## When nobody knows yet

The card processor can be late, or silent, or answer twice. No payment gets lost then, and none is taken twice:

1. We write the payment down as `asked` before we ask for the money.
2. We ask with the payment's own number as the key. The card processor takes the money once for each key, however often we ask.
3. After five seconds without an answer the customer gets **202** with `"state": "asked"`, and reads the truth: we do not know yet, please do not pay a second time.
4. The same call with the same `Idempotency-Key` says how it went. When nobody sends it, we ask by ourselves: after 15 seconds, and then with longer and longer pauses, ten minutes at most.

Only the words `taken` and `declined` end a payment. The code is [src/payment/take.ts](src/payment/take.ts), and [tests/when-nobody-answers.test.ts](tests/when-nobody-answers.test.ts) plays every case, also the one where our program is killed in the middle.

## When the answer is no

| You read | What to do |
|---|---|
| Send an Idempotency-Key with each payment | Make a random one for each payment, and send the same one when you try again |
| This Idempotency-Key belongs to another payment | The amount, the business or the card is not the one from before. A new payment needs a new key |
| This looks like the number of a real card | Send the token. We kept nothing of what came |
| Nothing was taken, and then a word | That word in your call is missing or wrong |
| This call came without a pass, or … may not "read" at payments | Only the apps under `openTo` may read, and each shows its pass. Ask Checkout for a line there |
| Something is wrong on our side | Send the same call again in a minute, with the same key |

A page may call us from the browser when it is merchant-app of the same environment. The browser refuses every other page.

## Try it

You need Node 26, and Docker for the last command.

```sh
npm ci
npm test
pave app run
```

The last command starts both components on your laptop, with a database, a topic and a few invented payments. ledger and the card processor are played from [tests/stand-ins/](tests/stand-ins/).

## Change it

What the app promises stands in [openspec/specs/](openspec/specs/), and each scenario has a test of the same name. So a change begins there. What a payment is stands in [src/payment/](src/payment/), one thought in each file.

A merge into `main` runs in development by itself, and then in staging. Production needs a yes: `pave release promote payments`. Then it gets 10, 50 and 100 of 100 calls.

How to run it: [docs/run.md](docs/run.md). When it fails: [docs/when-it-fails.md](docs/when-it-fails.md). The code is free to use under the [MIT licence](LICENSE).

<!-- A trial: this line is read once, and never comes in. -->
<!-- A second line, which nobody has read. -->
