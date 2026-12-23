// Checks the building blocks of the launcher from the inside: unit.exe <scratch folder>. Prints what failed; the exit
// code is the number of failures. Started by its own Service object it plays the child process, see child().
#include <windows.h>
#include <shellapi.h>

#include <algorithm>
#include <cstdio>
#include <functional>
#include <random>
#include <thread>

#include "../../launcher/src/files.h"
#include "../../launcher/src/json.h"
#include "../../launcher/src/service.h"

static int checks = 0, failures = 0;
static std::string group;

static void check(bool good, const std::string& what) {
  checks++;
  if (good) return;
  failures++;
  printf("FAIL %s: %s\n", group.c_str(), what.c_str());
}

template <class A, class B>
static void same(const A& got, const B& want, const std::string& what) {
  check(got == want, what);
}

static std::string readAll(HANDLE from) {
  std::string out(4096, '\0');
  DWORD done = 0;
  size_t have = 0;
  while (have < out.size() && ReadFile(from, out.data() + have, static_cast<DWORD>(out.size() - have), &done, nullptr) && done) {
    have += done;
    if (out.find('\n') < have) break;
  }
  return out.substr(0, have);
}

/** Tells the parent what this process got: the hello line, its folder, its environment, and whether foreign handles came along. */
static int child() {
  const std::string hello = readAll(GetStdHandle(STD_INPUT_HANDLE));
  wchar_t text[600] = L"", folder[600] = L"";
  GetEnvironmentVariableW(L"UNIT_SECRET_HANDLE", text, 600);
  const HANDLE foreign = reinterpret_cast<HANDLE>(static_cast<intptr_t>(_wtoi64(text)));
  FILE_ID_INFO id{};
  const bool leaked = GetFileType(foreign) == FILE_TYPE_DISK && GetFileInformationByHandleEx(foreign, FileIdInfo, &id, sizeof id);
  GetCurrentDirectoryW(600, folder);
  const bool node = GetEnvironmentVariableW(L"NODE_OPTIONS", text, 600) || GetEnvironmentVariableW(L"node_path", text, 600) || GetEnvironmentVariableW(L"OPENSSL_CONF", text, 600), kept = GetEnvironmentVariableW(L"UNIT_KEPT", text, 600);
  const std::string answer = "{\"ev\":\"fatal\",\"text\":\"" + std::to_string(hello.size()) + (leaked ? " leaked" : " clean") + (node ? " node" : " free") + (kept ? " kept" : " lost") + "\"}\n{\"ev\":\"request\",\"what\":" + jsonText(std::wstring(folder).substr(0, 30)) + "}\n";
  DWORD done = 0;
  WriteFile(GetStdHandle(STD_OUTPUT_HANDLE), answer.data(), static_cast<DWORD>(answer.size()), &done, nullptr);
  const std::string complaint = "words on standard error\n";
  WriteFile(GetStdHandle(STD_ERROR_HANDLE), complaint.data(), static_cast<DWORD>(complaint.size()), &done, nullptr);
  readAll(GetStdHandle(STD_INPUT_HANDLE));  // until the parent closes it
  return 5;
}

