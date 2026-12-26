// Stands between the app and the real solver for some seconds of the long run (stability.js) and spoils about one answer in five on purpose. The app
// must notice each of them, and must never play one. The real solver lies beside this program and has "-real" in its name.
//   Linux:    g++ -std=c++17 -O1 -o lying-solver lying-solver.cpp
//   Windows:  x86_64-w64-mingw32-g++-posix -std=c++17 -O1 -static -o lying-solver.exe lying-solver.cpp
#include <chrono>
#include <cstdio>
#include <random>
#include <regex>
#include <string>
#include <thread>
#include <vector>

#ifdef _WIN32
#include <windows.h>
#include <fcntl.h>
#include <io.h>
#include <process.h>

// The app may end this program at any moment, also while it is starting the real solver. Then the real one has to go, too: left alone it would wait
// for ever, and the test would take it for a solver that went on after the emergency stop. A job ends everything in it together with this program.
static void together() {
  const HANDLE job = CreateJobObjectW(nullptr, nullptr);
  JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
  limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
  if (job && SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof limits)) AssignProcessToJobObject(job, GetCurrentProcess());
}

// Starts the real solver with the same question on its standard input, and reads what it writes.
static int real(int argc, char** argv, std::string& out) {
  std::wstring me(32768, L'\0');
  me.resize(GetModuleFileNameW(nullptr, me.data(), DWORD(me.size())));
  const size_t dot = me.rfind(L'.');
  const std::wstring program = me.substr(0, dot) + L"-real" + me.substr(dot);
  std::vector<std::wstring> words{L"mwcli-real.exe"};
  for (int i = 1; i < argc; ++i) words.emplace_back(argv[i], argv[i] + std::char_traits<char>::length(argv[i]));
  std::vector<const wchar_t*> list;
  for (const auto& w : words) list.push_back(w.c_str());
  list.push_back(nullptr);
  int ends[2];
  if (_pipe(ends, 65536, _O_BINARY | _O_NOINHERIT)) return 90;
  const int before = _dup(1);
  _dup2(ends[1], 1);
  _close(ends[1]);
  const intptr_t child = _wspawnv(_P_NOWAIT, program.c_str(), list.data());
  _dup2(before, 1);
  _close(before);
  if (child == -1) return 91;
  char piece[4096];
  for (int n; (n = _read(ends[0], piece, sizeof piece)) > 0;) out.append(piece, size_t(n));
  int code = 92;
  _cwait(&code, child, 0);
  return code;
}
#else
#include <csignal>
#include <sys/prctl.h>
#include <sys/wait.h>
#include <unistd.h>

static void together() {}  // see real()

static int real(int, char** argv, std::string& out) {
  char me[4096];
  const ssize_t length = readlink("/proc/self/exe", me, sizeof me);
  if (length <= 0) return 90;
  const std::string program = std::string(me, size_t(length)) + "-real";
  int ends[2];
  if (pipe(ends)) return 90;
  const pid_t parent = getpid(), child = fork();
  if (child == 0) {
    prctl(PR_SET_PDEATHSIG, SIGKILL);  // it ends together with this program
    if (getppid() != parent) _exit(93);
    dup2(ends[1], 1);
    close(ends[0]);
    close(ends[1]);
    execv(program.c_str(), argv);
    _exit(91);
  }
  close(ends[1]);
  char piece[4096];
  for (ssize_t n; (n = read(ends[0], piece, sizeof piece)) > 0;) out.append(piece, size_t(n));
  int status = 0;
  waitpid(child, &status, 0);
  return WIFEXITED(status) ? WEXITSTATUS(status) : 92;
}
#endif

int main(int argc, char** argv) {
  const unsigned lot = std::random_device{}() % 64;
  if (lot == 1) return 1;                                                       // ends without a word
  if (lot == 2) { std::puts("no answer"); return 0; }
  if (lot == 3) { std::this_thread::sleep_for(std::chrono::seconds(4)); return 0; }  // much too late
  std::string text;
  together();
  const int code = real(argc, argv, text);
  if (code) return code;
  if (lot == 4 || lot == 5) text = std::regex_replace(text, std::regex("\"id\":[0-9]+"), "\"id\":1");                       // an answer to another question
  if (lot == 6 || lot == 7) text = std::regex_replace(text, std::regex("\"build\":\"[0-9a-f]+\""), "\"build\":\"0000000000000000\"");  // another solver
  if (lot == 8 || lot == 9) text = std::regex_replace(text, std::regex("\"type\":\"[a-z]+\",\"amount\":[0-9]+,\"roll\""), "\"type\":\"raise\",\"amount\":3,\"roll\"");  // not allowed
  if (lot == 10 || lot == 11) text += text;                                     // two answers
  if (lot == 12 || lot == 13) text.resize(text.size() / 2);                     // half an answer
  std::fwrite(text.data(), 1, text.size(), stdout);
  return 0;
}
