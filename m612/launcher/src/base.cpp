#include "base.h"

#include <bcrypt.h>
#include <objbase.h>
#include <shellapi.h>
#include <shlobj.h>

#include <algorithm>
#include <memory>

// ---- text ----

std::string utf8(std::wstring_view text) {
  if (text.empty()) return {};
  const int size = static_cast<int>(text.size());
  std::string out(static_cast<size_t>(WideCharToMultiByte(CP_UTF8, 0, text.data(), size, nullptr, 0, nullptr, nullptr)), '\0');
  WideCharToMultiByte(CP_UTF8, 0, text.data(), size, out.data(), static_cast<int>(out.size()), nullptr, nullptr);
  return out;
}

std::wstring wide(std::string_view text) {
  if (text.empty()) return {};
  const int size = static_cast<int>(text.size());
  std::wstring out(static_cast<size_t>(MultiByteToWideChar(CP_UTF8, 0, text.data(), size, nullptr, 0)), L'\0');
  MultiByteToWideChar(CP_UTF8, 0, text.data(), size, out.data(), static_cast<int>(out.size()));
  return out;
}

bool validUtf8(std::string_view text) {
  return text.empty() || MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, text.data(), static_cast<int>(text.size()), nullptr, 0) > 0;
}

std::wstring oneLine(std::wstring_view text, size_t limit) {
  std::wstring out;
  for (const wchar_t c : text) {
    // Direction marks could make a sentence read backwards; line separators would break the one line.
    const bool odd = c <= 0x20 || (c >= 0x7f && c < 0xa0) || (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202e) || (c >= 0x2060 && c <= 0x206f) || c == 0xfeff;
    if (!odd) out += c;
    else if (!out.empty() && out.back() != L' ') out += L' ';
    if (out.size() >= limit) {
      if (IS_HIGH_SURROGATE(out.back())) out.pop_back();
      break;
    }
  }
  while (!out.empty() && out.back() == L' ') out.pop_back();
  return out;
}

bool sameText(std::wstring_view a, std::wstring_view b) {
  return CompareStringOrdinal(a.data(), static_cast<int>(a.size()), b.data(), static_cast<int>(b.size()), TRUE) == CSTR_EQUAL;
}

std::wstring windowsError(DWORD code) {
  wchar_t text[512];
  const DWORD size = FormatMessageW(FORMAT_MESSAGE_FROM_SYSTEM | FORMAT_MESSAGE_IGNORE_INSERTS | FORMAT_MESSAGE_MAX_WIDTH_MASK, nullptr, code, 0, text, ARRAYSIZE(text), nullptr);
  const std::wstring number = L"error " + std::to_wstring(code), sentence = oneLine({text, size}, 300);
  return sentence.empty() ? number : sentence + L" (" + number + L")";
}

// ---- paths ----

static std::wstring withoutPrefix(std::wstring path) {
  if (path.starts_with(L"\\\\?\\UNC\\")) return L"\\\\" + path.substr(8);
  if (path.starts_with(L"\\\\?\\") && path.size() > 6 && path[5] == L':') return path.substr(4);
  return path;
}

/** Asks a function of Windows that writes a path, until its answer fits. Empty when it has none. */
template <class Ask>
static std::wstring wholePath(const Ask& ask) {
  for (std::wstring buffer(512, L'\0');; buffer.resize(buffer.size() * 2)) {
    const DWORD size = ask(buffer.data(), static_cast<DWORD>(buffer.size()));
    if (size < buffer.size()) return withoutPrefix(buffer.substr(0, size));
  }
}

static std::wstring orElse(std::wstring found, const std::wstring& other) { return found.empty() ? other : found; }

std::wstring modulePath() {
  return lengthened(wholePath([](wchar_t* to, DWORD size) { return GetModuleFileNameW(nullptr, to, size); }));
}

std::wstring fullPath(const std::wstring& path) {
  return orElse(wholePath([&](wchar_t* to, DWORD size) { return GetFullPathNameW(path.c_str(), size, to, nullptr); }), path);
}

std::wstring lengthened(const std::wstring& path) {
  for (const std::wstring& from : {path, extended(path)}) {  // beyond 260 characters Windows may know only the second one
    const std::wstring found = wholePath([&](wchar_t* to, DWORD size) { return GetLongPathNameW(from.c_str(), to, size); });
    if (!found.empty()) return found;
  }
  return path;
}

