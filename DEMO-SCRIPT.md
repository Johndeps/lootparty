# Demo video script — LootParty (target 2:00, max 3:00)

Record screen + voice. Have ready: realm page open on gnoweb, terminal
with `scripts/demo.sh` env set, second account funded.

| Time | Screen | Say |
|---|---|---|
| 0:00–0:15 | Realm board (gnoweb) | "This is LootParty, a Gno.land realm. Guilds and teams always need one person to hold the pot and split it. LootParty makes the chain hold it instead." |
| 0:15–0:40 | Terminal: CreateParty `-send 3000000ugnot` | "I open a party and escrow 3 GNOT of loot. The coins now live in the realm — not in my wallet." Show `OK!` + refresh board: party #N open, 3 GNOT. |
| 0:40–1:05 | Second account: JoinParty + AddLoot 1 GNOT | "A second adventurer joins and tops the pool up to 4 GNOT. Every contribution is remembered, so a cancel would refund each person exactly." |
| 1:05–1:25 | Leader: LockParty, then party page | "I lock the roster. Nobody can join or leave now, so the split is predictable: 2 GNOT each." |
| 1:25–1:45 | Leader: PayoutLoot; show both balances / leaderboard | "One transaction pays everyone equally. No trusted holder, no manual transfers. The leaderboard records it." |
| 1:45–2:00 | Help page + repo README tests | "Payable calls require a direct user wallet, closing the OriginSend spoofing bypass. Eight local tests, lint clean, single-file realm, MIT. LootParty — form a party, split the loot fairly." |

Tips: zoom terminal font, pre-fund both keys, do a full rehearsal run
on a throwaway party first so party IDs in narration match the screen,
keep the realm URL visible in the browser bar at start and end.
