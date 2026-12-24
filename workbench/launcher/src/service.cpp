#include "service.h"

#include <algorithm>
#include <thread>

#include "json.h"

std::optional<ServiceEvent> readMessage(std::string_view line) {
  const std::optional<Json> message = parseJson(line);
  if (!message) return std::nullopt;
  const std::string kind = message->text("ev").value_or("");
  const auto shown = [&message](size_t limit) { return oneLine(wide(message->text("text").value_or("")), limit); };
  ServiceEvent e;
  if (kind == "ready") {
    const auto version = message->whole("v", 1, 1), port = message->whole("port", 1, 65535);
    if (!version || !port) return std::nullopt;
    e.kind = ServiceEvent::Kind::Ready;
    e.port = static_cast<int>(*port);
    e.build = message->text("build").value_or("").substr(0, 16);
    return e;
  }
  if (kind == "status") {
    static constexpr std::string_view states[] = {"idle", "checking", "running", "paused", "stopped", "emergency"};
    const auto state = message->text("state");
    const auto dashboards = message->whole("dashboards", 0, 1000);
    if (!state || !dashboards) return std::nullopt;
    e.kind = ServiceEvent::Kind::Status;
    if (std::find(std::begin(states), std::end(states), *state) != std::end(states)) e.state = *state;
    e.text = shown(200);
    e.dashboards = static_cast<int>(*dashboards);
    e.playing = message->yes("playing").value_or(false);
    return e;
  }
  if (kind == "request") {
    const auto what = message->text("what");
    if (!what) return std::nullopt;
    e.kind = ServiceEvent::Kind::Request;
    e.what = what->substr(0, 40);
    return e;
  }
  if (kind == "fatal") {
    e.kind = ServiceEvent::Kind::Fatal;
    e.text = shown(400);
    return e;
  }
  return std::nullopt;
}

void LineCutter::feed(std::string_view data, const std::function<void(std::string_view)>& line) {
  while (!data.empty()) {
    const size_t end = data.find('\n');
    const std::string_view part = data.substr(0, end);
    if (!skipping_ && rest_.size() + part.size() > limit_) {
      skipping_ = true;
      dropped_++;
      rest_.clear();
    }
    if (!skipping_) rest_ += part;
    if (end == std::string_view::npos) return;
    if (!skipping_ && !rest_.empty()) line(rest_);
    skipping_ = false;
    rest_.clear();
    data.remove_prefix(end + 1);
  }
}

std::wstring serviceEnvironment() {
  std::wstring out;
  wchar_t* const all = GetEnvironmentStringsW();
  for (const wchar_t* at = all; at && *at;) {
    const std::wstring_view entry(at);
    const std::wstring_view name = entry.substr(0, entry.find(L'=', 1));
    // OPENSSL_CONF, set by some database programs, can stop Node.js from starting at all.
    const bool removed = sameText(name.substr(0, 5), L"NODE_") || sameText(name, L"OPENSSL_CONF") || sameText(name, L"OPENSSL_MODULES");
    if (!removed) out.append(entry).push_back(L'\0');
    at += entry.size() + 1;
  }
  FreeEnvironmentStringsW(all);
  if (out.empty()) out.push_back(L'\0');
  out.push_back(L'\0');
  return out;
}

static DWORD lastError() {
  const DWORD error = GetLastError();
  return error ? error : ERROR_INTERNAL_ERROR;  // 0 would read as success
}

/** Creates the process inside the job with exactly three inherited handles. Returns 0 or the Windows error. */
DWORD Service::launch(Run& run, Handle& output, Handle& errors) const {
  JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
  limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
  if (!run.job || !SetInformationJobObject(run.job.get(), JobObjectExtendedLimitInformation, &limits, sizeof limits)) return lastError();

  SECURITY_ATTRIBUTES inherit{sizeof inherit, nullptr, TRUE};
  Handle inputEnd, outputEnd, errorEnd;
  if (!CreatePipe(inputEnd.out(), run.input.out(), &inherit, 0) || !CreatePipe(output.out(), outputEnd.out(), &inherit, 0) || !CreatePipe(errors.out(), errorEnd.out(), &inherit, 0)) return lastError();
  for (const HANDLE ours : {run.input.get(), output.get(), errors.get()}) SetHandleInformation(ours, HANDLE_FLAG_INHERIT, 0);

  HANDLE passed[] = {inputEnd.get(), outputEnd.get(), errorEnd.get()};
  SIZE_T size = 0;
  InitializeProcThreadAttributeList(nullptr, 1, 0, &size);
  std::vector<std::byte> memory(size);
  STARTUPINFOEXW startup{};
  startup.StartupInfo.cb = sizeof startup;
  startup.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
  startup.StartupInfo.hStdInput = passed[0];
  startup.StartupInfo.hStdOutput = passed[1];
  startup.StartupInfo.hStdError = passed[2];
  startup.lpAttributeList = reinterpret_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(memory.data());
  if (!InitializeProcThreadAttributeList(startup.lpAttributeList, 1, 0, &size)) return lastError();
  DWORD error = 0;
  if (!UpdateProcThreadAttribute(startup.lpAttributeList, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, passed, sizeof passed, nullptr, nullptr)) {
    error = lastError();
  } else {
    // The service finds its own files, and the solver it starts, from the path of its script: a short one helps it too.
    const std::wstring exe = shortened(exe_), script = shortened(script_), program = startable(exe);
    const std::wstring folder = folder_.size() < 240 ? folder_ : windowsFolder();  // Windows allows no longer working folder
    std::wstring command = quoted(exe) + L" " + quoted(script) + L" --launcher", environment = serviceEnvironment();
    PROCESS_INFORMATION made{};
    constexpr DWORD flags = CREATE_SUSPENDED | CREATE_NO_WINDOW | CREATE_UNICODE_ENVIRONMENT | EXTENDED_STARTUPINFO_PRESENT;
    if (!CreateProcessW(program.c_str(), command.data(), nullptr, nullptr, TRUE, flags, environment.data(), folder.c_str(), &startup.StartupInfo, &made)) {
      error = lastError();
    } else {
      const Handle thread(made.hThread);
      run.process = Handle(made.hProcess);
      // Suspended until it is in the job, so nothing it starts can escape.
      if (!AssignProcessToJobObject(run.job.get(), made.hProcess)) error = lastError();
      if (error || run.killed) TerminateProcess(made.hProcess, 1);
      ResumeThread(thread.get());
    }
  }
  DeleteProcThreadAttributeList(startup.lpAttributeList);
  return error;
}

