package lootparty

import (
	"strings"
	"testing"

	"chain"
	"chain/banker"
)

const realmPath = "gno.land/r/lootparty/lootparty"

var (
	alice = chain.PackageAddress("gno.land/r/test/alice")
	bob   = chain.PackageAddress("gno.land/r/test/bob")
	carol = chain.PackageAddress("gno.land/r/test/carol")
	dave  = chain.PackageAddress("gno.land/r/test/dave")
)

func reset() {
	parties = nil
	roster = nil
	stats = make(map[address]*adventurer)
	totalEscrow = 0
	totalPaid = 0
	testing.SetOriginSend(nil)
}

func realmAddr() address { return chain.PackageAddress(realmPath) }

func balance(a address) int64 {
	return banker.NewReadonlyBanker().GetCoin(a, Denom)
}

// Staging helpers: SetRealm/SetOriginSend must run in the same frame
// that makes the cross(cur) call, so each helper stages AND calls.

func createAs(cur realm, who address, title string, maxMembers, send int64) int64 {
	testing.SetRealm(testing.NewUserRealm(who))
	coins := chain.NewCoins(chain.NewCoin(Denom, send))
	testing.SetOriginSend(coins)
	testing.IssueCoins(realmAddr(), coins) // mirror MsgCall -send credit
	id := CreateParty(cross(cur), title, "test party", maxMembers)
	testing.SetOriginSend(nil)
	return id
}

func addLootAs(cur realm, who address, id, send int64) int64 {
	testing.SetRealm(testing.NewUserRealm(who))
	coins := chain.NewCoins(chain.NewCoin(Denom, send))
	testing.SetOriginSend(coins)
	testing.IssueCoins(realmAddr(), coins)
	pool := AddLoot(cross(cur), id)
	testing.SetOriginSend(nil)
	return pool
}

func joinAs(cur realm, who address, id int64) int64 {
	testing.SetRealm(testing.NewUserRealm(who))
	testing.SetOriginSend(nil)
	return JoinParty(cross(cur), id)
}

func leaveAs(cur realm, who address, id int64) int64 {
	testing.SetRealm(testing.NewUserRealm(who))
	testing.SetOriginSend(nil)
	return LeaveParty(cross(cur), id)
}

func lockAs(cur realm, who address, id int64) string {
	testing.SetRealm(testing.NewUserRealm(who))
	testing.SetOriginSend(nil)
	return LockParty(cross(cur), id)
}

func payoutAs(cur realm, who address, id int64) int64 {
	testing.SetRealm(testing.NewUserRealm(who))
	testing.SetOriginSend(nil)
	return PayoutLoot(cross(cur), id)
}

func cancelAs(cur realm, who address, id int64) int64 {
	testing.SetRealm(testing.NewUserRealm(who))
	testing.SetOriginSend(nil)
	return CancelParty(cross(cur), id)
}

func TestHappyPathEqualSplit(cur realm, t *testing.T) {
	reset()
	id := createAs(cur, alice, "Dragon raid", 4, 3_000_000)
	if id != 1 {
		t.Fatalf("expected party id 1, got %d", id)
	}
	joinAs(cur, bob, id)
	joinAs(cur, carol, id)
	lockAs(cur, alice, id)
	if share := payoutAs(cur, alice, id); share != 1_000_000 {
		t.Fatalf("expected share 1000000, got %d", share)
	}
	if balance(alice) != 1_000_000 || balance(bob) != 1_000_000 || balance(carol) != 1_000_000 {
		t.Fatalf("bad equal split: alice=%d bob=%d carol=%d",
			balance(alice), balance(bob), balance(carol))
	}
	_ = dave
}

