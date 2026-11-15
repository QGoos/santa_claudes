//go:build windows

package preview

import (
	"os"
	"syscall"
	"unsafe"
)

const enableVirtualTerminalProcessing = 0x0004

// EnableVT turns on escape-sequence handling for f on Windows consoles that
// need asking (Windows Terminal and VS Code handle them already). It does
// nothing when f isn't a console.
func EnableVT(f *os.File) {
	kernel32 := syscall.NewLazyDLL("kernel32.dll")
	getMode, setMode := kernel32.NewProc("GetConsoleMode"), kernel32.NewProc("SetConsoleMode")
	var mode uint32
	if ok, _, _ := getMode.Call(f.Fd(), uintptr(unsafe.Pointer(&mode))); ok == 0 {
		return
	}
	setMode.Call(f.Fd(), uintptr(mode|enableVirtualTerminalProcessing))
}
