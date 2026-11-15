// Package art reads, checks and emits the sprites in art/: santa_claudes'
// trees, reindeer, elves and presents, kept as plain text so anyone can draw
// one.
package art

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"unicode/utf8"
)

// MaxBandRows is the tallest a sprite may be unless it's marked pane-only:
// the band above the prompt has room for about six rows of scene.
const MaxBandRows = 6

// MaxFPS caps a sprite's frame rate; the scene ticks at 10 fps at most.
const MaxFPS = 10

// Anchors are where a sprite may sit when the scene places it.
var Anchors = []string{"bottom-left", "bottom-center", "bottom-right"}

// Sprite is one parsed, checked sprite. Every frame is W runes wide and H rows
// tall, its layers padded to match.
type Sprite struct {
	Name     string
	File     string
	Anchor   string
	FPS      int
	PaneOnly bool
	W, H     int
	Frames   []Frame
}

// Frame is one picture of a sprite, with its layers.
type Frame struct {
	Glyphs     []string // H rows of W characters
	Colors     []string // H rows of W palette letters; space is the default colour
	Background []string // H rows of W palette letters; space is transparent
	ASCII      []string // the charset: ascii stand-in; nil when Glyphs are ASCII already
}

// Severity says whether a problem stops the art from being used.
type Severity int

const (
	Error Severity = iota
	Warning
)

func (s Severity) String() string {
	if s == Warning {
		return "warning"
	}
	return "error"
}

// Problem is one thing wrong with an art file.
type Problem struct {
	File     string
	Line     int // 1-based; 0 when it's about the whole file
	Col      int // 1-based; 0 when it's about the whole line
	Severity Severity
	Msg      string
}

func (p Problem) String() string {
	pos := filepath.ToSlash(p.File)
	if p.Line > 0 {
		pos += ":" + strconv.Itoa(p.Line)
		if p.Col > 0 {
			pos += ":" + strconv.Itoa(p.Col)
		}
	}
	return fmt.Sprintf("%s: %s: %s", pos, p.Severity, p.Msg)
}

// HasErrors reports whether any problem is an error.
func HasErrors(ps []Problem) bool {
	for _, p := range ps {
		if p.Severity == Error {
			return true
		}
	}
	return false
}

var kebab = regexp.MustCompile(`^[a-z][a-z0-9]*(-[a-z0-9]+)*$`)

type block struct {
	kind string // frame, colors, background, ascii
	num  int    // 1-based frame number; 0 when unnumbered
	line int    // the === line
	rows []string
}

func (b *block) rowLine(i int) int { return b.line + 1 + i }

func (b *block) width() int {
	w := 0
	for _, r := range b.rows {
		w = max(w, utf8.RuneCountInString(r))
	}
	return w
}

type parser struct {
	file     string
	problems []Problem
}

func (p *parser) add(sev Severity, line, col int, format string, args ...any) {
	p.problems = append(p.problems, Problem{p.file, line, col, sev, fmt.Sprintf(format, args...)})
}

// Load reads and parses one .art file.
func Load(path string) (*Sprite, []Problem) {
	src, err := os.ReadFile(path)
	if err != nil {
		return nil, []Problem{{File: path, Severity: Error, Msg: err.Error()}}
	}
	return Parse(path, src)
}

// LoadDir parses every .art file in dir, sorted by name.
func LoadDir(dir string) ([]*Sprite, []Problem) {
	paths, err := filepath.Glob(filepath.Join(dir, "*.art"))
	if err != nil {
		return nil, []Problem{{File: dir, Severity: Error, Msg: err.Error()}}
	}
	if len(paths) == 0 {
		return nil, []Problem{{File: dir, Severity: Error, Msg: "no .art files"}}
	}
	sort.Strings(paths)
	var sprites []*Sprite
	var problems []Problem
	for _, path := range paths {
		s, ps := Load(path)
		problems = append(problems, ps...)
		if s != nil {
			sprites = append(sprites, s)
		}
	}
	return sprites, problems
}

