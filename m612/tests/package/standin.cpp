// A small program that takes the place of the launcher in test packages: it can be started, keeps its own file in use, and
// ends when it is asked with --quit. It carries the file list given at compile time like the real launcher does.
// A file "stuck.txt" beside it makes it refuse to end; that is how the tests check what Setup says then.
#include <windows.h>
#include <string>

static bool beside(const wchar_t* name) {
  std::wstring path(32768, L'\0');
  path.resize(GetModuleFileNameW(nullptr, path.data(), (DWORD)path.size()));
  path.resize(path.rfind(L'\\') + 1);
  return GetFileAttributesW((path + name).c_str()) != INVALID_FILE_ATTRIBUTES;
}

int WINAPI wWinMain(HINSTANCE, HINSTANCE, wchar_t* line, int) {
  const wchar_t *running = L"EMWStandinRunning", *stop = L"EMWStandinStop";
  if (wcsstr(line, L"--quit")) {
    HANDLE one = OpenMutexW(SYNCHRONIZE, FALSE, running), event = OpenEventW(EVENT_MODIFY_STATE, FALSE, stop);
    if (!one) return 0;
    if (beside(L"stuck.txt")) return 1;
    SetEvent(event);
    DWORD ended = WaitForSingleObject(one, 15000);
    return ended == WAIT_TIMEOUT;
  }
  if (wcsstr(line, L"--running")) return OpenMutexW(SYNCHRONIZE, FALSE, running) == nullptr;  // for the tests: 0 when one runs
  if (wcsstr(line, L"--check")) return 0;
  HANDLE one = CreateMutexW(nullptr, TRUE, running);
  if (GetLastError() == ERROR_ALREADY_EXISTS) return 0;
  HANDLE event = CreateEventW(nullptr, TRUE, FALSE, stop);
  WaitForSingleObject(event, 120000);
  Sleep(400);
  ReleaseMutex(one);
  return 0;
}
