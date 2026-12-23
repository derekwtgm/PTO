#include "controller.h"

#include <algorithm>
#include <thread>

#include "json.h"

namespace {

constexpr UINT kReadyLimit = 40000, kSlowNote = 8000, kRestartPause = 500, kGoneLimit = 5000, kConnectLimit = 20000, kReconnectLimit = 10000, kReopenLimit = 6000, kConfirmLimit = 3000, kFatalLimit = 3000;
constexpr UINT kQuitCloseInput = 2500, kQuitKill = 4000, kQuitLeave = 1500;
constexpr ULONGLONG kTenMinutes = 10 * 60 * 1000;
constexpr size_t kRestartsAllowed = 3, kAskedRepairsAllowed = 5;

constexpr wchar_t kAllowSteps[] =
    L"1.  Click Open Windows Security.\n"
    L"2.  Open Protection history.\n"
    L"3.  Click the entry about this file, then Actions, then Restore or Allow on device.\n"
    L"4.  Come back to this window and click Check & repair.";

/** Drops entries older than ten minutes and says how many are left. */
size_t recent(std::deque<ULONGLONG>& times) {
  const ULONGLONG now = GetTickCount64();
  while (!times.empty() && now - times.front() > kTenMinutes) times.pop_front();
  return times.size();
}

}  // namespace

Controller::Controller(Setup setup, const Manifest& manifest)
    : setup_(std::move(setup)),
      manifest_(manifest),
      keeper_(setup_.program, setup_.exe, manifest),
      window_(*this),
      dashboard_(join(setup_.data, L"browser")),
      service_(join(setup_.program, L"app/runtime/node.exe"), join(setup_.program, L"app/service/main.js"), setup_.data, std::make_shared<RotatingFile>(join(setup_.data, L"logs/service.log"), kLogLimit), [this](ServiceEvent e) { post({std::move(e), nullptr}); }),
      token_(randomHex(32)) {}

int Controller::run(const std::wstring& windowClassName) {
  if (!window_.create(windowClassName)) {
    note(L"The window could not be created: " + windowsError(GetLastError()));
    MessageBoxW(nullptr, L"EightMax Workbench could not open its window.\n\nRestart the PC and start it again.", kAppName, MB_OK | MB_ICONERROR);
    return 1;
  }
  if (setup_.complete && token_.size() != 64) {  // without the secret in its address, any web page could operate the service
    note(L"Windows gave no random numbers");
    MessageBoxW(window_.handle(), L"EightMax Workbench could not start, because Windows did not provide the random numbers that protect it.\n\nRestart the PC and start it again.", kAppName, MB_OK | MB_ICONERROR);
    return 1;
  }
  phase_ = setup_.complete ? Phase::Files : Phase::Incomplete;
  if (setup_.complete) takeHotkey();
  refresh();
  window_.show();
  if (setup_.complete) checkFiles(true);
  for (MSG message; GetMessageW(&message, nullptr, 0, 0) > 0;) {
    if (window_.keyboard(message)) continue;
    TranslateMessage(&message);
    DispatchMessageW(&message);
  }
  return setup_.complete ? 0 : 1;
}

// ---- results from other threads ----

void Controller::post(Mail mail) {
  std::unique_lock guard(mailLock_);
  const bool status = mail.event && mail.event->kind == ServiceEvent::Kind::Status;
  if (status && !mail_.empty() && mail_.back().event && mail_.back().event->kind == ServiceEvent::Kind::Status && mail_.back().event->run == mail.event->run) {
    mail_.back() = std::move(mail);  // only the newest status counts
    return;
  }
  // A service gone wild must not fill the memory: its reader waits here until the window has caught up.
  mailRoom_.wait_for(guard, std::chrono::seconds(5), [this] { return mail_.size() < 200; });
  mail_.push_back(std::move(mail));
  if (mail_.size() == 1) PostMessageW(window_.handle(), kMailMessage, 0, 0);
}

void Controller::onMail() {
  std::deque<Mail> now;
  {
    const std::lock_guard guard(mailLock_);
    now.swap(mail_);
  }
  mailRoom_.notify_all();
  for (Mail& m : now) {
    if (m.event) onService(*m.event);
    else m.task();
  }
}

void Controller::inBackground(std::function<void()> work) { std::thread(std::move(work)).detach(); }

// ---- files ----

