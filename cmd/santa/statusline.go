package main

import (
	"fmt"
	"io"
	"os"
	"slices"
	"strconv"
	"time"

	"github.com/QGoos/santa_claudes/internal/statusline"
)

// What `santa statusline` reads from its process, replaced in tests.
var (
	stdin      io.Reader = os.Stdin
	getenv               = os.Getenv
	now                  = time.Now
	executable           = os.Executable
)

func cmdStatusline(args []string, stdout, stderr io.Writer) int {
	fs := newFlags("statusline", stderr)
	var o statusline.Options
	fs.StringVar(&o.Season, "season", "always", "when the line is festive: always, december or advent (as the plugin's option)")
	fs.BoolVar(&o.ASCII, "ascii", false, "plain characters only")
	fs.BoolVar(&o.Plain, "plain", false, "no colour (also when $NO_COLOR is set)")
	fs.BoolVar(&o.Light, "light", false, "use the light-terminal palette")
	printSettings := fs.Bool("print-settings", false, "print the statusLine block for settings.json and exit")
	if err := fs.Parse(args); err != nil {
		return 2
	}
	if !slices.Contains(statusline.Seasons, o.Season) {
		fmt.Fprintf(stderr, "santa statusline: -season is always, december or advent, not %q\n", o.Season)
		return 2
	}

	if *printSettings {
		// The line's own flags carry over into the command it prints.
		var carried []string
		if o.Season != "always" {
			carried = append(carried, "-season", o.Season)
		}
		for _, f := range []struct {
			on   bool
			name string
		}{{o.ASCII, "-ascii"}, {o.Plain, "-plain"}, {o.Light, "-light"}} {
			if f.on {
				carried = append(carried, f.name)
			}
		}
		exe, _ := executable()
		fmt.Fprint(stdout, statusline.Settings(statusline.Command(exe, carried)))
		fmt.Fprintln(stderr, "Add this to ~/.claude/settings.json (santa never edits it). It replaces any statusLine you have.")
		return 0
	}

	o.Now = now()
	o.Plain = o.Plain || getenv("NO_COLOR") != ""
	o.Columns, _ = strconv.Atoi(getenv("COLUMNS"))
	// A line with no JSON still shows the countdown: the status line is never
	// the place for an error.
	in, _ := statusline.Parse(stdin)
	fmt.Fprintln(stdout, statusline.Render(in, o))
	return 0
}