void Service::work(const std::shared_ptr<Run>& run) const {
  Handle output, errors;
  ServiceEvent start;
  start.run = run->number;
  start.code = launch(*run, output, errors);
  start.kind = start.code ? ServiceEvent::Kind::StartFailed : ServiceEvent::Kind::Started;
  if (start.code) {
    run->process.reset();
    SetEvent(run->over.get());
    sink_(std::move(start));
    return;
  }
  log_->write("--- " + utf8(localTime()) + "  service started, process " + std::to_string(GetProcessId(run->process.get())) + "\r\n");
  sink_(std::move(start));

  std::thread writer([&run] {
    for (std::unique_lock guard(run->lock);;) {
      run->changed.wait(guard, [&run] { return run->closing || !run->lines.empty(); });
      if (run->lines.empty()) break;
      const std::string line = std::move(run->lines.front());
      run->lines.pop_front();
      guard.unlock();
      DWORD done = 0;
      WriteFile(run->input.get(), line.data(), static_cast<DWORD>(line.size()), &done, nullptr);  // fails when the service is gone; Ended follows
      guard.lock();
    }
    run->input.reset();
  });
  std::thread reader([this, &run, &output] {
    LineCutter cutter(kMessageLimit);
    size_t odd = 0;
    std::vector<char> block(kMessageLimit);
    for (DWORD done = 0; ReadFile(output.get(), block.data(), static_cast<DWORD>(block.size()), &done, nullptr) && done;) {
      cutter.feed({block.data(), done}, [&](std::string_view line) {
        if (auto e = readMessage(line)) {
          e->run = run->number;
          sink_(std::move(*e));
        } else if (odd++ < 5) {
          note(L"The service sent something that is no message: " + oneLine(wide(line.substr(0, 200)), 120));
        }
      });
    }
    if (odd > 5 || cutter.dropped()) note(L"Ignored from the service: " + std::to_wstring(odd) + L" unknown lines, " + std::to_wstring(cutter.dropped()) + L" lines that were too long.");
  });
  std::thread logger([this, &errors] {
    // Whole lines, so that no private name can hide between two blocks. Node.js itself also writes here when it fails.
    std::string rest;
    const auto keep = [this, &rest](size_t size) {
      if (size) log_->write(utf8(withoutHome(wide(std::string_view(rest).substr(0, size)))));
      rest.erase(0, size);
    };
    std::vector<char> block(16 * 1024);
    for (DWORD done = 0; ReadFile(errors.get(), block.data(), static_cast<DWORD>(block.size()), &done, nullptr) && done;) {
      rest.append(block.data(), done);
      const size_t end = rest.rfind('\n');
      if (end != std::string::npos) keep(end + 1);
      else if (rest.size() > 64 * 1024) keep(rest.size());
    }
    keep(rest.size());
  });

  WaitForSingleObject(run->process.get(), INFINITE);
  ServiceEvent end;
  end.kind = ServiceEvent::Kind::Ended;
  end.run = run->number;
  GetExitCodeProcess(run->process.get(), &end.code);
  TerminateJobObject(run->job.get(), 1);  // solver processes must not outlive the service, and would keep the pipes open
  {
    const std::lock_guard guard(run->lock);
    run->closing = true;
    run->lines.clear();
  }
  run->changed.notify_all();
  writer.join();
  reader.join();  // its last messages come before Ended
  logger.join();
  log_->write("--- " + utf8(localTime()) + "  service ended, code " + std::to_string(end.code) + "\r\n");
  SetEvent(run->over.get());
  sink_(std::move(end));
}

unsigned Service::start(std::string hello) {
  auto run = std::make_shared<Run>();
  run->number = ++runs_;
  run->job = Handle(CreateJobObjectW(nullptr, nullptr));
  run->over = Handle(CreateEventW(nullptr, TRUE, FALSE, nullptr));
  run->lines.push_back(std::move(hello) + "\n");
  run_ = run;
  // Not on the window thread: a virus scanner can hold CreateProcess for seconds.
  std::thread([this, run] { work(run); }).detach();
  return run->number;
}

void Service::send(std::string line) {
  if (!alive()) return;
  {
    const std::lock_guard guard(run_->lock);
    if (run_->closing || run_->lines.size() > 1000) return;
    run_->lines.push_back(std::move(line) + "\n");
  }
  run_->changed.notify_all();
}

void Service::closeInput() {
  if (!run_) return;
  {
    const std::lock_guard guard(run_->lock);
    run_->closing = true;
  }
  run_->changed.notify_all();
}

void Service::kill() {
  if (!run_) return;
  run_->killed = true;
  TerminateJobObject(run_->job.get(), 1);
}

bool Service::alive() const { return run_ && WaitForSingleObject(run_->over.get(), 0) == WAIT_TIMEOUT; }

bool Service::waitForEnd(DWORD milliseconds) const { return !run_ || WaitForSingleObject(run_->over.get(), milliseconds) == WAIT_OBJECT_0; }
