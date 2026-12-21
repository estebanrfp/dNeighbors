# dNeighbors

A homeowners' association manager — dwellings and their shares, fees, levies,
payments and expenses, general meetings and their votes, a noticeboard,
suppliers nearby and the whole building in 3D — built as a **distributed
application**: no backend, no server to trust, no account to create. The data is
a graph replicated between the neighbours' devices.

**[Try it →](https://estebanrfp.github.io/dNeighbors/)** · **[The article →](https://genosdb.com/dneighbors-homeowners-association-genosdb)**

![dNeighbors — the overview of a building: cash, what has been collected, who is in arrears, the budget, the next meeting](docs/overview.png)

The page is the whole application: **one HTML file**, with its CSS, its
JavaScript and its WebGPU shaders inside, and a single import — GenosDB, from
the CDN. Open it, sign in as *Administrator (demo)*, press *Load sample
building*, then copy the invite link from the top bar and open it on another
device as *Alice (demo)*, who owns flat 3A: the second device is not talking to
a server, it is talking to the first — and after eight seconds Alice can vote
for her flat, and for nobody else's.

> **What it is for.** dNeighbors exists to show what GenosDB can carry when the
> data is other people's money and other people's votes: balances derived from
> signed facts rather than stored, votes counted by a double majority on every
> device, a query language that searches text, dates, graphs and distances,
> every device a full replica that keeps working offline, and every write
> signed by someone whose role allows it. Each panel that runs a query has a
> `{ }` toggle showing the exact GenosDB query behind it.

## How it works with no server

An application like this normally needs a server for six jobs: serving the
application, storing the data, carrying changes between devices, deciding what
is true when two people change something at once, deciding who may do what,
and doing the calculations. In dNeighbors the browsers do every one of them.

1. **Serving the application.** GitHub Pages hands out one HTML file, the way it
   would hand out an image. It runs nothing and never sees a record. Any static
   host will do, a laptop included.
2. **Storing the data.** Every browser keeps a full copy of the community's
   graph on its own disk, in OPFS, the browser's private file system. No copy is
   the official one: they are all equal.
3. **Carrying changes.** Devices meet through Nostr relays, which only introduce
   two browsers to each other. After that they talk directly, browser to
   browser, over WebRTC. Every change travels as an operation the others apply
   to their copy. A device that was off catches up when it comes back, and
   works offline meanwhile.
4. **Resolving simultaneous changes.** This is solved at two levels:
   - **The engine.** Every operation carries a logical timestamp, and every
     device applies the same rule to decide which one wins, so all copies end up
     identical whatever order the operations arrive in.
   - **The data model.** No balance is ever stored, so two devices can never
     overwrite each other's arithmetic. A payment is a node of its own; a
     ballot is a node of its own, one per dwelling and motion; and a balance or
     a count is always derived from them.
5. **Deciding who may do what.** Every person is a key pair on their own device,
   and everything they write is signed with it. Every device checks the
   signature and the author's role before it accepts anything. The rules — who
   the administrator is, what each office may sign — ship inside the file, the
   same everywhere, and cannot be changed from outside. An office is one more
   record, signed by the administrator, that everyone verifies. So no server has
   to say "this user is allowed": every peer checks, and nobody can lie without
   the key.
6. **The calculations.** Fees by share, levies by instalment, balances, arrears
   and every vote's double majority are computed in each browser from the same
   data, so every device reaches the same result.

### Why GenosDB makes it possible

Each of those pieces exists on its own. Building this by hand would mean
combining a database in the browser, WebRTC sync with signalling, an algorithm
that makes copies converge, identity with signatures, permissions verified at
every peer, and a query language — and then making all of it coherent and
secure. GenosDB is all of it in one import:

- `gdb('room', { rtc: true, sm: { … } })` opens the database, joins the other
  devices and turns security on;
- `put`, `link` and `map` write, link and query, and the query stays live;
- `$edge`, `$near`, `$text`, `$in` and `$between` run against the local copy,
  asking nobody;
- the Security Manager signs and verifies every operation, and governance
  promotes newcomers automatically.

### What going without a server costs

- **Every neighbour reads every balance.** The room replicates the whole graph
  to everyone in it, so whoever has the link reads who owes what. A real
  community would encrypt each dwelling's statement for its owner and the board
  (GenosDB's `db.sm.put` encrypts a record), at the price of the shared view the
  demo shows.
- **If everyone closes at once, nobody syncs.** The data is still on every
  device, but nobody is there to hand it to a new one. GenosDB's fallback
  server (`genossrv`) exists for that: one more peer, always on, that adds
  availability and no authority.
- **Nobody is promoted while the administrator is away.** Governance runs in
  the administrator's window; a newcomer waits until it is open.

## The sample building

Parkside Court, a block of twenty flats over two shops in Madrid, eleven months
into its year. Three cost groups — General for everyone, Lift for the flats,
Garage for the ten flats with a parking space — with their budgets; a facade
levy of €12,000 in six instalments, approved at the last ordinary meeting; a
year of payments and expenses, with four dwellings behind; an extraordinary
meeting in twelve days with three motions open; notices, incidents and ten
suppliers around the building. Everything below is computed from it as you
change it — on every device.

## What GenosDB does in it

### Money is derived, never stored

A flat's fee is the sum, over the cost groups it belongs to, of the group's
yearly budget over twelve, times the flat's share of that group:

| Dwelling | General (€18,000) | Lift (€6,000) | Garage (€2,400) | Fee |
|---|---|---|---|---|
| A flat with a parking space, 4.4 % | €66 | €25 | €20 | **€111** |
| A flat without one, 4.4 % | €66 | €25 | — | **€91** |
| A shop, 6 % | €90 | — | — | **€90** |

A levy that passed adds its instalments, by the same shares, to the months it
covers. Every payment is a signed node — `{ type: 'payment', dwelling, cents,
at }` — and a dwelling's balance is its payments minus everything charged to it
so far. Money is kept in whole cents, so every device adds up to the same cent.
A dwelling owing less than two fees is *due*; two or more, *in arrears*.

### Cost groups are a graph

Which dwellings share a budget is not a list inside the group: each membership
is a node, linked `group → member → dwelling` with `db.link`. The dwellings of
a group are one query:

```js
db.map({ query: { id: groupId, $edge: { type: 'dwelling' } } })
```

### Votes are counted twice, on every device

Spain's Horizontal Property Act (Law 49/1960, art. 17) asks most decisions for
a double majority: of owners, and of the shares they hold. dNeighbors counts both
for every motion, live, on every device, against the rule the motion was put
under:

| Rule | Passes when | Article |
|---|---|---|
| Majority of those present | more yes than half of those voting, by dwellings and by shares | 17.7, second call |
| Majority of all owners | more yes than half of all dwellings and of all shares | 17.7 first call, 17.2 |
| One third | a third of all dwellings and of all shares | 17.1 |
| Three fifths | three fifths of all dwellings and of all shares | 17.3, 17.4 |
| Unanimity | every dwelling and every share | 17.6 |

A ballot is a node under its author's address, one per dwelling and motion, so
a resident can change their vote until the vote closes. It counts only if its
author holds the dwelling it votes for — a gate of the community's own, on top
of the engine's. When the secretary closes a vote, the count is frozen into a
signed `close` node that lists every ballot counted, by id: a ballot backdated
after it cannot count, and a mismatch is named on screen.

One dwelling is one vote here, and absent owners are not counted as in favour
(art. 17.8 gives them 30 days to object): dNeighbors **supports** the minutes of a
meeting; it does not replace its notice or its signed minutes.

### Queries

| What | GenosDB |
|---|---|
| Dwellings by code or owner | `$or` of `$like` and `$text` |
| The dwellings of a cost group | `$edge` |
| Expenses of one group over a period | `$in` and `$between`, ordered by `field`/`order` |
| Meetings to come, meetings held | `$gt`, `$lte` |
| Notices | `$text` over title and body |
| Suppliers by trade within a radius | `$near` and `$in` |

## Roles and governance

![The Team view: the ladder of roles, the governance engine running, the people and their offices](docs/team.png)

| Role | Signs | How it is earned |
|---|---|---|
| guest | nothing — reads the whole community | any new identity |
| resident | ballots for the dwellings they hold, notices, incidents | **governance**: after 8 s |
| treasurer | payments and expenses; follows up incidents | signed by the administrator |
| secretary | meetings, motions, closes, minutes | signed by the administrator |
| president | both offices | signed by the administrator |
| administrator | dwellings, shares, groups, budgets, suppliers, every office | the constitution |

- **Governance does what time can prove.** A newcomer becomes a resident once
  the engine has watched their identity, unchanged, for eight seconds — the one
  condition no modified client can forge:
  ```js
  governanceRules: [{ if: { role: 'guest' }, offsetTimestamp: 8000, then: { assignRole: 'user' } }]
  ```
  Offices are never earned by a rule: whatever a user writes on their own node
  is self-declared. The administrator signs them, and no rule overwrites that.
- **A fact counts only if its author's role carries it.** The engine lets a
  resident write a node under their own address; the books count a payment only
  from someone holding `treasury`, a close only from someone holding `minutes`,
  a ballot only from the dwelling's holder. Whatever does not count is named:
  *"N facts in this replica are not counted"*.
- **Revoking keeps the books.** Every peer judges a fact by its author's role as
  that peer knows it, so a device that syncs after a revoke would refuse what
  the revoked treasurer recorded. Before a role change takes a verb away, the
  administrator seals what that person signed under it: a copy, signed by the
  administrator, counted in its place. For the same reason an office carries no
  expiry in the engine: its term is shown, and the office is rotated by hand.
- **The tampered client.** The tests attack the books with a second GenosDB
  instance in a resident's page, his real key and no interface in the way: a
  payment, an expense, a ballot for a flat he does not hold, a close of a vote,
  and a write to the administrator's settings. The first four reach every peer
  and count for nothing; the fifth never leaves his machine.

## The building in 3D

![The building in WebGPU: a box per dwelling, coloured by its accounts](docs/building.png)

Every dwelling is a box, storey by storey, as wide as its share of the storey,
drawn by WebGPU with no library: one instanced draw, its windows and its edges
lit in the fragment shader. Colour it by its accounts — up to date, due, in
arrears — or by any motion's ballots. Drag to orbit, scroll to zoom, click a
dwelling for its statement. Where WebGPU is missing (or with `?gpu=0`), the
same building is a facade of CSS.

## More screenshots

| | |
|---|---|
| ![A dwelling's statement, month by month](docs/dwelling.png) | ![Treasury: budget against spending, expenses and payments](docs/treasury.png) |
| ![Meetings: three motions, each counted by dwellings and by shares](docs/meetings.png) | ![Suppliers within a radius of the building, by $near](docs/suppliers.png) |

## Run it

It is one file: serve the folder over HTTP (OPFS does not open from `file://`).

```bash
bun serve.js
```

Then open `http://localhost:5179/`. Every community is a room: `?room=<name>`.

### Tests

Playwright, every peer in its own browser context — its own OPFS, localStorage
and IndexedDB — and every run in its own room.

```bash
pnpm install
pnpm test
```

- `tests/neighbors.spec.js` — fees worked out by hand, shares adding up to 100 %, a
  payment, every query, a vote's count, `$near`, WebGPU, a second device
  receiving a notice live, and the CSS facade.
- `tests/roles.spec.js` — governance promoting newcomers, two residents voting
  for their own flats and the count the same on every device, an office signed,
  a payment by the new treasurer read by a peer that took no part, the tampered
  client, and devices joining before and after a revoke reading the same books.
- `tests/relay.spec.js` — the community with the administrator away: the administrator
  closes its browser, a neighbour arrives and is served everything by another
  neighbour (the same books, the roles the administrator signed), stays a guest
  while nobody can sign a promotion, is promoted in his absence when the
  administrator comes back, and learns it from that neighbour alone.
- `tests/p2p.spec.js` — a notice crossing a real WebRTC connection (ICE pair and
  bytes asserted), and writes made offline on two devices converging.
- `tests/isolation.spec.js` — that two browser contexts really are two devices: what
  one writes to OPFS and localStorage the other cannot see.
- `tests/passkey.spec.js` — a passkey keeping the session across a reload, and an
  authenticator without PRF refused with words.

## Roadmap

dNeighbors has the functional scope of a demonstration. What a real community would
still need — and the limits of having no server — are in
[ROADMAP.md](ROADMAP.md).

## Author

Esteban Fuster Pozzi (@estebanrfp) - Full Stack JavaScript Developer
