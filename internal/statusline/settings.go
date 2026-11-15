package statusline

import (
	"encoding/json"
	"strings"
)

// RefreshSeconds re-runs the line once a minute between Claude Code's own
// updates, so the snow drifts and the countdown turns over at midnight.
const RefreshSeconds = 60

// Settings is the `statusLine` block for Claude Code's settings.json that
// runs command. santa prints it and never edits a settings file itself.
func Settings(command string) string {
	type block struct {
		Type            string `json:"type"`
		Command         string `json:"command"`
		RefreshInterval int    `json:"refreshInterval"`
	}
	out, _ := json.MarshalIndent(map[string]block{
		"statusLine": {Type: "command", Command: command, RefreshInterval: RefreshSeconds},
	}, "", "  ")
	return string(out) + "\n"
}

// Command is the shell command that runs `santa statusline` from exe with
// args. Claude Code on Windows runs it through Git Bash, which eats
// backslashes, so the path uses forward slashes; one with spaces is quoted.
// An exe that `go run` built in a temporary folder won't be there next
// time, so the bare name stands in for it.
func Command(exe string, args []string) string {
	path := strings.ReplaceAll(exe, `\`, "/")
	if path == "" || strings.Contains(path, "/go-build") {
		path = "santa"
	}
	if strings.ContainsAny(path, " \t'\"") {
		path = `"` + strings.ReplaceAll(path, `"`, `\"`) + `"`
	}
	return strings.Join(append([]string{path, "statusline"}, args...), " ")
}
