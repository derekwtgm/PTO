// The poker service (node.exe) as a child process: pipes, job object and the messages of SPEC.md section 3.
#pragma once
#include <condition_variable>
#include <deque>
#include <functional>
#include <memory>

#include "base.h"

struct ServiceEvent {
  enum class Kind { Started, StartFailed, Ready, Status, Request, Fatal, Ended };
  Kind kind = Kind::Status;
  unsigned run = 0;          // which start of the service this belongs to
  int port = 0;              // Ready
  std::string build;         // Ready
  std::string state;         // Status: a session state, or empty when it is an unknown one
  std::wstring text;         // Status, Fatal: safe to show
  int dashboards = 0;        // Status
  bool playing = false;      // Status
  std::string what;          // Request
  DWORD code = 0;            // StartFailed: Windows error; Ended: exit code
};

/** Turns one line from the service into an event. Everything unknown or malformed gives nothing. */
std::optional<ServiceEvent> readMessage(std::string_view line);

/** Cuts a stream into lines. A line longer than the limit is dropped as a whole. */
class LineCutter {
 public:
  explicit LineCutter(size_t limit) : limit_(limit) {}
  void feed(std::string_view data, const std::function<void(std::string_view)>& line);
  size_t dropped() const { return dropped_; }

 private:
  size_t limit_, dropped_ = 0;
  std::string rest_;
  bool skipping_ = false;
};

inline constexpr size_t kMessageLimit = 64 * 1024;

/** The environment for the service: ours without the settings that change how Node.js behaves. */
std::wstring serviceEnvironment();

class Service {
 public:
  using Sink = std::function<void(ServiceEvent)>;  // called from other threads
  Service(std::wstring exe, std::wstring script, std::wstring folder, std::shared_ptr<RotatingFile> log, Sink sink)
      : exe_(std::move(exe)), script_(std::move(script)), folder_(std::move(folder)), log_(std::move(log)), sink_(std::move(sink)) {}

  /** Starts a new process without waiting for it. `hello` is its first message. Returns the number of this run. */
  unsigned start(std::string hello);
  void send(std::string line);
  /** Closes the service's stdin: the second, unmistakable way to tell it to end. */
  void closeInput();
  /** Ends the service and every process it started, at once. */
  void kill();
  bool alive() const;  // from start() until Ended or StartFailed was reported
  bool waitForEnd(DWORD milliseconds) const;

 private:
  struct Run {
    unsigned number = 0;
    Handle job, process, input, over;
    std::atomic<bool> killed = false;
    std::mutex lock;
    std::condition_variable changed;
    std::deque<std::string> lines;
    bool closing = false;
  };
  void work(const std::shared_ptr<Run>& run) const;
  DWORD launch(Run& run, Handle& output, Handle& errors) const;

  std::wstring exe_, script_, folder_;
  std::shared_ptr<RotatingFile> log_;
  Sink sink_;
  std::shared_ptr<Run> run_;
  unsigned runs_ = 0;
};
