package main

import (
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func runCmd(args ...string) (int, string, string) {
	var out, errs strings.Builder
	code := run(args, &out, &errs)
	return code, out.String(), errs.String()
}

func TestCheckRepositoryArt(t *testing.T) {
	code, out, _ := runCmd("check", "-art", "../../art")
	if code != 0 || !strings.Contains(out, "0 errors") {
		t.Fatalf("exit %d:\n%s", code, out)
	}
}

func TestCheckFailsOnBadArt(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "bad.art"), []byte("name: bad\n=== frame\n\t\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	code, out, _ := runCmd("check", "-art", dir)
	if code != 1 || !strings.Contains(out, "tab character") {
		t.Fatalf("exit %d:\n%s", code, out)
	}
}

func TestArtgenCheckAndWrite(t *testing.T) {
	out := filepath.Join(t.TempDir(), "art.gen.ts")
	if code, _, _ := runCmd("artgen", "-art", "../../art", "-o", out, "-check"); code != 1 {
		t.Fatalf("-check on a missing file exited %d, want 1", code)
	}
	if code, _, errs := runCmd("artgen", "-art", "../../art", "-o", out); code != 0 {
		t.Fatalf("write exited %d: %s", code, errs)
	}
	if code, _, errs := runCmd("artgen", "-art", "../../art", "-o", out, "-check"); code != 0 {
		t.Fatalf("-check after a write exited %d: %s", code, errs)
	}
}

func TestPreviewSheetByName(t *testing.T) {
	code, out, errs := runCmd("preview", "-art", "../../art", "-sheet", "-plain", "coal")
	if code != 0 || out != "coal  3x1, 1 frame, still\n(@)\n" {
		t.Fatalf("exit %d, out %q, errs %q", code, out, errs)
	}
}

func TestUnknownCommand(t *testing.T) {
	if code, _, errs := runCmd("sleigh"); code != 2 || !strings.Contains(errs, "unknown command") {
		t.Fatalf("exit %d: %s", code, errs)
	}
}

// withStatusline stands in for the process `santa statusline` reads: stdin,
// the environment, the clock and its own path.
func withStatusline(t *testing.T, input string, env map[string]string, exe string) {
	t.Helper()
	was := struct {
		stdin      io.Reader
		getenv     func(string) string
		now        func() time.Time
		executable func() (string, error)
	}{stdin, getenv, now, executable}
	t.Cleanup(func() { stdin, getenv, now, executable = was.stdin, was.getenv, was.now, was.executable })
	stdin = strings.NewReader(input)
	getenv = func(key string) string { return env[key] }
	now = func() time.Time { return time.Date(2026, 12, 24, 18, 0, 0, 0, time.UTC) }
	executable = func() (string, error) { return exe, nil }
}

func TestStatuslineReadsStdin(t *testing.T) {
	withStatusline(t, `{"model":{"display_name":"Opus"},"cost":{"total_cost_usd":1.5}}`, map[string]string{"NO_COLOR": "1"}, "")
	code, out, _ := runCmd("statusline")
	if code != 0 || !strings.HasPrefix(out, "\u25b2 Opus \u00b7 Christmas Eve! \u00b7 $1.50 \u00b7 ") || strings.Contains(out, "\x1b") {
		t.Fatalf("exit %d: %q", code, out)
	}
}

func TestStatuslineFitsColumns(t *testing.T) {
	withStatusline(t, `{"model":{"display_name":"Opus"},"cost":{"total_cost_usd":1.5}}`, map[string]string{"COLUMNS": "30"}, "")
	if code, out, _ := runCmd("statusline", "-plain", "-ascii"); code != 0 || out != "^ Opus | Christmas Eve!\n" {
		t.Fatalf("exit %d: %q", code, out)
	}
}

func TestStatuslineWithoutJSONStillDraws(t *testing.T) {
	withStatusline(t, "", nil, "")
	if code, out, errs := runCmd("statusline", "-plain"); code != 0 || !strings.Contains(out, "Christmas Eve!") || errs != "" {
		t.Fatalf("exit %d: %q %q", code, out, errs)
	}
}

func TestStatuslinePrintSettings(t *testing.T) {
	withStatusline(t, "", nil, `C:\Users\me\go\bin\santa.exe`)
	code, out, errs := runCmd("statusline", "-print-settings", "-season", "december", "-light")
	if code != 0 || !strings.Contains(out, `"command": "C:/Users/me/go/bin/santa.exe statusline -season december -light"`) || !strings.Contains(errs, "never edits") {
		t.Fatalf("exit %d:\n%s\n%s", code, out, errs)
	}
}

func TestStatuslineRefusesAnUnknownSeason(t *testing.T) {
	withStatusline(t, "{}", nil, "")
	if code, _, errs := runCmd("statusline", "-season", "midsummer"); code != 2 || !strings.Contains(errs, "midsummer") {
		t.Fatalf("exit %d: %s", code, errs)
	}
}

func TestBellsCheckAndWrite(t *testing.T) {
	out := filepath.Join(t.TempDir(), "sounds", "bells.wav")
	if code, _, _ := runCmd("bells", "-o", out, "-check"); code != 1 {
		t.Fatalf("-check on a missing file exited %d, want 1", code)
	}
	if code, _, errs := runCmd("bells", "-o", out); code != 0 {
		t.Fatalf("write exited %d: %s", code, errs)
	}
	if code, _, errs := runCmd("bells", "-o", out, "-check"); code != 0 {
		t.Fatalf("-check after a write exited %d: %s", code, errs)
	}
}