void Controller::checkFiles(bool repair) {
  if (filesBusy_) {
    repairNext_ = repairNext_ || (repair && !filesRepairing_);
    checkNext_ = checkNext_ || !repair;  // the running check may already be past the file that has just disappeared
    return;
  }
  filesBusy_ = true;
  filesRepairing_ = repair;
  filesProgress_ = L"Checking";
  refresh();
  inBackground([this, repair] {
    const FilesResult result = keeper_.run(repair, stopFiles_, [this](const FilesResult& progress) {
      post({std::nullopt, [this, progress] {
              if (!filesBusy_) return;
              filesProgress_ = progress.text;
              sendFiles(progress);
              refresh();
            }});
    });
    post({std::nullopt, [this, result] { onFiles(result); }});
  });
}

void Controller::onFiles(const FilesResult& result) {
  filesBusy_ = false;
  filesProgress_.clear();
  if (phase_ == Phase::Ending) {
    if (!service_.alive()) finish();
    return;
  }
  const bool checkAgain = std::exchange(checkNext_, false);
  files_ = result;
  note(L"Files: " + result.text);
  if (repairNext_) {
    repairNext_ = false;
    checkFiles(true);
    return;
  }
  sendFiles(result);
  if (phase_ == Phase::Files) {
    if (enoughToStart(result)) {
      startService();
      return;
    }
    phase_ = Phase::FilesBad;
    startedAgain_ = false;
    refresh();
    window_.show();
    return;
  }
  refresh();
  if (checkAgain) checkFiles(false);
}

void Controller::sendFiles(const FilesResult& result) {
  if (phase_ == Phase::Running) service_.send("{\"op\":\"files\",\"result\":" + filesJson(result) + "}");
}

// ---- service ----

void Controller::startService() {
  phase_ = Phase::Starting;
  slow_ = neverReady_ = emergencyAsked_ = emergencyForced_ = showWhenStopped_ = closedInPlay_ = false;
  board_ = Board::None;
  dashboards_ = 0;
  session_.clear();
  sessionText_.clear();
  fatal_.clear();
  startError_ = 0;
  run_ = service_.start("{\"op\":\"hello\",\"v\":1,\"token\":\"" + token_ + "\",\"port\":" + std::to_string(port_) + ",\"data\":" + jsonText(setup_.data) + ",\"files\":" + filesJson(files_) + ",\"restarted\":" + std::to_string(starts_++) + "}");
  refresh();
}

void Controller::onService(const ServiceEvent& e) {
  if (e.run != run_) return;  // something late from a process that has already been replaced
  using Kind = ServiceEvent::Kind;
  if (e.kind == Kind::Ended || e.kind == Kind::StartFailed) return onEnded(e);
  if (phase_ == Phase::Ending) return;
  switch (e.kind) {
    case Kind::Started:
      note(L"Service started");
      after(kReady, kReadyLimit);
      after(kSlow, kSlowNote);
      break;
    case Kind::Ready:
      if (phase_ == Phase::Starting) onReady(e);
      break;
    case Kind::Status:
      if (phase_ == Phase::Running) onStatus(e);
      break;
    case Kind::Request:
      if (phase_ == Phase::Running) onRequest(e.what);
      break;
    case Kind::Fatal:
      fatal_ = e.text.empty() ? L"It did not say why." : e.text;
      note(L"The service cannot go on: " + fatal_);
      after(kReady, kFatalLimit);  // it should end by itself now
      break;
    default: break;
  }
}

void Controller::onReady(const ServiceEvent& e) {
  cancel(kReady);
  cancel(kSlow);
  const bool moved = port_ != 0 && port_ != e.port;
  port_ = e.port;
  phase_ = Phase::Running;
  note(L"Service ready on port " + std::to_wstring(port_));
  if (e.build != manifest_.build) note(L"The service names another build: " + oneLine(wide(e.build), 20));
  tellHotkey();  // before a dashboard can ask
  if (!setup_.urlFile.empty() && !writeWhole(setup_.urlFile, "http://127.0.0.1:" + std::to_string(port_) + "/#" + token_)) note(L"Could not write the address file: " + windowsError(GetLastError()));
  if (moved) dashboard_.close();  // it still looks at the old address
  if (openAtOnce_ || moved) {
    minimiseOnConnect_ = true;
    if (setup_.browser) openDashboard();
  } else {  // the open dashboard comes back by itself
    board_ = Board::Opening;
    after(kConnect, openIfMissing_ ? kReopenLimit : kReconnectLimit);
  }
  openAtOnce_ = false;
  refresh();
}

