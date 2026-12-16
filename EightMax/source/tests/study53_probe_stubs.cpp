// EightMax tests: link-only stand-ins for the engine functions that study52.hpp's study driver references
// (mw_study_run, Checkpoint::saveState/restoreEngine, ...). study53_probe.cpp calls only the aggregate/statistics code
// and never reaches them. On Linux (ELF) the probe is linked with --gc-sections, which drops the unused driver and
// never asks for these symbols; MinGW's PE/COFF ld resolves them anyway, so on Windows the probe is linked with this
// file. Each stand-in aborts: a probe that ever reached the engine would fail loudly, never pass silently.
#include <cstdio>
#include <cstdlib>
#include "mw.h"
extern "C" {
MW *mw_create(const char *, size_t, double, char *, int) { std::abort(); }
void mw_free(MW *) { std::abort(); }
int mw_load_stream(FILE *, uint64_t, const char *, double, int, MW **, char *, int, int (*)(void), void (*)(uint64_t, uint64_t)) { std::abort(); }
int mw_is_external(const MW *) { std::abort(); }
size_t mw_write_stream(MW *, FILE *, int (*)(void)) { std::abort(); }
int mw_import(MW *, const unsigned char *, size_t, char *, int) { std::abort(); }
int mw_train(MW *, long long, int, volatile int *, mw_progress_fn, void *, char *, int) { std::abort(); }
size_t mw_export(MW *, unsigned char **) { std::abort(); }
int mw_action_ev(MW *, const char *, size_t, JB *, char *, int, volatile int *) { std::abort(); }
int mw_response_gain(MW *, const char *, size_t, JB *, char *, int, volatile int *) { std::abort(); }
void mw_info(MW *, JB *) { std::abort(); }
}
