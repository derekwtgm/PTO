#include "browser.h"

#include <shlobj.h>

#include <algorithm>

#include "json.h"

const wchar_t* browserName(Browser::Kind kind) {
  switch (kind) {
    case Browser::Kind::Edge: return L"Microsoft Edge";
    case Browser::Kind::Chrome: return L"Google Chrome";
    default: return L"your browser";
  }
}

std::vector<Browser> findBrowsers() {
  static constexpr struct {
    Browser::Kind kind;
    const wchar_t *exe, *place;
  } wanted[] = {{Browser::Kind::Edge, L"msedge.exe", L"Microsoft\\Edge\\Application"}, {Browser::Kind::Chrome, L"chrome.exe", L"Google\\Chrome\\Application"}};
  std::vector<Browser> out;
  for (const auto& w : wanted) {
    const std::wstring key = std::wstring(L"Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\") + w.exe;
    std::vector<std::wstring> places = {registryText(HKEY_CURRENT_USER, key, nullptr), registryText(HKEY_LOCAL_MACHINE, key, nullptr)};
    for (const std::wstring& root : {knownFolder(FOLDERID_ProgramFilesX86), knownFolder(FOLDERID_ProgramFiles), localAppData()}) {
      if (!root.empty()) places.push_back(join(join(root, w.place), w.exe));
    }
    const auto found = std::find_if(places.begin(), places.end(), [](const std::wstring& p) { return !p.empty() && isFile(p); });
    if (found != places.end()) out.push_back({w.kind, *found});
  }
  out.push_back({});
  return out;
}

/** The start time tells a process apart from a later one that got the same number. */
static std::wstring birthOf(HANDLE process) {
  FILETIME made, ignored1, ignored2, ignored3;
  if (!GetProcessTimes(process, &made, &ignored1, &ignored2, &ignored3)) return {};
  return std::to_wstring((static_cast<uint64_t>(made.dwHighDateTime) << 32) | made.dwLowDateTime);
}

static std::wstring imageOf(HANDLE process) {
  std::wstring name(4096, L'\0');
  DWORD size = static_cast<DWORD>(name.size());
  return QueryFullProcessImageNameW(process, 0, name.data(), &size) ? name.substr(0, size) : std::wstring();
}

void DashboardWindow::remember(const Process& process) const {
  const std::string text = "{\"process\":" + std::to_string(process.id) + ",\"started\":" + jsonText(birthOf(process.handle.get())) + ",\"program\":" + jsonText(imageOf(process.handle.get())) + "}\n";
  if (!writeWhole(join(profiles_, L"dashboard.json"), text)) note(L"Could not write dashboard.json: " + windowsError(GetLastError()));
}

/** A dashboard of an earlier run whose launcher was ended by force: its service is gone, so the window is dead. */
void DashboardWindow::closeLeftover() {
  const std::optional<std::string> text = readSmall(join(profiles_, L"dashboard.json"), 8192);
  const std::optional<Json> record = text ? parseJson(*text) : std::nullopt;
  const auto id = record ? record->whole("process", 1, 0xffffffffLL) : std::nullopt;
  if (!id) return;
  Process old;
  old.id = static_cast<DWORD>(*id);
  old.handle = Handle(OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | SYNCHRONIZE, FALSE, old.id));
  if (!old.handle || WaitForSingleObject(old.handle.get(), 0) != WAIT_TIMEOUT) return;
  const std::wstring program = wide(record->text("program").value_or("")), started = wide(record->text("started").value_or(""));
  if (program.empty() || started.empty() || started != birthOf(old.handle.get()) || !sameText(program, imageOf(old.handle.get()))) return;
  note(L"Closing the dashboard window of an earlier run");
  HANDLE wait = old.handle.get();
  {
    const std::lock_guard guard(lock_);
    processes_.push_back(std::move(old));
  }
  close();
  WaitForSingleObject(wait, 2000);
}

/** Asks the browser not to contact its maker for things this window does not need: new parts of the browser, an account, ideas for
    form fields, a search page in advance. Browsers ignore names they do not know. Nothing here may switch off a protection. That is why
    --disable-background-networking is missing: in Chromium 159 it only stopped the updates of the list of dangerous sites. */
