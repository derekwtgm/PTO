// Looks at the launcher window and operates it, for the launcher tests.
//   probe.exe screen                        0 when a window can be opened here
//   probe.exe list                          all launcher windows as JSON
//   probe.exe click <process> <button>      presses a button by its number, as the user does
//   probe.exe close <process>               the X button
//   probe.exe dpi <process> <dpi>           as if moved to a screen with another scaling
//   probe.exe browsers                      visible windows of the fake browser: process numbers
//   probe.exe close-browser <process>       closes the window of a fake browser
//   probe.exe dialogs                       message boxes of all running launchers as JSON, each with the file of its program
//   probe.exe answer <process> <button>     presses a button of such a message box
//   probe.exe front <ms>                    a window of another program that has the keyboard
//   probe.exe own-key <ms>                  owns Ctrl+Alt+F12 for a while, like another program would
//   probe.exe hold <file> <ms>              keeps a file open so that nobody else can use it
//   probe.exe eat <file> <ms>               deletes this file whenever it appears, like a virus scanner, until <ms> after the last time; prints how often
//   probe.exe short <file>                  the same path with the old 8.3 names, as JSON
// On Windows itself there is no /proc, no X11 and no SIGSTOP. Instead:
//   probe.exe processes [text]              all processes as JSON, or those whose command line or file contains this text
//   probe.exe keys <key+key> ...            types keys for the window that has the keyboard; the same names as for keys.py
//   probe.exe suspend | resume <process>    stops a process where it is, and lets it go on
//   probe.exe shot <file.png | file.jpg> [left top right bottom]      a picture of the screen
//   probe.exe free-front                    any program may bring its window to the front from now on, until the user signs out
#include <windows.h>
#include <gdiplus.h>
#include <psapi.h>
#include <shellapi.h>
#include <tlhelp32.h>
#include <winternl.h>

#include <cstdio>
#include <cstdlib>
#include <map>
#include <string>
#include <vector>

#include "../../launcher/src/base.h"
#include "../../launcher/src/json.h"

struct Found {
  HWND window;
  DWORD process;
  std::wstring type;
};

static std::vector<Found> windowsLike(const std::wstring& start) {
  struct Search {
    std::wstring start;
    std::vector<Found> found;
  } search{start, {}};
  EnumWindows(
      [](HWND window, LPARAM p) -> BOOL {
        auto& s = *reinterpret_cast<Search*>(p);
        wchar_t type[200] = L"";
        GetClassNameW(window, type, 200);
        DWORD process = 0;
        GetWindowThreadProcessId(window, &process);
        if (std::wstring(type).starts_with(s.start)) s.found.push_back({window, process, type});
        return TRUE;
      },
      reinterpret_cast<LPARAM>(&search));
  return search.found;
}

static std::wstring textOf(HWND window) {
  std::wstring text(4000, L'\0');
  DWORD_PTR size = 0;
  SendMessageTimeoutW(window, WM_GETTEXT, text.size(), reinterpret_cast<LPARAM>(text.data()), SMTO_ABORTIFHUNG, 2000, &size);
  text.resize(static_cast<size_t>(size));
  return text;
}

static std::wstring programOf(DWORD process) {
  std::wstring file(2000, L'\0');
  DWORD size = static_cast<DWORD>(file.size());
  const HANDLE opened = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, process);
  if (!opened || !QueryFullProcessImageNameW(opened, 0, file.data(), &size)) size = 0;
  if (opened) CloseHandle(opened);
  file.resize(size);
  return file;
}

template <class T>
static T* ntFunction(const char* name) {
  return reinterpret_cast<T*>(reinterpret_cast<void*>(GetProcAddress(GetModuleHandleW(L"ntdll.dll"), name)));
}

