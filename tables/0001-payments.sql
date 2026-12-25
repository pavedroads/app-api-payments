-- One row for each payment, written before the card processor is asked. So no payment gets lost, whatever happens afterwards.
create table payments (
  payment  text primary key,
  business text not null,
  amount   integer not null check (amount between 1 and 1000000),
  currency text not null,
  state    text not null default 'asked' check (state in ('asked', 'taken', 'declined')),
  at       timestamptz not null default now(),
  charge   text,                                   -- the card processor's own number for it, when the money was taken
  fee      integer,                                -- ours, as we agreed it on that day
  card     text,                                   -- the token. It goes as soon as we know the answer
  key      text not null unique,                   -- a digest of the Idempotency-Key that came with it
  wish     text not null,                          -- a digest of what the customer wanted with this key
  next_ask timestamptz not null default now() + interval '15 seconds'
);
create index payments_of_a_business on payments (business, at desc, payment desc);
create index payments_without_an_answer on payments (next_ask) where state = 'asked';
