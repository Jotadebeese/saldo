package ledger

import (
	"crypto/sha1"
	"encoding/hex"
	"fmt"
	"strings"
)

const SaldoNamespaceUUID = "6f1a3b2e-9c4d-5e8f-a1b2-3c4d5e6f7a8b"

func parseUUIDHex(u string) ([16]byte, error) {
	var out [16]byte
	clean := strings.ReplaceAll(u, "-", "")
	if len(clean) != 32 {
		return out, fmt.Errorf("invalid UUID %q", u)
	}
	b, err := hex.DecodeString(clean)
	if err != nil {
		return out, fmt.Errorf("invalid UUID hex %q: %w", u, err)
	}
	copy(out[:], b)
	return out, nil
}

// UUIDv5 generates an RFC 4122 version 5 UUID using stdlib SHA-1, bit-for-bit
// identical to apps/web/src/lib/ledger-engine/ids.ts.
func UUIDv5(namespaceUUID, name string) (string, error) {
	ns, err := parseUUIDHex(namespaceUUID)
	if err != nil {
		return "", err
	}
	h := sha1.New()
	_, _ = h.Write(ns[:])
	_, _ = h.Write([]byte(name))
	sum := h.Sum(nil)

	var b [16]byte
	copy(b[:], sum[:16])
	b[6] = (b[6] & 0x0f) | 0x50 // Version 5
	b[8] = (b[8] & 0x3f) | 0x80 // RFC 4122 variant

	s := hex.EncodeToString(b[:])
	return fmt.Sprintf("%s-%s-%s-%s-%s", s[0:8], s[8:12], s[12:16], s[16:20], s[20:32]), nil
}

func DeterministicCycleID(userScope, startDate, endDate string) (string, error) {
	return UUIDv5(SaldoNamespaceUUID, fmt.Sprintf("cycle:%s:%s:%s", userScope, startDate, endDate))
}

func DeterministicBillInstanceID(
	cycleID, recurringBillID string,
	occurrenceIndex int,
	isSinkingAllocation bool,
) (string, error) {
	kind := "due"
	if isSinkingAllocation {
		kind = "sinking"
	}
	return UUIDv5(
		SaldoNamespaceUUID,
		fmt.Sprintf("bill:%s:%s:%d:%s", cycleID, recurringBillID, occurrenceIndex, kind),
	)
}

func DeterministicIncomeInstanceID(cycleID, incomeSourceID string, occurrenceIndex int) (string, error) {
	return UUIDv5(
		SaldoNamespaceUUID,
		fmt.Sprintf("income:%s:%s:%d", cycleID, incomeSourceID, occurrenceIndex),
	)
}
