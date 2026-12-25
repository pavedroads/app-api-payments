# recorder Specification

## Purpose

How each payment that was taken gets into the books of the app ledger, once and not twice.

## Requirements

### Requirement: Every payment stands in the books once

For each message `payment-made` the recorder SHALL write the entry `payment:<payment>`: `bank` gets the amount, we owe the business the amount without our fee, and the fee is ours. A message that comes twice SHALL change nothing.

#### Scenario: A payment goes into the books

- **WHEN** a payment of 1250 pence was taken with a fee of 22
- **THEN** the entry says bank 1250, the business -1228 and fees -22, which adds up to nought

#### Scenario: The same message twice

- **WHEN** the message about a payment comes a second time
- **THEN** the recorder sends the same entry with the same name and the same key, and is content that the ledger has it

### Requirement: A ledger that is down loses nothing

While the ledger does not answer, the recorder SHALL hold the message and ask again, and this SHALL not count as one of the five tries. Only a no of the ledger SHALL count.

#### Scenario: The ledger is down for a while

- **WHEN** the ledger does not answer for some time and then comes back
- **THEN** the entry is written, and the message was never put aside

#### Scenario: The ledger says no

- **WHEN** the ledger refuses an entry
- **THEN** the message is not done and comes again, and the line about it holds the number of the payment and nothing else about it