/** The command line of another process: from Windows (8.1 and newer), else from the memory of the process, which is the way that works in Wine. */
static std::wstring lineOf(DWORD id) {
  static const auto query = ntFunction<NTSTATUS NTAPI(HANDLE, int, void*, ULONG, ULONG*)>("NtQueryInformationProcess");
  std::vector<UNICODE_STRING> data(4400);  // 64 KB of text and more
  ULONG size = 0;
  if (const Handle asked(OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, id)); asked && query(asked.get(), 60, data.data(), static_cast<ULONG>(data.size() * sizeof data[0]), &size) >= 0 && data[0].Buffer) return std::wstring(data[0].Buffer, data[0].Length / sizeof(wchar_t));
  const Handle opened(OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_VM_READ, FALSE, id));
  PROCESS_BASIC_INFORMATION basic{};
  PEB block{};
  RTL_USER_PROCESS_PARAMETERS start{};
  if (!opened || query(opened.get(), 0, &basic, sizeof basic, &size) < 0 || !ReadProcessMemory(opened.get(), basic.PebBaseAddress, &block, sizeof block, nullptr) || !ReadProcessMemory(opened.get(), block.ProcessParameters, &start, sizeof start, nullptr)) return L"";
  std::wstring text(start.CommandLine.Length / sizeof(wchar_t), L'\0');
  return ReadProcessMemory(opened.get(), start.CommandLine.Buffer, text.data(), text.size() * sizeof(wchar_t), nullptr) ? text : L"";
}

static int processes(const std::wstring& wanted) {
  const Handle all(CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0));
  PROCESSENTRY32W entry{};
  entry.dwSize = sizeof entry;
  std::string out = "[";
  for (BOOL more = Process32FirstW(all.get(), &entry); more; more = Process32NextW(all.get(), &entry)) {
    const DWORD id = entry.th32ProcessID;
    if (!id || id == GetCurrentProcessId()) continue;
    const Handle opened(OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, id));
    const std::wstring file = programOf(id), line = lineOf(id);
    const auto contains = [&](const std::wstring& text) { return text.size() >= wanted.size() && FindStringOrdinal(FIND_FROMSTART, text.c_str(), static_cast<int>(text.size()), wanted.c_str(), static_cast<int>(wanted.size()), TRUE) >= 0; };
    if (!wanted.empty() && !contains(file) && !contains(line)) continue;
    PROCESS_MEMORY_COUNTERS_EX memory{};
    FILETIME born{}, ended{}, kernel{}, user{};
    DWORD handles = 0, code = STILL_ACTIVE;
    if (opened) {
      GetProcessMemoryInfo(opened.get(), reinterpret_cast<PROCESS_MEMORY_COUNTERS*>(&memory), sizeof memory);
      GetProcessTimes(opened.get(), &born, &ended, &kernel, &user);
      GetProcessHandleCount(opened.get(), &handles);
      GetExitCodeProcess(opened.get(), &code);
    }
    if (code != STILL_ACTIVE) continue;  // it has ended, only somebody still holds a handle to it
    const auto number = [](const FILETIME& t) { return (static_cast<uint64_t>(t.dwHighDateTime) << 32) | t.dwLowDateTime; };
    const int64_t begun = number(born) ? static_cast<int64_t>(number(born) / 10000) - 11644473600000 : 0;
    out += (out.size() > 1 ? ",\n{" : "{") + std::string("\"id\":") + std::to_string(id) + ",\"parent\":" + std::to_string(entry.th32ParentProcessID) + ",\"name\":" + jsonText(std::wstring_view(entry.szExeFile)) + ",\"file\":" + jsonText(file) + ",\"line\":" + jsonText(line) +
           ",\"mb\":" + std::to_string(memory.WorkingSetSize >> 20) + ",\"own\":" + std::to_string(memory.PrivateUsage >> 20) + ",\"threads\":" + std::to_string(entry.cntThreads) + ",\"handles\":" + std::to_string(handles) + ",\"born\":" + std::to_string(begun) + ",\"cpuMs\":" + std::to_string((number(kernel) + number(user)) / 10000) + "}";
  }
  printf("%s]\n", out.c_str());
  return all ? 0 : 1;
}

static void press(WORD key, bool down) {
  INPUT input{};
  input.type = INPUT_KEYBOARD;
  input.ki.wVk = key;
  input.ki.wScan = static_cast<WORD>(MapVirtualKeyW(key, MAPVK_VK_TO_VSC));
  input.ki.dwFlags = (down ? 0 : KEYEVENTF_KEYUP) | (key == VK_LEFT || key == VK_RIGHT || key == VK_UP || key == VK_DOWN ? KEYEVENTF_EXTENDEDKEY : 0);
  SendInput(1, &input, sizeof input);
  Sleep(20);
}

