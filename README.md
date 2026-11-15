```
                         *
                        /.\
                       /o..\        S A N T A   C L A U D E S
                       /..o\
                      /.o..o\       a Christmas skin for Claude Code
                     /o..o...\
                    /..o..o..o\        .    *    .     *    .
               [#]     |_|    [=]   *    .    *    .    *
            ==================================================
```

# santa_claudes

*Santa claudes your terminal.*

**Christmas for your terminal while Claude works.** In full colour: snow falls above your prompt,
the tree's red, gold and blue lights twinkle, a reindeer team crosses the screen while a turn runs, elves pick up each tool
call, and every finished turn leaves a present under the tree. Errors get a lump of coal.

It's a skin, not a personality. Claude answers exactly as it would without it: santa_claudes
changes only what Claude Code draws, never what the model reads, which tools it runs or what it
may do.

> **Status: in development.** Nothing is installable yet. This README describes the finished
> thing; [notes/plan.md](notes/plan.md) is the build plan and says what exists so far.

---

## What it looks like

The band above the prompt, mid-turn (in your terminal it's in colour: a green tree with
coloured lights, red-and-gold presents, brown reindeer, pale blue snow):

```
   *        .      *    .         .       *        .        *       .
  /.\   .     *        .    Y Y         Y Y         Y Y          *    .
 /o.*\      .     *       ~(o_)____   ~(o_)____   ~(o_)____  \_____/
/.*o.o\  .   _\/_     .      (____)~     (____)~     (____)~~~|_____|
  |_|  [#]  |_||_| [=]       /\  /\      /\  /\      /\  /\    O   O
=======================================================================
 * Harnessing the reindeer... (12s)                * 41 sleeps till Christmas
```

When the turn ends, the team has gone and one more present sits under the tree:

```
 * Wrapped for 34s
```

## What changes

| Claude Code moment            | santa_claudes                                                              |
| ----------------------------- | ------------------------------------------------------------------------- |
| The working line (`Sauteing...`) | Festive words that follow what Claude is doing: *Checking it twice* while it thinks, *Hammering in the workshop* while tools run, *Wrapping* while it writes |
| The turn's closing line (`Baked for 3s`) | *Wrapped for 3s*, *Santa-clauded for 12s*, and after a long one *Delivered presents for 3m 4s* |
| The band above the prompt     | A snowy scene: the tree, falling and settling snow, the present pile, and the reindeer team while a turn runs |
| Tool calls                    | An elf takes each one; a failed call leaves coal in the stocking          |
| Subagents                     | Each one running adds a reindeer to the team (up to the classic eight)    |
| The hint under the prompt     | A countdown: *41 sleeps till Christmas*                                   |
| The status line               | Presents delivered this session and this season                           |
| `/santa workshop`             | A side pane with the whole workshop: an elf at a bench for every tool call in flight, the naughty-or-nice list and the season's count |