func TestSplitWithRemainderAndTopUp(cur realm, t *testing.T) {
	reset()
	// Pool 1,000,001 from leader + 2,000,000 top-up = 3,000,001 over
	// 3 members: share 1,000,000, remainder 1 -> leader (first joiner)
	// gets 1,000,001.
	id := createAs(cur, alice, "Goblin cave", 3, 1_000_001)
	joinAs(cur, bob, id)
	joinAs(cur, carol, id)
	if pool := addLootAs(cur, bob, id, 2_000_000); pool != 3_000_001 {
		t.Fatalf("expected pool 3000001, got %d", pool)
	}
	if EscrowTotal() != 3_000_001 {
		t.Fatalf("escrow mismatch: %d", EscrowTotal())
	}
	if balance(realmAddr()) != EscrowTotal() {
		t.Fatalf("realm balance %d != escrow %d", balance(realmAddr()), EscrowTotal())
	}
	lockAs(cur, alice, id)
	share := payoutAs(cur, alice, id)
	if share != 1_000_000 {
		t.Fatalf("expected share 1000000, got %d", share)
	}
	if balance(alice) != 1_000_001 || balance(bob) != 1_000_000 || balance(carol) != 1_000_000 {
		t.Fatalf("bad split: alice=%d bob=%d carol=%d",
			balance(alice), balance(bob), balance(carol))
	}
	if EscrowTotal() != 0 || balance(realmAddr()) != 0 {
		t.Fatalf("escrow not drained: escrow=%d balance=%d", EscrowTotal(), balance(realmAddr()))
	}
	if TotalPaid() != 3_000_001 {
		t.Fatalf("totalPaid mismatch: %d", TotalPaid())
	}
	done, earned, led := StatsOf(alice)
	if done != 1 || earned != 1_000_001 || led != 1 {
		t.Fatalf("alice stats wrong: done=%d earned=%d led=%d", done, earned, led)
	}
	_, _, _, members, _, status := GetParty(id)
	if members != 3 || status != "paid" {
		t.Fatalf("party state wrong: members=%d status=%s", members, status)
	}
}

func TestCancelRefundsEveryContributor(cur realm, t *testing.T) {
	reset()
	id := createAs(cur, alice, "Cancelled quest", 4, 2_000_000)
	joinAs(cur, bob, id)
	addLootAs(cur, bob, id, 500_000)
	addLootAs(cur, carol, id, 250_000) // contributor, not a member
	refunded := cancelAs(cur, alice, id)
	if refunded != 2_750_000 {
		t.Fatalf("expected refund total 2750000, got %d", refunded)
	}
	if balance(alice) != 2_000_000 || balance(bob) != 500_000 || balance(carol) != 250_000 {
		t.Fatalf("bad refunds: alice=%d bob=%d carol=%d",
			balance(alice), balance(bob), balance(carol))
	}
	if EscrowTotal() != 0 || balance(realmAddr()) != 0 {
		t.Fatalf("escrow not drained after cancel")
	}
}

func TestLeaveAndFullParty(cur realm, t *testing.T) {
	reset()
	id := createAs(cur, alice, "Tiny party", 2, 1_000_000)
	joinAs(cur, bob, id) // now full (2/2)
	if n := leaveAs(cur, bob, id); n != 1 {
		t.Fatalf("expected 1 member after leave, got %d", n)
	}
	joinAs(cur, carol, id)
	if !IsMember(id, carol) || IsMember(id, bob) {
		t.Fatalf("roster wrong after leave/join")
	}
	// Leader cancels to clean up escrow for later tests' accounting.
	cancelAs(cur, alice, id)
}

func TestRenderPages(cur realm, t *testing.T) {
	reset()
	id := createAs(cur, alice, "Render raid", 4, 4_000_000)
	joinAs(cur, bob, id)
	home := Render("")
	if !strings.Contains(home, "LootParty") || !strings.Contains(home, "Render raid") {
		t.Fatalf("home render missing party:\n%s", home)
	}
	page := Render("party/1")
	if !strings.Contains(page, "4 GNOT") || !strings.Contains(page, "Members") {
		t.Fatalf("party render wrong:\n%s", page)
	}
	if !strings.Contains(Render("help"), "CreateParty") {
		t.Fatalf("help render missing API")
	}
	if !strings.Contains(Render("leaderboard"), "leaderboard") {
		t.Fatalf("leaderboard render wrong")
	}
	if !strings.Contains(Render("party/99"), "No such party") {
		t.Fatalf("missing-party render wrong")
	}
	lockAs(cur, alice, id)
	payoutAs(cur, alice, id)
	if !strings.Contains(Render("leaderboard"), "2 GNOT") {
		t.Fatalf("leaderboard missing earnings:\n%s", Render("leaderboard"))
	}
}

