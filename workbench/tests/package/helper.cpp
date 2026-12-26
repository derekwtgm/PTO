// What the package tests need from a Windows program, on Wine and on Windows:
//   helper.exe read  <title> [<part of a text> <seconds>]   every visible control of a window: class|id|on|ticked|cut off|text.
//                                                           With a text: waits until the window shows it (exit 1: it never did)
//   helper.exe gone  <title> <seconds>                      waits until there is no such window
//   helper.exe press <title> <text of a button, without &>
//   helper.exe tick  <title> <start of the text of a check box> <0|1>
//   helper.exe front <title> <0|1>                          0: puts a window into the taskbar; 1: is it the front window?
//   helper.exe entry <key below HKEY_CURRENT_USER>          every value: name|S or D|text or number
//   helper.exe link  <file.lnk>                             target|arguments|working folder|description
//   helper.exe ended <program.exe> <seconds>                waits until no program of this name runs
//   helper.exe hold  <file> <seconds> [write]               keeps a file open and shares it with nobody. write: others may change it, but not delete it
//   helper.exe stay  -                                      an invisible window that stays, see run.sh
//   helper.exe run   <text file>                            starts the command line in this file as it is, waits, passes the
//                                                           exit code on. For /D= and _?=, which must not stand in quotes
// A title must match completely, apart from spaces at its end. The output is UTF-8.
#include <windows.h>
#include <shlobj.h>
#include <tlhelp32.h>
#include <cstdio>
#include <cstdlib>
#include <string>

static std::wstring textOf(HWND w) {
  std::wstring s(GetWindowTextLengthW(w) + 1, L'\0');
  s.resize(GetWindowTextW(w, s.data(), (int)s.size()));
  return s;
}
static void print(const std::wstring& s) {
  std::string out(WideCharToMultiByte(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0, nullptr, nullptr), '\0');
  WideCharToMultiByte(CP_UTF8, 0, s.data(), (int)s.size(), out.data(), (int)out.size(), nullptr, nullptr);
  fwrite(out.data(), 1, out.size(), stdout);
  fflush(stdout);
}
static int fail(const char* text) {
  fprintf(stderr, "%s\n", text);
  return 1;
}

static bool isCheckBox(HWND w) {
  wchar_t name[64];
  LONG kind = GetWindowLongW(w, GWL_STYLE) & BS_TYPEMASK;
  return GetClassNameW(w, name, 64) && !lstrcmpiW(name, L"BUTTON") && (kind == BS_AUTOCHECKBOX || kind == BS_CHECKBOX);
}
// The room a control has against the room its text needs with its own font.
static bool cutOff(HWND w, const std::wstring& text) {
  RECT box, need;
  GetClientRect(w, &box);
  int mark = isCheckBox(w) ? GetSystemMetrics(SM_CXMENUCHECK) + 4 : 0;
  need = {0, 0, box.right - mark, 0};
  HDC dc = GetDC(w);
  HGDIOBJ old = SelectObject(dc, (HFONT)SendMessageW(w, WM_GETFONT, 0, 0));
  const bool anywhere = !isCheckBox(w) && (GetWindowLongW(w, GWL_STYLE) & SS_EDITCONTROL);      // a word that is longer than the line goes on in the next one
  DrawTextW(dc, text.c_str(), -1, &need, DT_CALCRECT | DT_WORDBREAK | (anywhere ? DT_EDITCONTROL : 0));
  SelectObject(dc, old);
  ReleaseDC(w, dc);
  return need.bottom > box.bottom + 1 || need.right > box.right - mark + 1;
}
static std::wstring lines;
static BOOL CALLBACK describe(HWND w, LPARAM) {
  std::wstring text = textOf(w);
  wchar_t name[64] = L"";
  GetClassNameW(w, name, 64);
  if (!IsWindowVisible(w) || text.empty() || !lstrcmpW(name, L"#32770")) return TRUE;
  bool cut = cutOff(w, text);
  for (wchar_t& c : text) if (c == L'\r' || c == L'\n') c = L' ';
  lines += std::wstring(name) + L"|" + std::to_wstring(GetDlgCtrlID(w)) + L"|" + (IsWindowEnabled(w) ? L"on" : L"off") + L"|" +
           (isCheckBox(w) ? SendMessageW(w, BM_GETCHECK, 0, 0) == BST_CHECKED ? L"ticked" : L"empty" : L"-") + L"|" + (cut ? L"CUT" : L"fits") + L"|" + text + L"\n";
  return TRUE;
}

