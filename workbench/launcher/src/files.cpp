#include "files.h"

#include <zlib.h>

#include <algorithm>
#include <charconv>
#include <map>

#include "json.h"

namespace {

constexpr size_t kBlock = 256 * 1024;
constexpr DWORD kSecondLook = 1500;  // ms; long enough for a virus scanner to act on a new file

// ---- the list ----

/** Splits off the text before the next space. */
std::string_view word(std::string_view& line) {
  const size_t at = line.find(' ');
  const std::string_view out = line.substr(0, at);
  line = at == std::string_view::npos ? std::string_view() : line.substr(at + 1);
  return out;
}

bool number(std::string_view text, uint64_t& out) {
  if (text.empty() || text.size() > 18) return false;
  const auto [end, error] = std::from_chars(text.data(), text.data() + text.size(), out);
  return error == std::errc() && end == text.data() + text.size();
}

bool allowedPath(std::string_view path) {
  if (path.empty() || path.size() > 200) return false;
  while (true) {
    const size_t slash = path.find('/');
    const std::string_view part = path.substr(0, slash);
    if (part.empty() || part == "." || part == "..") return false;
    for (const char c : part) {
      const bool good = (c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || c == ' ' || c == '.' || c == '_' || c == '-';
      if (!good) return false;
    }
    if (slash == std::string_view::npos) return true;
    path.remove_prefix(slash + 1);
  }
}

// ---- one file ----

enum class Look { Good, Missing, Changed, Unreadable, Blocked, Stopped };

bool byAntivirus(DWORD error) { return error == ERROR_VIRUS_INFECTED || error == ERROR_VIRUS_DELETED; }
bool inUse(DWORD error) { return error == ERROR_SHARING_VIOLATION || error == ERROR_LOCK_VIOLATION || error == ERROR_USER_MAPPED_FILE; }

Look lookAt(const std::wstring& path, const FileEntry& want, const std::atomic<bool>& stop, DWORD& error) {
  Handle file;
  // A scanner may hold a file for a moment, so one refusal is not final.
  for (int attempt = 0; !file; attempt++) {
    file = Handle(CreateFileW(extended(path).c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, FILE_FLAG_SEQUENTIAL_SCAN, nullptr));
    if (file) break;
    error = GetLastError();
    if (stop) return Look::Stopped;
    if (error == ERROR_FILE_NOT_FOUND || error == ERROR_PATH_NOT_FOUND) return Look::Missing;
    if (byAntivirus(error)) return Look::Blocked;
    if (!inUse(error) || attempt == 5) return Look::Unreadable;
    Sleep(200);
  }
  LARGE_INTEGER size{};
  if (!GetFileSizeEx(file.get(), &size)) return error = GetLastError(), Look::Unreadable;
  if (static_cast<uint64_t>(size.QuadPart) != want.size) return Look::Changed;
  Sha256 sha;
  std::vector<unsigned char> block(kBlock);
  for (DWORD done = 1; done > 0;) {
    if (stop) return Look::Stopped;
    if (!ReadFile(file.get(), block.data(), static_cast<DWORD>(block.size()), &done, nullptr)) {
      error = GetLastError();
      return byAntivirus(error) ? Look::Blocked : Look::Unreadable;
    }
    sha.add(block.data(), done);
  }
  Digest digest;
  if (!sha.finish(digest)) return error = ERROR_INTERNAL_ERROR, Look::Unreadable;
  return digest == want.sha256 ? Look::Good : Look::Changed;
}

/** Windows marks downloaded files with this extra stream and then warns about each of them. */
void removeDownloadMark(const std::wstring& path) { DeleteFileW((extended(path) + L":Zone.Identifier").c_str()); }

// ---- repair.dat ----

class RepairFile {
 public:
  Cause open(const std::wstring& path) {
    file_ = Handle(CreateFileW(extended(path).c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr));
    if (!file_) {
      const DWORD error = GetLastError();
      return error == ERROR_FILE_NOT_FOUND || error == ERROR_PATH_NOT_FOUND ? Cause::NoRepairFile : byAntivirus(error) ? Cause::Antivirus : Cause::BadRepairFile;
    }
    std::string head(64, '\0');
    LARGE_INTEGER size{};
    if (!GetFileSizeEx(file_.get(), &size) || !readAt(0, head)) return Cause::BadRepairFile;
    static constexpr std::string_view magic = "EMWREP1\n";
    const size_t line = head.find('\n', magic.size());
    uint64_t length = 0;
    if (!head.starts_with(magic) || line == std::string::npos || !number(std::string_view(head).substr(magic.size(), line - magic.size()), length)) return Cause::BadRepairFile;
    if (length > 4 * 1024 * 1024) return Cause::BadRepairFile;
    std::string index(static_cast<size_t>(length), '\0');
    if (!readAt(line + 1, index) || index.size() != length) return Cause::BadRepairFile;
    blobs_ = line + 1 + length;
    size_ = static_cast<uint64_t>(size.QuadPart);
    // A damaged line only costs its own file: every restored file is compared with the list inside this program anyway.
    for (std::string_view rest = index; !rest.empty();) {
      const size_t end = rest.find('\n');
      std::string_view row = rest.substr(0, end);
      rest = end == std::string_view::npos ? std::string_view() : rest.substr(end + 1);
      word(row);
      Blob blob;
      uint64_t plain = 0;
      if (number(word(row), plain) && number(word(row), blob.offset) && number(word(row), blob.size)) blobByPath_[std::string(row)] = blob;
    }
    return Cause::None;
  }

  /** Unpacks one file into `out`. Nothing but the exact bytes of the list counts as success. */
  Cause unpack(const FileEntry& want, HANDLE out, const std::atomic<bool>& stop, DWORD& error) {
    const auto found = blobByPath_.find(want.path);
    if (found == blobByPath_.end()) return Cause::BadRepairFile;
    const Blob blob = found->second;
    if (blob.offset > size_ - blobs_ || blob.size > size_ - blobs_ - blob.offset) return Cause::BadRepairFile;

    z_stream z{};
    if (inflateInit(&z) != Z_OK) return Cause::Unknown;
    const struct Close {
      z_stream& z;
      ~Close() { inflateEnd(&z); }
    } close{z};
    std::string packed;
    std::vector<unsigned char> plain(kBlock);
    Sha256 sha;
    uint64_t from = blobs_ + blob.offset, left = blob.size, total = 0;
    for (int state = Z_OK; state != Z_STREAM_END;) {
      if (stop) return Cause::Unknown;
      if (z.avail_in == 0) {
        if (left == 0) return Cause::BadRepairFile;
        packed.assign(static_cast<size_t>(std::min<uint64_t>(left, kBlock)), '\0');
        if (!readAt(from, packed) || packed.empty()) return Cause::BadRepairFile;
        from += packed.size();
        left -= packed.size();
        z.next_in = reinterpret_cast<Bytef*>(packed.data());
        z.avail_in = static_cast<uInt>(packed.size());
      }
      z.next_out = plain.data();
      z.avail_out = static_cast<uInt>(plain.size());
      state = inflate(&z, Z_NO_FLUSH);
      if (state != Z_OK && state != Z_STREAM_END) return Cause::BadRepairFile;
      const DWORD size = static_cast<DWORD>(plain.size() - z.avail_out);
      total += size;
      if (total > want.size) return Cause::BadRepairFile;
      sha.add(plain.data(), size);
      DWORD done = 0;
      if (size && (!WriteFile(out, plain.data(), size, &done, nullptr) || done != size)) return error = GetLastError(), Cause::Unknown;
    }
    Digest digest;
    return sha.finish(digest) && total == want.size && digest == want.sha256 ? Cause::None : Cause::BadRepairFile;
  }

 private:
  struct Blob {
    uint64_t offset = 0, size = 0;
  };

  /** Fills `data` from this position; shortens it at the end of the file. */
  bool readAt(uint64_t at, std::string& data) {
    LARGE_INTEGER to;
    to.QuadPart = static_cast<LONGLONG>(at);
    DWORD done = 0;
    if (!SetFilePointerEx(file_.get(), to, nullptr, FILE_BEGIN) || !ReadFile(file_.get(), data.data(), static_cast<DWORD>(data.size()), &done, nullptr)) return false;
    data.resize(done);
    return true;
  }

  Handle file_;
  uint64_t size_ = 0, blobs_ = 0;
  std::map<std::string, Blob, std::less<>> blobByPath_;
};

// ---- restoring one file ----

Cause causeOf(DWORD error) {
  if (byAntivirus(error)) return Cause::Antivirus;
  if (inUse(error)) return Cause::InUse;
  switch (error) {
    case ERROR_DISK_FULL:
    case ERROR_HANDLE_DISK_FULL: return Cause::DiskFull;
    case ERROR_ACCESS_DENIED:
    case ERROR_WRITE_PROTECT:
    case ERROR_NETWORK_ACCESS_DENIED:
    case ERROR_PRIVILEGE_NOT_HELD:
    case ERROR_ACCESS_DISABLED_BY_POLICY: return Cause::NoPermission;
    default: return Cause::Unknown;
  }
}

constexpr wchar_t kNewFile[] = L".emw-new";

/** Half-written files of an attempt that was cut off, for example by switching the PC off. */
void removeLeftovers(const std::wstring& folder) {
  WIN32_FIND_DATAW found;
  const HANDLE search = FindFirstFileW(extended(join(folder, std::wstring(L"*") + kNewFile)).c_str(), &found);
  if (search == INVALID_HANDLE_VALUE) return;
  do {
    if (std::wstring_view(found.cFileName).ends_with(kNewFile) && !(found.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY)) DeleteFileW(extended(join(folder, found.cFileName)).c_str());
  } while (FindNextFileW(search, &found));
  FindClose(search);
}

Cause restore(const std::wstring& path, const FileEntry& want, RepairFile& source, const std::atomic<bool>& stop, DWORD& error) {
  const std::wstring folder = parentOf(path);
  if (!makeFolders(folder)) return error = GetLastError(), causeOf(error);
  removeLeftovers(folder);
  const std::wstring target = extended(path), fresh = target + L"." + wide(randomHex(4)) + kNewFile;
  {
    Handle out(CreateFileW(fresh.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, nullptr));
    if (!out) {
      error = GetLastError();
      // The protection against ransomware answers "not found" although the folder is there.
      return error == ERROR_FILE_NOT_FOUND || error == ERROR_PATH_NOT_FOUND ? Cause::NoPermission : causeOf(error);
    }
    Cause cause = source.unpack(want, out.get(), stop, error);
    if (cause == Cause::None && !FlushFileBuffers(out.get())) error = GetLastError(), cause = Cause::Unknown;
    if (cause != Cause::None) {
      out.reset();
      DeleteFileW(fresh.c_str());
      return cause == Cause::Unknown && error ? causeOf(error) : cause;
    }
  }
  for (int attempt = 0;; attempt++) {
    const DWORD attributes = GetFileAttributesW(target.c_str());
    if (attributes != INVALID_FILE_ATTRIBUTES && (attributes & FILE_ATTRIBUTE_READONLY)) SetFileAttributesW(target.c_str(), FILE_ATTRIBUTE_NORMAL);
    if (MoveFileExW(fresh.c_str(), target.c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) return Cause::None;
    error = GetLastError();
    if (attempt < 5 && !stop && (inUse(error) || error == ERROR_ACCESS_DENIED)) {
      Sleep(200);
      continue;
    }
    const bool vanished = !isFile(fresh);
    DeleteFileW(fresh.c_str());
    // This folder has just accepted a new file, so a refusal now means that the old file is busy.
    return vanished ? Cause::Antivirus : error == ERROR_ACCESS_DENIED ? Cause::InUse : causeOf(error);
  }
}

// ---- sentences ----

std::wstring sentence(std::wstring text) {
  if (!text.empty()) CharUpperBuffW(text.data(), 1);
  return text;
}

/** What the solver versions have learned. Setup and the portable ZIP hold these files only in repair.dat, or both would be twice as large, so they are missing
    at the first start. LATER in tools/pack.js is the same rule. */
bool unpackedLater(std::string_view path) { return path.starts_with("app/solver/live") && path.ends_with(".dat"); }

std::wstring counted(size_t n, const wchar_t* one, const wchar_t* many) { return std::to_wstring(n) + L" " + (n == 1 ? one : many); }

std::wstring describe(std::string_view path, Trouble trouble, Cause cause, DWORD error) {
  const std::wstring name = sentence(niceName(path));
  switch (trouble) {
    case Trouble::Missing: return name + L" is missing.";
    case Trouble::Changed: return name + L" is not the original file any more.";
    case Trouble::Unreadable: return name + L" cannot be read. " + windowsError(error);
    case Trouble::RemovedAgain: return name + L" was restored, but it disappeared or was blocked again. Windows Security probably removed it.";
    case Trouble::RepairFailed: break;
  }
  const std::wstring failed = name + L" could not be restored: ";
  switch (cause) {
    case Cause::NoRepairFile: return failed + L"the repair file (repair.dat) is not in the program folder.";
    case Cause::BadRepairFile: return failed + L"the repair file (repair.dat) is damaged.";
    case Cause::NoPermission: return failed + L"Windows does not allow changes in the program folder.";
    case Cause::DiskFull: return failed + L"there is not enough free space on the drive.";
    case Cause::InUse: return failed + L"another program is using it.";
    default: return failed + L"Windows reported a problem. " + windowsError(error);
  }
}

std::wstring summary(const FilesResult& r, bool repaired) {
  const std::wstring all = L"All " + std::to_wstring(r.count) + L" program files are complete";
  const size_t n = r.problems.size();
  if (n == 0) return r.restored.empty() ? all + L"." : counted(r.restored.size(), L"file was", L"files were") + L" restored. " + all + L" now.";
  if (r.antivirus) {
    const auto hit = std::find_if(r.problems.begin(), r.problems.end(), [](const Problem& p) { return p.cause == Cause::Antivirus; });
    const size_t hits = static_cast<size_t>(std::count_if(r.problems.begin(), r.problems.end(), [](const Problem& p) { return p.cause == Cause::Antivirus; }));
    return L"Windows Security probably removed " + (hits == 1 ? niceName(hit->path) : counted(hits, L"program file", L"program files")) +
           L". This is most likely a false alarm.";
  }
  const std::wstring files = std::to_wstring(n) + L" of " + std::to_wstring(r.count) + L" program files " + (n == 1 ? L"is" : L"are") + L" missing or changed";
  if (!repaired) return files + L".";
  switch (r.problems.front().cause) {
    case Cause::NoRepairFile: return files + L", and the repair file (repair.dat) is not there. Install EightMax Workbench again, or extract the whole ZIP file again.";
    case Cause::BadRepairFile: return files + L", and the repair file (repair.dat) is damaged. Install EightMax Workbench again, or extract the whole ZIP file again.";
    case Cause::NoPermission: return files + L", and Windows does not allow changes in the program folder. Move the whole folder to a place of your own, for example Documents, or install EightMax Workbench again.";
    case Cause::DiskFull: return files + L", and there is not enough free space on the drive to restore " + (n == 1 ? L"it" : L"them") + L". Delete files you do not need, then repair again.";
    case Cause::InUse: return files + L", and another program is using " + (n == 1 ? L"it" : L"them") + L". Restart the PC, then start EightMax Workbench again.";
    default: return files + L" and could not be restored. Restart the PC and try again. If that does not help, install EightMax Workbench again.";
  }
}

}  // namespace

bool parseManifest(std::string_view text, Manifest& out) {
  static constexpr std::string_view magic = "EMWMAN1 ";
  if (!text.starts_with(magic) || text.back() != '\n') return false;
  text.remove_prefix(magic.size());
  const auto line = [&text] {
    const size_t end = text.find('\n');
    const std::string_view row = text.substr(0, end);
    text.remove_prefix(end + 1);
    return row;
  };
  std::string_view head = line();
  out.build = word(head);
  uint64_t count = 0;
  if (out.build.size() != 16 || out.build.find_first_not_of("0123456789abcdef") != std::string::npos || !number(head, count) || count == 0 || count > 5000) return false;
  out.files.clear();
  while (!text.empty()) {
    std::string_view row = line();
    FileEntry entry;
    if (!parseDigest(word(row), entry.sha256) || !number(word(row), entry.size) || !allowedPath(row)) return false;
    entry.path = row;
    out.files.push_back(std::move(entry));
  }
  return out.files.size() == count;
}

bool embeddedManifest(Manifest& out) {
  const HRSRC found = FindResourceW(nullptr, MAKEINTRESOURCEW(101), MAKEINTRESOURCEW(10));  // 10 = RT_RCDATA
  const HGLOBAL loaded = found ? LoadResource(nullptr, found) : nullptr;
  const char* data = loaded ? static_cast<const char*>(LockResource(loaded)) : nullptr;
  return data && parseManifest({data, SizeofResource(nullptr, found)}, out);
}

std::wstring niceName(std::string_view path) {
  if (path == "app/solver/mwcli.exe") return L"the poker solver (mwcli.exe)";
  if (path == "app/solver/EightMax.exe") return L"the study program (EightMax.exe)";
  if (path == "app/runtime/node.exe") return L"the program runtime (node.exe)";
  if (path == "User Manual.pdf") return L"the manual (User Manual.pdf)";
  if (unpackedLater(path)) return L"the learned strategy (" + wide(path.substr(path.find_last_of('/') + 1)) + L")";
  return L"the file " + wide(path.substr(path.find_last_of('/') + 1));  // npos + 1 is 0: the whole path
}

bool enoughToStart(const FilesResult& result) {
  static constexpr std::string_view notNeeded[] = {"app/solver/EightMax.exe", "app/solver/README.txt", "app/runtime/LICENSE", "app/runtime/PROVENANCE.json"};
  return std::none_of(result.problems.begin(), result.problems.end(), [](const Problem& p) {
    return p.path.starts_with("app/") && std::find(std::begin(notNeeded), std::end(notNeeded), p.path) == std::end(notNeeded);
  });
}

std::string filesJson(const FilesResult& r) {
  static constexpr const char* states[] = {"idle", "checking", "repairing", "done"};
  static constexpr const char* troubles[] = {"missing", "changed", "unreadable", "removed-again", "repair-failed"};
  // The message has a limit of 64 KiB, whatever happened to the folder. One entry never needs more than 2 KiB.
  constexpr size_t restoredLimit = 16 * 1024, problemsLimit = 56 * 1024;
  std::string out = std::string("{\"state\":\"") + states[static_cast<int>(r.state)] + "\",\"ok\":" + (r.ok ? "true" : "false") + ",\"count\":" + std::to_string(r.count) + ",\"at\":" + std::to_string(r.at) + ",\"restored\":[";
  for (size_t i = 0; i < r.restored.size() && out.size() < restoredLimit; i++) out += (i ? "," : "") + jsonText(r.restored[i]);
  out += "],\"problems\":[";
  for (size_t i = 0; i < r.problems.size() && out.size() < problemsLimit; i++) {
    const Problem& p = r.problems[i];
    out += std::string(i ? "," : "") + "{\"path\":" + jsonText(p.path) + ",\"problem\":\"" + troubles[static_cast<int>(p.trouble)] + "\",\"text\":" + jsonText(p.text) + "}";
  }
  return out + "],\"antivirus\":" + (r.antivirus ? "true" : "false") + ",\"text\":" + jsonText(r.text) + "}";
}

FilesResult FileKeeper::run(bool repair, const std::atomic<bool>& stop, const Progress& progress) const {
  FilesResult r;
  r.count = manifest_.files.size();
  ULONGLONG told = 0;
  const auto tell = [&](FilesResult::State state, bool always, std::wstring text) {
    const ULONGLONG now = GetTickCount64();
    if (!progress || (!always && now - told < 150)) return;
    told = now;
    r.state = state;
    r.at = unixMilliseconds();
    r.text = std::move(text);
    progress(r);
  };
  const auto stopped = [&] {
    r.state = FilesResult::State::Idle;
    r.text = L"The check was stopped.";
    return r;
  };

  struct Bad {
    const FileEntry* entry;
    Look look;
    DWORD error;
  };
  std::vector<Bad> bad;
  for (size_t i = 0; i < manifest_.files.size(); i++) {
    const FileEntry& entry = manifest_.files[i];
    tell(FilesResult::State::Checking, i == 0, L"Checking program files: " + std::to_wstring(i + 1) + L" of " + std::to_wstring(r.count) + L".");
    DWORD error = 0;
    const std::wstring path = join(root_, wide(entry.path));
    const Look look = lookAt(path, entry, stop, error);
    if (look == Look::Stopped || stop) return stopped();
    if (look != Look::Good) bad.push_back({&entry, look, error});
    else if (repair) removeDownloadMark(path);
  }

  const auto report = [&r](const FileEntry& entry, Trouble trouble, Cause cause, DWORD error) {
    r.problems.push_back({entry.path, trouble, cause, describe(entry.path, trouble, cause, error)});
    if (cause == Cause::Antivirus) r.antivirus = true;
    note(L"File problem: " + wide(entry.path) + L": " + r.problems.back().text);
  };

  if (!repair) {
    for (const Bad& b : bad) {
      const Trouble trouble = b.look == Look::Missing ? Trouble::Missing : b.look == Look::Changed ? Trouble::Changed : Trouble::Unreadable;
      report(*b.entry, trouble, b.look == Look::Blocked ? Cause::Antivirus : Cause::None, b.error);
    }
  } else {
    // Nothing is wrong when only these are missing: it is the first start.
    const bool first = std::all_of(bad.begin(), bad.end(), [](const Bad& b) { return b.look == Look::Missing && unpackedLater(b.entry->path); });
    const std::wstring archive = join(root_, L"repair.dat");
    removeDownloadMark(exe_);
    removeDownloadMark(archive);
    if (!bad.empty()) {
      RepairFile source;
      const Cause noSource = source.open(archive);
      std::vector<const FileEntry*> restored;
      for (size_t i = 0; i < bad.size(); i++) {
        const FileEntry& entry = *bad[i].entry;
        note((first ? L"Unpacking for the first start: " : L"Restoring ") + wide(entry.path));
        tell(FilesResult::State::Repairing, true, (first ? L"Unpacking what the solver has learned: " : L"Restoring program files: ") + std::to_wstring(i + 1) + L" of " + std::to_wstring(bad.size()) + L".");
        DWORD error = 0;
        const Cause cause = noSource != Cause::None ? noSource : restore(join(root_, wide(entry.path)), entry, source, stop, error);
        if (stop) return stopped();
        if (cause == Cause::None) restored.push_back(&entry);
        else report(entry, cause == Cause::Antivirus ? Trouble::RemovedAgain : Trouble::RepairFailed, cause, error);
      }
      if (!restored.empty()) {
        tell(FilesResult::State::Repairing, true, first ? L"Making sure that these files stay in place." : L"Making sure the restored files stay in place.");
        for (DWORD waited = 0; waited < kSecondLook; waited += 50) {
          if (stop) return stopped();
          Sleep(50);
        }
      }
      for (const FileEntry* entry : restored) {
        DWORD error = 0;
        const Look look = lookAt(join(root_, wide(entry->path)), *entry, stop, error);
        if (look == Look::Stopped) return stopped();
        if (look == Look::Good) {
          if (!first) r.restored.push_back(entry->path);  // nothing was repaired
        } else report(*entry, Trouble::RemovedAgain, Cause::Antivirus, error);
      }
    }
  }
  r.state = FilesResult::State::Done;
  r.ok = r.problems.empty();
  r.at = unixMilliseconds();
  r.text = summary(r, repair);
  return r;
}
