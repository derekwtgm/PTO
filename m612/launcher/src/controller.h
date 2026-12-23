// Decides what happens: start sequence, restarts, emergency stop, exit. Everything here runs on the window thread;
// other threads only hand in results through post().
#pragma once
#include <deque>
#include <functional>
#include <memory>
#include <optional>

#include "browser.h"
#include "files.h"
#include "service.h"
#include "window.h"

struct Setup {
  std::wstring exe, program, data;  // this program, its folder, the data folder
  std::wstring urlFile;             // empty: not wanted
  bool browser = true;              // false: never open a browser without being asked
  bool complete = true;             // false: only this one file is here, as when it was opened inside the ZIP
};

class Controller final : public WindowEvents {
 public:
  Controller(Setup setup, const Manifest& manifest);
  /** Shows the window and works until the user is done. Returns the exit code. */
  int run(const std::wstring& windowClassName);

 private:
  enum class Phase { Incomplete, Files, FilesBad, Starting, Running, Restarting, Stopped, Ending };
  enum class Why { Crashed, NotStarted, NeverReady, Fatal, Emergency };
  enum class Board { None, Opening, Open, Closed, Failed };  // the dashboard as far as the launcher can tell
  enum Timer : UINT_PTR { kReady = 1, kSlow, kRestart, kGone, kConnect, kConfirm, kCloseInput, kKill, kLeave };
  struct Mail {
    std::optional<ServiceEvent> event;
    std::function<void()> task;
  };

  // From the window.
  void onButton(int id) override;
  void onTimer(UINT_PTR id) override;
  void onHotkey() override;
  void onClose() override { leave(L"the window was closed"); }
  void onActivated() override;
  void onMail() override;
  void onWindowsEnds() override;
  Answer onCommand(Command command) override;

  // From other threads.
  void post(Mail mail);
  void inBackground(std::function<void()> work);

  void checkFiles(bool repair);
  void onFiles(const FilesResult& result);
  void startService();
  void onService(const ServiceEvent& event);
  void onReady(const ServiceEvent& event);
  void onStatus(const ServiceEvent& event);
  void onRequest(const std::string& what);
  void onEnded(const ServiceEvent& event);
  void openDashboard();
  void emergency(const char* source);
  void giveUp(Why why);
  void leave(const wchar_t* reason);
  void finish();
  void keepAwake(bool on);
  void takeHotkey();
  void tellHotkey();
  bool sessionActive() const;
  void sendFiles(const FilesResult& result);

  void after(Timer timer, UINT milliseconds) { SetTimer(window_.handle(), timer, milliseconds, nullptr); }
  void cancel(Timer timer) { KillTimer(window_.handle(), timer); }
  void refresh();
  View view() const;
  View filesBadView(View v) const;
  View runningView(View v) const;
  View stoppedView(View v) const;

  const Setup setup_;
  const Manifest& manifest_;
  const FileKeeper keeper_;
  MainWindow window_;
  DashboardWindow dashboard_;
  Service service_;
  Phase phase_ = Phase::Files;

  std::mutex mailLock_;
  std::condition_variable mailRoom_;
  std::deque<Mail> mail_;

  FilesResult files_;                    // the last finished result
  std::wstring filesProgress_;           // what the running check says, empty when none runs
  bool filesBusy_ = false, filesRepairing_ = false, repairNext_ = false, checkNext_ = false;
  std::atomic<bool> stopFiles_ = false;
  std::deque<ULONGLONG> askedRepairs_;   // repairs the dashboard asked for

  const std::string token_;
  unsigned run_ = 0;
  int port_ = 0;
  int starts_ = 0;                       // of the service, in this run of the launcher
  std::deque<ULONGLONG> restarts_;       // automatic ones of the last ten minutes
  bool slow_ = false, neverReady_ = false, startedAgain_ = false;
  std::wstring fatal_;
  DWORD startError_ = 0;
  Why why_ = Why::Crashed;

  std::string session_;                  // session state of the service
  std::wstring sessionText_;
  int dashboards_ = 0;
  bool playing_ = false, awake_ = false;

  Board board_ = Board::None;
  size_t browserChoice_ = 0;             // goes on to the next browser when one did not work
  std::optional<Browser::Kind> openedIn_;
  bool browserBusy_ = false;             // a browser is being started right now
  bool openAtOnce_ = true;               // the next start of the service opens a new dashboard window
  bool openIfMissing_ = false;           // ... or only if the old one does not come back
  bool minimiseOnConnect_ = false, closedInPlay_ = false;
  bool hotkey_ = false, emergencyAsked_ = false, emergencyForced_ = false, showWhenStopped_ = false;
  std::map<std::string, ULONGLONG> lastRequest_;
};
