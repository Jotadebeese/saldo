package invariants_test

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func backendRoot(t *testing.T) string {
	t.Helper()
	p, err := filepath.Abs(filepath.Join("..", ".."))
	if err != nil {
		t.Fatalf("resolve backend root: %v", err)
	}
	return p
}

// TestLedgerPackageZeroFloats parses every Go AST under backend/internal/ledger
// to guarantee zero float32/float64 types anywhere in financial calculations.
func TestLedgerPackageZeroFloats(t *testing.T) {
	ledgerDir := filepath.Join(backendRoot(t), "internal", "ledger")
	fset := token.NewFileSet()

	err := filepath.WalkDir(ledgerDir, func(path string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || !strings.HasSuffix(path, ".go") {
			return err
		}
		file, parseErr := parser.ParseFile(fset, path, nil, 0)
		if parseErr != nil {
			t.Fatalf("parse %s: %v", path, parseErr)
		}
		ast.Inspect(file, func(n ast.Node) bool {
			ident, ok := n.(*ast.Ident)
			if ok && (ident.Name == "float32" || ident.Name == "float64") {
				pos := fset.Position(ident.Pos())
				t.Errorf("%s:%d uses forbidden floating-point type %s in ledger package", pos.Filename, pos.Line, ident.Name)
			}
			return true
		})
		return nil
	})
	if err != nil {
		t.Fatalf("walk ledger dir: %v", err)
	}
}

// TestSQLQueriesExplicitUserIDScoping verifies every sqlc query under
// backend/internal/db/queries explicitly filters by user_id unless annotated
// with -- @global-query.
func TestSQLQueriesExplicitUserIDScoping(t *testing.T) {
	queriesDir := filepath.Join(backendRoot(t), "internal", "db", "queries")
	if _, err := os.Stat(queriesDir); os.IsNotExist(err) {
		return // Populated in Phase 2
	}

	err := filepath.WalkDir(queriesDir, func(path string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || !strings.HasSuffix(path, ".sql") {
			return err
		}
		raw, readErr := os.ReadFile(path)
		if readErr != nil {
			t.Fatalf("read %s: %v", path, readErr)
		}
		lines := strings.Split(string(raw), "\n")
		var currentName string
		var currentBody strings.Builder
		check := func() {
			if currentName == "" {
				return
			}
			body := currentBody.String()
			if !strings.Contains(body, "-- @global-query") && !strings.Contains(body, "user_id") {
				t.Errorf("%s query %q must scope by user_id or declare -- @global-query", path, currentName)
			}
		}
		for _, line := range lines {
			trimmed := strings.TrimSpace(line)
			if strings.HasPrefix(trimmed, "-- name:") {
				check()
				currentName = trimmed
				currentBody.Reset()
			}
			currentBody.WriteString(line)
			currentBody.WriteByte('\n')
		}
		check()
		return nil
	})
	if err != nil {
		t.Fatalf("walk sql queries: %v", err)
	}
}

// TestAuthPackageUsesCryptoRand prevents accidental math/rand token generation.
func TestAuthPackageUsesCryptoRand(t *testing.T) {
	authDir := filepath.Join(backendRoot(t), "internal", "auth")
	if _, err := os.Stat(authDir); os.IsNotExist(err) {
		return // Populated in Phase 2
	}
	fset := token.NewFileSet()
	err := filepath.WalkDir(authDir, func(path string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || !strings.HasSuffix(path, ".go") {
			return err
		}
		file, parseErr := parser.ParseFile(fset, path, nil, parser.ImportsOnly)
		if parseErr != nil {
			t.Fatalf("parse %s: %v", path, parseErr)
		}
		for _, imp := range file.Imports {
			p := strings.Trim(imp.Path.Value, `"`)
			if p == "math/rand" || p == "math/rand/v2" {
				t.Errorf("%s imports insecure %s; use crypto/rand", path, p)
			}
		}
		return nil
	})
	if err != nil {
		t.Fatalf("walk auth dir: %v", err)
	}
}