void Controller::onStatus(const ServiceEvent& e) {
  const bool wasActive = sessionActive(), wasPlaying = playing_;
  session_ = e.state;
  sessionText_ = e.text;
  playing_ = e.playing;
  keepAwake(playing_);
  if (!wasActive && playing_) startedAgain_ = false;  // a new session: the old trouble is no news any more
  if ((!wasActive && sessionActive()) || (!wasPlaying && playing_)) takeHotkey();
  if (e.dashboards > 0) {
    cancel(kGone);
    cancel(kConnect);
    board_ = Board::Open;
    closedInPlay_ = openIfMissing_ = false;
    // With a file problem the window stays, because it says what to do.
    if (std::exchange(minimiseOnConnect_, false) && files_.ok) window_.minimise();
  } else if (dashboards_ > 0) {
    board_ = Board::Closed;
    after(kGone, kGoneLimit);
  }
  dashboards_ = e.dashboards;
  if (emergencyAsked_ && session_ == "emergency") {
    cancel(kConfirm);
    emergencyAsked_ = false;
    note(L"Emergency stop confirmed");
    if (std::exchange(showWhenStopped_, false)) window_.showQuietly();
  }
  refresh();
}

void Controller::onRequest(const std::string& what) {
  if (what == "exit") return leave(L"the dashboard asked for it");
  if (lastRequest_.size() > 20) lastRequest_.clear();
  const ULONGLONG now = GetTickCount64(), before = std::exchange(lastRequest_[what], now);
  if (before && now - before < 1000) return;  // one click, not a storm of windows
  if (what == "check-files") {
    checkFiles(false);
  } else if (what == "repair-files") {
    // The dashboard may repeat this by itself. A virus scanner that removes a file every time must not be fought forever.
    const bool allowed = recent(askedRepairs_) < kAskedRepairsAllowed;
    if (allowed) askedRepairs_.push_back(now);
    else note(L"Too many repairs in ten minutes: only checking");
    checkFiles(allowed);
  } else if (what == "open-logs" || what == "open-reports") {
    inBackground([folder = join(setup_.data, what == "open-logs" ? L"logs" : L"reports")] {
      makeFolders(folder);
      openWithWindows(folder);
    });
  } else if (what == "open-manual") {
    inBackground([manual = join(setup_.program, L"User Manual.pdf")] { openWithWindows(manual); });
  } else if (what == "open-windows-security") {
    onButton(kSecurity);
  } else {
    note(L"Unknown request from the service: " + oneLine(wide(what), 40));
  }
}

void Controller::onEnded(const ServiceEvent& e) {
  for (const Timer t : {kReady, kSlow, kGone, kConnect, kConfirm}) cancel(t);
  keepAwake(false);
  playing_ = false;
  dashboards_ = 0;
  if (phase_ == Phase::Ending) {
    note(L"Service ended, code " + std::to_wstring(e.code));
    if (!filesBusy_) finish();
    return;
  }
  const bool notStarted = e.kind == ServiceEvent::Kind::StartFailed;
  if (notStarted) startError_ = e.code;
  note((notStarted ? L"The service could not be started: " + windowsError(e.code) : L"The service ended unexpectedly, code " + std::to_wstring(e.code)));
  if (emergencyForced_) return giveUp(Why::Emergency);
  if (neverReady_) return giveUp(Why::NeverReady);
  if (recent(restarts_) >= kRestartsAllowed) return giveUp(notStarted ? Why::NotStarted : fatal_.empty() ? Why::Crashed : Why::Fatal);
  restarts_.push_back(GetTickCount64());
  startedAgain_ = true;
  if (phase_ == Phase::Starting && port_ != 0 && !fatal_.empty()) {
    // Another program has taken the port. Any other one will do, but the open dashboard only knows the old address.
    port_ = 0;
    openAtOnce_ = true;
    dashboard_.close();
  }
  phase_ = Phase::Restarting;
  after(kRestart, kRestartPause);
  refresh();
  window_.showQuietly();
}

void Controller::giveUp(Why why) {
  why_ = why;
  phase_ = Phase::Stopped;
  startedAgain_ = false;
  refresh();
  window_.show();
}