static int keys(int count, char** list) {
  static const std::map<std::string, WORD> names{{"Control_L", VK_LCONTROL}, {"Alt_L", VK_LMENU}, {"Shift_L", VK_LSHIFT}, {"F12", VK_F12}, {"Tab", VK_TAB}, {"Return", VK_RETURN}, {"Left", VK_LEFT}, {"Right", VK_RIGHT}, {"Up", VK_UP}, {"Down", VK_DOWN}, {"Escape", VK_ESCAPE}, {"space", VK_SPACE}};
  for (int i = 0; i < count; i++) {
    std::vector<WORD> group;
    const std::string text = list[i];
    for (size_t at = 0; at <= text.size();) {
      const size_t end = std::min(text.find('+', at), text.size());
      const std::string name = text.substr(at, end - at);
      const auto known = names.find(name);
      if (known != names.end()) group.push_back(known->second);
      else if (name.size() == 1 && isalnum(static_cast<unsigned char>(name[0]))) group.push_back(static_cast<WORD>(toupper(static_cast<unsigned char>(name[0]))));
      else return printf("unknown key in %s\n", text.c_str()), 5;
      at = end + 1;
    }
    for (const WORD key : group) press(key, true);
    for (auto key = group.rbegin(); key != group.rend(); ++key) press(*key, false);
    Sleep(50);
  }
  return 0;
}

/** What is on the screen now, or a part of it. */
static int shot(const std::wstring& file, const RECT& part) {
  ULONG_PTR token = 0;
  Gdiplus::GdiplusStartupInput start;
  if (Gdiplus::GdiplusStartup(&token, &start, nullptr) != Gdiplus::Ok) return 1;
  const int width = part.right - part.left, height = part.bottom - part.top;
  const HDC screen = GetDC(nullptr), copy = CreateCompatibleDC(screen);
  const HBITMAP picture = CreateCompatibleBitmap(screen, width, height);
  const HGDIOBJ before = SelectObject(copy, picture);
  const BOOL good = BitBlt(copy, 0, 0, width, height, screen, part.left, part.top, SRCCOPY | CAPTUREBLT);
  SelectObject(copy, before);
  // The numbers with which GDI+ names its writers of JPEG and PNG files.
  const bool jpeg = file.ends_with(L".jpg");
  const CLSID writer{0x557cf400u + (jpeg ? 1u : 6u), 0x1a04, 0x11d3, {0x9a, 0x73, 0x00, 0x00, 0xf8, 0x1e, 0xf3, 0x2e}};
  ULONG quality = 60;
  Gdiplus::EncoderParameters options{};
  options.Count = 1;
  options.Parameter[0].Guid = Gdiplus::EncoderQuality;
  options.Parameter[0].NumberOfValues = 1;
  options.Parameter[0].Type = Gdiplus::EncoderParameterValueTypeLong;
  options.Parameter[0].Value = &quality;
  Gdiplus::Bitmap bitmap(picture, nullptr);
  const Gdiplus::Status saved = bitmap.Save(file.c_str(), &writer, jpeg ? &options : nullptr);
  if (!good || saved != Gdiplus::Ok) printf("no picture: %lu, %d\n", GetLastError(), saved);
  return good && saved == Gdiplus::Ok ? 0 : 1;  // the program ends here, so nothing is given back
}