constexpr wchar_t kLeaveOut[] = L" --disable-component-update --disable-sync --disable-features=AutofillServerCommunication,AimEnabled,Prewarm";

void DashboardWindow::open(const std::string& url, size_t first, const std::function<void(std::optional<Browser::Kind>)>& started) {
  if (!leftoverDone_.exchange(true)) closeLeftover();
  const std::vector<Browser> browsers = findBrowsers();
  for (size_t i = std::min(first, browsers.size() - 1); i < browsers.size(); i++) {
    const Browser& browser = browsers[i];
    if (browser.kind == Browser::Kind::Standard) {
      const bool good = openWithWindows(wide(url));
      note(good ? L"Dashboard opened in the standard browser" : L"No browser could be started");
      started(good ? std::optional(browser.kind) : std::nullopt);
      return;
    }
    // Each browser gets its own profile folder: they cannot share one.
    const std::wstring profile = join(profiles_, browser.kind == Browser::Kind::Edge ? L"edge" : L"chrome");
    makeFolders(profile);
    std::wstring command = quoted(browser.exe) + L" " + quoted(L"--app=" + wide(url)) + L" " + quoted(L"--user-data-dir=" + profile) + L" --no-first-run --no-default-browser-check" + kLeaveOut;
    STARTUPINFOW startup{};
    startup.cb = sizeof startup;
    PROCESS_INFORMATION made{};
    if (!CreateProcessW(browser.exe.c_str(), command.data(), nullptr, nullptr, FALSE, CREATE_DEFAULT_ERROR_MODE, nullptr, windowsFolder().c_str(), &startup, &made)) {
      note(std::wstring(browserName(browser.kind)) + L" did not start: " + windowsError(GetLastError()));
      continue;
    }
    note(std::wstring(L"Dashboard opened in ") + browserName(browser.kind) + L", process " + std::to_wstring(made.dwProcessId));
    AllowSetForegroundWindow(made.dwProcessId);
    CloseHandle(made.hThread);
    const HANDLE process = made.hProcess;
    {
      const std::lock_guard guard(lock_);
      processes_.push_back({Handle(process), made.dwProcessId, browser.exe});
    }
    started(browser.kind);
    // When the profile is already open, the new process only hands the address over and ends. Then the earlier one stays ours.
    if (WaitForSingleObject(process, 2500) == WAIT_TIMEOUT) {
      const std::lock_guard guard(lock_);
      for (const Process& p : processes_) {
        if (p.handle.get() == process) remember(p);
      }
    }
    return;
  }
}

std::vector<HWND> DashboardWindow::windows() {
  struct Search {
    std::vector<DWORD> ids;
    std::vector<HWND> found;
  } search;
  {
    const std::lock_guard guard(lock_);
    for (const Process& p : processes_) {
      if (WaitForSingleObject(p.handle.get(), 0) == WAIT_TIMEOUT) search.ids.push_back(p.id);
    }
  }
  if (search.ids.empty()) return {};
  EnumWindows(
      [](HWND window, LPARAM parameter) -> BOOL {
        Search& s = *reinterpret_cast<Search*>(parameter);
        DWORD id = 0;
        GetWindowThreadProcessId(window, &id);
        if (IsWindowVisible(window) && !GetWindow(window, GW_OWNER) && std::find(s.ids.begin(), s.ids.end(), id) != s.ids.end()) s.found.push_back(window);
        return TRUE;
      },
      reinterpret_cast<LPARAM>(&search));
  return search.found;
}

bool DashboardWindow::toFront() {
  const std::vector<HWND> all = windows();
  if (all.empty()) return false;
  // The browser may also show other pages of ours; the dashboard carries the name of the program.
  const auto named = std::find_if(all.begin(), all.end(), [](HWND w) {
    wchar_t title[200] = L"";
    return InternalGetWindowText(w, title, ARRAYSIZE(title)) > 0 && std::wstring_view(title).find(kAppName) != std::wstring_view::npos;
  });
  const HWND window = named == all.end() ? all.front() : *named;
  if (IsIconic(window)) ShowWindowAsync(window, SW_RESTORE);
  return SetForegroundWindow(window) || IsWindowVisible(window);
}

void DashboardWindow::close() {
  for (const HWND window : windows()) PostMessageW(window, WM_CLOSE, 0, 0);
}
