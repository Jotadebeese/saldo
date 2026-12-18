package ledger

import (
	"errors"
	"fmt"
	"math/big"
)

// FloorDiv computes exact mathematical floor division for b > 0, matching
// TypeScript's floorDiv so negative numerators never truncate toward zero.
func FloorDiv(a, b int64) (int64, error) {
	if b <= 0 {
		return 0, fmt.Errorf("floorDiv divisor must be positive, got %d", b)
	}
	q := a / b
	r := a % b
	if r != 0 && a < 0 {
		q--
	}
	return q, nil
}

// FloorDivBig computes exact mathematical floor division for arbitrary-precision
// integers with b > 0.
func FloorDivBig(a, b *big.Int) (*big.Int, error) {
	if b.Sign() <= 0 {
		return nil, errors.New("floorDivBig divisor must be positive")
	}
	q := new(big.Int)
	r := new(big.Int)
	q.QuoRem(a, b, r)
	if r.Sign() != 0 && a.Sign() < 0 {
		q.Sub(q, big.NewInt(1))
	}
	return q, nil
}

// RoundHalfEvenBig performs exact half-to-even (banker's) rounding for den > 0.
func RoundHalfEvenBig(num, den *big.Int) (int64, error) {
	if den.Sign() <= 0 {
		return 0, errors.New("denominator must be positive")
	}
	neg := num.Sign() < 0
	absNum := new(big.Int).Abs(num)

	q := new(big.Int)
	r := new(big.Int)
	q.QuoRem(absNum, den, r)

	twiceRem := new(big.Int).Lsh(r, 1)
	cmp := twiceRem.Cmp(den)
	if cmp > 0 || (cmp == 0 && q.Bit(0) == 1) {
		q.Add(q, big.NewInt(1))
	}
	if neg {
		q.Neg(q)
	}
	if !q.IsInt64() {
		return 0, fmt.Errorf("rounded value overflows int64: %s", q.String())
	}
	return q.Int64(), nil
}