static void json() {
  for (const char* good : {"null", " true ", "false", "0", "-0", "-0.5e+3", "12.25", "1E2", "\"\"", "\"a\\u00e9\\n\\/\\\"\\\\\"", "\"\\ud83d\\ude00\"", "[]", "[ ]", "{}", "[1,[2,{\"a\":null}]]", "\t{\"a\" : 1 , \"b\":[ true ]}\r\n", "\"\xc3\xa9\"", "[[[[[[[[[[[[[[[1]]]]]]]]]]]]]]]"}) {
    check(parseJson(good).has_value(), std::string("refused: ") + good);
  }
  for (const char* bad : {"", " ", "nul", "nulll", "True", "01", "-", "+1", "1.", ".5", "1e", "1e+", "0x10", "1e999", "NaN", "Infinity", "\"", "\"\\x\"", "\"\\u12\"", "\"\\u12g4\"", "\"\\u-123\"", "\"\n\"", "[1,]", "[,1]", "[1 2]", "[", "]", "{\"a\"}", "{\"a\":}", "{a:1}", "{\"a\":1,}", "{\"a\":1", "'a'", "1 1", "{}{}", "// a\n1", "\"\xff\"", "\"\xc0\xaf\"", "\xef\xbb\xbf{}"}) {
    check(!parseJson(bad), std::string("accepted: ") + bad);
  }
  check(!parseJson(std::string_view("\"a\0b\"", 5)), "accepted a zero byte");
  check(!parseJson(std::string(60000, '[')), "accepted endless brackets");
  check(!parseJson(std::string(40, '[') + "1" + std::string(40, ']')), "accepted deep nesting");
  same(parseJson("\"\\ud83d\\ude00\\u20ac\"")->string, "\xf0\x9f\x98\x80\xe2\x82\xac", "escapes above ASCII");
  same(parseJson("\"\\ud83dx\\ude00\"")->string, "\xef\xbf\xbdx\xef\xbf\xbd", "half characters");
  const auto m = parseJson(R"({"n":3,"big":1e300,"part":1.5,"minus":-1,"t":"x","y":true,"text":"3"})");
  check(m.has_value(), "message");
  if (m) {
    same(m->whole("n", 0, 10), std::optional<int64_t>(3), "whole number");
    for (const char* key : {"big", "part", "minus", "t", "y", "text", "none"}) check(!m->whole(key, 0, 10), std::string("no whole number: ") + key);
    check(!m->text("n") && m->text("t") == "x" && !m->yes("n") && m->yes("y") == true && !m->yes("none"), "types");
  }
  std::mt19937 random(612);
  for (int round = 0; round < 3000; round++) {
    std::wstring text;
    for (unsigned n = random() % 12; n > 0; n--) {
      static constexpr wchar_t odd[] = L"\"\\/\b\f\n\r\t\x01\x1f\x7f\x80\u00e9\u2028\u65e5\ufeff\uffff:&%'";
      if (random() % 4 == 0) text += static_cast<wchar_t>(0xd83d), text += static_cast<wchar_t>(0xdc00 + random() % 0x400);
      else text += random() % 3 ? odd[random() % (std::size(odd) - 1)] : static_cast<wchar_t>(1 + random() % 0xd7fe);
    }
    const std::string out = jsonText(text);
    const auto back = parseJson(out);
    check(back && wide(back->string) == text && out.find('\n') == std::string::npos, "round trip " + out);
  }
  same(jsonText(std::wstring(L"a") + static_cast<wchar_t>(0xd800) + L"b"), "\"a\\ud800b\"", "a half character survives");
}

static void commandLines() {
  const auto arguments = [](const std::wstring& line) {
    int count = 0;
    std::vector<std::wstring> out;
    LPWSTR* const list = CommandLineToArgvW(line.c_str(), &count);
    for (int i = 1; i < count; i++) out.push_back(list[i]);
    LocalFree(list);
    return out;
  };
  std::vector<std::wstring> all = {L"", L"a", L"a b", L"C:\\", L"C:\\a b\\", L"C:\\a\\\\", L"\"", L"\\\"", L"a\\\"b", L"a\\\\\"b c\\\\", L"%PATH%", L"a^b&c|d<e>f", L"it's (1) [2] !3!", L"\u65e5\u672c \u00e9", L" ", L"\t", L"--app=http://127.0.0.1:1/#a b"};
  std::mt19937 random(612);
  for (int i = 0; i < 2000; i++) {
    std::wstring text;
    for (unsigned n = random() % 10; n > 0; n--) text += L"\\\" a\\\\\"\t%&"[random() % 10];
    all.push_back(text);
  }
  std::wstring line = L"\"C:\\Program Files\\x.exe\"";
  for (const std::wstring& a : all) line += L" " + quoted(a);
  const std::vector<std::wstring> back = arguments(line);
  same(back.size(), all.size(), "number of arguments");
  for (size_t i = 0; i < std::min(back.size(), all.size()); i++) same(back[i], all[i], "argument " + jsonText(all[i]) + " came back as " + jsonText(back[i]));
  same(quoted(L"plain"), std::wstring(L"plain"), "no quotation marks without need");
}

