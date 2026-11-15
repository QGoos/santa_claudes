package bells

import (
	"encoding/binary"
	"math"
	"os"
	"testing"
)

func TestWAVHeader(t *testing.T) {
	w := WAV()
	le := binary.LittleEndian
	if string(w[0:4]) != "RIFF" || string(w[8:16]) != "WAVEfmt " || string(w[36:40]) != "data" {
		t.Fatalf("not a WAV: %q", w[:44])
	}
	if got := le.Uint32(w[4:]); int(got) != len(w)-8 {
		t.Errorf("RIFF size %d, file %d", got, len(w))
	}
	if le.Uint16(w[20:]) != 1 || le.Uint16(w[22:]) != 1 || le.Uint32(w[24:]) != SampleRate || le.Uint16(w[34:]) != 16 {
		t.Error("not 16-bit mono PCM at the sample rate")
	}
	if want := int(Seconds*SampleRate) * 2; int(le.Uint32(w[40:])) != want {
		t.Errorf("data %d bytes, want %d", le.Uint32(w[40:]), want)
	}
}

func TestTheClip(t *testing.T) {
	s := Samples()
	peak, last := 0.0, math.Abs(s[len(s)-1])
	for _, v := range s {
		peak = math.Max(peak, math.Abs(v))
	}
	if math.Abs(peak-0.8) > 1e-9 {
		t.Errorf("peak %v, want 0.8", peak)
	}
	if last > 1e-6 {
		t.Errorf("ends at %v: it would click", last)
	}
	// It rings in the first tenth of a second: the bells don't wait.
	early := 0.0
	for _, v := range s[:SampleRate/10] {
		early = math.Max(early, math.Abs(v))
	}
	if early < 0.2 {
		t.Errorf("only %v in the first tenth of a second", early)
	}
}

func TestSameEveryTime(t *testing.T) {
	if err := Same(WAV()); err != nil {
		t.Fatal(err)
	}
	w := WAV()
	w[1000] ^= 0x7f
	w[1001] ^= 0x7f
	if Same(w) == nil {
		t.Error("a changed sample passed as the same clip")
	}
}

// The committed clip is the one this code makes: run `go run ./cmd/santa
// bells` after changing the sound.
func TestRepositoryClip(t *testing.T) {
	have, err := os.ReadFile("../../plugin/sounds/bells.wav")
	if err != nil {
		t.Fatal(err)
	}
	if err := Same(have); err != nil {
		t.Fatalf("plugin/sounds/bells.wav is out of date (%v): run go run ./cmd/santa bells", err)
	}
}
