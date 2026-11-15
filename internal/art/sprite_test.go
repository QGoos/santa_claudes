package art

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func parse(t *testing.T, name, src string) (*Sprite, []Problem) {
	t.Helper()
	return Parse(name+".art", []byte(src))
}

func TestParseBasic(t *testing.T) {
	s, ps := parse(t, "gift", "name: gift  # a comment\r\nanchor: bottom-center\r\n\r\n=== frame\r\n_\\/_\r\n|__|\r\n=== colors\r\n yy\r\nrrrr\r\n")
	if s == nil || len(ps) != 0 {
		t.Fatalf("problems: %v", ps)
	}
	if s.W != 4 || s.H != 2 || s.Anchor != "bottom-center" || len(s.Frames) != 1 {
		t.Fatalf("got %dx%d anchor %s frames %d", s.W, s.H, s.Anchor, len(s.Frames))
	}
	f := s.Frames[0]
	if f.Glyphs[0] != `_\/_` || f.Colors[0] != " yy " || f.Background[1] != "    " || f.ASCII != nil {
		t.Fatalf("frame: %#v", f)
	}
}

func TestNumberedLayersMakeFrames(t *testing.T) {
	src := "name: blink\nfps: 2\n=== frame\n o \n=== colors 1\n r\n=== colors 3\n u\n"
	s, ps := parse(t, "blink", src)
	if s == nil {
		t.Fatalf("problems: %v", ps)
	}
	if len(s.Frames) != 3 {
		t.Fatalf("frames = %d, want 3", len(s.Frames))
	}
	got := []string{s.Frames[0].Colors[0], s.Frames[1].Colors[0], s.Frames[2].Colors[0]}
	want := []string{" r", "  ", " u"}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("frame %d colors = %q, want %q", i+1, got[i], want[i])
		}
	}
}

func TestLeadingBlankRowsKept(t *testing.T) {
	s, ps := parse(t, "box", "name: box\n=== frame\n__\n||\n=== background\n\nrr\n")
	if s == nil {
		t.Fatalf("problems: %v", ps)
	}
	if bg := s.Frames[0].Background; bg[0] != "  " || bg[1] != "rr" {
		t.Fatalf("background = %q", bg)
	}
}

func TestASCIIFallback(t *testing.T) {
	s, ps := parse(t, "snow", "name: snow\n=== frame\n❄\n=== ascii\n*\n")
	if s == nil {
		t.Fatalf("problems: %v", ps)
	}
	if a := s.Frames[0].ASCII; len(a) != 1 || a[0] != "*" {
		t.Fatalf("ascii = %q", a)
	}
}

// Every rule has a fixture that breaks it.
func TestProblems(t *testing.T) {
	cases := []struct {
		name, file, src string
		sev             Severity
		want            string
	}{
		{"no name", "x", "=== frame\na\n", Error, "missing `name:`"},
		{"name not kebab", "Big_Tree", "name: Big_Tree\n=== frame\na\n", Error, "lowercase words"},
		{"name differs from file", "x", "name: y\n=== frame\na\n", Error, "doesn't match the file name"},
		{"no frame", "x", "name: x\n=== colors\nr\n", Error, "no `=== frame` block"},
		{"bad header line", "x", "name: x\nhello\n=== frame\na\n", Error, "expected `key: value`"},
		{"unknown key", "x", "name: x\ncolour: red\n=== frame\na\n", Warning, "unknown key"},
		{"fps too high", "x", "name: x\nfps: 60\n=== frame\na\n", Error, "fps must be"},
		{"bad anchor", "x", "name: x\nanchor: middle\n=== frame\na\n", Error, "anchor must be"},
		{"bad pane-only", "x", "name: x\npane-only: maybe\n=== frame\na\n", Error, "pane-only must be"},
		{"unknown block", "x", "name: x\n=== frame\na\n=== shadow\nb\n", Error, "unknown block kind"},
		{"numbered frame", "x", "name: x\n=== frame 2\na\n", Error, "aren't numbered"},
		{"bad frame number", "x", "name: x\n=== frame\na\n=== colors 0\nr\n", Error, "1 or more"},
		{"duplicate layer", "x", "name: x\n=== frame\na\n=== colors\nr\n=== colors\ng\n", Error, "a second colors block"},
		{"tab", "x", "name: x\n=== frame\na\tb\n", Error, "tab character"},
		{"emoji", "x", "name: x\n=== frame\n🎄\n=== ascii\n*\n", Error, "Basic Multilingual Plane"},
		{"wide", "x", "name: x\n=== frame\n雪\n=== ascii\n*\n", Error, "two columns wide"},
		{"combining", "x", "name: x\n=== frame\ná\n=== ascii\na\n", Error, "combining"},
		{"no ascii fallback", "x", "name: x\n=== frame\n❄\n", Error, "has no `=== ascii` block"},
		{"ascii not ascii", "x", "name: x\n=== frame\n❄\n=== ascii\n❅\n", Error, "isn't printable ASCII"},
		{"ascii too big", "x", "name: x\n=== frame\n❄\n=== ascii\n**\n", Error, "ascii block is larger"},
		{"unneeded ascii", "x", "name: x\n=== frame\na\n=== ascii 1\nb\n", Warning, "never used"},
		{"too tall", "x", "name: x\n=== frame\n1\n2\n3\n4\n5\n6\n7\n", Error, "rows tall"},
		{"frames differ", "x", "name: x\nfps: 2\n=== frame\na\n=== frame\nbb\n", Warning, "aren't all the same size"},
		{"frames without fps", "x", "name: x\n=== frame\na\n=== frame\nb\n", Warning, "no `fps:`"},
		{"bad colour letter", "x", "name: x\n=== frame\nab\n=== colors\nrz\n", Error, "isn't a palette letter"},
		{"colour row too wide", "x", "name: x\n=== frame\na\n=== colors\nrr\n", Error, "row is 2 wide"},
		{"colour block too tall", "x", "name: x\n=== frame\na\n=== background\nr\nr\n", Error, "has 2 rows"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			s, ps := parse(t, c.file, c.src)
			var hit *Problem
			for i := range ps {
				if strings.Contains(ps[i].Msg, c.want) {
					hit = &ps[i]
				}
			}
			if hit == nil {
				t.Fatalf("no problem containing %q in %v", c.want, ps)
			}
			if hit.Severity != c.sev {
				t.Fatalf("severity %v, want %v", hit.Severity, c.sev)
			}
			if c.sev == Error && s != nil {
				t.Fatalf("an error still returned a sprite")
			}
			if c.sev == Warning && s == nil {
				t.Fatalf("a warning alone returned no sprite: %v", ps)
			}
		})
	}
}

