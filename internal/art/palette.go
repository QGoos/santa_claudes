package art

// Color is one palette entry: the letter art files use, and its RGB value on
// dark and light terminals.
type Color struct {
	Letter rune
	Name   string
	Dark   uint32 // 0xRRGGBB
	Light  uint32 // 0xRRGGBB
}

// Palette is every colour a sprite may use, in the order the generated
// TypeScript lists them. Contributors write letters, never hex.
var Palette = []Color{
	{'r', "red", 0xe63946, 0xc1121f},
	{'g', "green", 0x2dc653, 0x1f8a3a},
	{'G', "dark green", 0x1b5e20, 0x14461a},
	{'y', "gold", 0xffd166, 0xb8860b},
	{'w', "white", 0xf8f9fa, 0x6c757d},
	{'s', "snow", 0xdbe9f6, 0x8aa4bf},
	{'b', "brown", 0x8b5a2b, 0x6f4518},
	{'k', "coal", 0x495057, 0x212529},
	{'p', "pink", 0xff8fab, 0xd6336c},
	{'u', "blue", 0x4dabf7, 0x1c64b0},
	{'o', "orange", 0xff9f1c, 0xd9480f},
}

// LookupColor returns the palette entry for letter.
func LookupColor(letter rune) (Color, bool) {
	for _, c := range Palette {
		if c.Letter == letter {
			return c, true
		}
	}
	return Color{}, false
}

// paletteLetters lists the letters for error messages.
func paletteLetters() string {
	s := make([]rune, 0, len(Palette))
	for _, c := range Palette {
		s = append(s, c.Letter)
	}
	return string(s)
}
