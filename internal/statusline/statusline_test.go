package statusline

import (
	"flag"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
	"unicode/utf8"
)

var update = flag.Bool("update", false, "rewrite the golden files from what the line draws now")

// The status JSON Claude Code sends, cut down to the fields people have.
const full = `{
  "session_id": "abc123",
  "model": { "id": "claude-opus-5-5", "display_name": "Opus" },
  "workspace": { "current_dir": "/work", "project_dir": "/work" },
  "version": "2.1.322",
  "cost": { "total_cost_usd": 0.4213, "total_duration_ms": 45000 },
  "context_window": { "used_percentage": 8.4, "context_window_size": 200000 }
}`

// A fixed zone, so the goldens (whose snow follows the clock's minute) are
// the same on every machine.
var zone = time.FixedZone("north-pole", -5*3600)

var (
	nov14     = time.Date(2026, 11, 14, 12, 0, 0, 0, zone)
	christmas = time.Date(2026, 12, 25, 9, 0, 0, 0, zone)
	july      = time.Date(2026, 7, 1, 12, 0, 0, 0, zone)
)

// Each case draws one line into testdata/<name>.golden. Run
// `go test ./internal/statusline -update` after a deliberate change, and
// read the diff before committing it.
var cases = []struct {
	name  string
	input string
	opt   Options
}{
	{"full", full, Options{Now: nov14}},
	{"full-plain", full, Options{Now: nov14, Plain: true}},
	{"full-light", full, Options{Now: nov14, Light: true}},
	{"full-ascii", full, Options{Now: nov14, ASCII: true, Plain: true}},
	{"christmas-day", full, Options{Now: christmas, Plain: true}},
	{"sack-filling", `{"model":{"display_name":"Sonnet"},"context_window":{"used_percentage":63}}`, Options{Now: nov14}},
	{"sack-nearly-full", `{"model":{"display_name":"Sonnet"},"context_window":{"used_percentage":91.6}}`, Options{Now: nov14}},
	{"model-id-only", `{"model":{"id":"claude-haiku-5-5"}}`, Options{Now: nov14, Plain: true}},
	{"early-session", `{"model":{"display_name":"Opus"},"cost":{"total_cost_usd":0},"context_window":{"used_percentage":null}}`, Options{Now: nov14, Plain: true}},
	{"empty-object", `{}`, Options{Now: nov14, Plain: true}},
	{"not-json", `the sleigh is late`, Options{Now: nov14, Plain: true}},
	{"narrow-60", full, Options{Now: nov14, Plain: true, Columns: 60}},
	{"narrow-40", full, Options{Now: nov14, Plain: true, Columns: 40}},
	{"narrow-10", full, Options{Now: nov14, Plain: true, Columns: 10}},
	{"advent-before", full, Options{Now: nov14, Plain: true, Season: "advent"}},
	{"december-in-july", full, Options{Now: july, Plain: true, Season: "december"}},
}

func TestGolden(t *testing.T) {
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			in, _ := Parse(strings.NewReader(c.input))
			got := Render(in, c.opt) + "\n"
			path := filepath.Join("testdata", c.name+".golden")
			if *update {
				if err := os.WriteFile(path, []byte(got), 0o644); err != nil {
					t.Fatal(err)
				}
				return
			}
			want, err := os.ReadFile(path)
			if err != nil {
				t.Fatalf("%v (run with -update to write it)", err)
			}
			if got != strings.ReplaceAll(string(want), "\r\n", "\n") {
				t.Errorf("drew\n%q\nwant\n%q", got, want)
			}
		})
	}
}

func TestParse(t *testing.T) {
	in, err := Parse(strings.NewReader(full))
	if err != nil || in.Model.DisplayName != "Opus" || *in.Cost.TotalCostUSD != 0.4213 || *in.ContextWindow.UsedPercentage != 8.4 {
		t.Fatalf("%+v, %v", in, err)
	}
	if _, err := Parse(strings.NewReader("  ")); err == nil {
		t.Error("no JSON parsed without an error")
	}
	if _, err := Parse(strings.NewReader("[1]")); err == nil {
		t.Error("an array parsed without an error")
	}
}

func TestFitsTheColumns(t *testing.T) {
	in, _ := Parse(strings.NewReader(full))
	for cols := 10; cols <= 120; cols++ {
		line := Render(in, Options{Now: nov14, Plain: true, Columns: cols})
		if !strings.Contains(line, "Opus") {
			t.Fatalf("%d columns lost the model: %q", cols, line)
		}
		if w := utf8.RuneCountInString(line); w > cols-margin && line != "Opus" {
			t.Fatalf("%d columns drew %d: %q", cols, w, line)
		}
	}
}

func TestSnowDriftsByTheMinute(t *testing.T) {
	a := snow("abc", nov14, false)
	if b := snow("abc", nov14.Add(30*time.Second), false); b != a {
		t.Errorf("the snow moved within the minute: %q then %q", a, b)
	}
	moved := false
	for m := 1; m <= 10; m++ {
		if snow("abc", nov14.Add(time.Duration(m)*time.Minute), false) != a {
			moved = true
		}
	}
	if !moved {
		t.Error("the snow never drifts")
	}
	if s := snow("abc", nov14, true); strings.ContainsFunc(s, func(r rune) bool { return r > 0x7e }) {
		t.Errorf("ascii snow %q has a non-ASCII flake", s)
	}
}

func TestSettings(t *testing.T) {
	want := `{
  "statusLine": {
    "type": "command",
    "command": "/home/me/go/bin/santa statusline -season advent -ascii",
    "refreshInterval": 60
  }
}
`
	if got := Settings(Command("/home/me/go/bin/santa", []string{"-season", "advent", "-ascii"})); got != want {
		t.Errorf("got\n%s\nwant\n%s", got, want)
	}
}

func TestCommand(t *testing.T) {
	for _, c := range []struct{ exe, want string }{
		{`C:\Users\me\go\bin\santa.exe`, "C:/Users/me/go/bin/santa.exe statusline"},
		{`C:\Program Files\santa\santa.exe`, `"C:/Program Files/santa/santa.exe" statusline`},
		{`C:\Users\me\AppData\Local\Temp\go-build123\b001\exe\santa.exe`, "santa statusline"},
		{"/tmp/go-build99/b001/exe/santa", "santa statusline"},
		{"", "santa statusline"},
	} {
		if got := Command(c.exe, nil); got != c.want {
			t.Errorf("%s: %q, want %q", c.exe, got, c.want)
		}
	}
}
