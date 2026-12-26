// Checks the program's own files against the list inside this program and restores them from repair.dat (SPEC.md section 7).
#pragma once
#include <functional>

#include "base.h"

struct FileEntry {
  Digest sha256{};
  uint64_t size = 0;
  std::string path;  // forward slashes, relative to the program folder
};

struct Manifest {
  std::string build;
  std::vector<FileEntry> files;
};

/** Strict: one odd character and the whole list is refused. */
bool parseManifest(std::string_view text, Manifest& out);
/** The list the build put into this program (RCDATA 101). */
bool embeddedManifest(Manifest& out);

enum class Trouble { Missing, Changed, Unreadable, RemovedAgain, RepairFailed };
/** Why a file could not be restored; decides what the user is told to do. */
enum class Cause { None, NoRepairFile, BadRepairFile, NoPermission, DiskFull, InUse, Antivirus, Unknown };

struct Problem {
  std::string path;
  Trouble trouble = Trouble::Missing;
  Cause cause = Cause::None;
  std::wstring text;
};

struct FilesResult {
  enum class State { Idle, Checking, Repairing, Done };
  State state = State::Idle;
  bool ok = false;
  size_t count = 0;
  int64_t at = 0;
  std::vector<std::string> restored;  // not the files that are unpacked at the first start
  std::vector<Problem> problems;
  bool antivirus = false;
  std::wstring text;  // only facts and what no button can do: window and dashboard add which of their buttons helps
};

/** The <files result> of SPEC.md section 3. Always far below the 64 KiB of one message. */
std::string filesJson(const FilesResult& result);
/** False when a file is missing without which nothing can be played. The manual or a licence text does not stop a start. */
bool enoughToStart(const FilesResult& result);
/** "the poker solver (mwcli.exe)" */
std::wstring niceName(std::string_view path);

class FileKeeper {
 public:
  using Progress = std::function<void(const FilesResult&)>;
  FileKeeper(std::wstring programFolder, std::wstring ownExe, const Manifest& manifest) : root_(std::move(programFolder)), exe_(std::move(ownExe)), manifest_(manifest) {}

  /** Checks every file, and with `repair` restores what is missing or changed. Slow: never call it on the window thread. */
  FilesResult run(bool repair, const std::atomic<bool>& stop, const Progress& progress = nullptr) const;

 private:
  std::wstring root_, exe_;
  const Manifest& manifest_;
};