// ---- dashboard ----

void Controller::openDashboard() {
  if (browserBusy_) return;
  browserBusy_ = true;
  if (dashboards_ == 0) board_ = Board::Opening;
  minimiseOnConnect_ = true;
  openIfMissing_ = false;
  cancel(kConnect);
  refresh();
  const std::string url = "http://127.0.0.1:" + std::to_string(port_) + "/#" + token_;
  inBackground([this, url, choice = browserChoice_] {
    dashboard_.open(url, choice, [this](std::optional<Browser::Kind> kind) {
      post({std::nullopt, [this, kind] {
              browserBusy_ = false;
              openedIn_ = kind;
              if (!kind) browserChoice_ = 0;
              if (dashboards_ == 0 && phase_ == Phase::Running) {
                if (kind) after(kConnect, kConnectLimit);
                else board_ = Board::Failed;
              }
              refresh();
            }});
    });
  });
}

bool Controller::sessionActive() const { return session_ == "checking" || session_ == "running" || session_ == "paused" || (session_.empty() && playing_); }

// ---- what the user does ----

void Controller::onButton(int id) {
  if (phase_ == Phase::Ending) return;
  switch (id) {
    case kOpen:
      if (phase_ != Phase::Running) break;
      startedAgain_ = false;
      if (dashboards_ > 0 && dashboard_.toFront()) window_.minimise();
      else openDashboard();
      refresh();
      break;
    case kEmergency: emergency("launcher"); break;
    case kRepair:
    case kRetry:
      if (!service_.alive() && phase_ != Phase::Restarting && phase_ != Phase::Files) {
        phase_ = Phase::Files;  // with the same port, so that a dashboard that is still open goes on by itself
        restarts_.clear();
        openIfMissing_ = true;
      }
      checkFiles(true);
      break;
    case kSecurity:
      inBackground([] {
        if (!openWithWindows(L"windowsdefender://threat/")) openWithWindows(L"ms-settings:windowsdefender");
      });
      break;
    case kLogs:
      inBackground([folder = join(setup_.data, L"logs")] { openWithWindows(folder); });
      break;
    case kExit: leave(L"the user clicked Exit"); break;
    default: break;
  }
}

void Controller::onHotkey() { emergency("hotkey"); }

void Controller::emergency(const char* source) {
  note(L"Emergency stop from the " + wide(source));
  if (phase_ == Phase::Ending) return;
  const bool byKey = std::string_view(source) == "hotkey";
  if (phase_ == Phase::Running) service_.send(std::string("{\"op\":\"emergency\",\"source\":\"") + source + "\"}");
  if (phase_ != Phase::Running || session_ == "emergency") {  // nothing plays: the window shows why
    if (byKey) window_.showQuietly();
    return;
  }
  if (emergencyAsked_) return;
  showWhenStopped_ = byKey;
  emergencyAsked_ = true;
  after(kConfirm, kConfirmLimit);  // an emergency stop does not depend on a service that still listens
  refresh();
}

/** Another program may own the key now and be gone later, so this is tried again when the key matters. */
void Controller::takeHotkey() {
  if (hotkey_) return;
  hotkey_ = RegisterHotKey(window_.handle(), 1, MOD_CONTROL | MOD_ALT | MOD_NOREPEAT, VK_F12);
  if (hotkey_) tellHotkey();
}

void Controller::tellHotkey() {
  if (phase_ == Phase::Running) service_.send(std::string("{\"op\":\"hotkey\",\"works\":") + (hotkey_ ? "true" : "false") + "}");
}

void Controller::onActivated() {
  if (hotkey_ || !setup_.complete || phase_ == Phase::Ending) return;
  takeHotkey();
  if (hotkey_) refresh();
}

Answer Controller::onCommand(Command command) {
  if (phase_ == Phase::Ending) return Answer::Ending;
  if (command == Command::Quit) {
    leave(L"another start asked for it (--quit)");
    return Answer::Ending;
  }
  if (command != Command::Show) return Answer::Nothing;
  note(L"Started a second time: showing the running one");
  window_.show();
  if (phase_ == Phase::Running && dashboards_ > 0) dashboard_.toFront();
  else if (phase_ == Phase::Running && setup_.browser) openDashboard();
  return Answer::Done;
}

