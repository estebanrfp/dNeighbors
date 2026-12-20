# dNeighbors — roadmap

dNeighbors is advanced in its architecture and has the functional scope of a
demonstration. This file lists what a real community would still need, and the
limits that come from having no server. Nothing here is scheduled: it is the
map of what comes next, if anything does.

## Meetings and the law

- **Owners, not dwellings.** The law counts owners: one person holding three
  flats is one vote by number, three by share. dNeighbors counts one vote per
  dwelling.
- **Absent owners.** Article 17.8 counts an absent owner as in favour unless
  they object to the secretary within 30 days of being notified. A vote would
  stay provisional for that time, then close by itself.
- **First and second call.** Article 16.2 sets a quorum for the first call and
  none for the second, half an hour later. dNeighbors lets the secretary pick the
  rule; it does not track attendance or the call.
- **Proxies.** An owner represented by someone else: a signed delegation from
  the owner to the representative, valid for one meeting.
- **Telematic meetings.** Whether, and how, a meeting held online is valid has
  not been checked against the law; dNeighbors makes no claim about it.
- **The formal documents.** The notice of the meeting and the signed minutes are
  legal documents. dNeighbors could produce them as PDFs, signed by the president
  and the secretary; it does not.

## Money

- **Privacy.** Today every neighbour reads every balance. Each dwelling's
  statement should be encrypted for its owner and the board (`db.sm.put`), with
  totals the community can still check.
- **Bank reconciliation.** Payments imported from the bank's statement and
  matched to dwellings, instead of typed.
- **Direct debit.** Remittances to the bank for each month's fees, and their
  returns.
- **Receipts and invoices.** A receipt for each payment; suppliers' invoices
  attached to each expense.
- **Corrections.** A payment or an expense is a signed fact and is never
  deleted; a mistyped one needs a guided reversing entry, signed by the
  treasurer, that cancels it in the books and keeps both on the record.
- **A reference on each payment**, the month or the levy it settles.
- **A dwelling's date of entry.** Fees come from the shares as they stand, so a
  dwelling added mid-year changes every fee back to the year's start. Shares
  should carry the date from which they apply.
- **Interest and charges on arrears**, by the community's statutes.
- **Year end.** Closing the year: the accounts approved at the ordinary
  meeting, the balances carried into the next.
- **Reserve fund.** The law asks for a reserve of at least 10 % of the budget;
  dNeighbors does not set it apart.

## The building

- **Several staircases and buildings** in one community, each with its own
  cost groups.
- **Common areas booked** — a party room, a court — with their calendars.
- **Incidents with suppliers** — a job sent to a supplier, its quote, its
  invoice.
- **Documents** — statutes, insurance policies, inspections, with their
  expiry dates.

## Reading it

- **Names instead of addresses.** Authors show as abbreviated addresses; an
  identity could carry a display name signed by its key.
- **Sessions that survive a reload.** A mnemonic session ends with the tab; a
  passkey keeps it, and the door should lead with it.
- **Incidents expanded in place**, a search that opens its first result, and
  supplier labels on the radar that never overlap.

## Limits that come from having no server

- **Nobody syncs when everyone is closed.** The data stays on every device, but
  a new one has nobody to learn from. GenosDB's fallback server (`genossrv`)
  would be the always-on peer.
- **Promotions need the administrator's window.** Governance runs where the
  administrator is signed in, so a newcomer waits until it is open.
- **A revoked treasurer's offline work is refused.** Anything signed offline
  that arrives after the revoke is refused everywhere; the administrator's
  seals cover only what the administrator's replica already held.
- **The demo identities are public.** Anyone can sign in as the demo
  administrator in a demo room. A real community sets its administrator's
  address in the file before publishing it, and ships no mnemonic.
- **Every device holds everything.** Right for a building; a city's worth of
  communities would be divided into parts with `db.scope`.