On the desktop app the band draws as coloured text art (its animated snow is terminal-only), and
snow falls behind the whole conversation instead: a winter night with pines, a lit cabin and the
moon (a winter day under a light palette). The mobile app gets the same backdrop. In VS Code's
Claude panel only the working line changes, since Claude Code draws the rest of it itself; run
`claude` in a terminal (VS Code's own works) for the whole show.

## Install

At a Claude Code prompt:

```
/plugin install santa-claudes --marketplace QGoos/santa_claudes
```

Answer `y` to add the marketplace, then pick a scope (user scope gives you Christmas in every
session). From a shell:

```
claude plugin install santa-claudes --marketplace QGoos/santa_claudes
```

In the desktop app, click **+** next to the prompt box, then **Plugins**, **Add marketplace**
with `QGoos/santa_claudes`, then **Add plugin**.

You need a Claude Code version that loads hook-module plugins.

## Commands

| Command            | What it does                                                    |
| ------------------ | --------------------------------------------------------------- |
| `/santa`           | Show what's on and the season's tally                           |
| `/santa off` / `/santa on` | Put the skin away for this session, or bring it back     |
| `/santa workshop`  | Open the workshop pane                                          |
| `/santa list`      | The naughty-or-nice list for this session: presents, coal, which tools did what |

## Options

Set in `/config` under santa-claudes, or in `settings.json` under `pluginConfigs`:

| Option    | Values                              | Default    |                                                   |
| --------- | ----------------------------------- | ---------- | ------------------------------------------------- |
| `season`  | `always`, `december`, `advent`      | `always`   | `december` is Dec 1 to Jan 6; `advent` is the four weeks before Christmas through Jan 6 |
| `snow`    | `blizzard`, `steady`, `flurries`, `still` | `steady` | `still` draws settled snow and nothing falling |
| `motion`  | `full`, `calm`, `off`               | `full`     | `calm` slows everything; `off` draws still frames only |
| `colour`  | `full`, `soft`, `mono`              | `full`     | `soft` tones the colours down; `mono` uses your theme's text colour only |
| `palette` | `auto`, `dark`, `light`             | `auto`     | Which colour set to use; `auto` follows your Claude Code theme |
| `charset` | `unicode`, `ascii`                  | `unicode`  | `ascii` for terminals that mangle block and braille characters |
| `band`    | `scene`, `strip`, `off`             | `scene`    | `strip` is a one-row snow line instead of the full scene |
| `elves`   | `on`, `off`                         | `on`       | Elf tags on tool rows                             |
| `backdrop`| `on`, `off`                         | `on`       | Snow behind the conversation in the desktop and mobile apps. A session has one backdrop, so this replaces another plugin's; turn it off to keep yours |
| `bells`   | `on`, `off`                         | `off`      | Sleigh bells when a turn of two minutes or more finishes (macOS only: Claude Code plays sounds there alone) |

## Status-line mode

If you just want a festive status line, or your Claude Code doesn't load hook-module
plugins, the `santa` binary can draw one:

```
go install github.com/QGoos/santa_claudes/cmd/santa@latest
santa statusline --print-settings
```

The second command prints the `statusLine` block to paste into your `~/.claude/settings.json`
(santa never edits it for you, and the block replaces any status line you already have). The
line looks like this, in colour:

```
▲ Opus · 41 sleeps till Christmas · sack 8% full · $0.42 · *❄ ··
```

It shows the model, the countdown, how full Santa's sack is (the context window, turning gold
then red as it fills), the session's estimated cost once there is one, and a little snow that
drifts once a minute. On a narrow terminal it leaves out the snow first, then the sack, the
cost, the tree and the countdown; the model always stays.

| Flag              | What it does |
| ----------------- | ------------ |
| `-season`         | `always` (default), `december` or `advent`, as the plugin's option; out of season the line keeps the model, context and cost alone |
| `-ascii`          | Plain characters only (`^`, `*`, `\|`) |
| `-plain`          | No colour (so does setting `NO_COLOR`) |
| `-light`          | The light-terminal palette |
| `-print-settings` | Print the settings block, carrying the flags above into its command |

The status line is a separate program from the plugin, so it can't show the plugin's presents or
coal: those stay on the plugin's own status entry.

## Contributing art

Every tree, reindeer, elf and present lives in [art/](art/) as a plain text file: the frames,
plus optional colour and background layers drawn with one palette letter per character (`r`
red, `g` green, `y` gold, `s` snow...). You never write hex, and the same letters work on dark
and light terminals. You can add a reindeer without touching any code:

```
go run ./cmd/santa preview art/reindeer.art     # play it in your terminal, in colour
go run ./cmd/santa check                        # widths, characters, colours
go generate ./...                               # rebuild the plugin's art module
```

The format is in [notes/plan.md](notes/plan.md#art-format). Characters must be one column wide
(no emoji); `santa check` tells you when one isn't.

## Developing

```
go test ./...                                # includes checks that art.gen.ts and bells.wav are up to date
go generate ./...                            # art/ -> plugin/hooks/art.gen.ts
go run ./cmd/santa preview                   # every sprite, animated (Ctrl-C stops)
go run ./cmd/santa preview -sheet tree       # every frame side by side; -light, -ascii, -plain
go run ./cmd/santa bells                     # re-make plugin/sounds/bells.wav (synthesised, our own)
claude --plugin-dir ./plugin                 # run Claude Code with your working copy
claude plugin validate ./plugin
claude plugin test ./plugin
```

The plugin is TypeScript (Claude Code's hook-module format) in [plugin/](plugin/). The Go side
compiles and checks the art, previews scenes without Claude Code, and draws the status-line mode.

## Not affiliated

santa_claudes is a fan project. It isn't made or endorsed by Anthropic. Santa, his reindeer and
his elves belong to everyone.

## License

[MIT](LICENSE).