static std::wstring wanted;
static HWND found;
static BOOL CALLBACK top(HWND w, LPARAM) {
  std::wstring title = textOf(w);
  while (!title.empty() && title.back() == L' ') title.pop_back();
  if (IsWindowVisible(w) && title == wanted) found = w;
  return !found;
}
static HWND byTitle(const wchar_t* title) {
  wanted = title;
  found = nullptr;
  EnumWindows(top, 0);
  return found;
}
static BOOL CALLBACK pick(HWND w, LPARAM) {
  if (isCheckBox(w) && IsWindowVisible(w) && textOf(w).rfind(wanted, 0) == 0) found = w;
  return !found;
}
static BOOL CALLBACK pickButton(HWND w, LPARAM) {
  wchar_t name[64];
  std::wstring text = textOf(w);
  std::erase(text, L'&');
  if (GetClassNameW(w, name, 64) && !lstrcmpiW(name, L"BUTTON") && !isCheckBox(w) && IsWindowVisible(w) && IsWindowEnabled(w) && text == wanted) found = w;
  return !found;
}

static int link(const wchar_t* file) {
  IShellLinkW* shortcut;
  IPersistFile* stored;
  wchar_t path[1024] = L"", arguments[1024] = L"", folder[1024] = L"", about[1024] = L"";
  CoInitialize(nullptr);
  if (FAILED(CoCreateInstance(CLSID_ShellLink, nullptr, CLSCTX_INPROC_SERVER, IID_IShellLinkW, (void**)&shortcut))) return fail("no shell link");
  if (FAILED(shortcut->QueryInterface(IID_IPersistFile, (void**)&stored)) || FAILED(stored->Load(file, STGM_READ))) return fail("not a shortcut");
  shortcut->GetPath(path, 1024, nullptr, SLGP_RAWPATH);
  shortcut->GetArguments(arguments, 1024);
  shortcut->GetWorkingDirectory(folder, 1024);
  shortcut->GetDescription(about, 1024);
  print(std::wstring(path) + L"|" + arguments + L"|" + folder + L"|" + about + L"\n");
  return 0;
}

static int entry(const wchar_t* path) {
  HKEY key;
  if (RegOpenKeyExW(HKEY_CURRENT_USER, path, 0, KEY_READ, &key)) return fail("no such key");
  for (DWORD i = 0;; i++) {
    wchar_t name[256], text[2048] = L"";
    DWORD names = 256, bytes = sizeof text - sizeof(wchar_t), type;
    if (RegEnumValueW(key, i, name, &names, nullptr, &type, (BYTE*)text, &bytes)) return 0;
    print(std::wstring(name) + (type == REG_DWORD ? L"|D|" + std::to_wstring(*(DWORD*)text) : std::wstring(L"|S|") + text) + L"\n");
  }
}

static bool runs(const wchar_t* program) {
  HANDLE all = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
  PROCESSENTRY32W one;
  one.dwSize = sizeof one;
  bool yes = false;
  for (BOOL more = Process32FirstW(all, &one); more && !yes; more = Process32NextW(all, &one)) yes = !lstrcmpiW(one.szExeFile, program);
  CloseHandle(all);
  return yes;
}