// Parse reads one art file. It returns nil and the problems when there's any
// error; warnings come back beside a usable sprite.
func Parse(file string, src []byte) (*Sprite, []Problem) {
	p := &parser{file: file}
	const bom = string(rune(0xfeff))
	text := strings.TrimPrefix(strings.ReplaceAll(string(src), "\r\n", "\n"), bom)

	s := &Sprite{File: file, Anchor: Anchors[0]}
	var blocks []*block
	var cur *block
	for i, ln := range strings.Split(text, "\n") {
		n := i + 1
		if strings.HasPrefix(ln, "===") {
			cur = p.blockHeader(n, ln)
			if cur.kind != "" {
				blocks = append(blocks, cur)
			}
			continue
		}
		if cur != nil {
			cur.rows = append(cur.rows, strings.TrimRight(ln, " "))
			continue
		}
		p.headerLine(s, n, ln)
	}
	for _, b := range blocks {
		for len(b.rows) > 0 && b.rows[len(b.rows)-1] == "" {
			b.rows = b.rows[:len(b.rows)-1]
		}
	}

	p.checkName(s)
	frames := p.sprite(s, blocks)
	if HasErrors(p.problems) {
		return nil, p.problems
	}
	s.Frames = frames
	return s, p.problems
}

func (p *parser) headerLine(s *Sprite, n int, ln string) {
	if i := strings.IndexByte(ln, '#'); i >= 0 {
		ln = ln[:i]
	}
	ln = strings.TrimSpace(ln)
	if ln == "" {
		return
	}
	key, val, ok := strings.Cut(ln, ":")
	if !ok {
		p.add(Error, n, 0, "expected `key: value` before the first === block")
		return
	}
	key, val = strings.ToLower(strings.TrimSpace(key)), strings.TrimSpace(val)
	switch key {
	case "name":
		s.Name = val
	case "fps":
		fps, err := strconv.Atoi(val)
		if err != nil || fps < 1 || fps > MaxFPS {
			p.add(Error, n, 0, "fps must be a whole number from 1 to %d", MaxFPS)
			return
		}
		s.FPS = fps
	case "anchor":
		for _, a := range Anchors {
			if val == a {
				s.Anchor = val
				return
			}
		}
		p.add(Error, n, 0, "anchor must be one of %s", strings.Join(Anchors, ", "))
	case "pane-only":
		b, err := strconv.ParseBool(val)
		if err != nil {
			p.add(Error, n, 0, "pane-only must be true or false")
			return
		}
		s.PaneOnly = b
	default:
		p.add(Warning, n, 0, "unknown key %q (known: name, fps, anchor, pane-only)", key)
	}
}

// blockHeader parses a === line. A bad header returns a block with no kind,
// which swallows its body so it isn't read as header lines.
func (p *parser) blockHeader(n int, ln string) *block {
	f := strings.Fields(strings.TrimPrefix(ln, "==="))
	if len(f) == 0 || len(f) > 2 {
		p.add(Error, n, 0, "a block starts `=== <kind>` or `=== <kind> <frame>`; kinds are frame, colors, background, ascii")
		return &block{}
	}
	b := &block{kind: f[0], line: n}
	switch b.kind {
	case "frame", "colors", "background", "ascii":
	default:
		p.add(Error, n, 0, "unknown block kind %q (frame, colors, background, ascii)", b.kind)
		return &block{}
	}
	if len(f) == 2 {
		if b.kind == "frame" {
			p.add(Error, n, 0, "frame blocks aren't numbered: they play in file order")
			return &block{}
		}
		num, err := strconv.Atoi(f[1])
		if err != nil || num < 1 {
			p.add(Error, n, 0, "the frame number must be 1 or more")
			return &block{}
		}
		b.num = num
	}
	return b
}

func (p *parser) checkName(s *Sprite) {
	stem := strings.TrimSuffix(filepath.Base(p.file), ".art")
	switch {
	case s.Name == "":
		p.add(Error, 0, 0, "missing `name:`")
	case !kebab.MatchString(s.Name):
		p.add(Error, 0, 0, "name %q must be lowercase words joined by hyphens", s.Name)
	case s.Name != stem:
		p.add(Error, 0, 0, "name %q doesn't match the file name %q", s.Name, stem)
	}
}

// layers holds one kind of layer block by frame number (0 for unnumbered).
type layers map[int]*block

// forFrame is the block for frame k (0-based): its numbered one, else the
// unnumbered one, else nil.
func (l layers) forFrame(k int) *block {
	if b, ok := l[k+1]; ok {
		return b
	}
	return l[0]
}

