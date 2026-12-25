# When payments fails at 3 am

Nobody expects you to mend the code at night. Bring back what worked, then write down what you saw. No payment gets lost while you look: each one stands in the database before the card processor hears of it.

1. **Was there a release today?** `pave app status payments` says so. Then go back, that takes less than five minutes:

   ```sh
   pave release rollback payments --reason "what you saw"
   ```
2. **No release?** Look at the last lines: `pave app logs payments`.

   | You read | It means | Do this |
   |---|---|---|
   | `no answer about a payment yet`, now and then | The card processor was slow. We ask again by ourselves | Nothing |
   | The same for every payment, `error` is `NoAnswer` | The card processor is down. Customers read that we do not know yet | Call the card processor. Later every payment gets its answer by itself |
   | The same for every payment, `error` is `Error`, with a `code` such as 401 | It answers, and refuses us. 401: it does not know our key. 403: nobody may call it from this environment | Look whether `CARD_PROCESSOR_KEY` is new: `pave secret list payments`. Once it lets us in, the payments go on by themselves |
   | `could not write a payment down` | Our database does not answer. No money is taken | Look at the database on the page of the app |
   | `waits for an answer`, `called` is `ledger` | ledger is down, or it does not let us in. The messages wait for it, and nothing is lost | Look at the page of ledger. Is it well there? Then its last release may have closed the door to us: `openTo` in its `app.yaml` needs `payments: [write]` |
   | `message failed`, or `message put aside`, topic `payment-made` | ledger said no to an entry, and `code` is its status. The message comes again after 5 seconds, 30 seconds, 2 minutes and 10 minutes. After the fifth time it is put aside, and the others go on | One can wait for the morning. If all fail, look for a release of ledger today |
   | `the outbox waits`, `waits for the topic` or `the topic does not answer` | The topic is away. Customers can still pay, and what we want to send waits in our database | Nothing, if it ends within minutes. The messages go out later |
   | `did not end well` | Something took too long when the program stopped. The platform starts the next one | Nothing, if the next one runs |
   | `failed`, right after a start | The program can't start. `at` says where: a setting, a secret or the database | Compare `app.yaml` with the last version that ran |
   | Nothing at all | It may not be this app | `pave app list` shows what else is down |
3. **It is not this app?** Its page shows whom it calls. The team of that app is on call too.
4. **It goes on hurting somebody?** `pave app pause payments` stops it and keeps its data. One person is enough for that. Nobody can pay any more then, so think of the shops first.

Never send a payment to the card processor by hand. The app does that with the right key, and with another key a customer pays twice.

## In the morning

**A payment is still `asked` after a day.** Ask the card processor about it, by its number `pay_…`. We write down only what they say.

**ledger lacks payments,** because messages were put aside or the topic lost its disk. Every payment stands in our database with its fee. Nobody can type into the database of production, so the next version does it. Put this into the next file in `tables/`, such as `0002-send-the-payments-again.sql`, and release it. It runs once, sends the payments of the last two days again, and ledger takes each one once:

```sql
insert into outbox (topic, key, message)
select 'payment-made', payment, json_build_object(
  'payment', payment, 'business', business, 'amount', amount, 'fee', fee, 'currency', currency,
  'at', to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
from payments where state = 'taken' and at > now() - interval '2 days';
```

Then add a line to the table above about what you saw.