func TestMarkdownInjectionCleaned(cur realm, t *testing.T) {
	reset()
	id := createAs(cur, alice, "# Evil [link](http://x) <b>", 2, 1_000_000)
	title, _, _, _, _, _ := GetParty(id)
	if strings.ContainsAny(title, "#[]()<>\n") {
		t.Fatalf("title not cleaned: %q", title)
	}
	cancelAs(cur, alice, id)
}

// expectPanic asserts fn aborts. Guards in this realm panic before any
// state write, so a caught panic leaves globals untouched (the test VM
// does not roll back globals on a revived panic).
func expectPanic(t *testing.T, what string, fn func()) {
	if r := revive(fn); r == nil {
		t.Fatalf("expected panic: %s", what)
	}
}

func joinWithCoins(cur realm, who address, id, send int64) int64 {
	testing.SetRealm(testing.NewUserRealm(who))
	coins := chain.NewCoins(chain.NewCoin(Denom, send))
	testing.SetOriginSend(coins)
	testing.IssueCoins(realmAddr(), coins)
	n := JoinParty(cross(cur), id)
	testing.SetOriginSend(nil)
	return n
}

func createAsCodeRealm(cur realm, send int64) int64 {
	// An intermediary realm presenting the origin-send envelope as its
	// own payment must be rejected (IsUserCall guard).
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/attacker/wrapper"))
	coins := chain.NewCoins(chain.NewCoin(Denom, send))
	testing.SetOriginSend(coins)
	id := CreateParty(cross(cur), "Attacker party", "", 2)
	testing.SetOriginSend(nil)
	return id
}

func TestGuards(cur realm, t *testing.T) {
	reset()
	id := createAs(cur, alice, "Guarded party", 2, 2_000_000)
	expectPanic(t, "duplicate join (leader)", func() { joinAs(cur, alice, id) })
	expectPanic(t, "payout before lock", func() { payoutAs(cur, alice, id) })
	expectPanic(t, "lock with 1 member", func() { lockAs(cur, alice, id) })
	expectPanic(t, "leader leave", func() { leaveAs(cur, alice, id) })
	expectPanic(t, "join with stray coins", func() { joinWithCoins(cur, bob, id, 1000) })
	testing.SetOriginSend(nil)
	joinAs(cur, bob, id) // full now (2/2)
	expectPanic(t, "join full party", func() { joinAs(cur, carol, id) })
	expectPanic(t, "non-leader lock", func() { lockAs(cur, bob, id) })
	expectPanic(t, "non-leader cancel", func() { cancelAs(cur, bob, id) })
	lockAs(cur, alice, id)
	expectPanic(t, "join after lock", func() { joinAs(cur, carol, id) })
	expectPanic(t, "leave after lock", func() { leaveAs(cur, bob, id) })
	expectPanic(t, "non-leader payout", func() { payoutAs(cur, bob, id) })
	payoutAs(cur, alice, id)
	expectPanic(t, "double payout", func() { payoutAs(cur, alice, id) })
	expectPanic(t, "cancel after payout", func() { cancelAs(cur, alice, id) })
	expectPanic(t, "add loot after payout", func() { addLootAs(cur, alice, id, 1000) })
	testing.SetOriginSend(nil)
	if EscrowTotal() != 0 {
		t.Fatalf("escrow should be 0, got %d", EscrowTotal())
	}
}

func TestCreateValidationAndAttackerRealm(cur realm, t *testing.T) {
	reset()
	expectPanic(t, "pool below minimum", func() { createAs(cur, alice, "Dust", 2, 999) })
	testing.SetOriginSend(nil)
	expectPanic(t, "maxMembers too small", func() { createAs(cur, alice, "Solo", 1, 1_000_000) })
	testing.SetOriginSend(nil)
	expectPanic(t, "maxMembers too big", func() { createAs(cur, alice, "Huge", 13, 1_000_000) })
	testing.SetOriginSend(nil)
	expectPanic(t, "empty title", func() { createAs(cur, alice, "   ", 2, 1_000_000) })
	testing.SetOriginSend(nil)
	expectPanic(t, "attacker code realm payable", func() { createAsCodeRealm(cur, 1_000_000) })
	testing.SetOriginSend(nil)
	expectPanic(t, "no such party", func() { joinAs(cur, alice, 42) })
	if PartyCount() != 0 || EscrowTotal() != 0 {
		t.Fatalf("failed creates leaked state: parties=%d escrow=%d", PartyCount(), EscrowTotal())
	}
}
