// One running launcher per user and data folder, and how a second start talks to the first.
#pragma once
#include "base.h"

/** Names everything that belongs to one data folder: 16 hex digits. */
std::wstring instanceKey(const std::wstring& dataFolder);
std::wstring windowClass(const std::wstring& key);

enum class Command : WPARAM { Show = 1, Quit = 2 };
enum class Answer : LRESULT { Nothing = 0, Done = 0x454d5701, Ending = 0x454d5702 };
UINT commandMessage();

struct Running {
  HWND window = nullptr;
  DWORD process = 0;
};
std::optional<Running> findRunning(const std::wstring& key);
/** `silent` becomes true when the other program did not answer in time. */
Answer ask(const Running& other, Command command, DWORD milliseconds, bool& silent);

class Instance {
 public:
  explicit Instance(const std::wstring& key) : name_(L"Local\\EightMaxWorkbench-" + key) {}
  /** True as soon as this process is the only one; waits at most this long for another one to end. */
  bool take(DWORD milliseconds);

 private:
  std::wstring name_;
  Handle mutex_;
};
