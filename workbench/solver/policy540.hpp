// EightMax 5.40, live solver: the file with the learned strategy (live540.dat) and how it is asked.
//   "EM540S1\n"  number of situations, number of groups  | position of each situation (-1: not learned) | flop table | 4 bytes per group
#pragma once
#include <cstdio>
#include <string>
#include "game540.hpp"
#ifdef _WIN32
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#else
#include <fcntl.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <unistd.h>
#endif
namespace em540 {

constexpr char MAGIC[8] = { 'E', 'M', '5', '4', '0', 'S', '1', '\n' };
constexpr size_t FLOP_BYTES = 1755 * 663;

inline bool savePolicy(const std::string& name, const std::vector<int32_t>& index, const std::vector<uint8_t>& flop, const std::vector<uint8_t>& body) {
  FILE* f = std::fopen(name.c_str(), "wb"); if (!f) return false;
  const uint32_t head[2] = { uint32_t(index.size()), uint32_t(body.size() / 4) }; const uint8_t pad = 0;
  bool ok = std::fwrite(MAGIC, 1, 8, f) == 8 && std::fwrite(head, 4, 2, f) == 2 && std::fwrite(index.data(), 4, index.size(), f) == index.size() && std::fwrite(flop.data(), 1, flop.size(), f) == flop.size();
  for (size_t n = flop.size(); ok && n % 4; n++) ok = std::fwrite(&pad, 1, 1, f) == 1;
  ok = ok && std::fwrite(body.data(), 1, body.size(), f) == body.size();
  return std::fclose(f) == 0 && ok;
}

struct Policy {
  const uint8_t* data = nullptr; size_t size = 0; const int32_t* index = nullptr; const uint8_t* flop = nullptr; const uint8_t* body = nullptr; uint32_t groups_ = 0;

  /** Opens the file that lies beside the program, whatever the working folder is and however long or foreign its path. */
  bool beside(const char* name) {
#ifdef _WIN32
    std::wstring me(32768, L'\0'); const DWORD n = GetModuleFileNameW(nullptr, me.data(), DWORD(me.size())); if (!n || n >= me.size()) return false;
    me.resize(n); me.resize(me.find_last_of(L"\\/") + 1); me.append(name, name + std::strlen(name));
    if (me.size() >= MAX_PATH && me.compare(0, 4, L"\\\\?\\")) me.insert(0, L"\\\\?\\");
    return map(CreateFileW(me.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr));
#else
    char me[4096]; const ssize_t n = readlink("/proc/self/exe", me, sizeof me); if (n <= 0 || n >= ssize_t(sizeof me)) return false;
    std::string path(me, size_t(n)); path.resize(path.rfind('/') + 1); return open((path + name).c_str());
#endif
  }

  /** The file is mapped, not copied: ten processes share it, and only the parts in use are read. */
#ifdef _WIN32
  bool open(const char* name) { return map(CreateFileA(name, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr)); }
  bool map(HANDLE f) {
    if (f == INVALID_HANDLE_VALUE) return false;
    LARGE_INTEGER n; if (!GetFileSizeEx(f, &n)) return false;
    const HANDLE m = CreateFileMappingA(f, nullptr, PAGE_READONLY, 0, 0, nullptr); if (!m) return false;
    data = static_cast<const uint8_t*>(MapViewOfFile(m, FILE_MAP_READ, 0, 0, 0)); size = size_t(n.QuadPart); CloseHandle(m); CloseHandle(f);
    if (!data) return false;
#else
  bool open(const char* name) {
    const int f = ::open(name, O_RDONLY); if (f < 0) return false;
    struct stat st; if (fstat(f, &st)) return false;
    void* p = mmap(nullptr, size_t(st.st_size), PROT_READ, MAP_PRIVATE, f, 0); ::close(f); if (p == MAP_FAILED) return false;
    data = static_cast<const uint8_t*>(p); size = size_t(st.st_size);
#endif
    uint32_t head[2]; if (size < 16 || std::memcmp(data, MAGIC, 8)) return false;
    std::memcpy(head, data + 8, 8); const size_t flopAt = 16 + size_t(head[0]) * 4, bodyAt = flopAt + (FLOP_BYTES + 3) / 4 * 4;
    if (head[0] != uint32_t(SITUATIONS) || size != bodyAt + size_t(head[1]) * 4) return false;
    index = reinterpret_cast<const int32_t*>(data + 16); flop = data + flopAt; body = data + bodyAt; groups_ = head[1];
    return true;
  }

  /** The learned shares of one group for the legal choices, or false when it was never learned. */
  bool shares(int situation, int group, uint8_t mask, float* p) const {
    const int32_t at = index[situation]; if (at < 0 || group == 255 || uint32_t(at) + uint32_t(group) >= groups_) return false;
    const uint8_t* q = body + (size_t(at) + size_t(group)) * 4; if (q[0] == 255) return false;
    float x[ACTIONS]; x[FOLD] = q[0]; x[SMALL] = q[1]; x[BIG] = q[2]; x[ALLIN] = q[3]; x[CALL] = float(250 - q[0] - q[1] - q[2] - q[3]);
    float sum = 0; for (int a = 0; a < ACTIONS; a++) { if (!(mask >> a & 1)) x[a] = 0; sum += x[a]; }
    if (sum <= 0) return false;
    for (int a = 0; a < ACTIONS; a++) p[a] = x[a] / sum;
    return true;
  }
};

}   // namespace em540
