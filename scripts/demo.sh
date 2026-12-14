#!/usr/bin/env bash
# LootParty end-to-end demo against a deployed realm (Onyx testnet).
# Usage:
#   PKGPATH="gno.land/r/<g1-addr>/lootparty" LEADER_KEY=lootparty MEMBER_KEY=<second-key> ./scripts/demo.sh
# Both keys must hold testnet ugnot (https://faucet.gno.land).
set -euo pipefail

: "${PKGPATH:?set PKGPATH=gno.land/r/<your-g1-addr>/lootparty}"
: "${LEADER_KEY:?set LEADER_KEY=<gnokey key name>}"
: "${MEMBER_KEY:?set MEMBER_KEY=<second gnokey key name>}"
REMOTE="${REMOTE:-https://rpc.onyx.testnets.gno.land:443}"
CHAINID="${CHAINID:-onyx-1}"
GAS=(-gas-fee 10000ugnot -gas-wanted 10000000 -chainid "$CHAINID" -remote "$REMOTE")

echo "== Leader creates party with 3 GNOT loot =="
gnokey maketx call -pkgpath "$PKGPATH" -func CreateParty \
  -args "Dragon raid" -args "First party on LootParty" -args 4 \
  -send 3000000ugnot "${GAS[@]}" "$LEADER_KEY"

echo "Enter the new party id shown above (usually the PartyCount):"
read -r PARTY_ID

echo "== Member joins party $PARTY_ID =="
gnokey maketx call -pkgpath "$PKGPATH" -func JoinParty -args "$PARTY_ID" \
  "${GAS[@]}" "$MEMBER_KEY"

echo "== Member tops up 1 GNOT (pool now 4 GNOT) =="
gnokey maketx call -pkgpath "$PKGPATH" -func AddLoot -args "$PARTY_ID" \
  -send 1000000ugnot "${GAS[@]}" "$MEMBER_KEY"

echo "== Leader locks roster =="
gnokey maketx call -pkgpath "$PKGPATH" -func LockParty -args "$PARTY_ID" \
  "${GAS[@]}" "$LEADER_KEY"

echo "== Leader pays out (2 GNOT each) =="
gnokey maketx call -pkgpath "$PKGPATH" -func PayoutLoot -args "$PARTY_ID" \
  "${GAS[@]}" "$LEADER_KEY"

echo "Done. Open https://latest.testnets.gno.land/${PKGPATH#gno.land/} and check the board + leaderboard."
