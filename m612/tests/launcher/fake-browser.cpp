// Stands in for msedge.exe and chrome.exe in the launcher tests: writes down its command line, shows a window with the
// title of the dashboard and keeps one connection to the service, as the real page does. A file <program>.mode beside it
// can contain "silent" (window, but no connection) or "gone" (ends at once).
#include <winsock2.h>
#include <windows.h>
#include <shellapi.h>

#include <cstdlib>
#include <string>

static std::string utf8(const std::wstring& text) {
  std::string out(static_cast<size_t>(WideCharToMultiByte(CP_UTF8, 0, text.c_str(), static_cast<int>(text.size()), nullptr, 0, nullptr, nullptr)), '\0');
  WideCharToMultiByte(CP_UTF8, 0, text.c_str(), static_cast<int>(text.size()), out.data(), static_cast<int>(out.size()), nullptr, nullptr);
  return out;
}

static LRESULT CALLBACK handle(HWND window, UINT message, WPARAM w, LPARAM l) {
  if (message == WM_DESTROY) PostQuitMessage(0);
  return DefWindowProcW(window, message, w, l);
}

/** Holds one connection and comes back when it breaks, as the real page does. */
static DWORD WINAPI stream(void* port) {
  WSADATA data;
  WSAStartup(MAKEWORD(2, 2), &data);
  for (;; Sleep(300)) {
    const SOCKET s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    sockaddr_in to{};
    to.sin_family = AF_INET;
    to.sin_port = htons(static_cast<u_short>(*static_cast<int*>(port)));
    to.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    const char request[] = "GET /stream HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
    char answer[1000];
    if (connect(s, reinterpret_cast<sockaddr*>(&to), sizeof to) == 0 && send(s, request, sizeof request - 1, 0) > 0) {
      while (recv(s, answer, sizeof answer, 0) > 0) continue;
    }
    closesocket(s);
  }
}

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, PWSTR, int) {
  wchar_t name[MAX_PATH];
  GetModuleFileNameW(nullptr, name, MAX_PATH);
  const std::string line = std::to_string(GetCurrentProcessId()) + " " + utf8(GetCommandLineW()) + "\n";
  DWORD done = 0;
  const HANDLE log = CreateFileW((std::wstring(name) + L".log").c_str(), FILE_APPEND_DATA, FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_ALWAYS, 0, nullptr);
  WriteFile(log, line.data(), static_cast<DWORD>(line.size()), &done, nullptr);
  CloseHandle(log);
  char mode[20] = "";
  const HANDLE settings = CreateFileW((std::wstring(name) + L".mode").c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
  if (settings != INVALID_HANDLE_VALUE) ReadFile(settings, mode, sizeof mode - 1, &done, nullptr), CloseHandle(settings);
  if (std::string(mode).starts_with("gone")) return 0;

  static int port = 0;
  int count = 0;
  LPWSTR* const list = CommandLineToArgvW(GetCommandLineW(), &count);
  for (int i = 1; i < count; i++) {
    const std::wstring argument = list[i];
    if (const size_t at = argument.find(L"http://127.0.0.1:"); at != std::wstring::npos) port = _wtoi(argument.c_str() + at + 17);
  }
  if (port && !std::string(mode).starts_with("silent")) CloseHandle(CreateThread(nullptr, 0, stream, &port, 0, nullptr));

  WNDCLASSW type{};
  type.lpfnWndProc = handle;
  type.hInstance = instance;
  type.lpszClassName = L"Chrome_WidgetWin_1";
  type.hbrBackground = reinterpret_cast<HBRUSH>(COLOR_WINDOW + 1);
  RegisterClassW(&type);
  CreateWindowW(L"Chrome_WidgetWin_1", L"EightMax Workbench", WS_OVERLAPPEDWINDOW | WS_VISIBLE, 40, 40, 700, 500, nullptr, nullptr, instance, nullptr);
  MSG message;
  while (GetMessageW(&message, nullptr, 0, 0) > 0) DispatchMessageW(&message);
  return 0;
}