static void manifests() {
  const std::string hash(64, 'a');
  Manifest m;
  check(parseManifest("EMWMAN1 0123456789abcdef 2\n" + hash + " 12 app/build.json\n" + hash + " 0 User Manual.pdf\n", m), "a good list");
  check(m.build == "0123456789abcdef" && m.files.size() == 2 && m.files[0].size == 12 && m.files[1].path == "User Manual.pdf" && m.files[0].sha256[0] == 0xaa, "its content");
  const auto one = [&](const std::string& row, const std::string& head = "EMWMAN1 0123456789abcdef 1") { return parseManifest(head + "\n" + row + "\n", m); };
  check(one(hash + " 1 a/b.c"), "one file");
  for (const std::string& path : {std::string(""), std::string("../a"), std::string("a/../b"), std::string("a//b"), std::string("/a"), std::string("a/"), std::string("."), std::string("a/./b"), std::string("C:/a"), std::string("a\\b"), std::string("a:b"), std::string("a*"), std::string("\xc3\xa9"), std::string("a\tb"), std::string(201, 'a')}) check(!one(hash + " 1 " + path), "path accepted: " + path);
  for (const std::string& row : {std::string(""), hash, hash + " 1", hash + " x a", hash + " -1 a", hash + " 1x a", hash + "0 1 a", std::string(64, 'A') + " 1 a", std::string(64, 'g') + " 1 a", hash + "  1 a", hash + " 1234567890123456789 a"}) check(!one(row), "line accepted: " + row);
  for (const std::string& head : {std::string("EMWMAN2 0123456789abcdef 1"), std::string("EMWMAN1 0123456789abcdef 2"), std::string("EMWMAN1 0123456789abcdef 0"), std::string("EMWMAN1 0123456789ABCDEF 1"), std::string("EMWMAN1 0123 1"), std::string("EMWMAN1 0123456789abcdef"), std::string("EMWMAN1 0123456789abcdef 1 1")}) check(!one(hash + " 1 a", head), "head accepted: " + head);
  check(!parseManifest("", m) && !parseManifest("EMWMAN1 ", m) && !parseManifest("EMWMAN1 0123456789abcdef 1\n" + hash + " 1 a", m), "cut off");
}

static void messages() {
  const auto kind = [](std::string_view line) {
    const auto e = readMessage(line);
    return e ? static_cast<int>(e->kind) : -1;
  };
  const int ready = static_cast<int>(ServiceEvent::Kind::Ready), status = static_cast<int>(ServiceEvent::Kind::Status);
  same(kind(R"({"ev":"ready","v":1,"port":50123,"build":"0123456789abcdef"})"), ready, "ready");
  for (const char* bad : {R"({"ev":"ready","v":2,"port":50123})", R"({"ev":"ready","v":1,"port":0})", R"({"ev":"ready","v":1,"port":65536})", R"({"ev":"ready","v":1,"port":"80"})", R"({"ev":"ready","v":1})", R"({"ev":"status"})", R"({"ev":"status","state":"idle"})", R"({"ev":"status","state":"idle","dashboards":-1})", R"({"ev":"status","state":3,"dashboards":0})", R"({"ev":"request"})", R"({"ev":"other"})", R"({"EV":"ready"})", R"("ready")", R"([])", "ready", ""}) same(kind(bad), -1, std::string("accepted: ") + bad);
  const auto s = readMessage(R"({"ev":"status","state":"running","text":"10 tables playing","dashboards":1,"playing":true})");
  check(s && static_cast<int>(s->kind) == status && s->state == "running" && s->text == L"10 tables playing" && s->dashboards == 1 && s->playing, "status");
  const auto unknown = readMessage(R"({"ev":"status","state":"dancing","dashboards":0,"playing":"yes"})");
  check(unknown && unknown->state.empty() && !unknown->playing, "an unknown state");
  const auto long_ = readMessage("{\"ev\":\"fatal\",\"text\":\"" + std::string(60000, 'x') + "\"}");
  check(long_ && long_->text.size() == 400, "a long text is cut");
  const auto odd = readMessage(R"({"ev":"fatal","text":"one\ntwo\u202ethree\u0000 four  \u0007"})");
  check(odd && odd->text == L"one two three four", "control characters are gone");
}

static void lines() {
  const std::string input = "first\n\nsecond\r\n" + std::string(100, 'x') + "\n" + std::string(101, 'y') + "\nthird\n" + std::string(5000, 'z') + "\nfourth\nrest";
  std::mt19937 random(612);
  for (int round = 0; round < 500; round++) {
    LineCutter cutter(100);
    std::vector<std::string> got;
    for (size_t at = 0; at < input.size();) {
      const size_t n = 1 + random() % (round % 2 ? 7 : 3000);
      cutter.feed(std::string_view(input).substr(at, n), [&](std::string_view l) { got.emplace_back(l); });
      at += n;
    }
    const std::vector<std::string> want = {"first", "second\r", std::string(100, 'x'), "third", "fourth"};
    check(got == want && cutter.dropped() == 2, "lines, round " + std::to_string(round));
  }
}

