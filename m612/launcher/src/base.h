// Small building blocks shared by every part of the launcher: handles, text, paths, hashes, logs.
#pragma once
#include <windows.h>

#include <array>
#include <atomic>
#include <cstdint>
#include <mutex>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "version.h"

#define WIDEN2(text) L##text
#define WIDEN(text) WIDEN2(text)
inline constexpr wchar_t kAppName[] = WIDEN(APP_NAME);
inline constexpr wchar_t kExeName[] = WIDEN(APP_NAME) L".exe";

/** Owns one Windows handle and closes it. INVALID_HANDLE_VALUE counts as empty. */
class Handle {
 public:
  Handle() = default;
  explicit Handle(HANDLE h) : h_(h == INVALID_HANDLE_VALUE ? nullptr : h) {}
  Handle(Handle&& other) noexcept : h_(std::exchange(other.h_, nullptr)) {}
  Handle& operator=(Handle&& other) noexcept {
    if (this != &other) reset(std::exchange(other.h_, nullptr));
    return *this;
  }
  ~Handle() { reset(); }
  void reset(HANDLE h = nullptr) {
    if (h_) CloseHandle(h_);
    h_ = h;
  }
  HANDLE get() const { return h_; }
  HANDLE* out() {
    reset();
    return &h_;
  }
  explicit operator bool() const { return h_ != nullptr; }

 private:
  HANDLE h_ = nullptr;
};

// ---- text ----
std::string utf8(std::wstring_view text);
std::wstring wide(std::string_view text);  // invalid bytes become U+FFFD
bool validUtf8(std::string_view text);
/** Text from outside made safe to show: control characters and gaps become one space, at most `limit` characters. */
std::wstring oneLine(std::wstring_view text, size_t limit);
bool sameText(std::wstring_view a, std::wstring_view b);  // ignores upper and lower case
std::wstring windowsError(DWORD code);                    // the sentence Windows has for it, or "error 123"

// ---- paths ----
/** The full path of this program with its real names. Works for any length and never contains the \\?\ prefix. */
std::wstring modulePath();
std::wstring fullPath(const std::wstring& path);
/** The same path with its real names. A program can also be started through old 8.3 ones, like C:\Users\SOMEBO~1. */
std::wstring lengthened(const std::wstring& path);
/** The \\?\ form for file functions: no 260-character limit, no surprises from special names. */
std::wstring extended(const std::wstring& path);
/** Windows starts and opens nothing with a path of more than about 260 characters. For such paths the old 8.3 names, where the drive has them. */
std::wstring shortened(const std::wstring& path);
/** The form in which CreateProcess finds this program, also when shortening was not possible. */
std::wstring startable(const std::wstring& path);
std::wstring join(const std::wstring& folder, std::wstring_view relative);  // accepts forward slashes
std::wstring parentOf(const std::wstring& path);
bool isFile(const std::wstring& path);
bool isFolder(const std::wstring& path);
/** Creates the folder and every missing parent. */
bool makeFolders(const std::wstring& path);
/** Writes a small file under a temporary name first, so that a reader never sees half of it. */
bool writeWhole(const std::wstring& path, std::string_view data);
std::optional<std::string> readSmall(const std::wstring& path, size_t limit);
std::wstring knownFolder(const GUID& id);  // one of FOLDERID_..., empty when Windows does not know it
std::wstring localAppData();
std::wstring windowsFolder();

// ---- processes ----
/** Quotes one argument so that CommandLineToArgvW and the C runtime give back exactly the same text. */
std::wstring quoted(std::wstring_view argument);
/** Opens a folder, a document or an address the way a double-click does. May take seconds: not on the window thread. */
bool openWithWindows(const std::wstring& target);

// ---- registry ----
/** A text value, expanded and without quotation marks around it; empty when it is not there. */
std::wstring registryText(HKEY root, const std::wstring& key, const wchar_t* value);

// ---- hashes, random numbers, time ----
using Digest = std::array<unsigned char, 32>;
std::string hex(const unsigned char* data, size_t size);
bool parseDigest(std::string_view text, Digest& out);
class Sha256 {
 public:
  Sha256();
  ~Sha256();
  Sha256(const Sha256&) = delete;
  Sha256& operator=(const Sha256&) = delete;
  void add(const void* data, size_t size);
  bool finish(Digest& out);  // false when any step failed

 private:
  void* hash_ = nullptr;
  bool good_ = false;
};
std::string randomHex(size_t bytes);  // empty when Windows could not deliver random numbers
int64_t unixMilliseconds();
std::wstring localTime();  // 2026-12-22 21:05:07.123

// ---- logs ----
/** A text file that is moved aside once when it reaches the limit. Safe to use from several threads. */
class RotatingFile {
 public:
  RotatingFile(std::wstring path, uint64_t limit) : path_(std::move(path)), limit_(limit) {}
  void write(std::string_view data);

 private:
  bool open();
  std::mutex lock_;
  std::wstring path_;
  uint64_t limit_;
  Handle file_;
};

inline constexpr uint64_t kLogLimit = 2 * 1024 * 1024;
/** Every way to write this folder: with its real and its old 8.3 names, with single, doubled and forward slashes. */
std::vector<std::wstring> spellings(const std::wstring& folder);
/** People send logs to others, so the user's folder, which carries their name, becomes "~" in every way to write it. */
std::wstring withoutHome(std::wstring text);
/** From now on note() writes to launcher.log in this folder, but only if the folder is there. */
void openLog(const std::wstring& folder);
void note(std::wstring_view text);
