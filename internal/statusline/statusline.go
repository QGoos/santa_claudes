// Package statusline draws santa_claudes' status line: Claude Code runs
// `santa statusline` with the session's status JSON on stdin, and shows the
// line it prints. It is a separate process from the plugin, so it knows only
// what the JSON carries (never the plugin's presents or coal).
package statusline

import (
	"encoding/json"
	"fmt"
	"hash/fnv"
	"io"
	"math"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/QGoos/santa_claudes/internal/art"
)

// Input is the part of Claude Code's status JSON the line reads. Every field
// may be missing; a missing one leaves its piece out.
type Input struct {
	SessionID string `json:"session_id"`
	Model     struct {
		ID          string `json:"id"`
		DisplayName string `json:"display_name"`
	} `json:"model"`
	Cost struct {
		TotalCostUSD *float64 `json:"total_cost_usd"`
	} `json:"cost"`
	ContextWindow struct {
		UsedPercentage *float64 `json:"used_percentage"`
	} `json:"context_window"`
}

// Parse reads the status JSON. Anything that isn't a JSON object is an
// error; the caller still draws a line without it.
func Parse(r io.Reader) (Input, error) {
	var in Input
	data, err := io.ReadAll(r)
	if err != nil {
		return in, err
	}
	if strings.TrimSpace(string(data)) == "" {
		return in, fmt.Errorf("no status JSON on stdin")
	}
	if err := json.Unmarshal(data, &in); err != nil {
		return Input{}, err
	}
	return in, nil
}

// Options are how the line is drawn.
type Options struct {
	// Now is the time to draw at: the countdown's day and the snow's drift.
	Now time.Time
	// Season is the plugin's `season` option: always, december or advent.
	// Out of season the line keeps the model, the sack and the cost alone.
	Season string
	// ASCII draws `*` and `.` for snow and `|` between the pieces.
	ASCII bool
	// Plain draws no colour.
	Plain bool
	// Light uses the light-terminal palette.
	Light bool
	// Columns is the terminal's width (Claude Code sets $COLUMNS); 0 means
	// unknown. Pieces are left out, least needed first, until the line fits.
	Columns int
}

// margin is room left for Claude Code's own spacing around the line.
const margin = 4

// piece is one part of the line; rank says which go first when it's too wide.
type piece struct {
	text  string
	color rune // palette letter; 0 for the terminal's own colour
	bold  bool
	rank  int  // higher stays longer
	glue  bool // joined to the next piece by a space, not the separator
}

// What goes first when the line is too wide: the snow, then the sack, the
// cost, the tree and the countdown. The model always stays.
const (
	rankSnow = iota + 1
	rankSack
	rankCost
	rankTree
	rankCountdown
	rankModel
)

// Render draws the line for in. It never fails: missing data leaves its piece out.
func Render(in Input, o Options) string {
	season := o.Season
	if season == "" {
		season = "always"
	}
	festive := InSeason(DayOf(o.Now), season)

	var pieces []piece
	if festive {
		pieces = append(pieces, piece{text: tree(o.ASCII), color: 'g', rank: rankTree, glue: true})
	}
	if name := modelName(in); name != "" {
		pieces = append(pieces, piece{text: name, color: 'w', bold: true, rank: rankModel})
	}
	if festive {
		pieces = append(pieces, piece{text: Countdown(DayOf(o.Now)), color: 'r', rank: rankCountdown})
	}
	if p := in.ContextWindow.UsedPercentage; p != nil && !math.IsNaN(*p) {
		pieces = append(pieces, piece{text: sackText(*p, festive), color: sackColor(*p), rank: rankSack})
	}
	if c := in.Cost.TotalCostUSD; c != nil && *c > 0 && !math.IsNaN(*c) {
		pieces = append(pieces, piece{text: fmt.Sprintf("$%.2f", *c), color: 'y', rank: rankCost})
	}
	if festive {
		pieces = append(pieces, piece{text: snow(in.SessionID, o.Now, o.ASCII), color: 's', rank: rankSnow})
	}

	sep := " · "
	if o.ASCII {
		sep = " | "
	}
	pieces = fit(pieces, o.Columns, utf8.RuneCountInString(sep))

	var b strings.Builder
	for i, p := range pieces {
		switch {
		case i == 0:
		case pieces[i-1].glue:
			b.WriteString(" ")
		default:
			b.WriteString(paint(sep, 'k', false, o))
		}
		b.WriteString(paint(p.text, p.color, p.bold, o))
	}
	return b.String()
}

func modelName(in Input) string {
	if in.Model.DisplayName != "" {
		return in.Model.DisplayName
	}
	return in.Model.ID
}

// tree is the little tree that starts the line.
func tree(ascii bool) string {
	if ascii {
		return "^"
	}
	return "▲"
}

// sackText is the context window as Santa's sack: how full it is.
func sackText(p float64, festive bool) string {
	n := strconv.Itoa(int(math.Round(math.Max(0, p))))
	if festive {
		return "sack " + n + "% full"
	}
	return n + "% context"
}

// sackColor turns gold, then red, as the sack fills.
func sackColor(p float64) rune {
	switch {
	case p >= 80:
		return 'r'
	case p >= 50:
		return 'y'
	}
	return 'g'
}

// snowCells is how many cells of snow end the line.
const snowCells = 5

// snow is a few flakes, drifting once a minute (on the next redraw), the same
// for the same session and minute.
func snow(session string, now time.Time, ascii bool) string {
	flakes := []rune{'·', '*', '❄', ' '}
	if ascii {
		flakes = []rune{'.', '*', '+', ' '}
	}
	minute := now.Unix() / 60
	out := make([]rune, snowCells)
	for i := range out {
		h := fnv.New32a()
		fmt.Fprintf(h, "%s|%d|%d", session, minute, i)
		out[i] = flakes[h.Sum32()%uint32(len(flakes))]
	}
	// A flake at each end, so the snow never reads as stray spaces.
	out[0], out[snowCells-1] = flakes[1], flakes[0]
	return string(out)
}

// fit drops the lowest-ranked pieces (the last of a rank first) until the
// line fits columns, less the margin. The model always stays.
func fit(pieces []piece, columns, sep int) []piece {
	if columns <= 0 {
		return pieces
	}
	width := func(ps []piece) int {
		w := 0
		for i, p := range ps {
			switch {
			case i == 0:
			case ps[i-1].glue:
				w++
			default:
				w += sep
			}
			w += utf8.RuneCountInString(p.text)
		}
		return w
	}
	for len(pieces) > 1 && width(pieces) > columns-margin {
		drop := -1
		for i, p := range pieces {
			if p.rank < rankModel && (drop < 0 || p.rank <= pieces[drop].rank) {
				drop = i
			}
		}
		if drop < 0 {
			break
		}
		pieces = append(pieces[:drop:drop], pieces[drop+1:]...)
	}
	return pieces
}

// paint wraps text in a 24-bit colour from the palette.
func paint(text string, letter rune, bold bool, o Options) string {
	if o.Plain || letter == 0 {
		return text
	}
	c, ok := art.LookupColor(letter)
	if !ok {
		return text
	}
	rgb := c.Dark
	if o.Light {
		rgb = c.Light
	}
	weight := ""
	if bold {
		weight = "1;"
	}
	return fmt.Sprintf("\x1b[%s38;2;%d;%d;%dm%s\x1b[0m", weight, rgb>>16&0xff, rgb>>8&0xff, rgb&0xff, text)
}
