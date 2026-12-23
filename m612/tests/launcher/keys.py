"""Types keys on the virtual screen of the tests, as a person at the keyboard would:
python3 keys.py :91 Control_L+Alt_L+F12 Tab Return     (names of X11 keys; + holds them together)"""
import ctypes
import sys
import time

x11 = ctypes.CDLL('libX11.so.6')
xtst = ctypes.CDLL('libXtst.so.6')
x11.XOpenDisplay.restype = ctypes.c_void_p
x11.XOpenDisplay.argtypes = [ctypes.c_char_p]
x11.XStringToKeysym.restype = ctypes.c_ulong
x11.XStringToKeysym.argtypes = [ctypes.c_char_p]
x11.XKeysymToKeycode.argtypes = [ctypes.c_void_p, ctypes.c_ulong]
x11.XKeysymToKeycode.restype = ctypes.c_ubyte
x11.XSync.argtypes = [ctypes.c_void_p, ctypes.c_int]
xtst.XTestFakeKeyEvent.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_int, ctypes.c_ulong]

display = x11.XOpenDisplay(sys.argv[1].encode())
if not display:
    sys.exit('no screen ' + sys.argv[1])
# A Linux screen keeps Ctrl+Alt+F12 for itself (it means "text console 12"). As a plain key without that meaning it is passed on.
f12 = x11.XStringToKeysym(b'F12')
x11.XChangeKeyboardMapping.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.POINTER(ctypes.c_ulong), ctypes.c_int]
x11.XChangeKeyboardMapping(display, x11.XKeysymToKeycode(display, f12), 2, (ctypes.c_ulong * 2)(f12, f12), 1)
x11.XSync(display, 0)
for group in sys.argv[2:]:
    codes = [x11.XKeysymToKeycode(display, x11.XStringToKeysym(name.encode())) for name in group.split('+')]
    if not all(codes):
        sys.exit('unknown key in ' + group)
    for code in codes:
        xtst.XTestFakeKeyEvent(display, code, 1, 0)
        x11.XSync(display, 0)
        time.sleep(0.02)
    for code in reversed(codes):
        xtst.XTestFakeKeyEvent(display, code, 0, 0)
        x11.XSync(display, 0)
        time.sleep(0.02)
    time.sleep(0.05)