func TestProblemPosition(t *testing.T) {
	_, ps := parse(t, "x", "name: x\n=== frame\nab\n=== colors\nrz\n")
	if len(ps) != 1 || ps[0].String() != `x.art:5:2: error: 'z' isn't a palette letter (rgGywsbkpuo, or space)` {
		t.Fatalf("got %v", ps)
	}
}

func TestPaneOnlyMayBeTall(t *testing.T) {
	if s, ps := parse(t, "x", "name: x\npane-only: true\n=== frame\n1\n2\n3\n4\n5\n6\n7\n"); s == nil {
		t.Fatalf("problems: %v", ps)
	}
}

func TestGlyphProblem(t *testing.T) {
	ok := []rune{' ', 'a', '*', '~', '█', '░', '│', '╲', '⣿', '❄', '·', 'é'}
	for _, r := range ok {
		if why := GlyphProblem(r); why != "" {
			t.Errorf("%q: %s", r, why)
		}
	}
	bad := []rune{'\t', '\n', 0x7f, 0x85, 0x200b, 0x0301, '⛄', '⭐', '雪', 'Ａ', 0x1f384, 0xfe0f}
	for _, r := range bad {
		if GlyphProblem(r) == "" {
			t.Errorf("%q (U+%04X) passed", r, r)
		}
	}
}

func TestEmitGolden(t *testing.T) {
	s, ps := parse(t, "gift", "name: gift\nfps: 2\n=== frame\n\\o/\n=== colors 1\nryr\n=== colors 2\nyry\n=== background\n u\n")
	if s == nil {
		t.Fatalf("problems: %v", ps)
	}
	got := EmitTS([]*Sprite{s})
	golden := filepath.Join("testdata", "gift.gen.ts")
	if os.Getenv("UPDATE_GOLDEN") != "" {
		if err := os.WriteFile(golden, got, 0o644); err != nil {
			t.Fatal(err)
		}
	}
	want, err := os.ReadFile(golden)
	if err != nil {
		t.Fatalf("%v (run with UPDATE_GOLDEN=1 to write it)", err)
	}
	if string(got) != strings.ReplaceAll(string(want), "\r\n", "\n") {
		t.Fatalf("EmitTS differs from %s; rerun with UPDATE_GOLDEN=1 if the change is meant\n%s", golden, got)
	}
}

// The repository's own art always passes, and the plugin's generated module
// matches it: the check CI would otherwise need a git diff for.
func TestRepositoryArt(t *testing.T) {
	sprites, ps := LoadDir(filepath.Join("..", "..", "art"))
	for _, p := range ps {
		t.Error(p)
	}
	have, err := os.ReadFile(filepath.Join("..", "..", "plugin", "hooks", "art.gen.ts"))
	if err != nil {
		t.Fatal(err)
	}
	if strings.ReplaceAll(string(have), "\r\n", "\n") != string(EmitTS(sprites)) {
		t.Fatal("plugin/hooks/art.gen.ts is out of date: run go generate ./...")
	}
}