static void environment() {
  for (const wchar_t* name : {L"NODE_OPTIONS", L"node_path", L"Node_Extra_CA_Certs", L"OPENSSL_CONF", L"OPENSSL_MODULES", L"NODEX", L"UNIT_KEPT", L"=Z:"}) SetEnvironmentVariableW(name, L"1=2");
  const std::wstring all = serviceEnvironment();
  std::vector<std::wstring> names;
  size_t at = 0;
  for (; at < all.size() && all[at]; at += wcslen(all.c_str() + at) + 1) {
    const std::wstring entry = all.c_str() + at;
    names.push_back(entry.substr(0, entry.find(L'=', 1)));
  }
  const auto has = [&](const wchar_t* name) { return std::find_if(names.begin(), names.end(), [name](const std::wstring& n) { return sameText(n, name); }) != names.end(); };
  check(!has(L"NODE_OPTIONS") && !has(L"NODE_PATH") && !has(L"NODE_EXTRA_CA_CERTS") && !has(L"OPENSSL_CONF") && !has(L"OPENSSL_MODULES"), "settings that change Node.js are gone");
  check(has(L"NODEX") && has(L"UNIT_KEPT") && has(L"PATH") && has(L"SystemRoot"), "everything else is there");
  check(at + 1 == all.size() && names.size() > 5, "ends with two zeros");
}

static void paths(const std::wstring& folder) {
  same(join(L"C:\\a", L"b/c d.txt"), std::wstring(L"C:\\a\\b\\c d.txt"), "join");
  same(join(L"C:\\", L"a"), std::wstring(L"C:\\a"), "join at the top");
  same(parentOf(L"C:\\a\\b"), std::wstring(L"C:\\a"), "parent");
  same(parentOf(L"C:\\a"), std::wstring(L"C:\\"), "parent at the top");
  same(extended(L"C:\\a"), std::wstring(L"\\\\?\\C:\\a"), "extended");
  same(extended(L"\\\\server\\share\\a"), std::wstring(L"\\\\?\\UNC\\server\\share\\a"), "extended for a network folder");
  same(extended(L"\\\\?\\C:\\a"), std::wstring(L"\\\\?\\C:\\a"), "extended twice");
  std::wstring deep = folder;
  while (deep.size() < 400) deep += L"\\a long folder name \u00e9\u65e5 & more";
  check(makeFolders(deep) && isFolder(deep) && !isFile(deep), "folders far beyond 260 characters");
  const std::wstring file = join(deep, L"file.txt");
  check(writeWhole(file, "one") && writeWhole(file, "two") && readSmall(file, 10) == "two" && isFile(file), "a file there");
  check(!readSmall(file, 2) && !readSmall(join(deep, L"none"), 10), "limits of the reader");
  check(!writeWhole(join(deep, L"none/file.txt"), "x"), "no folder, no file");
  check(!makeFolders(join(file, L"below")), "no folder inside a file");
  const std::wstring old = shortened(deep);
  check(old.size() < deep.size() && old.find(L'~') != std::wstring::npos && isFolder(old), "the old short names");
  same(lengthened(old), deep, "the real names again, also beyond 260 characters");
  same(lengthened(join(old, L"file.txt")), file, "of a file");
  same(lengthened(L"C:\\no such folder\\SOMEBO~1"), std::wstring(L"C:\\no such folder\\SOMEBO~1"), "what is not there stays as it is");
  same(windowsError(5).find(L"(error 5)") != std::wstring::npos, true, "the sentence of Windows with its number");
  same(windowsError(987654), std::wstring(L"error 987654"), "an unknown error");
}

static void logs(const std::wstring& folder) {
  const std::wstring file = join(folder, L"test.log"), old = join(folder, L"test.old.log");
  {
    RotatingFile log(file, 1000);
    std::vector<std::thread> writers;
    for (int t = 0; t < 4; t++) writers.emplace_back([&log] { for (int i = 0; i < 100; i++) log.write("0123456789012345678\n"); });
    for (std::thread& t : writers) t.join();
    log.write(std::string(5000, 'x') + "\n");
  }
  const std::string now = readSmall(file, 5000).value_or(""), before = readSmall(old, 5000).value_or("");
  check(now.size() == 1000 && now.back() == '\n', "the newest text, never above the limit");
  check(!before.empty() && before.size() <= 1000 && before.size() % 20 == 0, "the older text, in whole lines");
  {
    RotatingFile log(file, 1000);
    const Handle held(CreateFileW(old.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr));
    log.write(std::string(600, 'y'));
    log.write("end");
  }
  check(readSmall(file, 5000).value_or("").ends_with("end") && readSmall(file, 1000).has_value(), "goes on when somebody reads the old copy");
}

