// Starts a program the way the launcher does: no window, pipes made by a Windows program, and a job that ends everything
// together with this program. The tests talk through it, because under Wine the Windows Node.js cannot use pipes that
// were made by Linux. Its last line on standard error says how many processes the program left behind.
//   relay.exe <program> [arguments]
#include <windows.h>
#include <cstdio>
#include <string>
#include <thread>

static void pass(HANDLE from, HANDLE to) {
  char block[65536];
  for (DWORD got = 0; ReadFile(from, block, sizeof block, &got, nullptr) && got;)
    for (DWORD at = 0, done = 0; at < got; at += done)
      if (!WriteFile(to, block + at, got - at, &done, nullptr) || !done) return;
}

int wmain(int count, wchar_t** arguments) {
  SECURITY_ATTRIBUTES inherit{sizeof inherit, nullptr, TRUE};
  HANDLE childIn, in, out, childOut, errors, childErrors;
  if (!CreatePipe(&childIn, &in, &inherit, 0) || !CreatePipe(&out, &childOut, &inherit, 0) || !CreatePipe(&errors, &childErrors, &inherit, 0)) return 90;
  for (HANDLE ours : {in, out, errors}) SetHandleInformation(ours, HANDLE_FLAG_INHERIT, 0);
  HANDLE job = CreateJobObjectW(nullptr, nullptr);
  JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
  limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
  SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof limits);

  std::wstring command, program = arguments[1];
  if (program.size() >= 240) program = L"\\\\?\\" + program;
  for (int i = 1; i < count; i++) command += (i > 1 ? L" \"" : L"\"") + std::wstring(arguments[i]) + L"\"";
  STARTUPINFOW startup{};
  startup.cb = sizeof startup;
  startup.dwFlags = STARTF_USESTDHANDLES;
  startup.hStdInput = childIn, startup.hStdOutput = childOut, startup.hStdError = childErrors;
  PROCESS_INFORMATION child{};
  if (!CreateProcessW(program.c_str(), command.data(), nullptr, nullptr, TRUE, CREATE_NO_WINDOW | CREATE_SUSPENDED, nullptr, nullptr, &startup, &child)) {
    fprintf(stderr, "relay: could not start, Windows error %lu\n", GetLastError());
    return 91;
  }
  AssignProcessToJobObject(job, child.hProcess);
  ResumeThread(child.hThread);
  for (HANDLE theirs : {childIn, childOut, childErrors}) CloseHandle(theirs);

  std::thread([in] { pass(GetStdHandle(STD_INPUT_HANDLE), in); CloseHandle(in); }).detach();
  std::thread toOut([out] { pass(out, GetStdHandle(STD_OUTPUT_HANDLE)); }), toErrors([errors] { pass(errors, GetStdHandle(STD_ERROR_HANDLE)); });
  WaitForSingleObject(child.hProcess, INFINITE);
  DWORD code = 92;
  GetExitCodeProcess(child.hProcess, &code);
  Sleep(100);
  JOBOBJECT_BASIC_ACCOUNTING_INFORMATION left{};
  const bool known = QueryInformationJobObject(job, JobObjectBasicAccountingInformation, &left, sizeof left, nullptr);
  TerminateJobObject(job, 1);
  toOut.join(), toErrors.join();
  if (known) fprintf(stderr, "relay: %lu processes left behind\n", left.ActiveProcesses); else fprintf(stderr, "relay: the number of processes left behind is not known\n");
  fflush(stderr);
  ExitProcess(code);
}
