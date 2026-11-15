package statusline

import "testing"

// The same days as plugin/tests/calendar.test.ts, so the line and the
// plugin's hint count the same sleeps.

func TestSleepsTillChristmas(t *testing.T) {
	for _, c := range []struct {
		day  Day
		want int
	}{
		{Day{2026, 11, 14}, 41},
		{Day{2026, 12, 24}, 1},
		{Day{2026, 12, 25}, 0},
		{Day{2026, 12, 26}, 364},
		{Day{2027, 12, 26}, 365}, // 2028 is a leap year
		{Day{2026, 1, 1}, 358},
	} {
		if got := SleepsTillChristmas(c.day); got != c.want {
			t.Errorf("%v: %d sleeps, want %d", c.day, got, c.want)
		}
	}
}

func TestCountdown(t *testing.T) {
	for _, c := range []struct {
		day  Day
		want string
	}{
		{Day{2026, 12, 25}, "Merry Christmas!"},
		{Day{2026, 12, 24}, "Christmas Eve!"},
		{Day{2026, 12, 31}, "New Year's Eve!"},
		{Day{2027, 1, 1}, "Happy New Year!"},
		{Day{2026, 11, 14}, "41 sleeps till Christmas"},
		{Day{2026, 12, 23}, "2 sleeps till Christmas"},
		{Day{2026, 12, 26}, "364 sleeps till Christmas"},
	} {
		if got := Countdown(c.day); got != c.want {
			t.Errorf("%v: %q, want %q", c.day, got, c.want)
		}
	}
}

func TestAdventStart(t *testing.T) {
	for y, want := range map[int]Day{
		2023: {2023, 12, 3}, // Christmas Eve a Sunday
		2025: {2025, 11, 30},
		2026: {2026, 11, 29},
		2027: {2027, 11, 28},
	} {
		if got := AdventStart(y); got != want {
			t.Errorf("%d: %v, want %v", y, got, want)
		}
	}
}

func TestInSeason(t *testing.T) {
	for _, c := range []struct {
		day    Day
		season string
		want   bool
	}{
		{Day{2026, 7, 1}, "always", true},
		{Day{2026, 11, 30}, "december", false},
		{Day{2026, 12, 1}, "december", true},
		{Day{2027, 1, 6}, "december", true},
		{Day{2027, 1, 7}, "december", false},
		{Day{2026, 11, 28}, "advent", false},
		{Day{2026, 11, 29}, "advent", true},
		{Day{2027, 1, 6}, "advent", true},
		{Day{2027, 6, 1}, "advent", false},
	} {
		if got := InSeason(c.day, c.season); got != c.want {
			t.Errorf("%v under %s: %v, want %v", c.day, c.season, got, c.want)
		}
	}
}