static void privacy(const std::wstring& folder) {
  wchar_t text[600] = L"";
  GetEnvironmentVariableW(L"USERPROFILE", text, 600);
  const std::wstring home = text;
  check(home.size() > 3 && home.find(L'\\') != std::wstring::npos, "the user has a folder");
  std::wstring upper = home, slashes = home, doubled;
  CharUpperBuffW(upper.data(), static_cast<DWORD>(upper.size()));
  std::replace(slashes.begin(), slashes.end(), L'\\', L'/');
  for (const wchar_t c : home) doubled += c == L'\\' ? std::wstring(L"\\\\") : std::wstring(1, c);
  same(withoutHome(L"folder " + home + L"\\AppData, file:///" + slashes + L"/x, {\"a\":\"" + doubled + L"\\\\b\"} " + upper + upper), std::wstring(L"folder ~\\AppData, file:///~/x, {\"a\":\"~\\\\b\"} ~~"), "every way to write it");
  same(withoutHome(L"C:\\Windows, \u00e4\u20ac \U0001f600"), std::wstring(L"C:\\Windows, \u00e4\u20ac \U0001f600"), "everything else stays");
  same(withoutHome(L""), std::wstring(), "nothing");

  // The user of the tests has a name without a short form, so this looks at another folder. A whole start: start.test.js.
  const std::wstring name = join(folder, L"Somebody Else");
  std::wstring old(1000, L'\0');
  check(makeFolders(name), "a folder with a long name");
  old.resize(GetShortPathNameW(name.c_str(), old.data(), static_cast<DWORD>(old.size())));
  check(old.find(L'~') != std::wstring::npos && old.find(L"Somebody") == std::wstring::npos, "its old short name: " + jsonText(old));
  const auto written = [](std::wstring_view path, const std::wstring& slash) {
    std::wstring out;
    for (const wchar_t c : path) out += c == L'\\' ? slash : std::wstring(1, c);
    return out;
  };
  for (const std::wstring& given : {name, name + L"\\", old}) {
    const std::vector<std::wstring> ways = spellings(given);
    check(ways.size() == 6, "six ways to write it: " + jsonText(given));
    for (const std::wstring& path : {name, old}) {
      for (const wchar_t* slash : {L"\\", L"\\\\", L"/"}) check(std::find(ways.begin(), ways.end(), written(path, slash)) != ways.end(), "missing: " + jsonText(written(path, slash)));
    }
  }
  check(spellings(L"").empty() && spellings(L"C:\\").empty(), "never a whole drive");
}

static void sums() {
  Sha256 sha;
  sha.add("a", 1);
  sha.add("", 0);
  sha.add("bc", 2);
  Digest d{};
  check(sha.finish(d) && hex(d.data(), d.size()) == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "SHA-256 of abc");
  Digest back{};
  check(parseDigest(hex(d.data(), d.size()), back) && back == d, "reading it back");
  const std::string a = randomHex(32), b = randomHex(32);
  check(a.size() == 64 && b.size() == 64 && a != b, "random numbers");
}

static void results() {
  FilesResult r;
  r.state = FilesResult::State::Done;
  r.count = 5000;
  for (int i = 0; i < 5000; i++) {
    const std::string path = "app/" + std::string(190, 'x') + std::to_string(i);
    r.restored.push_back(path);
    r.problems.push_back({path, Trouble::Changed, Cause::None, std::wstring(300, L'\u65e5')});
  }
  r.text = std::wstring(300, L'\u65e5');
  const std::string text = filesJson(r);
  check(text.size() < kMessageLimit - 1000 && parseJson(text).has_value(), "whatever happened, the result fits into one message: " + std::to_string(text.size()));
  FilesResult small;
  small.state = FilesResult::State::Done;
  small.ok = true;
  small.count = 41;
  small.at = 1766440000000;
  small.restored = {"app/solver/mwcli.exe"};
  small.problems = {{"app/a", Trouble::RemovedAgain, Cause::Antivirus, L"a \"b\""}};
  small.text = L"All.";
  same(filesJson(small), R"({"state":"done","ok":true,"count":41,"at":1766440000000,"restored":["app/solver/mwcli.exe"],"problems":[{"path":"app/a","problem":"removed-again","text":"a \"b\""}],"antivirus":false,"text":"All."})", "the exact form of the contract");
  const auto needed = [](const char* path) {
    FilesResult one;
    one.problems = {{path, Trouble::Missing, Cause::None, L""}};
    return !enoughToStart(one);
  };
  check(needed("app/solver/mwcli.exe") && needed("app/service/main.js") && needed("app/ui/index.html") && !needed("User Manual.pdf") && !needed("app/solver/EightMax.exe"), "what a start needs");
}

