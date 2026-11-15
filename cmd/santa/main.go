// Command santa is the CLI for santa_claudes, a Christmas skin for Claude
// Code: it checks the art, compiles it into the plugin, previews it, and
// draws a festive status line.
package main

import (
	"bytes"
	"context"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"path/filepath"
	"strings"

	"github.com/QGoos/santa_claudes/internal/art"
	"github.com/QGoos/santa_claudes/internal/preview"
)

const (
	defaultArtDir = "art"
	defaultOut    = "plugin/hooks/art.gen.ts"
)

func main() {
	os.Exit(run(os.Args[1:], os.Stdout, os.Stderr))
}

func run(args []string, stdout, stderr io.Writer) int {
	if len(args) == 0 {
		usage(stderr)
		return 2
	}
	switch args[0] {
	case "check":
		return cmdCheck(args[1:], stdout, stderr)
	case "artgen":
		return cmdArtgen(args[1:], stdout, stderr)
	case "preview":
		return cmdPreview(args[1:], stdout, stderr)
	case "statusline":
		return cmdStatusline(args[1:], stdout, stderr)
	case "bells":
		return cmdBells(args[1:], stdout, stderr)
	case "help", "-h", "-help", "--help":
		usage(stdout)
		return 0
	}
	fmt.Fprintf(stderr, "santa: unknown command %q\n\n", args[0])
	usage(stderr)
	return 2
}

func usage(w io.Writer) {
	fmt.Fprint(w, `santa: tools for santa_claudes

  santa check   [-art dir]                        check every sprite
  santa artgen  [-art dir] [-o file] [-check]     compile the art into the plugin
  santa preview [-art dir] [-sheet] [-light] [-ascii] [-plain] [sprite or file.art ...]
                                                  play sprites in the terminal (Ctrl-C stops)
  santa bells   [-o file] [-check]                 synthesise the sleigh bells into the plugin
  santa statusline [-season s] [-ascii] [-plain] [-light] [-print-settings]
                                                  Claude Code's status line: reads its JSON on stdin

Run check, artgen and preview from the repository root; "go generate ./..."
runs artgen. "santa statusline -print-settings" prints the settings.json
block that turns the status line on.
`)
}

func newFlags(name string, stderr io.Writer) *flag.FlagSet {
	fs := flag.NewFlagSet("santa "+name, flag.ContinueOnError)
	fs.SetOutput(stderr)
	return fs
}

// report prints problems and returns whether any is an error.
func report(w io.Writer, problems []art.Problem) bool {
	for _, p := range problems {
		fmt.Fprintln(w, p)
	}
	return art.HasErrors(problems)
}

func count(problems []art.Problem, sev art.Severity) int {
	n := 0
	for _, p := range problems {
		if p.Severity == sev {
			n++
		}
	}
	return n
}

func cmdCheck(args []string, stdout, stderr io.Writer) int {
	fs := newFlags("check", stderr)
	dir := fs.String("art", defaultArtDir, "the art directory")
	if err := fs.Parse(args); err != nil {
		return 2
	}
	sprites, problems := art.LoadDir(*dir)
	failed := report(stdout, problems)
	fmt.Fprintf(stdout, "%d sprites, %d errors, %d warnings\n", len(sprites), count(problems, art.Error), count(problems, art.Warning))
	if failed {
		return 1
	}
	return 0
}

func cmdArtgen(args []string, stdout, stderr io.Writer) int {
	fs := newFlags("artgen", stderr)
	dir := fs.String("art", defaultArtDir, "the art directory")
	out := fs.String("o", defaultOut, "the TypeScript file to write")
	check := fs.Bool("check", false, "fail if the file is out of date instead of writing it")
	if err := fs.Parse(args); err != nil {
		return 2
	}
	sprites, problems := art.LoadDir(*dir)
	if report(stderr, problems) {
		fmt.Fprintln(stderr, "santa artgen: fix the errors above first")
		return 1
	}
	ts := art.EmitTS(sprites)
	if *check {
		have, err := os.ReadFile(*out)
		if err == nil && bytes.Equal(bytes.ReplaceAll(have, []byte("\r\n"), []byte("\n")), ts) {
			fmt.Fprintf(stdout, "%s is up to date (%d sprites)\n", filepath.ToSlash(*out), len(sprites))
			return 0
		}
		fmt.Fprintf(stderr, "%s is out of date: run go generate ./...\n", filepath.ToSlash(*out))
		return 1
	}
	if err := os.WriteFile(*out, ts, 0o644); err != nil {
		fmt.Fprintln(stderr, "santa artgen:", err)
		return 1
	}
	fmt.Fprintf(stdout, "wrote %s (%d sprites)\n", filepath.ToSlash(*out), len(sprites))
	return 0
}

func cmdPreview(args []string, stdout, stderr io.Writer) int {
	fs := newFlags("preview", stderr)
	dir := fs.String("art", defaultArtDir, "the art directory")
	sheet := fs.Bool("sheet", false, "print every frame side by side instead of animating")
	var opt preview.Options
	fs.BoolVar(&opt.Light, "light", false, "use the light-terminal palette")
	fs.BoolVar(&opt.ASCII, "ascii", false, "draw the charset: ascii stand-ins")
	fs.BoolVar(&opt.Plain, "plain", false, "no colour")
	if err := fs.Parse(args); err != nil {
		return 2
	}

	var sprites []*art.Sprite
	var problems []art.Problem
	if fs.NArg() == 0 {
		sprites, problems = art.LoadDir(*dir)
	}
	for _, a := range fs.Args() {
		path := a
		if !strings.HasSuffix(a, ".art") {
			path = filepath.Join(*dir, a+".art")
		}
		s, ps := art.Load(path)
		problems = append(problems, ps...)
		if s != nil {
			sprites = append(sprites, s)
		}
	}
	if report(stderr, problems) {
		return 1
	}

	if f, ok := stdout.(*os.File); ok {
		preview.EnableVT(f)
	}
	if *sheet {
		if err := preview.Sheet(stdout, sprites, opt); err != nil {
			fmt.Fprintln(stderr, "santa preview:", err)
			return 1
		}
		return 0
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()
	if err := preview.Play(ctx, stdout, sprites, opt); err != nil {
		fmt.Fprintln(stderr, "santa preview:", err)
		return 1
	}
	return 0
}