void Controller::onTimer(UINT_PTR id) {
  cancel(static_cast<Timer>(id));  // every timer here is meant to ring once
  switch (id) {
    case kSlow:
      slow_ = true;
      refresh();
      break;
    case kReady:
      note(fatal_.empty() ? L"The service did not get ready in time" : L"The service gave up but did not end");
      neverReady_ = fatal_.empty();
      service_.kill();
      break;
    case kRestart:
      if (phase_ != Phase::Restarting) break;
      phase_ = Phase::Files;  // a missing file can be the reason, and is repaired on the way
      checkFiles(true);
      break;
    case kGone:
      if (phase_ != Phase::Running || dashboards_ > 0) break;
      if (!sessionActive()) {
        leave(L"the dashboard was closed");
        break;
      }
      note(L"The dashboard was closed during a session");
      closedInPlay_ = true;
      refresh();
      window_.show();
      break;
    case kConnect:
      if (phase_ != Phase::Running || dashboards_ > 0) break;
      if (openIfMissing_ && setup_.browser) {
        openDashboard();
        break;
      }
      note(L"No dashboard has connected");
      // After a restart the old window was expected back: then it was closed, and the browser is not to blame.
      board_ = minimiseOnConnect_ ? Board::Failed : Board::Closed;
      if (minimiseOnConnect_) browserChoice_++;
      refresh();
      window_.show();
      break;
    case kConfirm:
      if (!emergencyAsked_) break;
      note(L"The service did not confirm the emergency stop: ending it");
      emergencyForced_ = true;
      service_.kill();
      break;
    case kCloseInput: service_.closeInput(); break;
    case kKill:
      note(L"The service did not end in time: ending it");
      stopFiles_ = true;
      service_.kill();
      after(kLeave, kQuitLeave);
      break;
    case kLeave: finish(); break;
    default: break;
  }
}

// ---- the end ----

void Controller::leave(const wchar_t* reason) {
  if (phase_ == Phase::Ending) return;
  note(std::wstring(L"Closing: ") + reason);
  const bool alive = service_.alive();
  phase_ = Phase::Ending;
  stopFiles_ = true;
  for (const Timer t : {kReady, kSlow, kRestart, kGone, kConnect, kConfirm}) cancel(t);
  keepAwake(false);
  dashboard_.close();
  if (!alive && !filesBusy_) return finish();
  if (alive) {
    service_.send("{\"op\":\"quit\"}");
    after(kCloseInput, kQuitCloseInput);
  }
  after(kKill, kQuitKill);
  refresh();
}

void Controller::finish() {
  if (!window_.handle()) return;
  note(L"Closed");
  DestroyWindow(window_.handle());
}

void Controller::onWindowsEnds() {
  note(L"Windows is shutting down or signing out");
  keepAwake(false);
  service_.send("{\"op\":\"quit\"}");
  if (!service_.waitForEnd(2500)) {
    service_.kill();
    service_.waitForEnd(500);
  }
}

void Controller::keepAwake(bool on) {
  if (on == awake_) return;
  awake_ = on;
  SetThreadExecutionState(on ? ES_CONTINUOUS | ES_SYSTEM_REQUIRED : ES_CONTINUOUS);
}

// ---- what the window shows ----

void Controller::refresh() {
  if (window_.handle()) window_.apply(view());
}