/** The real start of a child process: exactly three handles, a clean environment, the folder, and the end. */
static void service(const std::wstring& folder) {
  SECURITY_ATTRIBUTES inherit{sizeof inherit, nullptr, TRUE};
  const Handle secret(CreateFileW(join(folder, L"secret.txt").c_str(), GENERIC_READ | GENERIC_WRITE, 0, &inherit, CREATE_ALWAYS, 0, nullptr));
  SetEnvironmentVariableW(L"UNIT_SECRET_HANDLE", std::to_wstring(reinterpret_cast<intptr_t>(secret.get())).c_str());
  std::mutex lock;
  std::vector<ServiceEvent> events;
  const auto keep = [&](ServiceEvent e) {
    const std::lock_guard guard(lock);
    events.push_back(std::move(e));
  };
  const auto wait = [&](ServiceEvent::Kind kind) -> std::optional<ServiceEvent> {
    for (int i = 0; i < 500; i++, Sleep(10)) {
      const std::lock_guard guard(lock);
      for (const ServiceEvent& e : events) {
        if (e.kind == kind) return e;
      }
    }
    return std::nullopt;
  };
  using Kind = ServiceEvent::Kind;
  const auto log = std::make_shared<RotatingFile>(join(folder, L"service.log"), kLogLimit);
  {
    Service s(modulePath(), L"child", folder, log, keep);
    s.start("{\"op\":\"hello\"}");
    const auto answer = wait(Kind::Fatal);
    same(answer ? answer->text : L"nothing", std::wstring(L"15 clean free kept"), "hello, handles, environment");
    const auto where = wait(Kind::Request);
    check(where && wide(where->what) == folder.substr(0, 30), "the working folder");
    check(s.alive(), "alive");
    s.closeInput();
    const auto end = wait(Kind::Ended);
    check(end && end->code == 5 && s.waitForEnd(1000) && !s.alive(), "ends when its input is closed");
    check(readSmall(join(folder, L"service.log"), 9999).value_or("").find("words on standard error\n") != std::string::npos, "standard error is in the log");
  }
  events.clear();
  {
    Service s(modulePath(), L"child", folder, log, keep);
    const unsigned first = s.start("{\"op\":\"hello\"}");
    wait(Kind::Fatal);
    const ULONGLONG from = GetTickCount64();
    s.kill();
    const auto end = wait(Kind::Ended);
    check(end && end->run == first && end->code == 1 && GetTickCount64() - from < 1000, "killed at once");
    events.clear();
    check(s.start("{}") == first + 1, "a second run has its own number");
    check(wait(Kind::Fatal).has_value(), "and works");
    s.kill();
    wait(Kind::Ended);
  }
  events.clear();
  Service none(join(folder, L"no such program.exe"), L"child", folder, log, keep);
  none.start("{}");
  const auto failed = wait(Kind::StartFailed);
  check(failed && failed->code == ERROR_FILE_NOT_FOUND && !none.alive(), "a program that is not there");
  none.send("x");
  none.kill();
  none.closeInput();
  check(none.waitForEnd(0), "nothing to wait for");
}

int wmain(int count, wchar_t** list) {
  if (count == 3 && std::wstring_view(list[1]) == L"child") return child();
  if (count != 2) return 99;
  const std::wstring folder = fullPath(list[1]);
  makeFolders(folder);
  const std::pair<const char*, std::function<void()>> all[] = {{"json", json}, {"command lines", commandLines}, {"manifest", manifests}, {"messages", messages}, {"lines", lines}, {"environment", environment}, {"paths", [&] { paths(folder); }}, {"logs", [&] { logs(folder); }}, {"privacy", [&] { privacy(folder); }}, {"sums", sums}, {"results", results}, {"service", [&] { service(folder); }}};
  for (const auto& [name, run] : all) {
    group = name;
    run();
    fflush(stdout);
  }
  printf("%d checks, %d failed\n", checks, failures);
  return failures;
}