int main(int count, char** list) {
  const std::string what = count > 1 ? list[1] : "";
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);  // real points of the screen, not converted ones
  const DWORD process = count > 2 ? static_cast<DWORD>(atoi(list[2])) : 0;
  const int number = count > 3 ? atoi(list[3]) : 0;
  if (what == "screen") {
    const HWND window = CreateWindowW(L"STATIC", L"", WS_POPUP | WS_VISIBLE, 0, 0, 5, 5, nullptr, nullptr, nullptr, nullptr);
    return window ? 0 : 1;
  }
  if (what == "keys") return keys(count - 2, list + 2);
  if (what == "suspend" || what == "resume") {
    const Handle opened(OpenProcess(PROCESS_SUSPEND_RESUME, FALSE, process));
    const auto change = ntFunction<NTSTATUS NTAPI(HANDLE)>(what == "suspend" ? "NtSuspendProcess" : "NtResumeProcess");
    return opened && change && change(opened.get()) >= 0 ? 0 : 1;
  }
  if (what == "processes" || what == "shot") {
    int size = 0;
    LPWSTR* const wide = CommandLineToArgvW(GetCommandLineW(), &size);
    if (what == "processes") return processes(size > 2 ? wide[2] : L"");
    RECT part{0, 0, GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN)};
    if (size > 6) part = {_wtoi(wide[3]), _wtoi(wide[4]), _wtoi(wide[5]), _wtoi(wide[6])};
    return shot(wide[2], part);
  }
  if (what == "free-front") {
    // Windows lets a program come to the front only when the user has just used it. The tests start everything in the
    // background, so without this they would see what Windows refuses, not what the launcher does.
    const HWND window = CreateWindowW(L"STATIC", L"", WS_POPUP | WS_VISIBLE, 0, 0, 5, 5, nullptr, nullptr, nullptr, nullptr);
    DWORD wait = 1;
    for (int i = 0; i < 5 && wait; i++) {
      press(VK_LMENU, true), press(VK_LMENU, false);
      SetForegroundWindow(window);
      SystemParametersInfoW(SPI_SETFOREGROUNDLOCKTIMEOUT, 0, nullptr, SPIF_SENDCHANGE);
      SystemParametersInfoW(SPI_GETFOREGROUNDLOCKTIMEOUT, 0, &wait, 0);
    }
    printf("%lu\n", wait);
    return wait ? 1 : 0;
  }
  if (what == "front") {
    const HWND window = CreateWindowW(L"EDIT", L"another program", WS_OVERLAPPEDWINDOW | WS_VISIBLE, 20, 20, 300, 200, nullptr, nullptr, nullptr, nullptr);
    SetForegroundWindow(window);
    SetTimer(window, 1, process, [](HWND, UINT, UINT_PTR, DWORD) { PostQuitMessage(0); });
    printf("1\n");
    fflush(stdout);
    for (MSG message; GetMessageW(&message, nullptr, 0, 0) > 0;) TranslateMessage(&message), DispatchMessageW(&message);
    wchar_t text[100] = L"";
    GetWindowTextW(window, text, 100);
    printf("%s\n", jsonText(std::wstring_view(text)).c_str());
    return 0;
  }
  if (what == "own-key") {
    const bool good = RegisterHotKey(nullptr, 1, MOD_CONTROL | MOD_ALT, VK_F12);
    printf("%d\n", good);
    fflush(stdout);
    Sleep(process);
    return good ? 0 : 1;
  }
  if (what == "hold" || what == "eat" || what == "short") {
    int size = 0;
    LPWSTR* const wide = CommandLineToArgvW(GetCommandLineW(), &size);
    const std::wstring file = extended(wide[2]);
    if (what == "short") {
      std::wstring name(33000, L'\0');
      name.resize(GetShortPathNameW(std::wstring(wide[2]).size() < 250 ? wide[2] : file.c_str(), name.data(), static_cast<DWORD>(name.size())));
      if (name.starts_with(L"\\\\?\\")) name.erase(0, 4);
      printf("%s\n", jsonText(name).c_str());
      return 0;
    }
    if (what == "hold") {
      const Handle held(CreateFileW(file.c_str(), GENERIC_READ, 0, nullptr, OPEN_EXISTING, 0, nullptr));
      printf("%d\n", static_cast<bool>(held));
      fflush(stdout);
      Sleep(static_cast<DWORD>(number));
      return held ? 0 : 1;
    }
    int eaten = 0;
    printf("1\n");
    fflush(stdout);
    // The time counts from the last meal: a busy computer can need many seconds before there is something to eat again.
    for (ULONGLONG until = GetTickCount64() + 60000; GetTickCount64() < until; Sleep(20))
      if (DeleteFileW(file.c_str())) ++eaten, until = GetTickCount64() + static_cast<ULONGLONG>(number);
    printf("%d\n", eaten);
    return 0;
  }
  if (what == "dialogs" || what == "answer") {
    std::string out = "[";
    for (const Found& f : windowsLike(L"#32770")) {
      if (textOf(f.window) != kAppName) continue;
      if (what == "answer") {
        // The only button of a message is called OK, but Windows gives it the number of "Cancel", so that the Escape key works too. In Wine it has the number of "OK".
        if (f.process == process) SendMessageW(f.window, WM_COMMAND, static_cast<WPARAM>(number == IDOK && !GetDlgItem(f.window, IDOK) ? IDCANCEL : number), 0);
        continue;
      }
      std::wstring text;
      std::string buttons;
      for (HWND child = GetWindow(f.window, GW_CHILD); child; child = GetWindow(child, GW_HWNDNEXT)) {
        wchar_t type[50] = L"";
        GetClassNameW(child, type, 50);
        if (sameText(type, L"Button")) buttons += (buttons.empty() ? "" : ",") + std::to_string(GetDlgCtrlID(child));
        else text += textOf(child);
      }
      out += (out.size() > 1 ? ",{" : "{") + std::string("\"process\":") + std::to_string(f.process) + ",\"program\":" + jsonText(programOf(f.process)) + ",\"text\":" + jsonText(text) + ",\"buttons\":[" + buttons + "]}";
    }
    printf("%s]\n", out.c_str());
    return 0;
  }
  if (what == "browsers") {
    std::string out = "[";
    for (const Found& f : windowsLike(L"Chrome_WidgetWin_1")) {
      if (IsWindowVisible(f.window)) out += (out.size() > 1 ? "," : "") + std::to_string(f.process);
    }
    printf("%s]\n", out.c_str());
    return 0;
  }
  if (what == "close-browser") {
    for (const Found& f : windowsLike(L"Chrome_WidgetWin_1")) {
      if (f.process == process) PostMessageW(f.window, WM_CLOSE, 0, 0);
    }
    return 0;
  }
  if (what == "list") {
    const auto picture = [] {
      std::string out = "[";
      for (const Found& f : windowsLike(L"EightMaxWorkbench.")) {
        RECT r{}, inside{};
        GetWindowRect(f.window, &r);
        GetClientRect(f.window, &inside);
        out += std::string(out.size() > 1 ? "," : "") + "{\"class\":" + jsonText(f.type) + ",\"process\":" + std::to_string(f.process) + ",\"title\":" + jsonText(textOf(f.window)) + ",\"visible\":" + (IsWindowVisible(f.window) ? "true" : "false") + ",\"minimised\":" + (IsIconic(f.window) ? "true" : "false") + ",\"front\":" + (GetForegroundWindow() == f.window ? "true" : "false") +
               ",\"rect\":[" + std::to_string(r.left) + "," + std::to_string(r.top) + "," + std::to_string(r.right) + "," + std::to_string(r.bottom) + "],\"client\":[" + std::to_string(inside.right) + "," + std::to_string(inside.bottom) + "],\"parts\":[";
        GUITHREADINFO focus{};
        focus.cbSize = sizeof focus;
        GetGUIThreadInfo(GetWindowThreadProcessId(f.window, nullptr), &focus);
        bool first = true;
        for (HWND child = GetWindow(f.window, GW_CHILD); child; child = GetWindow(child, GW_HWNDNEXT)) {
          GetWindowRect(child, &r);
          MapWindowPoints(nullptr, f.window, reinterpret_cast<POINT*>(&r), 2);
          out += std::string(first ? "" : ",") + "{\"id\":" + std::to_string(GetDlgCtrlID(child)) + ",\"text\":" + jsonText(textOf(child)) + ",\"shown\":" + ((GetWindowLongW(child, GWL_STYLE) & WS_VISIBLE) ? "true" : "false") + ",\"enabled\":" + (IsWindowEnabled(child) ? "true" : "false") + ",\"focus\":" + (focus.hwndFocus == child ? "true" : "false") +
                 ",\"rect\":[" + std::to_string(r.left) + "," + std::to_string(r.top) + "," + std::to_string(r.right) + "," + std::to_string(r.bottom) + "]}";
          first = false;
        }
        out += "]}";
      }
      return out;
    };
    // A picture is taken in steps, and the window can change between them. It counts when the next one is the same.
    std::string before, out = picture();
    for (int i = 0; i < 20 && out != before; i++) {
      Sleep(10);
      before = out;
      out = picture();
    }
    printf("%s]\n", out.c_str());
    return 0;
  }
  for (const Found& f : windowsLike(L"EightMaxWorkbench.")) {
    if (f.process != process) continue;
    if (what == "close") PostMessageW(f.window, WM_CLOSE, 0, 0);
    if (what == "dpi") PostMessageW(f.window, WM_DPICHANGED, MAKEWPARAM(number, number), 0);
    if (what == "click") {
      const HWND button = GetDlgItem(f.window, number);
      if (!button || !IsWindowVisible(button) || !IsWindowEnabled(button)) return 3;
      PostMessageW(f.window, WM_COMMAND, MAKEWPARAM(number, BN_CLICKED), reinterpret_cast<LPARAM>(button));
    }
    return 0;
  }
  return 4;
}
