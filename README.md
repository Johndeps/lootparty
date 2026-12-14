# LootParty — form a party, split the loot fairly on-chain

A Gno.land realm for the **Gnome Tavern Hackathon** (DoraHacks).
Submissions close **18 Dec 2026 01:00 UTC / 08:00 WIB**, but a
**mainnet deployment is required for prize eligibility**: the last
organizer GNOT batch goes to builds that pass screening by
**16 Dec 2026 01:00 UTC / 08:00 WIB**, so testnet deploy + BUIDL
submission must be done before then.

**The problem:** every guild, raid group, hackathon team and group of
friends eventually has to split a pot of money — and someone has to be
trusted to hold it and divide it honestly.

**LootParty removes the trusted holder.** A leader opens a party and
escrows a loot pool in `ugnot` inside the realm. Adventurers join,
anyone can top up the pool, the leader locks the roster and pays out —
every member receives an equal share automatically, in one transaction.
Cancel before payout and every contributor is refunded exactly what
they put in. No admin, no fee, no owner key.

- **Live testnet realm:** _TODO after deploy — paste the
  `https://latest.testnets.gno.land/r/<your-g1-addr>/lootparty` link here_
- **Demo video:** _TODO — paste link here_

## How it works

| Step | Call | Who | Coins |
|---|---|---|---|
| 1. Open party | `CreateParty(title, note, maxMembers)` | leader | `-send` pool, escrowed |
| 2. Join | `JoinParty(id)` | anyone, while open (2–12 roster) | none |
| 3. Top up | `AddLoot(id)` | anyone, open or locked | `-send`, contributor remembered |
| 4. Leave | `LeaveParty(id)` | member (not leader), while open | none |
| 5. Lock roster | `LockParty(id)` | leader, 2+ members | none |
| 6. Pay out | `PayoutLoot(id)` | leader, after lock | equal split to all members |
| 7. Or cancel | `CancelParty(id)` | leader, before payout | exact refund per contributor |

Rules enforced on-chain:

- **Equal split, deterministic remainder:** `share = pool / members`;
  indivisible remainder `ugnot` go 1 each to the earliest joiners.