static std::wstring withOldNames(const std::wstring& path) {
  return orElse(wholePath([&](wchar_t* to, DWORD size) { return GetShortPathNameW(extended(path).c_str(), to, size); }), path);
}

std::wstring extended(const std::wstring& path) {
  if (path.starts_with(L"\\\\?\\") || path.starts_with(L"\\\\.\\")) return path;
  if (path.starts_with(L"\\\\")) return L"\\\\?\\UNC\\" + path.substr(2);
  if (path.size() > 2 && path[1] == L':' && path[2] == L'\\') return L"\\\\?\\" + path;
  return path;
}

constexpr size_t kLongPath = 240;  // below MAX_PATH, because Windows adds something here and there

std::wstring shortened(const std::wstring& path) { return path.size() < kLongPath ? path : withOldNames(path); }

std::wstring startable(const std::wstring& path) { return path.size() < kLongPath ? path : extended(path); }

std::wstring join(const std::wstring& folder, std::wstring_view relative) {
  std::wstring out = folder;
  if (!out.empty() && out.back() != L'\\') out += L'\\';
  for (const wchar_t c : relative) out += c == L'/' ? L'\\' : c;
  return out;
}

std::wstring parentOf(const std::wstring& path) {
  const size_t at = path.find_last_of(L'\\');
  if (at == std::wstring::npos) return {};
  return path.substr(0, at == 2 && path[1] == L':' ? 3 : at);  // keeps the backslash of C:\ .
}

bool isFile(const std::wstring& path) {
  const DWORD a = GetFileAttributesW(extended(path).c_str());
  return a != INVALID_FILE_ATTRIBUTES && !(a & FILE_ATTRIBUTE_DIRECTORY);
}

bool isFolder(const std::wstring& path) {
  const DWORD a = GetFileAttributesW(extended(path).c_str());
  return a != INVALID_FILE_ATTRIBUTES && (a & FILE_ATTRIBUTE_DIRECTORY);
}

bool makeFolders(const std::wstring& path) {
  if (isFolder(path)) return true;
  if (CreateDirectoryW(extended(path).c_str(), nullptr)) return true;
  const DWORD error = GetLastError();
  if (error == ERROR_ALREADY_EXISTS) return isFolder(path);
  const std::wstring parent = parentOf(path);
  if (error != ERROR_PATH_NOT_FOUND || parent.empty() || parent == path || !makeFolders(parent)) {
    SetLastError(error);
    return false;
  }
  return CreateDirectoryW(extended(path).c_str(), nullptr) || isFolder(path);
}

bool writeWhole(const std::wstring& path, std::string_view data) {
  const std::wstring target = extended(path), temporary = target + L"." + std::to_wstring(GetCurrentProcessId()) + L".tmp";
  {
    Handle file(CreateFileW(temporary.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr));
    DWORD done = 0;
    if (!file || !WriteFile(file.get(), data.data(), static_cast<DWORD>(data.size()), &done, nullptr) || done != data.size()) {
      const DWORD error = GetLastError();
      file.reset();
      DeleteFileW(temporary.c_str());
      SetLastError(error);
      return false;
    }
  }
  if (MoveFileExW(temporary.c_str(), target.c_str(), MOVEFILE_REPLACE_EXISTING)) return true;
  const DWORD error = GetLastError();
  DeleteFileW(temporary.c_str());
  SetLastError(error);
  return false;
}

std::optional<std::string> readSmall(const std::wstring& path, size_t limit) {
  Handle file(CreateFileW(extended(path).c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr));
  LARGE_INTEGER size{};
  if (!file || !GetFileSizeEx(file.get(), &size) || size.QuadPart < 0 || static_cast<uint64_t>(size.QuadPart) > limit) return std::nullopt;
  std::string data(static_cast<size_t>(size.QuadPart), '\0');
  DWORD done = 0;
  if (!data.empty() && (!ReadFile(file.get(), data.data(), static_cast<DWORD>(data.size()), &done, nullptr) || done != data.size())) return std::nullopt;
  return data;
}

std::wstring knownFolder(const GUID& id) {
  PWSTR found = nullptr;
  std::wstring out;
  if (SUCCEEDED(SHGetKnownFolderPath(id, KF_FLAG_DONT_VERIFY, nullptr, &found))) out = found;
  CoTaskMemFree(found);
  return out;
}