static int start(const wchar_t* file) {
  HANDLE in = CreateFileW(file, GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
  char bytes[8192];
  wchar_t line[8192] = L"";
  DWORD size = 0;
  if (in == INVALID_HANDLE_VALUE || !ReadFile(in, bytes, sizeof bytes, &size, nullptr)) return fail("no command line");
  CloseHandle(in);
  MultiByteToWideChar(CP_UTF8, 0, bytes, (int)size, line, 8191);
  STARTUPINFOW startup{};
  startup.cb = sizeof startup;
  PROCESS_INFORMATION made;
  if (!CreateProcessW(nullptr, line, nullptr, nullptr, FALSE, 0, nullptr, nullptr, &startup, &made)) return fail("the program did not start");
  WaitForSingleObject(made.hProcess, INFINITE);
  DWORD code = 0;
  GetExitCodeProcess(made.hProcess, &code);
  return (int)code;
}

int wmain(int n, wchar_t** a) {
  if (n < 3) return 2;
  const std::wstring what = a[1];
  if (what == L"link") return link(a[2]);
  if (what == L"entry") return entry(a[2]);
  if (what == L"run") return start(a[2]);
  if (what == L"stay") {
    CreateWindowExW(0, L"STATIC", L"", WS_POPUP, 0, 0, 1, 1, nullptr, nullptr, nullptr, nullptr);
    print(L"here\n");
    MSG message;
    while (GetMessageW(&message, nullptr, 0, 0) > 0) DispatchMessageW(&message);
    return 0;
  }
  if (what == L"hold" && n > 3) {
    HANDLE file = CreateFileW(a[2], GENERIC_READ, n > 4 ? FILE_SHARE_READ | FILE_SHARE_WRITE : 0, nullptr, OPEN_EXISTING, 0, nullptr);
    if (file == INVALID_HANDLE_VALUE) return fail("the file cannot be opened");
    print(L"holding\n");
    Sleep(_wtoi(a[3]) * 1000);
    return 0;
  }
  if ((what == L"gone" || what == L"ended") && n > 3) {
    for (int i = _wtoi(a[3]) * 10; i > 0; i--, Sleep(100)) if (what == L"gone" ? !byTitle(a[2]) : !runs(a[2])) return 0;
    return 1;
  }
  if (what == L"read") {
    for (int i = n > 4 ? _wtoi(a[4]) * 20 : 0;; i--, Sleep(50)) {
      lines.clear();
      if (HWND w = byTitle(a[2])) EnumChildWindows(w, describe, 0);
      if (!lines.empty() && (n < 4 || lines.find(a[3]) != std::wstring::npos)) break;
      if (i <= 0) { print(lines); return fail("the window did not show this text"); }
    }
    print(lines);
    return 0;
  }
  HWND w = byTitle(a[2]);
  if (!w) return fail("no such window");
  if (what == L"press" && n > 3) {
    wanted = a[3];
    found = nullptr;
    EnumChildWindows(w, pickButton, 0);
    if (!found) return fail("no such button");
    return PostMessageW(found, BM_CLICK, 0, 0) ? 0 : 1;
  }
  if (what == L"front" && n > 3) {
    bool front = _wtoi(a[3]) != 0;
    if (!front) PostMessageW(w, WM_SYSCOMMAND, SC_MINIMIZE, 0);
    for (int i = 0; i < 60; i++, Sleep(50)) if (front ? !IsIconic(w) && GetForegroundWindow() == w : IsIconic(w)) return 0;
    return fail(front ? "another window is in front" : "the window did not go into the taskbar");
  }
  if (what == L"tick" && n > 4) {
    wanted = a[3];
    found = nullptr;
    EnumChildWindows(w, pick, 0);
    if (!found) return fail("no such check box");
    if ((SendMessageW(found, BM_GETCHECK, 0, 0) == BST_CHECKED) != (_wtoi(a[4]) != 0)) SendMessageW(found, BM_CLICK, 0, 0);
    return 0;
  }
  return 2;
}
