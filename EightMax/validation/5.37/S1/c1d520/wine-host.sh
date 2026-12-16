#!/bin/sh
# Wine wrapper for the 5.37 Windows host (minimal environment of m65-design 0.2); passes the EIGHTMAX_* variables
exec env -i HOME=<scratch>/whome PATH=/usr/bin:/bin WINEPREFIX=<scratch>/wine2 WINEDEBUG=-all ${EIGHTMAX_GPU:+EIGHTMAX_GPU=$EIGHTMAX_GPU} ${EIGHTMAX_THREADS:+EIGHTMAX_THREADS=$EIGHTMAX_THREADS} ${EIGHTMAX_HU_CORE:+EIGHTMAX_HU_CORE=$EIGHTMAX_HU_CORE} ${USERPROFILE:+USERPROFILE=$USERPROFILE} wine <em537>/build/windows/EightMax.exe "$@"