- **Payment safety:** payable calls must come directly from a user
  wallet (`maketx call`). The realm checks `cur.Previous().IsUserCall()`
  *before* reading `unsafe.OriginSend()`, so an intermediary realm or a
  `maketx run` script cannot present coins it kept as payment received
  (the pattern documented at docs.gno.land, "Verifying inbound Coin
  payments"). Non-payable calls reject attached coins so nothing is
  stranded.
- **Accounting invariant:** realm balance == sum of unpaid party pools
  (`EscrowTotal()`), asserted in tests. Payout/cancel settle state
  before sending coins, so double-payout is impossible.
- **Bounded everything:** roster ≤ 12, title ≤ 80 chars, note ≤ 280,
  markdown metacharacters stripped from user text before `Render`.
- **Events** for every transition (`PartyCreated`, `LootAdded`,
  `PartyJoined`, `PartyLeft`, `PartyLocked`, `LootPaid`,
  `PartyCancelled`) so indexers/wallets can follow activity.
- **gnoweb UI built in:** `Render` serves the board (open parties,
  stats), `party/<id>` pages, a `leaderboard` of adventurers by loot
  earned, and a `help` page — no frontend to host.

## Repository layout

```
lootparty/
  lootparty.gno        the realm (single file, stdlib-only imports)
  lootparty_test.gno   8 tests: splits, remainder, refunds, guards, render
  gnomod.toml          module = "gno.land/r/lootparty/lootparty" (edit before deploy, see below)
scripts/demo.sh        end-to-end demo calls against a deployed realm
DEMO-SCRIPT.md         2-minute demo video script
DORAHACKS-SUBMIT.md    submission text draft
```

## Run the tests locally

Requires the Gno toolchain v1.8.1 (official installer, sha256-verified):

```sh
curl -fsSL https://raw.githubusercontent.com/gnolang/gno/master/misc/install.sh | sh
export PATH="$HOME/.gno/bin:$PATH"
# The prebuilt `gno` binary needs the stdlib sources:
git clone --depth 1 --branch v1.8.1 https://github.com/gnolang/gno.git /tmp/gno-src
export GNOROOT=/tmp/gno-src

cd lootparty
gno fmt -w ./...
gno lint ./...
gno test -v ./...   # 8/8 PASS
```

## Deploy to the Gno.land testnet (Onyx) — step by step

Network facts (docs.gno.land, checked 14 Dec 2026): current testnet is
**Onyx**, chain-id `onyx-1`, RPC `https://rpc.onyx.testnets.gno.land:443`
(the `rpc.latest.testnets.gno.land` alias always points at the current
testnet). Faucet: **https://faucet.gno.land**.

1. **Create a key** (skip if you already have one; this is a testnet
   key — never reuse its mnemonic for real funds):

   ```sh
   gnokey add lootparty
   gnokey list        # note your g1... address
   ```

2. **Get testnet GNOT from the faucet:** open https://faucet.gno.land,
   paste your `g1...` address, select the current testnet (Onyx),
   solve the hCaptcha, submit. Claim the maximum; if the balance is
   under ~5 GNOT, wait out the cooldown and claim again (deploy locks
   a storage deposit of ~100 ugnot/byte of code, plus gas, plus the
   demo loot pool).

   ```sh
   gnokey query bank/balances/<your-g1-addr> -remote https://rpc.onyx.testnets.gno.land:443
   ```

3. **Point the module at your namespace.** Every account owns the
   address-based namespace `gno.land/r/<your-g1-addr>/...` — nothing to
   register. Edit `lootparty/gnomod.toml`:

   ```toml
   module = "gno.land/r/<your-g1-addr>/lootparty"
   gno = "0.9"
   ```

4. **Deploy** (dry-run first with `-simulate only`, then for real):

   ```sh
   cd lootparty
   gnokey maketx addpkg \
     -pkgpath "gno.land/r/<your-g1-addr>/lootparty" \
     -pkgdir . \
     -gas-fee 20000ugnot -gas-wanted 20000000 \
     -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 \
     -simulate only \
     lootparty
   # if simulation passes, re-run without "-simulate only"
   ```

   Success prints `OK!` and the `PKGPATH`. The testnet enables the
   package a few seconds later; browse it at
   `https://latest.testnets.gno.land/r/<your-g1-addr>/lootparty`
   (if it does not appear after a minute, check
   `https://gpas.latest.testnets.gno.land` for the refusal reason).

5. **Seed a demo party** so judges see a living board (needs a second
   key/address to join — a friend, or a second local key funded from
   the faucet; never send mainnet funds):

   ```sh
   export PKGPATH="gno.land/r/<your-g1-addr>/lootparty"
   export REMOTE="https://rpc.onyx.testnets.gno.land:443"

   # Leader creates a party with 3 GNOT loot
   gnokey maketx call -pkgpath "$PKGPATH" -func CreateParty \
     -args "Dragon raid" -args "First party on LootParty" -args 4 \
     -send 3000000ugnot \
     -gas-fee 10000ugnot -gas-wanted 10000000 \
     -chainid onyx-1 -remote "$REMOTE" lootparty

   # Second account joins party 1, tops up, leader locks + pays out
   gnokey maketx call -pkgpath "$PKGPATH" -func JoinParty -args 1 \
     -gas-fee 10000ugnot -gas-wanted 10000000 \
     -chainid onyx-1 -remote "$REMOTE" <second-key>
   gnokey maketx call -pkgpath "$PKGPATH" -func AddLoot -args 1 \
     -send 1000000ugnot \
     -gas-fee 10000ugnot -gas-wanted 10000000 \
     -chainid onyx-1 -remote "$REMOTE" <second-key>
   gnokey maketx call -pkgpath "$PKGPATH" -func LockParty -args 1 \
     -gas-fee 10000ugnot -gas-wanted 10000000 \
     -chainid onyx-1 -remote "$REMOTE" lootparty
   gnokey maketx call -pkgpath "$PKGPATH" -func PayoutLoot -args 1 \
     -gas-fee 10000ugnot -gas-wanted 10000000 \
     -chainid onyx-1 -remote "$REMOTE" lootparty
   ```

   Or run `scripts/demo.sh` with `PKGPATH`, `LEADER_KEY`, `MEMBER_KEY`
   set. Then open the realm page: the board shows the paid party, the
   leaderboard shows both adventurers with 2 GNOT earned each.

   > Note: `-args` values are positional. If your gnokey version wants
   > typed args, the realm's **Actions** tab on gnoweb generates the
   > exact pre-filled command for every function — copy from there.

6. **Publish the repo** (public), paste the live realm link + demo
   video link at the top of this README, and submit the BUIDL on
   DoraHacks **before 16 Dec 2026 08:00 WIB** so the build can pass
   screening for the last organizer mainnet GNOT batch. After the
   GNOT arrives, deploy the same realm to mainnet and add the mainnet
   link to the BUIDL details — mainnet deployment is required for
   prize eligibility.

## Roadmap (retention)

- Weighted shares (leader sets per-member weights before lock)
- Party chat / ready-check on the party page
- Recurring parties for guilds (weekly raid template)
- GRC20 loot pools alongside native ugnot
- Mainnet deploy + monthly releases if selected

## License

MIT — see `LICENSE`.