func (p *parser) sprite(s *Sprite, blocks []*block) []Frame {
	var frameBlocks []*block
	byKind := map[string]layers{"colors": {}, "background": {}, "ascii": {}}
	count := 0
	for _, b := range blocks {
		if b.kind == "frame" {
			frameBlocks = append(frameBlocks, b)
			continue
		}
		l := byKind[b.kind]
		if prev, dup := l[b.num]; dup {
			p.add(Error, b.line, 0, "a second %s block for the same frame (the first is on line %d)", b.kind, prev.line)
			continue
		}
		l[b.num] = b
		count = max(count, b.num)
	}
	if len(frameBlocks) == 0 {
		p.add(Error, 0, 0, "no `=== frame` block")
		return nil
	}
	count = max(count, len(frameBlocks))
	glyphsFor := func(k int) *block { return frameBlocks[min(k, len(frameBlocks)-1)] }

	// Size: the widest and tallest frame.
	for _, b := range frameBlocks {
		s.W, s.H = max(s.W, b.width()), max(s.H, len(b.rows))
	}
	for _, b := range frameBlocks {
		if b.width() != s.W || len(b.rows) != s.H {
			p.add(Warning, b.line, 0, "frames aren't all the same size; padded to %dx%d", s.W, s.H)
			break
		}
	}
	if s.H > MaxBandRows && !s.PaneOnly {
		p.add(Error, 0, 0, "%d rows tall; the band holds %d (add `pane-only: true` for pane art)", s.H, MaxBandRows)
	}
	if count > 1 && s.FPS == 0 {
		p.add(Warning, 0, 0, "%d frames but no `fps:`; only the first will show", count)
	}

	// Characters.
	nonASCII := map[*block]string{} // a frame block's first non-ASCII rune, where
	for _, b := range frameBlocks {
		for i, row := range b.rows {
			for col, r := range []rune(row) {
				if why := GlyphProblem(r); why != "" {
					p.add(Error, b.rowLine(i), col+1, "%q: %s", r, why)
				} else if r > 0x7e && nonASCII[b] == "" {
					nonASCII[b] = fmt.Sprintf("%q (line %d)", r, b.rowLine(i))
				}
			}
		}
	}
	for _, b := range byKind["ascii"] {
		if len(b.rows) > s.H || b.width() > s.W {
			p.add(Error, b.line, 0, "ascii block is larger than the frames (%dx%d, frames are %dx%d)", b.width(), len(b.rows), s.W, s.H)
		}
		for i, row := range b.rows {
			for col, r := range []rune(row) {
				if r < 0x20 || r > 0x7e {
					p.add(Error, b.rowLine(i), col+1, "%q isn't printable ASCII", r)
				}
			}
		}
	}
	for k := range count {
		g := glyphsFor(k)
		if first := nonASCII[g]; first != "" && byKind["ascii"].forFrame(k) == nil {
			p.add(Error, g.line, 0, "frame %d uses %s but has no `=== ascii` block for charset: ascii", k+1, first)
		}
	}
	for num, b := range byKind["ascii"] {
		if num > 0 && nonASCII[glyphsFor(num-1)] == "" {
			p.add(Warning, b.line, 0, "frame %d is ASCII already; this ascii block is never used", num)
		}
	}

	// Colour layers.
	for _, kind := range []string{"colors", "background"} {
		for _, b := range byKind[kind] {
			if len(b.rows) > s.H {
				p.add(Error, b.line, 0, "%s block has %d rows; the frames have %d", kind, len(b.rows), s.H)
			}
			for i, row := range b.rows {
				rs := []rune(row)
				if len(rs) > s.W {
					p.add(Error, b.rowLine(i), 0, "%s row is %d wide; the frames are %d", kind, len(rs), s.W)
				}
				for col, r := range rs {
					if _, ok := LookupColor(r); r != ' ' && !ok {
						p.add(Error, b.rowLine(i), col+1, "%q isn't a palette letter (%s, or space)", r, paletteLetters())
					}
				}
			}
		}
	}
	if HasErrors(p.problems) {
		return nil
	}

	frames := make([]Frame, count)
	for k := range frames {
		g := glyphsFor(k)
		f := Frame{
			Glyphs:     pad(g.rows, s.W, s.H),
			Colors:     pad(rowsOf(byKind["colors"].forFrame(k)), s.W, s.H),
			Background: pad(rowsOf(byKind["background"].forFrame(k)), s.W, s.H),
		}
		if nonASCII[g] != "" {
			f.ASCII = pad(rowsOf(byKind["ascii"].forFrame(k)), s.W, s.H)
		}
		frames[k] = f
	}
	return frames
}

func rowsOf(b *block) []string {
	if b == nil {
		return nil
	}
	return b.rows
}

// pad returns rows padded with spaces to w runes and h rows.
func pad(rows []string, w, h int) []string {
	out := make([]string, h)
	for i := range out {
		row := ""
		if i < len(rows) {
			row = rows[i]
		}
		out[i] = row + strings.Repeat(" ", w-utf8.RuneCountInString(row))
	}
	return out
}
