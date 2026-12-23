#include "instance.h"

std::wstring instanceKey(const std::wstring& dataFolder) {
  std::wstring name = dataFolder;
  while (name.size() > 3 && name.back() == L'\\') name.pop_back();
  CharUpperBuffW(name.data(), static_cast<DWORD>(name.size()));
  Sha256 sha;
  sha.add(name.data(), name.size() * sizeof(wchar_t));
  Digest digest{};
  sha.finish(digest);
  return wide(hex(digest.data(), 8));
}

std::wstring windowClass(const std::wstring& key) { return L"EightMaxWorkbench." + key; }

UINT commandMessage() {
  static const UINT message = RegisterWindowMessageW(L"EightMaxWorkbench.Command");
  return message;
}

std::optional<Running> findRunning(const std::wstring& key) {
  Running found;
  found.window = FindWindowW(windowClass(key).c_str(), nullptr);
  if (!found.window) return std::nullopt;
  GetWindowThreadProcessId(found.window, &found.process);
  return found;
}

Answer ask(const Running& other, Command command, DWORD milliseconds, bool& silent) {
  AllowSetForegroundWindow(other.process);  // the user clicked here, but the other window shall come to the front
  DWORD_PTR answer = 0;
  SetLastError(0);
  const bool sent = SendMessageTimeoutW(other.window, commandMessage(), static_cast<WPARAM>(command), 0, SMTO_ABORTIFHUNG, milliseconds, &answer);
  silent = !sent && IsWindow(other.window);
  return static_cast<Answer>(static_cast<LRESULT>(answer));
}

bool Instance::take(DWORD milliseconds) {
  if (!mutex_) mutex_ = Handle(CreateMutexW(nullptr, FALSE, name_.c_str()));
  if (!mutex_) {  // it belongs to a copy running with administrator rights
    Sleep(milliseconds);
    return false;
  }
  const DWORD state = WaitForSingleObject(mutex_.get(), milliseconds);
  return state == WAIT_OBJECT_0 || state == WAIT_ABANDONED;
}