View Controller::view() const {
  View v;
  v.main = {kOpen, kEmergency, kRepair, kExit};
  if (phase_ == Phase::Incomplete) {
    v.main = {kExit};
    v.primary = kExit;
    v.tone = Tone::Warning;
    v.headline = L"Please extract the ZIP file first";
    v.body =
        L"EightMax Workbench needs the other files that came with it, and they are not here. This happens when it is started from inside the ZIP file.\n\n"
        L"1.  Click Exit.\n"
        L"2.  Right-click the ZIP file you downloaded and choose Extract All, then Extract.\n"
        L"3.  Open the new folder EightMax Workbench.\n"
        L"4.  Double-click EightMax Workbench in that folder.";
    return v;
  }

  const bool alive = phase_ == Phase::Running, filesFine = files_.state == FilesResult::State::Done && files_.ok;
  Row folder{L"Program folder", setup_.program, Mark::Good};
  Row files{L"Program files", L"", Mark::Waiting}, service{L"Poker service", L"Waiting", Mark::Waiting}, dashboard{L"Dashboard", L"Waiting", Mark::Waiting};
  Row key{L"Emergency key", hotkey_ ? L"Ctrl + Alt + F12 stops all play, anywhere in Windows" : L"Another program uses Ctrl + Alt + F12. Use the red button.", hotkey_ ? Mark::Good : Mark::Warning};

  if (filesBusy_) files.mark = Mark::Working, files.detail = filesProgress_;
  else if (files_.state != FilesResult::State::Done) files.detail = L"Not checked yet";
  else if (filesFine) files.mark = Mark::Good, files.detail = files_.restored.empty() ? files_.text : L"Repaired. All " + std::to_wstring(files_.count) + L" program files are complete.";
  else files.mark = enoughToStart(files_) ? Mark::Warning : Mark::Bad, files.detail = std::to_wstring(files_.problems.size()) + (files_.problems.size() == 1 ? L" file has a problem" : L" files have a problem");

  switch (phase_) {
    case Phase::Starting: service.mark = Mark::Working, service.detail = L"Starting"; break;
    case Phase::Restarting: service.mark = Mark::Working, service.detail = L"Starting again"; break;
    case Phase::Running: service.mark = Mark::Good, service.detail = L"Running"; break;
    case Phase::Stopped: service.mark = Mark::Bad, service.detail = L"Stopped"; break;
    case Phase::Ending: service.detail = L"Closing"; break;
    default: break;
  }
  if (alive) {
    const std::wstring where = openedIn_ ? std::wstring(L" in ") + browserName(*openedIn_) : std::wstring();
    switch (board_) {
      case Board::None: dashboard.detail = L"Not opened yet"; break;
      case Board::Opening: dashboard.mark = Mark::Working, dashboard.detail = L"Opening" + where; break;
      case Board::Open: dashboard.mark = Mark::Good, dashboard.detail = L"Open" + where; break;
      case Board::Closed: dashboard.mark = Mark::Warning, dashboard.detail = L"Closed"; break;
      case Board::Failed: dashboard.mark = Mark::Warning, dashboard.detail = L"Not open"; break;
    }
  }
  v.rows = {folder, files, service, dashboard, key};
  if (!alive) v.disabled = {kOpen, kEmergency};
  if (filesBusy_ || phase_ == Phase::Starting || phase_ == Phase::Restarting) v.disabled.push_back(kRepair);

  switch (phase_) {
    case Phase::Ending:
      v.headline = L"Closing EightMax Workbench";
      v.body = L"Play is stopped. This takes a moment.";
      v.disabled = v.main;
      return v;
    case Phase::FilesBad: return filesBadView(std::move(v));
    case Phase::Stopped: return stoppedView(std::move(v));
    case Phase::Running: return runningView(std::move(v));
    default: break;
  }
  if (startedAgain_) {
    v.tone = Tone::Warning;
    v.headline = L"The poker service stopped and is being started again";
    v.body = L"It ended unexpectedly, so play has stopped. Hands that were finished are saved. Please wait a moment.";
  } else if (phase_ == Phase::Files) {
    v.headline = L"Checking the program files";
    v.body = L"This makes sure that nothing is missing or changed. It takes a few seconds.";
  } else {
    v.headline = L"Starting the poker service";
    v.body = slow_ ? L"This takes longer than usual. Windows may be checking the program files for viruses. Please wait." : L"The dashboard opens by itself when everything is ready.";
  }
  return v;
}

View Controller::filesBadView(View v) const {
  v.tone = Tone::Bad;
  if (files_.antivirus) {
    const auto hit = std::find_if(files_.problems.begin(), files_.problems.end(), [](const Problem& p) { return p.cause == Cause::Antivirus; });
    const bool gone = hit == files_.problems.end() || hit->trouble == Trouble::RemovedAgain;
    v.headline = gone ? L"Windows Security probably removed a program file" : L"Windows Security probably blocks a program file";
    v.body = L"It concerns " + (hit == files_.problems.end() ? L"a program file" : niceName(hit->path)) + (gone ? L". The file was restored, but it was taken away again at once." : L".") + L" This is most likely a false alarm. To allow the file:\n\n" + kAllowSteps;
    v.extra = {kSecurity};
    v.primary = kSecurity;
    return v;
  }
  v.headline = files_.problems.size() == 1 ? L"A program file is missing or damaged" : L"Some program files are missing or damaged";
  v.body = files_.text;
  if (files_.problems.front().cause == Cause::None) v.body += L" Click Check & repair.";  // nothing has been tried yet
  v.extra = {kLogs};
  v.primary = kRepair;
  return v;
}

