//go:build !windows

package preview

import "os"

// EnableVT does nothing outside Windows: terminals there take escapes as is.
func EnableVT(*os.File) {}
