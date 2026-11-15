package statusline

import (
	"strconv"
	"time"
)

// The calendar, as the plugin keeps it (plugin/hooks/calendar.ts): local
// calendar days, never hours, so a change of clocks can't make a day count
// twice. The two are kept the same by tests on the same days.

// Day is a local calendar day; M is 1 to 12.
type Day struct{ Y, M, D int }

// DayOf is the local day at t.
func DayOf(t time.Time) Day {
	y, m, d := t.Date()
	return Day{y, int(m), d}
}

// serial counts days since the epoch.
func serial(d Day) int {
	return int(time.Date(d.Y, time.Month(d.M), d.D, 0, 0, 0, 0, time.UTC).Unix() / 86400)
}

// SleepsTillChristmas is the sleeps till the next Christmas Day: 0 on the day.
func SleepsTillChristmas(d Day) int {
	next := Day{d.Y, 12, 25}
	if serial(d) > serial(next) {
		next = Day{d.Y + 1, 12, 25}
	}
	return serial(next) - serial(d)
}

// AdventStart is Advent Sunday, the fourth Sunday before Christmas (Nov 27 to Dec 3).
func AdventStart(y int) Day {
	eve := time.Date(y, 12, 24, 0, 0, 0, 0, time.UTC)
	return DayOf(eve.AddDate(0, 0, -int(eve.Weekday())-21))
}

// Seasons are the values of the plugin's `season` option.
var Seasons = []string{"always", "december", "advent"}

// seasonStart is the first day the season shows in year y.
func seasonStart(season string, y int) Day {
	switch season {
	case "december":
		return Day{y, 12, 1}
	case "advent":
		return AdventStart(y)
	}
	return Day{y, 1, 1}
}

// InSeason reports whether the skin shows on d. `december` and `advent`
// both run on to Twelfth Night (Jan 6).
func InSeason(d Day, season string) bool {
	if season == "always" || (d.M == 1 && d.D <= 6) {
		return true
	}
	return serial(d) >= serial(seasonStart(season, d.Y))
}

// Countdown is the countdown line, without the plugin's leading flake.
func Countdown(d Day) string {
	switch {
	case d.M == 12 && d.D == 25:
		return "Merry Christmas!"
	case d.M == 12 && d.D == 24:
		return "Christmas Eve!"
	case d.M == 12 && d.D == 31:
		return "New Year's Eve!"
	case d.M == 1 && d.D == 1:
		return "Happy New Year!"
	}
	n := SleepsTillChristmas(d)
	if n == 1 {
		return "1 sleep till Christmas"
	}
	return strconv.Itoa(n) + " sleeps till Christmas"
}