std::wstring localAppData() {
  std::wstring out = knownFolder(FOLDERID_LocalAppData);
  if (out.empty()) {
    wchar_t text[MAX_PATH];
    const DWORD size = GetEnvironmentVariableW(L"LOCALAPPDATA", text, ARRAYSIZE(text));
    if (size > 0 && size < ARRAYSIZE(text)) out = text;
  }
  while (out.size() > 3 && out.back() == L'\\') out.pop_back();
  return out;
}

std::wstring windowsFolder() {
  wchar_t text[MAX_PATH];
  const UINT size = GetSystemWindowsDirectoryW(text, ARRAYSIZE(text));
  return size > 0 && size < ARRAYSIZE(text) ? std::wstring(text) : L"C:\\Windows";
}

// ---- processes ----

std::wstring quoted(std::wstring_view argument) {
  if (!argument.empty() && argument.find_first_of(L" \t\n\v\"") == std::wstring_view::npos) return std::wstring(argument);
  std::wstring out = L"\"";
  size_t slashes = 0;
  for (const wchar_t c : argument) {
    if (c == L'\\') {
      slashes++;
      continue;
    }
    // Backslashes are only special in front of a quotation mark, where each of them must be doubled.
    out.append(c == L'"' ? slashes * 2 + 1 : slashes, L'\\');
    slashes = 0;
    out += c;
  }
  out.append(slashes * 2, L'\\');
  return out + L"\"";
}

bool openWithWindows(const std::wstring& target) {
  const HRESULT com = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE);
  const std::wstring file = shortened(target);
  SHELLEXECUTEINFOW info{};
  info.cbSize = sizeof info;
  info.fMask = SEE_MASK_NOASYNC | SEE_MASK_FLAG_NO_UI;  // the thread may end right after this call; we show our own messages
  info.lpFile = file.c_str();
  info.nShow = SW_SHOWNORMAL;
  const bool good = ShellExecuteExW(&info);
  if (!good) note(L"Windows could not open " + target.substr(0, target.find(L'#')) + L": " + windowsError(GetLastError()));
  if (SUCCEEDED(com)) CoUninitialize();
  return good;
}

// ---- registry ----

std::wstring registryText(HKEY root, const std::wstring& key, const wchar_t* value) {
  for (const DWORD view : {0, RRF_SUBKEY_WOW6432KEY}) {
    DWORD size = 0;
    if (RegGetValueW(root, key.c_str(), value, RRF_RT_REG_SZ | view, nullptr, nullptr, &size) != ERROR_SUCCESS || size > 64 * 1024) continue;
    size += 2 * sizeof(wchar_t);  // the expanded text can be a little longer than announced
    std::wstring text(size / sizeof(wchar_t), L'\0');
    if (RegGetValueW(root, key.c_str(), value, RRF_RT_REG_SZ | view, nullptr, text.data(), &size) != ERROR_SUCCESS) continue;
    text.resize(wcsnlen(text.c_str(), text.size()));
    if (text.size() >= 2 && text.front() == L'"' && text.back() == L'"') text = text.substr(1, text.size() - 2);
    if (!text.empty()) return text;
  }
  return {};
}

// ---- hashes, random numbers, time ----

std::string hex(const unsigned char* data, size_t size) {
  static constexpr char digits[] = "0123456789abcdef";
  std::string out;
  for (size_t i = 0; i < size; i++) {
    out += digits[data[i] >> 4];
    out += digits[data[i] & 15];
  }
  return out;
}

bool parseDigest(std::string_view text, Digest& out) {
  if (text.size() != out.size() * 2) return false;
  const auto digit = [](char c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : -1; };
  for (size_t i = 0; i < out.size(); i++) {
    const int high = digit(text[i * 2]), low = digit(text[i * 2 + 1]);
    if (high < 0 || low < 0) return false;
    out[i] = static_cast<unsigned char>(high * 16 + low);
  }
  return true;
}

static BCRYPT_ALG_HANDLE shaProvider() {
  static const BCRYPT_ALG_HANDLE provider = [] {
    BCRYPT_ALG_HANDLE h = nullptr;
    return BCRYPT_SUCCESS(BCryptOpenAlgorithmProvider(&h, BCRYPT_SHA256_ALGORITHM, nullptr, 0)) ? h : nullptr;
  }();
  return provider;
}

Sha256::Sha256() { good_ = shaProvider() && BCRYPT_SUCCESS(BCryptCreateHash(shaProvider(), &hash_, nullptr, 0, nullptr, 0, 0)); }

Sha256::~Sha256() {
  if (hash_) BCryptDestroyHash(hash_);
}

