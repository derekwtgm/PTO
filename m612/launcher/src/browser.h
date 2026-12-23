// Opens the dashboard in a browser window of its own and later finds that window again. Only processes this launcher
// started with its own browser profile are ever touched.
#pragma once
#include <functional>

#include "base.h"

struct Browser {
  enum class Kind { Edge, Chrome, Standard };
  Kind kind = Kind::Standard;
  std::wstring exe;  // empty for the standard browser of Windows
};

const wchar_t* browserName(Browser::Kind kind);
/** Installed browsers, best first. The standard browser is always the last one. */
std::vector<Browser> findBrowsers();

class DashboardWindow {
 public:
  explicit DashboardWindow(std::wstring profiles) : profiles_(std::move(profiles)) {}

  /** Starts a browser, trying the list from number `first` on, and reports which one. Slow: not on the window thread. */
  void open(const std::string& url, size_t first, const std::function<void(std::optional<Browser::Kind>)>& started);
  bool toFront();  // false when no window of ours is open
  void close();    // asks the window to close, like its X button

 private:
  struct Process {
    Handle handle;
    DWORD id = 0;
    std::wstring exe;
  };
  std::vector<HWND> windows();
  void closeLeftover();
  void remember(const Process& process) const;

  std::wstring profiles_;  // <data folder>\browser
  std::mutex lock_;
  std::vector<Process> processes_;
  std::atomic<bool> leftoverDone_ = false;
};
