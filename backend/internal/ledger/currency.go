package ledger

import (
	"fmt"
	"math/big"
	"strings"
)

const fxScaleE9 int64 = 1_000_000_000

var currencyMinorExponents = map[string]int{
	"JPY": 0,
	"KRW": 0,
	"VND": 0,
	"THB": 2,
	"USD": 2,
	"AUD": 2,
	"EUR": 2,
	"GBP": 2,
	"COP": 2,
	"CAD": 2,
	"SGD": 2,
	"MYR": 2,
	"IDR": 2,
	"PHP": 2,
	"HKD": 2,
	"NZD": 2,
	"CHF": 2,
	"MXN": 2,
	"BRL": 2,
	"KWD": 3,
	"BHD": 3,
	"OMR": 3,
}

func CurrencyMinorExponent(code string) (int, error) {
	exp, ok := currencyMinorExponents[strings.ToUpper(code)]
	if !ok {
		return 0, fmt.Errorf("unsupported ISO 4217 currency: %q", code)
	}
	return exp, nil
}

func pow10Big(exp int) *big.Int {
	return new(big.Int).Exp(big.NewInt(10), big.NewInt(int64(exp)), nil)
}

// ConvertToBaseMinor converts integer minor units using nano-unit fxRateE9
// (rate * 1e9) with arbitrary-precision math/big and half-to-even rounding.
func ConvertToBaseMinor(amountMinor int64, fromCurrency, toCurrency string, fxRateE9 int64) (int64, error) {
	if fxRateE9 <= 0 {
		return 0, fmt.Errorf("fxRateE9 must be positive, got %d", fxRateE9)
	}
	fromExp, err := CurrencyMinorExponent(fromCurrency)
	if err != nil {
		return 0, err
	}
	toExp, err := CurrencyMinorExponent(toCurrency)
	if err != nil {
		return 0, err
	}

	if strings.EqualFold(fromCurrency, toCurrency) && fxRateE9 == fxScaleE9 {
		return amountMinor, nil
	}

	num := big.NewInt(amountMinor)
	num.Mul(num, big.NewInt(fxRateE9))
	num.Mul(num, pow10Big(toExp))

	den := pow10Big(fromExp)
	den.Mul(den, big.NewInt(fxScaleE9))

	return RoundHalfEvenBig(num, den)
}
