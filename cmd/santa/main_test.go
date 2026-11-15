package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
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
