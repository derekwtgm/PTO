// EightMax 5.36: the GPU interface of gpu.h with no device, for mwcli's heads-up verbs (--hu-*). The heads-up solver
// (solver.c) then runs on the processor only, as the desktop host does on a computer without a usable OpenCL device
// (or with EIGHTMAX_GPU=off). mwcli never loads OpenCL for these verbs.
#include <stddef.h>
#include "gpu.h"
int gpu_init(void) { return 0; }
int gpu_ready(void) { return 0; }
int gpu_is_emu(void) { return 0; }
const char *gpu_desc(void) { return "no GPU (mwcli runs the heads-up solver on the processor)"; }
const char *gpu_error(void) { return "no GPU in mwcli"; }
double gpu_mem_mb(void) { return 0; }
double gpu_max_alloc_mb(void) { return 0; }
int gpu_units(void) { return 0; }
int gpu_wg(void) { return 0; }
GBuf *gpu_alloc(size_t bytes) { (void)bytes; return NULL; }
void gpu_free(GBuf *b) { (void)b; }
int gpu_write(GBuf *b, size_t off, const void *src, size_t n) { (void)b; (void)off; (void)src; (void)n; return 0; }
int gpu_read(GBuf *b, size_t off, void *dst, size_t n) { (void)b; (void)off; (void)dst; (void)n; return 0; }
void *gpu_host_alloc(size_t bytes, GBuf **pin) { (void)bytes; if (pin) *pin = NULL; return NULL; }
void gpu_host_free(void *p, GBuf *pin) { (void)p; (void)pin; }
int gpu_river(const GRiver *a) { (void)a; return 0; }
void gpu_set_duty(double duty) { (void)duty; }
