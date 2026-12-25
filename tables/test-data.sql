-- For your laptop only: two days of a café and one payment at a flower shop. Every business and every payment is invented.
insert into payments (payment, business, amount, currency, state, at, charge, fee, card, key, wish, next_ask) values
  ('pay_000000000laptop1', 'biz_cornercafe000001', 420, 'GBP', 'taken', '2026-12-23T09:12:54Z', 'ch_000000000laptop1', 10, null, 'laptop 1', 'laptop 1', now()),
  ('pay_000000000laptop2', 'biz_cornercafe000001', 650, 'GBP', 'taken', '2026-12-24T12:30:18Z', 'ch_000000000laptop2', 14, null, 'laptop 2', 'laptop 2', now()),
  ('pay_000000000laptop3', 'biz_cornercafe000001', 650, 'GBP', 'declined', '2026-12-24T12:31:05Z', null, null, null, 'laptop 3', 'laptop 3', now()),
  ('pay_000000000laptop4', 'biz_cornercafe000001', 2000, 'GBP', 'taken', '2026-12-24T14:02:40Z', 'ch_000000000laptop4', 33, null, 'laptop 4', 'laptop 4', now()),
  ('pay_000000000laptop5', 'biz_cornercafe000001', 340, 'GBP', 'taken', '2026-12-24T15:20:11Z', 'ch_000000000laptop5', 9, null, 'laptop 5', 'laptop 5', now()),
  ('pay_000000000laptop6', 'biz_flowershop000002', 3500, 'GBP', 'taken', '2026-12-24T16:05:30Z', 'ch_000000000laptop6', 54, null, 'laptop 6', 'laptop 6', now()),
  -- The card processor has not told us about this one yet. The app asks again, and the stand-in says yes.
  ('pay_000000000laptop7', 'biz_flowershop000002', 1800, 'GBP', 'asked', '2026-12-24T16:21:02Z', null, null, 'tok_ok_000000000laptop7', 'laptop 7', 'laptop 7', now());
