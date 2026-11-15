package preview

import (
	"strings"
	"testing"

	"github.com/QGoos/santa_claudes/internal/art"
)

func sprite(t *testing.T) *art.Sprite {
	t.Helper()
	s, ps := art.Parse("gift.art", []byte("name: gift\nfps: 2\n=== frame\n[]\n=== frame\n<>\n=== colors\nr\n=== background\n u\n"))
	if s == nil {
		t.Fatalf("problems: %v", ps)
	}
	return s
}

func TestRenderColour(t *testing.T) {
	got := Render(sprite(t), 0, Options{})[0]
	want := "\x1b[0;38;2;230;57;70m[" + "\x1b[0;48;2;77;171;247m]" + reset
	if got != want {
		t.Fatalf("got %q\nwant %q", got, want)
	}
}

func TestRenderLightAndPlain(t *testing.T) {
	s := sprite(t)
	if got := Render(s, 0, Options{Light: true})[0]; !strings.Contains(got, "38;2;193;18;31m") {
		t.Fatalf("light palette not used: %q", got)
	}
	if got := Render(s, 1, Options{Plain: true})[0]; got != "<>" {
		t.Fatalf("plain frame 2 = %q", got)
	}
}

func TestSheet(t *testing.T) {
	var b strings.Builder
	if err := Sheet(&b, []*art.Sprite{sprite(t)}, Options{Plain: true}); err != nil {
		t.Fatal(err)
	}
	want := "gift  2x1, 2 frames, 2 fps\n[]   <>\n"
	if b.String() != want {
		t.Fatalf("got %q, want %q", b.String(), want)
	}
}
