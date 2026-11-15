package art

import "unicode"

// GlyphProblem says why r can't be a cell of a sprite, or "" when it can.
//
// Claude Code's terminal Raster takes one printable, one-column-wide
// character from the Basic Multilingual Plane per cell and refuses the whole
// drawing otherwise, so the art is held to the same rule.
func GlyphProblem(r rune) string {
	switch {
	case r == '\t':
		return "tab character (use spaces)"
	case r < 0x20 || (r >= 0x7f && r <= 0x9f):
		return "control character"
	case r >= 0xd800 && r <= 0xdfff:
		return "lone surrogate"
	case r > 0xffff:
		return "outside the Basic Multilingual Plane (emoji and the like draw two columns wide)"
	case unicode.In(r, unicode.Mn, unicode.Me, unicode.Cf):
		return "combining or invisible character"
	case isWide(r):
		return "draws two columns wide"
	case !unicode.IsPrint(r):
		return "not a printable character"
	}
	return ""
}

// wideRanges are the BMP code points terminals draw two columns wide: East
// Asian Wide and Fullwidth blocks, and the BMP symbols with emoji
// presentation by default.
var wideRanges = [][2]rune{
	{0x1100, 0x115f},
	{0x231a, 0x231b}, {0x2329, 0x232a}, {0x23e9, 0x23ec}, {0x23f0, 0x23f0},
	{0x23f3, 0x23f3}, {0x25fd, 0x25fe}, {0x2614, 0x2615}, {0x2648, 0x2653},
	{0x267f, 0x267f}, {0x2693, 0x2693}, {0x26a1, 0x26a1}, {0x26aa, 0x26ab},
	{0x26bd, 0x26be}, {0x26c4, 0x26c5}, {0x26ce, 0x26ce}, {0x26d4, 0x26d4},
	{0x26ea, 0x26ea}, {0x26f2, 0x26f3}, {0x26f5, 0x26f5}, {0x26fa, 0x26fa},
	{0x26fd, 0x26fd}, {0x2705, 0x2705}, {0x270a, 0x270b}, {0x2728, 0x2728},
	{0x274c, 0x274c}, {0x274e, 0x274e}, {0x2753, 0x2755}, {0x2757, 0x2757},
	{0x2795, 0x2797}, {0x27b0, 0x27b0}, {0x27bf, 0x27bf}, {0x2b1b, 0x2b1c},
	{0x2b50, 0x2b50}, {0x2b55, 0x2b55},
	{0x2e80, 0x303e}, {0x3041, 0x33ff}, {0x3400, 0x4dbf}, {0x4e00, 0x9fff},
	{0xa000, 0xa4cf}, {0xa960, 0xa97f}, {0xac00, 0xd7a3}, {0xf900, 0xfaff},
	{0xfe10, 0xfe19}, {0xfe30, 0xfe6f}, {0xff00, 0xff60}, {0xffe0, 0xffe6},
}

func isWide(r rune) bool {
	for _, w := range wideRanges {
		if r >= w[0] && r <= w[1] {
			return true
		}
	}
	return false
}
