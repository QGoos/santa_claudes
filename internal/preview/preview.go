// Package preview plays santa_claudes sprites in a terminal without Claude
// Code: in 24-bit colour, animated at each sprite's own frame rate, or as a
// contact sheet of every frame.
package preview

import (
	"context"
	"fmt"
	"io"
	"strings"
	"time"

	"github.com/QGoos/santa_claudes/internal/art"
)

// Options choose how sprites are drawn.
type Options struct {
	Light bool // the light-terminal palette
	ASCII bool // the charset: ascii stand-ins
	Plain bool // no colour escapes at all
}

const (
	reset      = "\x1b[0m"
	hideCursor = "\x1b[?25l"
	showCursor = "\x1b[?25h"
	clearLine  = "\x1b[2K"
	gap        = "   "
)

// Render draws frame k of s as one string per row.
func Render(s *art.Sprite, k int, opt Options) []string {
	f := s.Frames[k%len(s.Frames)]
	glyphs := f.Glyphs
	if opt.ASCII && f.ASCII != nil {
		glyphs = f.ASCII
	}
	out := make([]string, s.H)
	for y, row := range glyphs {
		if opt.Plain {
			out[y] = row
			continue
		}
		var b strings.Builder
		cur := ""
		for x, r := range []rune(row) {
			sgr := cellSGR(rune(f.Colors[y][x]), rune(f.Background[y][x]), opt.Light)
			if sgr != cur {
				b.WriteString(sgr)
				cur = sgr
			}
			b.WriteRune(r)
		}
		if cur != "" {
			b.WriteString(reset)
		}
		out[y] = b.String()
	}
	return out
}

// cellSGR is the escape for one cell's colours; "" for the terminal's own.
func cellSGR(fg, bg rune, light bool) string {
	var parts []string
	if c, ok := art.LookupColor(fg); ok {
		parts = append(parts, "38;2;"+rgb(c, light))
	}
	if c, ok := art.LookupColor(bg); ok {
		parts = append(parts, "48;2;"+rgb(c, light))
	}
	if len(parts) == 0 {
		return ""
	}
	return "\x1b[0;" + strings.Join(parts, ";") + "m"
}

func rgb(c art.Color, light bool) string {
	v := c.Dark
	if light {
		v = c.Light
	}
	return fmt.Sprintf("%d;%d;%d", v>>16&0xff, v>>8&0xff, v&0xff)
}

func label(s *art.Sprite) string {
	still := "still"
	if s.FPS > 0 {
		still = fmt.Sprintf("%d fps", s.FPS)
	}
	return fmt.Sprintf("%s  %dx%d, %d frame%s, %s", s.Name, s.W, s.H, len(s.Frames), plural(len(s.Frames)), still)
}

func plural(n int) string {
	if n == 1 {
		return ""
	}
	return "s"
}

// Sheet writes every frame of each sprite side by side.
func Sheet(w io.Writer, sprites []*art.Sprite, opt Options) error {
	for i, s := range sprites {
		if i > 0 {
			if _, err := io.WriteString(w, "\n"); err != nil {
				return err
			}
		}
		lines := []string{label(s)}
		rows := make([][]string, len(s.Frames))
		for k := range s.Frames {
			rows[k] = Render(s, k, opt)
		}
		for y := range s.H {
			parts := make([]string, len(rows))
			for k := range rows {
				parts[k] = rows[k][y]
			}
			lines = append(lines, strings.TrimRight(strings.Join(parts, gap), " "))
		}
		if _, err := io.WriteString(w, strings.Join(lines, "\n")+"\n"); err != nil {
			return err
		}
	}
	return nil
}

// Play animates the sprites, stacked, until ctx is done.
func Play(ctx context.Context, w io.Writer, sprites []*art.Sprite, opt Options) error {
	if _, err := io.WriteString(w, hideCursor); err != nil {
		return err
	}
	defer io.WriteString(w, showCursor)

	start := time.Now()
	tick := time.NewTicker(50 * time.Millisecond)
	defer tick.Stop()
	drawn := 0
	for {
		elapsed := time.Since(start)
		var b strings.Builder
		if drawn > 0 {
			fmt.Fprintf(&b, "\x1b[%dA", drawn)
		}
		drawn = 0
		for _, s := range sprites {
			k := 0
			if s.FPS > 0 {
				k = int(elapsed.Seconds()*float64(s.FPS)) % len(s.Frames)
			}
			lines := append([]string{label(s)}, Render(s, k, opt)...)
			lines = append(lines, "")
			for _, ln := range lines {
				b.WriteString("\r" + clearLine + ln + "\n")
				drawn++
			}
		}
		if _, err := io.WriteString(w, b.String()); err != nil {
			return err
		}
		select {
		case <-ctx.Done():
			return nil
		case <-tick.C:
		}
	}
}
