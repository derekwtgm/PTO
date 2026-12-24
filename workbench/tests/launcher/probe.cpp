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
//   probe.exe eat <file> <ms>               deletes this file whenever it appears, like a virus scanner; prints how often
//   probe.exe short <file>                  the same path with the old 8.3 names, as JSON
#include <windows.h>
#include <shellapi.h>

#include <cstdio>
#include <cstdlib>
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

int main(int count, char** list) {
  const std::string what = count > 1 ? list[1] : "";
  const DWORD process = count > 2 ? static_cast<DWORD>(atoi(list[2])) : 0;
  const int number = count > 3 ? atoi(list[3]) : 0;
  if (what == "screen") {
    const HWND window = CreateWindowW(L"STATIC", L"", WS_POPUP | WS_VISIBLE, 0, 0, 5, 5, nullptr, nullptr, nullptr, nullptr);
    return window ? 0 : 1;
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
      std::wstring name(1000, L'\0');
      name.resize(GetShortPathNameW(wide[2], name.data(), static_cast<DWORD>(name.size())));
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
    for (const ULONGLONG until = GetTickCount64() + static_cast<ULONGLONG>(number); GetTickCount64() < until; Sleep(20)) eaten += DeleteFileW(file.c_str()) ? 1 : 0;
    printf("%d\n", eaten);
    return 0;
  }
  if (what == "dialogs" || what == "answer") {
    std::string out = "[";
    for (const Found& f : windowsLike(L"#32770")) {
      if (textOf(f.window) != kAppName) continue;
      if (what == "answer") {
        if (f.process == process) SendMessageW(f.window, WM_COMMAND, static_cast<WPARAM>(number), 0);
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
