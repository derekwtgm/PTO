// EightMax Workbench: the program the user starts. Reads the options, finds its files and hands over (SPEC.md section 2).
#include "base.h"

#include <objbase.h>
#include <shellapi.h>

#include <exception>

#include "controller.h"
#include "json.h"

namespace {

constexpr wchar_t kUninstallKey[] = L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\EightMaxWorkbench";

struct Options {
  enum class Mode { Start, Check, Repair, Quit } mode = Mode::Start;
  std::wstring out, urlFile, data;
  bool browser = true;
};

int say(const std::wstring& text, UINT kind) { return MessageBoxW(nullptr, text.c_str(), kAppName, kind | MB_SETFOREGROUND); }

/** Fills the options. Returns the first one that is wrong, or nothing. A file dropped on the icon is no option and is ignored.
    Reads to the end also after a wrong one: with --check anywhere in the line, no message box may wait for a click. */
std::wstring readOptions(Options& o) {
  int count = 0;
  LPWSTR* const list = CommandLineToArgvW(GetCommandLineW(), &count);
  std::wstring wrong;
  for (int i = 1; list && i < count; i++) {
    const std::wstring name = list[i];
    const auto refuse = [&] { if (wrong.empty()) wrong = name; };
    const auto value = [&](std::wstring& to) {
      if (i + 1 < count && list[i + 1][0] && !std::wstring_view(list[i + 1]).starts_with(L"--")) to = fullPath(list[++i]);
      else refuse();
    };
    if (name == L"--check") o.mode = Options::Mode::Check;
    else if (name == L"--repair") o.mode = Options::Mode::Repair;
    else if (name == L"--quit") o.mode = Options::Mode::Quit;
    else if (name == L"--no-browser") o.browser = false;
    else if (name == L"--out") value(o.out);
    else if (name == L"--url-file") value(o.urlFile);
    else if (name == L"--data") value(o.data);
    else if (name.starts_with(L"-")) refuse();
  }
  LocalFree(list);
  if (o.data.empty()) o.data = join(localAppData(), kAppName);
  while (o.data.size() > 3 && o.data.back() == L'\\') o.data.pop_back();
  return wrong;
}

bool writeResult(const Options& o, const std::string& json) { return o.out.empty() || writeWhole(o.out, json + "\n"); }

int filesOnly(const Options& o, const std::wstring& exe, const Manifest& manifest) {
  const std::atomic<bool> stop = false;
  const FilesResult result = FileKeeper(parentOf(exe), exe, manifest).run(o.mode == Options::Mode::Repair, stop);
  note((o.mode == Options::Mode::Repair ? L"--repair: " : L"--check: ") + result.text);
  if (!writeResult(o, filesJson(result))) return 2;
  return result.ok ? 0 : 1;
}

int quitRunning(const Options& o) {
  const std::wstring key = instanceKey(o.data);
  const ULONGLONG until = GetTickCount64() + 15000;
  Instance instance(key);
  Handle process;
  ULONGLONG asked = 0;
  bool gone = false;
  while (!gone && GetTickCount64() < until) {
    if (const auto other = findRunning(key); other && GetTickCount64() - asked > 3000) {
      if (!process) process = Handle(OpenProcess(SYNCHRONIZE, FALSE, other->process));
      bool silent = false;
      ask(*other, Command::Quit, 3000, silent);
      asked = GetTickCount64();
    }
    gone = instance.take(50);
  }
  // Its files are only free once the process itself has gone.
  if (gone && process) {
    const ULONGLONG now = GetTickCount64();
    gone = WaitForSingleObject(process.get(), now < until ? static_cast<DWORD>(until - now) : 0) == WAIT_OBJECT_0;
  }
  const std::wstring text = gone ? L"EightMax Workbench is not running any more." : L"EightMax Workbench did not close in time.";
  if (!writeResult(o, std::string("{\"state\":\"done\",\"ok\":") + (gone ? "true" : "false") + ",\"running\":" + (gone ? "false" : "true") + ",\"text\":" + jsonText(text) + "}")) return 1;
  return gone ? 0 : 1;
}

bool complete(const std::wstring& folder) { return isFolder(join(folder, L"app")) || isFile(join(folder, L"repair.dat")); }

/** The program file of an installed copy other than this one, or nothing. */
std::wstring installedCopy(const std::wstring& ownFolder) {
  for (const std::wstring& place : {registryText(HKEY_CURRENT_USER, kUninstallKey, L"InstallLocation"), join(localAppData(), L"Programs/" WIDEN(APP_NAME))}) {
    if (place.empty()) continue;
    const std::wstring exe = join(fullPath(place), kExeName);
    if (isFile(exe) && complete(parentOf(exe)) && !sameText(parentOf(exe), ownFolder)) return exe;
  }
  return {};
}

bool startCopy(const std::wstring& exe, const Options& o) {
  const std::wstring program = shortened(exe);
  std::wstring command = quoted(program) + L" --data " + quoted(o.data);
  if (!o.browser) command += L" --no-browser";
  if (!o.urlFile.empty()) command += L" --url-file " + quoted(o.urlFile);
  STARTUPINFOW startup{};
  startup.cb = sizeof startup;
  PROCESS_INFORMATION made{};
  if (!CreateProcessW(startable(program).c_str(), command.data(), nullptr, nullptr, FALSE, CREATE_DEFAULT_ERROR_MODE, nullptr, windowsFolder().c_str(), &startup, &made)) return false;
  AllowSetForegroundWindow(made.dwProcessId);
  CloseHandle(made.hThread);
  CloseHandle(made.hProcess);
  return true;
}

/** True when this process may go on as the only one. Otherwise the running one has been shown. */
bool becomeFirst(Instance& instance, const std::wstring& key) {
  for (ULONGLONG since = GetTickCount64();;) {
    if (instance.take(100)) return true;
    bool silent = false;
    const auto other = findRunning(key);
    if (other && ask(*other, Command::Show, 5000, silent) == Answer::Done) return false;
    // It is just closing, or its window is not there yet: wait. Only a program that hangs needs the user.
    if (!silent && GetTickCount64() - since < 20000) continue;
    note(L"A running copy does not answer");
    if (!other) {
      say(L"EightMax Workbench is already running, but its window cannot be found.\n\nRestart the PC, then start EightMax Workbench again.", MB_OK | MB_ICONWARNING);
      return false;
    }
    if (say(L"EightMax Workbench is already open, but it does not answer.\n\nClick Yes to close it and start it again.\nClick No to leave it as it is.", MB_YESNO | MB_ICONQUESTION) != IDYES) return false;
    const Handle process(OpenProcess(PROCESS_TERMINATE | SYNCHRONIZE, FALSE, other->process));
    if (!process || !TerminateProcess(process.get(), 1) || WaitForSingleObject(process.get(), 5000) != WAIT_OBJECT_0) {
      say(L"Windows did not allow closing it.\n\nRestart the PC, then start EightMax Workbench again.", MB_OK | MB_ICONWARNING);
      return false;
    }
    since = GetTickCount64();
  }
}

/** Never deleted: until the process ends, other threads may still hand in a result. */
int runWindow(Setup setup, const Manifest& manifest, const std::wstring& className) { return (new Controller(std::move(setup), manifest))->run(className); }

int start(const Options& o, const std::wstring& exe, const Manifest& manifest) {
  Setup setup{exe, parentOf(exe), o.data, o.urlFile, o.browser, true};
  if (!complete(setup.program)) {
    const std::wstring copy = installedCopy(setup.program);
    if (!copy.empty() && startCopy(copy, o)) return 0;
    setup.complete = false;
    return runWindow(std::move(setup), manifest, L"EightMaxWorkbench.Incomplete");
  }
  if (!makeFolders(join(o.data, L"logs"))) {
    say(L"EightMax Workbench cannot use its data folder:\n\n" + o.data + L"\n\n" + windowsError(GetLastError()) + L"\n\nMake sure that the drive has free space and that you may write there. Then start EightMax Workbench again.", MB_OK | MB_ICONERROR);
    return 1;
  }
  openLog(join(o.data, L"logs"));
  const std::wstring key = instanceKey(o.data);
  Instance instance(key);
  if (!becomeFirst(instance, key)) return 0;
  note(L"Started: version " WIDEN(APP_VERSION) L", build " + wide(manifest.build) + L", folder " + setup.program);
  return runWindow(std::move(setup), manifest, windowClass(key));
}

/** Without this a serious error would close the window without a word. */
[[noreturn]] void internalError(const std::wstring& what) {
  static std::atomic<bool> once = false;
  if (!once.exchange(true)) {
    note(L"Internal error: " + what);
    say(L"EightMax Workbench had an internal problem and has to close.\n\nPlease start it again. If this happens more than once, install it again.", MB_OK | MB_ICONERROR);
  }
  TerminateProcess(GetCurrentProcess(), 3);
  while (true) Sleep(1000);
}

LONG WINAPI onCrash(EXCEPTION_POINTERS* info) {
  wchar_t text[80];
  const auto offset = reinterpret_cast<uintptr_t>(info->ExceptionRecord->ExceptionAddress) - reinterpret_cast<uintptr_t>(GetModuleHandleW(nullptr));
  wsprintfW(text, L"%08lx at %p", info->ExceptionRecord->ExceptionCode, reinterpret_cast<void*>(offset));
  internalError(text);
}

int launch() {
  SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX | SEM_NOOPENFILEERRORBOX);
  SetUnhandledExceptionFilter(onCrash);
  std::set_terminate([] { internalError(L"terminate"); });
  SetDllDirectoryW(L"");  // no library from the folder somebody happens to stand in
  Options o;
  const std::wstring wrong = readOptions(o), exe = modulePath();
  SetCurrentDirectoryW(windowsFolder().c_str());  // the paths are complete now; do not hold on to a folder of the user
  const bool window = o.mode == Options::Mode::Start;
  if (!wrong.empty()) {
    if (window) say(L"EightMax Workbench does not know what to do with \"" + oneLine(wrong, 60) + L"\".\n\nStart it without any addition, by a double-click.", MB_OK | MB_ICONWARNING);
    return 2;
  }
  openLog(join(o.data, L"logs"));
  if (o.mode == Options::Mode::Quit) return quitRunning(o);

  static Manifest manifest;
  if (!embeddedManifest(manifest) || exe.empty()) {
    note(L"The file list inside the program cannot be read");
    FilesResult broken;
    broken.state = FilesResult::State::Done;
    broken.at = unixMilliseconds();
    broken.text = L"EightMax Workbench.exe is damaged. Install EightMax Workbench again.";
    writeResult(o, filesJson(broken));
    if (window) say(broken.text, MB_OK | MB_ICONERROR);
    return 2;
  }
  return window ? start(o, exe, manifest) : filesOnly(o, exe, manifest);
}

}  // namespace

int WINAPI wWinMain(HINSTANCE, HINSTANCE, PWSTR, int) {
  // Threads that wait for a browser or for Windows may still be busy: end without waiting for them.
  ExitProcess(static_cast<UINT>(launch()));
}