View Controller::runningView(View v) const {
  v.primary = kOpen;
  const bool filesBad = !files_.ok && files_.state == FilesResult::State::Done;
  if (filesBad && !enoughToStart(files_) && !filesBusy_ && !emergencyAsked_ && session_ != "emergency" && !closedInPlay_) return filesBadView(std::move(v));
  if (emergencyAsked_) {
    v.tone = Tone::Bad;
    v.headline = L"Emergency stop";
    v.body = L"Stopping all play now.";
  } else if (session_ == "emergency") {
    v.tone = Tone::Bad;
    v.headline = L"Emergency stop: all play has stopped";
    v.body = L"Nothing is played until you allow it again. To go on, open the dashboard and reset the emergency stop there.";
  } else if (closedInPlay_) {
    v.tone = Tone::Warning;
    v.headline = L"Play is paused because the dashboard was closed";
    v.body = L"Click Open dashboard to go on with this session, or Exit to end it.";
  } else if (board_ == Board::Failed) {
    v.tone = Tone::Warning;
    v.headline = L"The dashboard did not open";
    v.body = openedIn_ ? L"The browser did not show it in time. Click Open dashboard to try again. If that does not help, restart the PC." : L"Windows could not start a browser. Install or repair Microsoft Edge or Google Chrome, then click Open dashboard.";
  } else if (startedAgain_) {
    v.tone = Tone::Warning;
    v.headline = L"The poker service was started again";
    v.body = L"It had ended unexpectedly, so play has stopped. Hands that were finished are saved. You can start a new session in the dashboard.";
  } else if (board_ == Board::Closed) {
    v.headline = L"The dashboard is closed";
    v.body = L"Click Open dashboard to go on, or Exit to end the program.";
  } else if (board_ == Board::Opening) {
    v.headline = L"Opening the dashboard";
    v.body = L"It opens in a window of its own.";
  } else if (board_ == Board::None) {
    v.headline = L"Ready";
    v.body = L"Click Open dashboard to begin.";
  } else {
    v.tone = Tone::Good;
    v.headline = sessionText_.empty() ? L"Ready" : sessionText_;
    v.body = playing_ ? L"You can leave this window in the background. The PC stays awake during play." : L"You can leave this window in the background. Use the dashboard to play.";
  }
  if (filesBad && !emergencyAsked_ && v.tone != Tone::Bad) {
    v.tone = Tone::Warning;
    v.body += L"\n\n" + files_.text;
    if (files_.antivirus) v.body += L" To allow it, click Open Windows Security, then Protection history. After that, click Check & repair.", v.extra = {kSecurity};
    else if (files_.problems.front().cause == Cause::None) v.body += L" Click Check & repair.";
  }
  return v;
}

View Controller::stoppedView(View v) const {
  v.tone = Tone::Bad;
  v.extra = {kRetry, kLogs};
  v.primary = kRetry;
  switch (why_) {
    case Why::Emergency:
      v.headline = L"Emergency stop: all play has stopped";
      v.body = L"The poker service did not answer, so it was ended by force. Click Try again to start it again.";
      break;
    case Why::NotStarted:
      v.headline = L"Windows did not start the poker service";
      v.body = L"Windows reported: " + windowsError(startError_) + L"\n\nWindows Security or another antivirus program may have blocked it. Click Try again. If that does not help, open Windows Security and look under Protection history.";
      v.extra = {kRetry, kSecurity, kLogs};
      break;
    case Why::NeverReady:
      v.headline = L"The poker service did not start in time";
      v.body = L"It was ended after 40 seconds. The PC may be very busy. Close other programs, then click Try again.";
      break;
    case Why::Fatal:
      v.headline = L"The poker service cannot start";
      v.body = fatal_ + L"\n\nIt was started again " + std::to_wstring(kRestartsAllowed) + L" times without success. Click Try again. If that does not help, restart the PC.";
      break;
    case Why::Crashed:
      v.headline = L"The poker service keeps stopping";
      v.body = L"It was started again " + std::to_wstring(kRestartsAllowed) + L" times and stopped every time. Play has stopped, and hands that were finished are saved.\n\nClick Try again, or Check & repair to check the program files first. The log folder shows what happened.";
      break;
  }
  return v;
}
