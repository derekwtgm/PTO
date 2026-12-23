// The launcher window: draws what it is told and reports what the user does. It decides nothing.
#pragma once
#include <map>
#include <memory>

#include "base.h"
#include "instance.h"

enum class Mark { Waiting, Working, Good, Warning, Bad };
enum class Tone { Calm, Good, Warning, Bad };
enum ButtonId : int { kNoButton = 0, kSecurity = 101, kRetry, kLogs, kOpen, kEmergency, kRepair, kExit };

struct Row {
  std::wstring label, detail;
  Mark mark = Mark::Waiting;
  bool operator==(const Row&) const = default;
};

struct View {
  std::vector<Row> rows;             // the checklist; empty: not shown
  std::wstring headline, body;       // the state in one line, and what it means
  Tone tone = Tone::Calm;
  std::vector<int> extra;            // buttons inside the message, in this order
  std::vector<int> main;             // buttons at the bottom
  std::vector<int> disabled;
  int primary = kNoButton;           // the gold button, pressed by Enter
  bool operator==(const View&) const = default;
};

class WindowEvents {
 public:
  virtual ~WindowEvents() = default;
  virtual void onButton(int id) = 0;
  virtual void onTimer(UINT_PTR id) = 0;
  virtual void onHotkey() = 0;
  virtual void onClose() = 0;
  virtual void onActivated() = 0;
  virtual void onMail() = 0;
  virtual void onWindowsEnds() = 0;  // the user signs out or shuts the PC down
  virtual Answer onCommand(Command command) = 0;
};

inline constexpr UINT kMailMessage = WM_APP + 1;

class MainWindow {
 public:
  explicit MainWindow(WindowEvents& events);
  ~MainWindow();
  bool create(const std::wstring& className);
  HWND handle() const { return window_; }
  void apply(View view);
  void show();         // in front, with the keyboard
  void showQuietly();  // visible above the others, but the user keeps typing where he was
  void minimise();
  /** Handles one message for the keyboard: Tab, arrows, Enter, Alt with a letter. */
  bool keyboard(MSG& message);

 private:
  struct Fonts;
  struct Place {
    RECT icon{}, list{}, message{};
    std::vector<RECT> marks;
  };
  static LRESULT CALLBACK route(HWND, UINT, WPARAM, LPARAM);
  static LRESULT CALLBACK buttonRoute(HWND, UINT, WPARAM, LPARAM, UINT_PTR, DWORD_PTR);
  LRESULT handle(UINT, WPARAM, LPARAM);
  int px(int value) const { return MulDiv(value, unit_, 96); }
  void useFonts();
  void setIcons();
  void arrange();
  SIZE layout(bool place);
  int textHeight(const std::wstring& text, HFONT font, int width) const;
  int textWidth(const std::wstring& text, HFONT font) const;
  void paint();
  void drawButton(const DRAWITEMSTRUCT& item) const;
  void drawMark(HDC dc, const RECT& at, Mark mark) const;
  bool enabled(int id) const;
  void raise() const;

  WindowEvents& events_;
  HWND window_ = nullptr;
  HWND title_ = nullptr, version_ = nullptr, headline_ = nullptr, body_ = nullptr, focus_ = nullptr;
  std::map<int, HWND> buttons_;
  std::vector<std::pair<HWND, HWND>> rows_;  // label, detail
  View view_;
  Place place_;
  int dpi_ = 96;   // of the screen
  int unit_ = 96;  // used for drawing: smaller than dpi_ when the window would not fit on the screen
  int spin_ = 0;
  bool stale_ = false;  // the view changed while the window was minimised
  HWND hot_ = nullptr;
  std::map<int, std::unique_ptr<Fonts>> fontSets_;  // by size: finding the size that fits tries several
  const Fonts* fonts_ = nullptr;                   // the set in use
  const Fonts* given_ = nullptr;                   // the set the text controls have
  ULONG_PTR gdiplus_ = 0;
};
