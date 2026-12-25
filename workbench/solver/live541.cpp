// EightMax 5.41: the live solver as a part of its own of mwcli, compiled for speed (see build.sh). mwcli.cpp calls it for --live541, --read541 and --node541.
#include "modes541.hpp"
int em541_mode(const char* name, const char* build) { return em541::mode(name, build); }
