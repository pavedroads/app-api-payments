# api Specification

## Purpose

What payments promises to the customer who pays, and to the apps that ask about a payment.

## Requirements

### Requirement: Nobody pays twice

`POST /payments` SHALL write a payment down before it asks the card processor. The same `Idempotency-Key` SHALL give the same payment, however often it comes. The card processor SHALL always be asked with the number of the payment as its key.

#### Scenario: A coffee and a sandwich

- **WHEN** a customer pays 1250 pence with a token from the card page
- **THEN** the answer is 201 with the number of the payment and the state `taken`

#### Scenario: The bank says no

- **WHEN** the bank of the card declines
- **THEN** the state is `declined`, and the customer reads that the bank of this card said no

#### Scenario: Pressed twice

- **WHEN** the same call comes twice at the same moment, and once more a little later
- **THEN** all three answers name the same payment, and the money is taken once

#### Scenario: One key for two payments

- **WHEN** a key comes back with another amount
- **THEN** the answer is 409, and nothing is taken for it

### Requirement: A silent card processor loses no payment

As long as the card processor has not said `taken` or `declined`, the payment SHALL stay `asked`, and the customer SHALL hear that we do not know yet and that they must not pay again. The app SHALL ask again with the same key until it knows. The first answer counts, and a second one changes nothing.

#### Scenario: The answer comes late

- **WHEN** the card processor takes longer than 5 seconds
- **THEN** the customer gets 202 and is asked to wait and not to pay a second time
- **AND** the same call, sent again, says `taken` once the answer is there

#### Scenario: The card processor refuses us

- **WHEN** the card processor says 401, because our key is wrong
- **THEN** the payment stays `asked`, a line holds its number and the 401, and with the right key it goes on

#### Scenario: The customer has left

- **WHEN** the card processor did not answer, and nobody sends the call again
- **THEN** the app asks by itself, and the payment becomes `taken`

#### Scenario: The program ends in the middle

- **WHEN** the program ends after the card processor took the money, and before that was written down
- **THEN** the next copy asks again with the same key, and the money was taken once

#### Scenario: Two answers for one payment

- **WHEN** two copies ask about the same payment and both hear `taken`
- **THEN** there is one payment, and one message for the ledger

#### Scenario: Our own database is away

- **WHEN** a payment can't be written down
- **THEN** the card processor hears nothing, and the customer is asked to try this payment again and reads that the money is taken once at most

### Requirement: No number of a real card gets in

A call that holds what looks like the number of a real card, in its body, its key or its address, SHALL be refused before anything is written. The number SHALL stand in no answer, no line and no trace.

#### Scenario: Somebody types the number of their card

- **WHEN** a card's number comes instead of the token, in another field, in the key or in the address
- **THEN** each call is refused, and the database, the answers, the lines and the traces do not know the number

### Requirement: What we take is clear

A payment SHALL be from 1 to 1000000 whole pence, in GBP, for one business, with a token and with a key. A no SHALL say what to change, and SHALL not repeat what was sent.

#### Scenario: Half a penny

- **WHEN** somebody sends an amount with a fraction, no amount, too much, another currency, no business, no token or no key
- **THEN** each answer is a no with a sentence, and the card processor hears nothing

### Requirement: The page of merchant-app may call us from the browser

The browser of a customer SHALL get a yes (CORS) for `POST /payments` from the page of `merchant-app` in the same environment, and from no other page.

#### Scenario: The till of a café

- **WHEN** the page of merchant-app in staging asks payments in staging
- **THEN** the browser may call, and may read the answer, also when it is a no

#### Scenario: Somebody else's page

- **WHEN** a strange page asks, or the page of merchant-app in development asks payments in staging
- **THEN** the browser gets no yes

### Requirement: Only merchant-app and refunds may read

`GET /payments/<payment>` and `GET /payments?business=<business>` SHALL answer only an app that `openTo` allows to `read`. A list SHALL hold the newest 50, and the next 50 when `before` names the last one of these.

#### Scenario: Refunds asks about a payment

- **WHEN** refunds asks for one payment
- **THEN** it gets business, amount, currency, state, time, and the card processor's number for it

#### Scenario: A stranger wants to read

- **WHEN** somebody without a pass asks for a payment
- **THEN** the answer is 403, and names the line that would open it

#### Scenario: Sixty payments

- **WHEN** merchant-app asks for the payments of a business that has sixty
- **THEN** it gets the newest fifty, and with `before` the other ten

### Requirement: Our fee is what we agreed

The fee SHALL be 1.4 percent and 5 pence, rounded down, and never more than the amount.

#### Scenario: The fee for a coffee

- **WHEN** a customer pays 1250 pence, and another one a single penny
- **THEN** the fees are 22 pence and 1 penny

### Requirement: No payment is forgotten on its way to the ledger

The message `payment-made` SHALL be written in the same step as the state `taken`, and SHALL go out once the topic can be reached.

#### Scenario: The topic is away

- **WHEN** a customer pays while the topic can't be reached
- **THEN** the customer notices nothing, and the message goes out when the topic is back
