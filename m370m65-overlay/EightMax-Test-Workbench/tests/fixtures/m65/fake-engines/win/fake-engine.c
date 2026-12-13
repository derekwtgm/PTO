/* EightMax Test Workbench 0.37.0 Milestone 6.5 TEST FIXTURE - a FAKE engine for Windows, not a solver (design 2.5 negative cases;
 * tests/engine-manager-0370m65.test.cjs, Windows only). The behaviour is chosen by the file fake-mode.txt next to the program (so every
 * engine folder of a test, with its own fake-mode.txt listed in its manifest, behaves differently with the same program bytes):
 *   ok            --build-id 536fa4e000000001, --capabilities (Solver API 1.0.0, platform windows-x64); every other verb: usage, exit 2
 *   wrong-build   --build-id prints 536fbad000000002                       (engine-build-mismatch)
 *   extra-buildid --build-id prints two build lines                        (engine-build-mismatch)
 *   wrong-api     --capabilities apiVersion 2.0.0                          (engine-api-incompatible)
 *   bad-caps      --capabilities prints truncated JSON                     (engine-api-incompatible)
 *   extra-output  --capabilities prints a second line                      (engine-api-incompatible)
 *   crash-exit    exit code 139 on every verb                              (engine-not-runnable)
 *   crash-signal  access violation on --capabilities                       (engine-not-runnable)
 *   hang          never answers: starts a CHILD copy of itself (argument --fake-child, sleeps 300 s) and sleeps 300 s
 *                 (engine-not-runnable, killed by the timeout together with its child: the Windows process-tree kill)
 * When M65_FAKE_PIDFILE is set, the process (and the hang child) appends its process id to that file. Nothing else is read or written.
 * Build (reproducible bytes): x86_64-w64-mingw32-gcc -O2 -s -Wl,--no-insert-timestamp -o fake-engine.exe fake-engine.c */
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static char mode[64] = "ok";

static void read_mode(void) {
  char p[MAX_PATH + 32];
  DWORD n = GetModuleFileNameA(NULL, p, MAX_PATH);
  if (n == 0 || n >= MAX_PATH) return;
  char *s = strrchr(p, '\\');
  if (!s) return;
  strcpy(s + 1, "fake-mode.txt");
  FILE *f = fopen(p, "rb");
  if (!f) return;
  size_t k = fread(mode, 1, sizeof(mode) - 1, f);
  fclose(f);
  mode[k] = 0;
  while (k && (mode[k - 1] == '\n' || mode[k - 1] == '\r' || mode[k - 1] == ' ')) mode[--k] = 0;
}

static int is(const char *m) { return strcmp(mode, m) == 0; }

static const char *CAPS_HEAD = "{\"format\":\"eightmax-solver-capabilities\",\"apiVersion\":\"";
static const char *CAPS_TAIL = "\",\"engine\":\"EightMax\",\"version\":\"5.36\",\"build\":\"536fa4e000000001\",\"platform\":\"windows-x64\","
  "\"resultCompatibleWith\":[\"2e68f567199245a4\"],\"protocols\":{\"spec\":[1,3,4,5]},"
  "\"verbs\":[\"train\",\"--node\",\"--ev\",\"--gain\",\"--ranges\",\"--hardware\",\"--capabilities\",\"--build-id\",\"--state-info\",\"--verify\","
  "\"--compress\",\"--decompress\",\"--cuda-info\",\"--opencl-info\",\"--equity\",\"--offtree\"],"
  "\"features\":{\"preflopRoot\":true,\"postflopRoot\":true,\"weightedRanges\":true,\"maxSeats\":8,\"actionStreams\":[\"shared\",\"deal\"],"
  "\"trainingStreams\":[\"default\",\"philox64\"],\"abstractions\":[\"exact\",\"compact\",\"detailed\",\"ranked\"],"
  "\"gainMethods\":[\"exact\",\"sampled\",\"restricted\",\"exact-hu\"],\"evMethods\":[\"auto\",\"exact\",\"sampled\"],\"reservedTables\":true,"
  "\"rangesVerb\":true,\"hardwareVerb\":true,\"icmMaxPlayers\":16,\"cash\":{\"model\":\"cash-5.20-v1\",\"straddleBB\":[2]},"
  "\"gpu\":{\"cuda\":\"equity-and-best-response\",\"opencl\":\"equity-and-best-response\",\"training\":false}},"
  "\"limits\":{\"maxSizesPerList\":5,\"maxCap\":8,\"maxActionsPerNode\":8,\"maxDealsDefaultStream\":10000000,\"memoryMiBMax\":65536}}";

int main(int argc, char **argv) {
  SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX);   /* a crash ends the process without a dialog */
  read_mode();
  const char *pf = getenv("M65_FAKE_PIDFILE");
  if (pf && *pf) { FILE *f = fopen(pf, "ab"); if (f) { fprintf(f, "%lu\n", (unsigned long)GetCurrentProcessId()); fclose(f); } }
  if (is("hang")) {
    if (argc >= 2 && strcmp(argv[1], "--fake-child") == 0) { Sleep(300000); return 0; }
    char self[MAX_PATH + 1], cmd[MAX_PATH + 32];
    DWORD n = GetModuleFileNameA(NULL, self, MAX_PATH);
    if (n > 0 && n < MAX_PATH) {
      STARTUPINFOA si; PROCESS_INFORMATION pi;
      ZeroMemory(&si, sizeof si); si.cb = sizeof si; ZeroMemory(&pi, sizeof pi);
      snprintf(cmd, sizeof cmd, "\"%s\" --fake-child", self);
      if (CreateProcessA(self, cmd, NULL, NULL, FALSE, 0, NULL, NULL, &si, &pi)) { CloseHandle(pi.hThread); CloseHandle(pi.hProcess); }
    }
    Sleep(300000); return 0;
  }
  if (is("crash-exit")) { fputs("simulated crash\n", stderr); return 139; }
  if (argc >= 2 && strcmp(argv[1], "--build-id") == 0) {
    if (is("wrong-build")) puts("EightMaxBuild=536fbad000000002");
    else if (is("extra-buildid")) { puts("EightMaxBuild=536fa4e000000001"); puts("EightMaxBuild=536fa4e000000001"); }
    else puts("EightMaxBuild=536fa4e000000001");
    return 0;
  }
  if (argc >= 2 && strcmp(argv[1], "--capabilities") == 0) {
    if (is("crash-signal")) { volatile int *z = NULL; *z = 1; return 0; }
    if (is("bad-caps")) { fputs("{\"format\":\"eightmax-solver-capabilities\",\"apiVersion\":\"1.0.0\",\"engine\":\"Eight", stdout); return 0; }
    fputs(CAPS_HEAD, stdout); fputs(is("wrong-api") ? "2.0.0" : "1.0.0", stdout); fputs(CAPS_TAIL, stdout); fputs("\n", stdout);
    if (is("extra-output")) puts("extra line");
    return 0;
  }
  fputs("usage: mwcli spec.json iterations threads out.state [memoryMiB] [in.state]\n", stderr);
  return 2;
}
