// Package bells makes santa_claudes' sleigh bells: a shake of small jingle
// bells, then one soft larger bell, synthesised here so the sound is the
// project's own. `santa bells` writes it to plugin/sounds/bells.wav.
package bells

import (
	"bytes"
	"encoding/binary"
	"errors"
	"fmt"
	"math"
)

// SampleRate is the clip's rate: plenty for bells, and a small file.
const SampleRate = 22050

// Seconds is how long the clip lasts.
const Seconds = 2.2

// rand is xorshift32: the same clip from the same seed, on every machine.
type rand uint32

func (r *rand) next() float64 {
	x := uint32(*r)
	x ^= x << 13
	x ^= x >> 17
	x ^= x << 5
	*r = rand(x)
	return float64(x) / 4294967296
}

// jingle is one small bell of the cluster: its pitch and inharmonic partials.
type jingle struct {
	base     float64
	partials [4]float64
	gains    [4]float64
	decay    float64 // seconds to fall by e
}

// Samples synthesises the clip, from -1 to 1.
func Samples() []float64 {
	n := int(Seconds * SampleRate)
	out := make([]float64, n)
	r := rand(0x5a17a)

	// Six small bells on the harness, each its own pitch.
	bellsOn := make([]jingle, 6)
	for i := range bellsOn {
		bellsOn[i] = jingle{
			base:     2100 + r.next()*1500,
			partials: [4]float64{1, 1.47 + r.next()*0.05, 2.03 + r.next()*0.06, 2.72 + r.next()*0.08},
			gains:    [4]float64{1, 0.55, 0.35, 0.2},
			decay:    0.04 + r.next()*0.05,
		}
	}

	// The shake: the harness jingles eight times a second for a second and a
	// half, strongest on the beat, every bell a few milliseconds apart.
	for k := 0; k < 12; k++ {
		at := 0.02 + float64(k)*0.125
		accent := 0.55
		if k%2 == 0 {
			accent = 1
		}
		accent *= 1 - float64(k)/16
		for _, b := range bellsOn {
			if r.next() < 0.25 {
				continue // not every bell rings on every shake
			}
			start := at + r.next()*0.012
			hit(out, start, b, accent*(0.6+0.4*r.next()))
			rattle(out, start, accent*0.25, &r)
		}
	}

	// Then one softer, lower bell to close.
	ding := jingle{base: 1318.5, partials: [4]float64{1, 2, 2.76, 5.4}, gains: [4]float64{1, 0.35, 0.3, 0.08}, decay: 0.45}
	hit(out, 1.45, ding, 0.8)

	// Fade the last fifth of a second, so the clip never ends in a click.
	fade := int(0.2 * SampleRate)
	for i := 0; i < fade; i++ {
		out[n-1-i] *= float64(i) / float64(fade)
	}
	normalise(out, 0.8)
	return out
}

// hit adds one strike of bell b at start seconds.
func hit(out []float64, start float64, b jingle, gain float64) {
	first := int(start * SampleRate)
	length := int(b.decay * 7 * SampleRate)
	for j := 0; j < length && first+j < len(out); j++ {
		t := float64(j) / SampleRate
		env := math.Exp(-t / b.decay)
		if j < 40 {
			env *= float64(j) / 40 // a soft edge on the strike
		}
		v := 0.0
		for p, ratio := range b.partials {
			// Higher partials die away sooner, as metal's do.
			v += b.gains[p] * math.Sin(2*math.Pi*b.base*ratio*t) * math.Exp(-t*float64(p)*8)
		}
		out[first+j] += gain * env * v
	}
}

// rattle adds the pellet inside a jingle bell: a few milliseconds of bright noise.
func rattle(out []float64, start, gain float64, r *rand) {
	first := int(start * SampleRate)
	length := SampleRate * 6 / 1000
	prev := 0.0
	for j := 0; j < length && first+j < len(out); j++ {
		noise := r.next()*2 - 1
		bright := noise - prev // a first difference: the highs alone
		prev = noise
		out[first+j] += gain * bright * (1 - float64(j)/float64(length))
	}
}

func normalise(out []float64, peak float64) {
	top := 0.0
	for _, v := range out {
		top = math.Max(top, math.Abs(v))
	}
	if top == 0 {
		return
	}
	for i := range out {
		out[i] *= peak / top
	}
}

// WAV is the clip as a 16-bit mono PCM WAV file.
func WAV() []byte {
	samples := Samples()
	var b bytes.Buffer
	data := len(samples) * 2
	le := binary.LittleEndian
	b.WriteString("RIFF")
	_ = binary.Write(&b, le, uint32(36+data))
	b.WriteString("WAVEfmt ")
	_ = binary.Write(&b, le, uint32(16)) // fmt chunk size
	_ = binary.Write(&b, le, uint16(1))  // PCM
	_ = binary.Write(&b, le, uint16(1))  // mono
	_ = binary.Write(&b, le, uint32(SampleRate))
	_ = binary.Write(&b, le, uint32(SampleRate*2)) // bytes a second
	_ = binary.Write(&b, le, uint16(2))            // bytes a frame
	_ = binary.Write(&b, le, uint16(16))           // bits a sample
	b.WriteString("data")
	_ = binary.Write(&b, le, uint32(data))
	for _, v := range samples {
		_ = binary.Write(&b, le, int16(math.Round(v*32767)))
	}
	return b.Bytes()
}

// headerSize is the bytes before the samples in what WAV writes.
const headerSize = 44

// Same reports whether have is the clip WAV makes now, sample by sample within
// two steps: floating point may round a step apart on another processor.
func Same(have []byte) error {
	want := WAV()
	if len(have) != len(want) {
		return fmt.Errorf("%d bytes, want %d", len(have), len(want))
	}
	if !bytes.Equal(have[:headerSize], want[:headerSize]) {
		return errors.New("the WAV header differs")
	}
	for i := headerSize; i+1 < len(want); i += 2 {
		a := int(int16(binary.LittleEndian.Uint16(have[i:])))
		b := int(int16(binary.LittleEndian.Uint16(want[i:])))
		if a-b > 2 || b-a > 2 {
			return fmt.Errorf("sample %d is %d, want %d", (i-headerSize)/2, a, b)
		}
	}
	return nil
}
