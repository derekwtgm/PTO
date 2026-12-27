// EightMax 5.41, live solver: the file with the learned strategy (live541.dat) and how it is asked.
//   "EM541S3\n"  number of situations, bytes of shares, number of pages, number of rows | which page holds situations 0 to 143, 144 to 287 ... (-1: none of them was learned) | the pages: which rows hold its 12 dozens (-1 again) |
//   the rows: position of the shares of each of 12 situations (-1: no answer; one that was hardly ever met, or for which there was no room, has the position of a similar one with the same choices) |
//   the four tables with the strength of all hands on flops and turns | shares: for each group one byte (0..250) for each choice but check/call, which has the rest |
//   who wins before the flop (169 x 1,326 numbers of 16 bits: wins; the same: shares the pot), see equity.cpp
#pragma once
#include <cstdio>
#include <string>
#include "prizes541.hpp"
#ifdef _WIN32
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#undef FAR
#undef far
#undef near
#undef small
#else
#include <fcntl.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <unistd.h>
#endif
namespace em541 {

constexpr char MAGIC[8] = { 'E', 'M', '5', '4', '1', 'S', '3', '\n' };
constexpr size_t EQUITY_BYTES = size_t(CLASSES) * COMBOS * 4;
constexpr size_t TABLE_BYTES = size_t(FLOP_SETS) * 2 + size_t(TURN_SETS) * 2 + size_t(FLOPS) * LINE + size_t(TURNS) * LINE;
constexpr int ROW = 12, PAGE = 144, PAGES = (SITUATIONS + PAGE - 1) / PAGE;      // many situations are never met, and many borrow alike: equal pages and equal rows are stored once
inline int width(uint8_t mask) { return bits(mask) - 1; }      // bytes for one group

struct Policy {
  const uint8_t* data = nullptr; size_t size = 0; const int32_t *page = nullptr, *paper = nullptr, *row = nullptr; const uint8_t* body = nullptr; uint32_t bytes = 0; Strengths strength; const uint16_t* wins = nullptr;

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
    uint32_t head[4]; if (size < 24 || std::memcmp(data, MAGIC, 8)) return false;
    std::memcpy(head, data + 8, 16); const size_t first = 24 + size_t(PAGES) * 4, rows = first + size_t(head[2]) * (PAGE / ROW) * 4, tables = rows + size_t(head[3]) * ROW * 4, at = tables + TABLE_BYTES;
    const size_t end = at + size_t(head[1]), last = (end + 1) & ~size_t(1);
    if (head[0] != uint32_t(SITUATIONS) || (size != end && size != last + EQUITY_BYTES)) return false;
    wins = size == end ? nullptr : reinterpret_cast<const uint16_t*>(data + last);
    page = reinterpret_cast<const int32_t*>(data + 24); paper = reinterpret_cast<const int32_t*>(data + first); row = reinterpret_cast<const int32_t*>(data + rows); bytes = head[1]; body = data + at; const uint8_t* x = data + tables;
    strength.flopRow = reinterpret_cast<const uint16_t*>(x); x += size_t(FLOP_SETS) * 2; strength.turnRow = reinterpret_cast<const uint16_t*>(x); x += size_t(TURN_SETS) * 2; strength.flop = x; x += size_t(FLOPS) * LINE; strength.turn = x;
    return true;
  }

  /** Before the flop: how often the hand x y wins against each other hand when all cards are dealt, and how often it shares the pot. Exact. out: win, share for each of the 1,326 hands. */
  bool chances(int x, int y, float (*out)[2]) const {
    if (!wins) return false; const int kind = T.pre[T.combo[x][y]]; static const std::array<std::array<uint8_t, 2>, CLASSES> first = [] { std::array<std::array<uint8_t, 2>, CLASSES> f{}; for (int k = COMBOS - 1; k >= 0; k--) f[T.pre[k]] = { T.first[k], T.second[k] }; return f; }();
    const int a = first[size_t(kind)][0], b = first[size_t(kind)][1]; if ((x >> 2) != (a >> 2)) std::swap(x, y);
    int to[4] = { -1, -1, -1, -1 }; to[x & 3] = a & 3; if ((y & 3) != (x & 3)) to[y & 3] = b & 3; bool used[4] = {}; for (int s : to) if (s >= 0) used[s] = true;      // rename the suits so that our hand becomes the stored one
    for (int s = 0, f = 0; s < 4; s++) if (to[s] < 0) { while (used[f]) f++; to[s] = f; used[f] = true; }
    const uint16_t *w = wins + size_t(kind) * COMBOS, *e = w + size_t(CLASSES) * COMBOS;
    for (int k = 0; k < COMBOS; k++) { const int c = T.first[k], d = T.second[k], m = T.combo[(c & ~3) | to[c & 3]][(d & ~3) | to[d & 3]]; out[k][0] = float(w[m]) / 65535; out[k][1] = float(e[m]) / 65535; }
    return true;
  }

  /** Which part of each group folds in one situation, all groups at once; -1 where nothing was learned. again: which part raises. */
  void folds(int situation, int groups, float* out, float* again) const {
    const int32_t k = page[situation / PAGE], l = k < 0 ? -1 : paper[size_t(k) * (PAGE / ROW) + size_t(situation % PAGE / ROW)], at = l < 0 ? -1 : row[size_t(l) * ROW + size_t(situation % ROW)]; if (at < 0) { std::fill(out, out + groups, -1.f); return; }
    const uint8_t mask = choices(situation), *q = body + size_t(at); const size_t w = size_t(width(mask)), from = mask >> FOLD & 1;
    for (int g = 0; g < groups; g++, q += w) { if (q[0] == 255) { out[g] = -1; continue; } out[g] = from ? float(q[0]) * .004f : 0; int up = 0; for (size_t i = from; i < w; i++) up += q[i]; again[g] = float(up) * .004f; }
  }
  /** The learned shares of one group in one situation (the choices are those of choices(situation)). False when it was never learned. */
  bool shares(int situation, int group, float* p) const {
    const int32_t k = page[situation / PAGE], l = k < 0 ? -1 : paper[size_t(k) * (PAGE / ROW) + size_t(situation % PAGE / ROW)], at = l < 0 ? -1 : row[size_t(l) * ROW + size_t(situation % ROW)]; if (at < 0 || group == 255) return false;
    const uint8_t mask = choices(situation), *q = body + size_t(at) + size_t(group) * size_t(width(mask)); if (q[0] == 255) return false;
    int left = 250; for (int a = 0; a < ACTIONS; a++) if (a != CALL) { p[a] = 0; if (mask >> a & 1) { p[a] = float(*q) * .004f; left -= *q++; } }
    p[CALL] = float(left) * .004f; return true;
  }
};

}   // namespace em541