void Sha256::add(const void* data, size_t size) {
  if (good_ && size) good_ = BCRYPT_SUCCESS(BCryptHashData(hash_, static_cast<PUCHAR>(const_cast<void*>(data)), static_cast<ULONG>(size), 0));
}

bool Sha256::finish(Digest& out) {
  if (good_) good_ = BCRYPT_SUCCESS(BCryptFinishHash(hash_, out.data(), static_cast<ULONG>(out.size()), 0));
  return good_;
}

std::string randomHex(size_t bytes) {
  std::vector<unsigned char> data(bytes);
  if (!BCRYPT_SUCCESS(BCryptGenRandom(nullptr, data.data(), static_cast<ULONG>(bytes), BCRYPT_USE_SYSTEM_PREFERRED_RNG))) return {};
  return hex(data.data(), bytes);
}

int64_t unixMilliseconds() {
  FILETIME now;
  GetSystemTimeAsFileTime(&now);
  const int64_t ticks = static_cast<int64_t>((static_cast<uint64_t>(now.dwHighDateTime) << 32) | now.dwLowDateTime);
  return (ticks - 116444736000000000LL) / 10000;
}

std::wstring localTime() {
  SYSTEMTIME t;
  GetLocalTime(&t);
  wchar_t text[40];
  wsprintfW(text, L"%04u-%02u-%02u %02u:%02u:%02u.%03u", t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond, t.wMilliseconds);
  return text;
}

// ---- logs ----

bool RotatingFile::open() {
  if (!file_) file_ = Handle(CreateFileW(extended(path_).c_str(), FILE_APPEND_DATA | SYNCHRONIZE, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr));
  return static_cast<bool>(file_);
}

void RotatingFile::write(std::string_view data) {
  const std::lock_guard guard(lock_);
  // A flood of output must not fill the disk: one block never exceeds the limit either.
  if (data.size() > limit_) data = data.substr(data.size() - static_cast<size_t>(limit_));
  LARGE_INTEGER size{};
  if (!open() || !GetFileSizeEx(file_.get(), &size)) return;
  if (static_cast<uint64_t>(size.QuadPart) + data.size() > limit_) {
    file_.reset();
    const std::wstring now = extended(path_);
    std::wstring old = now;
    const size_t dot = old.find_last_of(L'.');
    old.insert(dot == std::wstring::npos ? old.size() : dot, L".old");
    // Someone may hold the old copy open. Then the limit matters more than the old lines.
    if (!MoveFileExW(now.c_str(), old.c_str(), MOVEFILE_REPLACE_EXISTING)) Handle(CreateFileW(now.c_str(), GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, TRUNCATE_EXISTING, 0, nullptr));
    if (!open()) return;
  }
  DWORD done = 0;
  WriteFile(file_.get(), data.data(), static_cast<DWORD>(data.size()), &done, nullptr);
}

std::vector<std::wstring> spellings(const std::wstring& folder) {
  std::vector<std::wstring> out;
  for (std::wstring name : {folder, lengthened(folder), withOldNames(folder)}) {
    while (!name.empty() && name.back() == L'\\') name.pop_back();
    if (name.size() <= 3 || std::find_if(out.begin(), out.end(), [&](const std::wstring& o) { return sameText(o, name); }) != out.end()) continue;
    for (const wchar_t* slash : {L"\\", L"\\\\", L"/"}) {
      std::wstring& form = out.emplace_back();
      for (const wchar_t c : name) form += c == L'\\' ? std::wstring(slash) : std::wstring(1, c);
    }
  }
  return out;
}

std::wstring withoutHome(std::wstring text) {
  static const std::vector<std::wstring> forms = spellings(knownFolder(FOLDERID_Profile));
  for (const std::wstring& form : forms) {
    for (int at; (at = FindStringOrdinal(FIND_FROMSTART, text.data(), static_cast<int>(text.size()), form.data(), static_cast<int>(form.size()), TRUE)) >= 0;) text.replace(static_cast<size_t>(at), form.size(), L"~");
  }
  return text;
}

static std::unique_ptr<RotatingFile> g_log;

void openLog(const std::wstring& folder) {
  if (isFolder(folder)) g_log = std::make_unique<RotatingFile>(join(folder, L"launcher.log"), kLogLimit);
}

void note(std::wstring_view text) {
  if (g_log) g_log->write(utf8(localTime() + L"  " + withoutHome(std::wstring(text))) + "\r\n");
}
