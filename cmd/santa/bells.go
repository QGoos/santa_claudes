package main

import (
	"fmt"
	"io"
	"os"
	"path/filepath"

	"github.com/QGoos/santa_claudes/internal/bells"
)

const defaultBells = "plugin/sounds/bells.wav"

func cmdBells(args []string, stdout, stderr io.Writer) int {
	fs := newFlags("bells", stderr)
	out := fs.String("o", defaultBells, "the WAV file to write")
	check := fs.Bool("check", false, "fail if the file is out of date instead of writing it")
	if err := fs.Parse(args); err != nil {
		return 2
	}
	if *check {
		have, err := os.ReadFile(*out)
		if err == nil {
			err = bells.Same(have)
		}
		if err != nil {
			fmt.Fprintf(stderr, "%s is out of date (%v): run go run ./cmd/santa bells\n", filepath.ToSlash(*out), err)
			return 1
		}
		fmt.Fprintf(stdout, "%s is up to date\n", filepath.ToSlash(*out))
		return 0
	}
	if err := os.MkdirAll(filepath.Dir(*out), 0o755); err != nil {
		fmt.Fprintln(stderr, "santa bells:", err)
		return 1
	}
	wav := bells.WAV()
	if err := os.WriteFile(*out, wav, 0o644); err != nil {
		fmt.Fprintln(stderr, "santa bells:", err)
		return 1
	}
	fmt.Fprintf(stdout, "wrote %s (%.1fs, %d bytes)\n", filepath.ToSlash(*out), bells.Seconds, len(wav))
	return 0
}
