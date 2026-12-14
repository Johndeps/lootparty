# DoraHacks submission draft — LootParty

Competition: Gnome Tavern Hackathon (Gno.land)
URL: https://dorahacks.io/hackathon/gnome-tavern/detail
Deadline: submissions close 18 Dec 2026 01:00 UTC (08:00 WIB), BUT
mainnet deployment is required for prize eligibility and the last
organizer GNOT batch only goes to builds screened by 16 Dec 2026
01:00 UTC (08:00 WIB) — submit the BUIDL before 16 Dec 08:00 WIB
Judging: Technical 40% · User appeal 20% · Creativity 20% · Docs & demo 20%

Fill the three TODO links after deploy, then paste each field.

---

## Project name

LootParty

## Short description (one-liner)

Form a party, escrow the loot, split it equally on-chain — a Gno.land
realm that removes the trusted money-holder from guilds, raid groups
and hackathon teams.

## Description

Every group that earns money together — a gaming guild splitting raid
loot, a hackathon team splitting a prize, friends splitting a pot —
has the same problem: one person holds the money and everyone else
trusts them to divide it honestly.

LootParty is a single Gno realm that holds the pot instead. A leader
opens a party and escrows a loot pool in ugnot. Adventurers join
(roster 2–12), anyone can top up the pool, the leader locks the roster
so the split is predictable, then one PayoutLoot transaction splits
the whole pool equally between every member. Cancel before payout and
every contributor is refunded exactly what they put in — contributions
are tracked per address, not just per party.

Why it fits Gno.land: the whole product — state, escrow, rules and the
web UI — is one realm. Render serves the party board, per-party pages,
an adventurer leaderboard and help, directly from chain state; there
is no frontend to host and no server to trust. Events are emitted for
every transition so wallets and indexers can follow activity.

Technical highlights:

- Real escrow with native coins via chain/banker; accounting invariant
  (realm balance == sum of unpaid pools) asserted in tests.
- Payment-receipt safety done right: payable entry points require a
  direct user call (IsUserCall) before reading OriginSend, closing the
  intermediary-realm / maketx-run envelope-spoofing bypass documented
  by Gno.land. Non-payable calls reject stray coins.
- Deterministic remainder distribution, bounded rosters/text,
  markdown-injection stripping in Render, state settled before coin
  sends (no double payout).
- 8 local tests (gno test) covering equal split, remainder + top-up,
  exact multi-contributor refunds, leave/full roster, render pages,
  injection cleaning, and guard panics including an attacker-realm
  payment spoof. gno lint clean. Toolchain v1.8.1.

Roadmap: weighted shares, party ready-check/chat, recurring guild
parties, GRC20 pools, mainnet deploy with monthly releases.

## Live deployment (testnet)

TODO: https://latest.testnets.gno.land/r/<g1-addr>/lootparty
(chain-id onyx-1; a seeded demo party + leaderboard are visible there)

## Public repository

TODO: <github repo url> — README contains full deploy + demo steps.

## Demo video

TODO: <video url> (max ~3 min; script in repo DEMO-SCRIPT.md)

## Team / contact

TODO: name + contact as on DoraHacks account.

---

## Pre-submit checklist

- [ ] Realm live on Onyx testnet, link opens, board renders
- [ ] Demo party seeded: create → join → top-up → lock → payout visible
      on board + leaderboard
- [ ] Repo public, README top has live link + video link
- [ ] Demo video uploaded, link plays without login
- [ ] BUIDL submitted before 16 Dec 2026 08:00 WIB (screening cutoff
      for the last organizer mainnet GNOT batch); screenshot confirmation
- [ ] After GNOT arrives: mainnet deploy done, mainnet link added to
      BUIDL details (required for prize eligibility)
- [ ] KYC ready if selected (winners KYC ~21–22 Dec per hackathon info)
