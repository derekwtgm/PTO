#include "window.h"

#include <commctrl.h>
#include <dwmapi.h>
#include <objidl.h>

#include <algorithm>
#include <memory>

namespace Gdiplus {
using std::max;
using std::min;
}
#include <gdiplus.h>

namespace {

// The colours of the dashboard (app/ui/app.css).
constexpr COLORREF kBack = RGB(0x0a, 0x0e, 0x16), kPanel = RGB(0x11, 0x18, 0x27), kButton = RGB(0x17, 0x20, 0x34), kRaised = RGB(0x1e, 0x2a, 0x43), kEdge = RGB(0x23, 0x30, 0x49), kRing = RGB(0x5a, 0x6a, 0x8c),
                   kText = RGB(0xe8, 0xec, 0xf4), kSoft = RGB(0xc2, 0xca, 0xd9), kMuted = RGB(0x8e, 0x99, 0xae), kFaint = RGB(0x76, 0x82, 0x9a), kGold = RGB(0xf2, 0xb8, 0x4b), kInk = RGB(0x1d, 0x15, 0x05),
                   kRed = RGB(0xd8, 0x43, 0x4c), kLightRed = RGB(0xef, 0x6b, 0x6b), kGreen = RGB(0x46, 0xc4, 0x83);
constexpr DWORD kStyle = WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX | WS_CLIPCHILDREN, kStyleEx = WS_EX_CONTROLPARENT;
constexpr UINT_PTR kSpinTimer = 1000;  // the controller uses small numbers
constexpr UINT kWrap = DT_LEFT | DT_WORDBREAK | DT_NOPREFIX;

struct ButtonText {
  int id;
  const wchar_t* text;  // the letter after & works together with Alt
};
// Tab goes through the buttons in this order: first those inside the message.
constexpr ButtonText kButtons[] = {{kSecurity, L"Open Windows &Security"}, {kRetry, L"&Try again"}, {kLogs, L"Open &log folder"}, {kOpen, L"&Open dashboard"}, {kEmergency, L"&Emergency stop"}, {kRepair, L"&Check && repair"}, {kExit, L"E&xit"}};

Gdiplus::Color color(COLORREF c, BYTE alpha = 255) { return Gdiplus::Color(alpha, GetRValue(c), GetGValue(c), GetBValue(c)); }

COLORREF blend(COLORREF from, COLORREF to, int percent) {
  const auto mix = [percent](int a, int b) { return a + (b - a) * percent / 100; };
  return RGB(mix(GetRValue(from), GetRValue(to)), mix(GetGValue(from), GetGValue(to)), mix(GetBValue(from), GetBValue(to)));
}

// GDI+ calculates curves in steps of its units. With units of an eighth of a pixel they look round at every size.
constexpr float kFine = 8;

void rounded(Gdiplus::GraphicsPath& path, const RECT& r, int radius) {
  const float x = static_cast<float>(r.left) * kFine, y = static_cast<float>(r.top) * kFine, w = static_cast<float>(r.right - r.left - 1) * kFine, h = static_cast<float>(r.bottom - r.top - 1) * kFine;
  const float d = std::min({static_cast<float>(radius) * 2 * kFine, w, h});
  path.AddArc(x, y, d, d, 180, 90);
  path.AddArc(x + w - d, y, d, d, 270, 90);
  path.AddArc(x + w - d, y + h - d, d, d, 0, 90);
  path.AddArc(x, y + h - d, d, d, 90, 90);
  path.CloseFigure();
}

/** For paths of rounded(). */
class Painter : public Gdiplus::Graphics {
 public:
  explicit Painter(HDC dc) : Graphics(dc) {
    SetSmoothingMode(Gdiplus::SmoothingModeAntiAlias);
    ScaleTransform(1 / kFine, 1 / kFine);
  }
};

/** Draws into memory first, so that nothing flickers. */
class Canvas {
 public:
  Canvas(HDC target, const RECT& area) : target_(target), area_(area), dc_(CreateCompatibleDC(target)), bitmap_(CreateCompatibleBitmap(target, width(), height())), old_(SelectObject(dc_, bitmap_)) {}
  Canvas(const Canvas&) = delete;
  Canvas& operator=(const Canvas&) = delete;
  ~Canvas() {
    BitBlt(target_, area_.left, area_.top, width(), height(), dc_, 0, 0, SRCCOPY);
    SelectObject(dc_, old_);
    DeleteObject(bitmap_);
    DeleteDC(dc_);
  }
  HDC dc() const { return dc_; }
  RECT at(RECT r) const {
    OffsetRect(&r, -area_.left, -area_.top);
    return r;
  }
  void fill(COLORREF c) const {
    const RECT all{0, 0, width(), height()};
    const HBRUSH brush = CreateSolidBrush(c);
    FillRect(dc_, &all, brush);
    DeleteObject(brush);
  }

 private:
  int width() const { return std::max(1L, area_.right - area_.left); }
  int height() const { return std::max(1L, area_.bottom - area_.top); }
  HDC target_;
  RECT area_;
  HDC dc_;
  HBITMAP bitmap_;
  HGDIOBJ old_;
};

void setText(HWND window, const std::wstring& text) {
  std::wstring now(static_cast<size_t>(GetWindowTextLengthW(window)) + 1, L'\0');
  now.resize(static_cast<size_t>(GetWindowTextW(window, now.data(), static_cast<int>(now.size()))));
  if (now != text) SetWindowTextW(window, text.c_str());
}

bool contains(const std::vector<int>& list, int id) { return std::find(list.begin(), list.end(), id) != list.end(); }

bool animationsWanted() {
  BOOL on = TRUE;
  return !SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION, 0, &on, 0) || on;
}

}  // namespace

struct MainWindow::Fonts {
  HFONT title, small, label, detail, headline, body, button;
  HICON icon = nullptr;
  HBRUSH back = CreateSolidBrush(kBack), panel = CreateSolidBrush(kPanel);

  explicit Fonts(int u) {
    const auto make = [u](int size, bool strong) {
      return CreateFontW(-MulDiv(size, u, 96), 0, 0, 0, strong ? FW_SEMIBOLD : FW_NORMAL, FALSE, FALSE, FALSE, DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, CLEARTYPE_QUALITY, DEFAULT_PITCH | FF_DONTCARE, strong ? L"Segoe UI Semibold" : L"Segoe UI");
    };
    title = make(22, true);
    small = make(13, false);
    label = make(14, true);
    detail = make(14, false);
    headline = make(17, true);
    body = make(14, false);
    button = make(14, true);
    const int size = MulDiv(44, u, 96);
    if (FAILED(LoadIconWithScaleDown(GetModuleHandleW(nullptr), MAKEINTRESOURCEW(1), size, size, &icon))) icon = static_cast<HICON>(LoadImageW(GetModuleHandleW(nullptr), MAKEINTRESOURCEW(1), IMAGE_ICON, size, size, 0));
  }
  Fonts(const Fonts&) = delete;
  Fonts& operator=(const Fonts&) = delete;
  ~Fonts() {
    for (const HGDIOBJ o : std::initializer_list<HGDIOBJ>{title, small, label, detail, headline, body, button, back, panel}) DeleteObject(o);
    if (icon) DestroyIcon(icon);
  }
};

MainWindow::MainWindow(WindowEvents& events) : events_(events) {}

MainWindow::~MainWindow() {
  if (window_) DestroyWindow(window_);
  fontSets_.clear();
  if (gdiplus_) Gdiplus::GdiplusShutdown(gdiplus_);
}

bool MainWindow::create(const std::wstring& className) {
  Gdiplus::GdiplusStartupInput start;
  Gdiplus::GdiplusStartup(&gdiplus_, &start, nullptr);
  const HINSTANCE instance = GetModuleHandleW(nullptr);
  WNDCLASSEXW type{};
  type.cbSize = sizeof type;
  type.lpfnWndProc = route;
  type.hInstance = instance;
  type.hCursor = LoadCursorW(nullptr, IDC_ARROW);
  type.lpszClassName = className.c_str();
  RegisterClassExW(&type);

  // On the screen where the user has just clicked.
  POINT mouse{};
  GetCursorPos(&mouse);
  MONITORINFO screen{};
  screen.cbSize = sizeof screen;
  GetMonitorInfoW(MonitorFromPoint(mouse, MONITOR_DEFAULTTOPRIMARY), &screen);
  if (!CreateWindowExW(kStyleEx, className.c_str(), kAppName, kStyle, screen.rcWork.left, screen.rcWork.top, 640, 480, nullptr, nullptr, instance, this)) return false;
  dpi_ = static_cast<int>(GetDpiForWindow(window_));

  const auto child = [&](const wchar_t* type_, const std::wstring& text, DWORD style, int id) { return CreateWindowExW(0, type_, text.c_str(), WS_CHILD | style, 0, 0, 0, 0, window_, reinterpret_cast<HMENU>(static_cast<INT_PTR>(id)), instance, nullptr); };
  title_ = child(L"STATIC", kAppName, WS_VISIBLE | SS_NOPREFIX, 0);
  version_ = child(L"STATIC", L"Version " WIDEN(APP_VERSION), WS_VISIBLE | SS_NOPREFIX, 0);
  for (int i = 0; i < 5; i++) {
    const HWND name = child(L"STATIC", L"", SS_NOPREFIX | SS_LEFTNOWORDWRAP, 0);
    rows_.emplace_back(name, child(L"STATIC", L"", SS_NOPREFIX | SS_PATHELLIPSIS, 0));  // a long path keeps its end, where the folder name is
  }
  headline_ = child(L"STATIC", L"", WS_VISIBLE | SS_NOPREFIX, 0);
  body_ = child(L"STATIC", L"", WS_VISIBLE | SS_NOPREFIX, 0);
  for (const ButtonText& b : kButtons) {
    buttons_[b.id] = child(L"BUTTON", b.text, WS_TABSTOP | BS_OWNERDRAW | (b.id == kSecurity || b.id == kOpen ? WS_GROUP : 0), b.id);
    SetWindowSubclass(buttons_[b.id], buttonRoute, 1, reinterpret_cast<DWORD_PTR>(this));
  }

  const BOOL dark = TRUE;
  if (FAILED(DwmSetWindowAttribute(window_, 20, &dark, sizeof dark))) DwmSetWindowAttribute(window_, 19, &dark, sizeof dark);  // 19: the first versions of Windows 10 that had it
  for (const auto& [attribute, value] : {std::pair<DWORD, COLORREF>{35, kBack}, {36, kText}, {34, kEdge}}) DwmSetWindowAttribute(window_, attribute, &value, sizeof value);  // title bar colours, Windows 11
  ChangeWindowMessageFilterEx(window_, commandMessage(), MSGFLT_ALLOW, nullptr);  // so that a normal start reaches a copy running with administrator rights
  SendMessageW(window_, WM_CHANGEUISTATE, UIS_INITIALIZE, 0);
  unit_ = dpi_;
  setIcons();
  arrange();
  RECT size;
  GetWindowRect(window_, &size);
  const int x = (screen.rcWork.left + screen.rcWork.right - (size.right - size.left)) / 2, y = (screen.rcWork.top + screen.rcWork.bottom - (size.bottom - size.top)) / 2;
  SetWindowPos(window_, nullptr, x, std::max<int>(screen.rcWork.top, y), 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
  return true;
}

void MainWindow::setIcons() {
  const HINSTANCE instance = GetModuleHandleW(nullptr);
  for (const auto& [kind, metric] : {std::pair<WPARAM, int>{ICON_BIG, SM_CXICON}, {ICON_SMALL, SM_CXSMICON}}) {
    const int size = GetSystemMetricsForDpi(metric, static_cast<UINT>(dpi_));
    HICON icon = nullptr;
    if (FAILED(LoadIconWithScaleDown(instance, MAKEINTRESOURCEW(1), size, size, &icon))) icon = static_cast<HICON>(LoadImageW(instance, MAKEINTRESOURCEW(1), IMAGE_ICON, size, size, 0));
    const HICON old = reinterpret_cast<HICON>(SendMessageW(window_, WM_SETICON, kind, reinterpret_cast<LPARAM>(icon)));
    if (old) DestroyIcon(old);
  }
}

// ---- layout ----

int MainWindow::textHeight(const std::wstring& text, HFONT font, int width) const {
  if (text.empty()) return 0;
  const HDC dc = GetDC(window_);
  const HGDIOBJ old = SelectObject(dc, font);
  RECT r{0, 0, width, 0};
  DrawTextW(dc, text.c_str(), -1, &r, kWrap | DT_CALCRECT);
  SelectObject(dc, old);
  ReleaseDC(window_, dc);
  return r.bottom;
}

int MainWindow::textWidth(const std::wstring& text, HFONT font) const {
  const HDC dc = GetDC(window_);
  const HGDIOBJ old = SelectObject(dc, font);
  RECT r{};
  DrawTextW(dc, text.c_str(), -1, &r, DT_SINGLELINE | DT_CALCRECT);
  SelectObject(dc, old);
  ReleaseDC(window_, dc);
  return r.right;
}

/** Puts everything in its place and returns the size of the content; with `place` false it only measures. */
SIZE MainWindow::layout(bool place) {
  const Fonts& f = *fonts_;
  const auto line = [this](HFONT font) { return textHeight(L"Ag", font, 1000); };
  const auto put = [place](HWND window, int x, int y, int w, int h) {
    if (place) SetWindowPos(window, nullptr, x, y, w, h, SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOCOPYBITS);
  };
  const int margin = px(24), gap = px(10), ring = px(4), buttonHeight = std::max(px(38), line(f.button) + px(14));
  const auto widest = [&](const std::vector<int>& ids) {
    int w = 0;
    for (const int id : ids) w = std::max(w, textWidth(std::find_if(std::begin(kButtons), std::end(kButtons), [id](const ButtonText& b) { return b.id == id; })->text, f.button) + px(32));
    return w;
  };
  const int column = widest(view_.main), count = static_cast<int>(view_.main.size());
  const int inner = std::max(px(592), count * column + (count - 1) * gap), width = inner + 2 * margin;
  int y = px(22);

  place_ = {};
  place_.icon = {margin, y, margin + px(44), y + px(44)};
  const int titleHeight = line(f.title), smallHeight = line(f.small), top = y + (px(44) - titleHeight - smallHeight) / 2;
  put(title_, margin + px(58), top, inner - px(58), titleHeight);
  put(version_, margin + px(58), top + titleHeight, inner - px(58), smallHeight);
  y += px(44) + px(18);

  if (!view_.rows.empty()) {
    const int rowHeight = std::max(px(36), line(f.label) + px(14)), pad = px(8), rows = static_cast<int>(view_.rows.size());
    int names = 0;
    for (const Row& row : view_.rows) names = std::max(names, textWidth(row.label, f.label));
    const int left = margin + px(48), middle = left + names + px(20), right = margin + inner - px(18);
    place_.list = {margin, y, margin + inner, y + rows * rowHeight + 2 * pad};
    for (int i = 0; i < rows; i++) {
      const int from = y + pad + i * rowHeight, h1 = line(f.label), h2 = line(f.detail), size = px(20);
      put(rows_[static_cast<size_t>(i)].first, left, from + (rowHeight - h1) / 2, names + px(6), h1);
      put(rows_[static_cast<size_t>(i)].second, middle, from + (rowHeight - h2) / 2, right - middle, h2);
      place_.marks.push_back({margin + px(16), from + (rowHeight - size) / 2, margin + px(16) + size, from + (rowHeight - size) / 2 + size});
    }
    y = place_.list.bottom + px(12);
  }

  const int textLeft = margin + px(22), textRight = inner - px(22) - px(18), messageTop = y;
  y += px(15);
  const int headlineHeight = textHeight(view_.headline, f.headline, textRight), bodyHeight = textHeight(view_.body, f.body, textRight);
  put(headline_, textLeft, y, textRight, headlineHeight);
  y += headlineHeight;
  if (bodyHeight) {
    y += px(5);
    put(body_, textLeft, y, textRight, bodyHeight);
    y += bodyHeight;
  }
  if (!view_.extra.empty()) {
    y += px(13);
    int x = textLeft;
    for (const int id : view_.extra) {
      const int w = widest({id});
      put(buttons_.at(id), x - ring, y - ring, w + 2 * ring, buttonHeight + 2 * ring);
      x += w + gap;
    }
    y += buttonHeight;
  }
  y = std::max(y + px(16), messageTop + px(74));
  place_.message = {margin, messageTop, margin + inner, y};
  y += px(18);

  // Few buttons stand on the right, where closing a message is expected; a full row fills the width.
  const int each = count >= 3 ? (inner - (count - 1) * gap) / count : std::max(column, px(130));
  int x = count >= 3 ? margin : margin + inner - count * each - (count - 1) * gap;
  for (const int id : view_.main) {
    put(buttons_.at(id), x - ring, y - ring, each + 2 * ring, buttonHeight + 2 * ring);
    x += each + gap;
  }
  return {width, y + buttonHeight + px(22)};
}

void MainWindow::useFonts() {
  const auto give = [](HWND window, HFONT font) { SendMessageW(window, WM_SETFONT, reinterpret_cast<WPARAM>(font), FALSE); };
  give(title_, fonts_->title);
  give(version_, fonts_->small);
  give(headline_, fonts_->headline);
  give(body_, fonts_->body);
  for (const auto& [name, detail] : rows_) give(name, fonts_->label), give(detail, fonts_->detail);
  given_ = fonts_;
  if (fontSets_.size() > 8) std::erase_if(fontSets_, [this](const auto& set) { return set.second.get() != fonts_; });
}

void MainWindow::arrange() {
  if (IsIconic(window_)) {  // its size cannot be changed now; WM_SIZE catches up
    stale_ = true;
    return;
  }
  stale_ = false;
  MONITORINFO screen{};
  screen.cbSize = sizeof screen;
  GetMonitorInfoW(MonitorFromWindow(window_, MONITOR_DEFAULTTONEAREST), &screen);
  const int mostWidth = screen.rcWork.right - screen.rcWork.left, mostHeight = screen.rcWork.bottom - screen.rcWork.top;
  RECT outer{};
  SIZE size{};
  unit_ = dpi_;
  // On a small screen with large scaling everything becomes a little smaller instead of leaving the screen.
  for (int attempt = 0; attempt < 4; attempt++) {
    std::unique_ptr<Fonts>& set = fontSets_[unit_];
    if (!set) set = std::make_unique<Fonts>(unit_);
    fonts_ = set.get();
    size = layout(false);
    outer = {0, 0, size.cx, size.cy};
    AdjustWindowRectExForDpi(&outer, kStyle, FALSE, kStyleEx, static_cast<UINT>(dpi_));
    const int w = outer.right - outer.left, h = outer.bottom - outer.top;
    if ((w <= mostWidth && h <= mostHeight) || unit_ <= 72) break;
    unit_ = std::max(72, std::min({unit_ - 1, MulDiv(unit_, mostHeight, h), MulDiv(unit_, mostWidth, w)}));
  }
  if (given_ != fonts_) useFonts();
  // The frame can turn out different from what Windows calculates for it, for example right after a change of the scaling.
  for (int attempt = 0, w = outer.right - outer.left, h = outer.bottom - outer.top; attempt < 2; attempt++) {
    RECT now, inside;
    GetWindowRect(window_, &now);
    const int x = std::max(screen.rcWork.left, std::min(now.left, screen.rcWork.right - w)), y = std::max(screen.rcWork.top, std::min(now.top, screen.rcWork.bottom - h));
    SetWindowPos(window_, nullptr, x, y, w, h, SWP_NOZORDER | SWP_NOACTIVATE);
    GetClientRect(window_, &inside);
    if (inside.right == size.cx && inside.bottom == size.cy) break;
    w += size.cx - inside.right;
    h += size.cy - inside.bottom;
  }
  layout(true);
  RedrawWindow(window_, nullptr, nullptr, RDW_INVALIDATE | RDW_ALLCHILDREN);
}

void MainWindow::apply(View view) {
  if (view == view_) return;
  const auto usable = [this] { return view_.primary && enabled(view_.primary) ? view_.primary : static_cast<int>(kNoButton); };
  const int before = usable();
  view_ = std::move(view);
  const int now = usable();
  for (size_t i = 0; i < rows_.size(); i++) {
    const bool used = i < view_.rows.size();
    if (used) setText(rows_[i].first, view_.rows[i].label), setText(rows_[i].second, view_.rows[i].detail);
    ShowWindow(rows_[i].first, used ? SW_SHOWNA : SW_HIDE);
    ShowWindow(rows_[i].second, used ? SW_SHOWNA : SW_HIDE);
  }
  setText(headline_, view_.headline);
  setText(body_, view_.body);
  for (const auto& [id, window] : buttons_) {
    EnableWindow(window, enabled(id));
    ShowWindow(window, contains(view_.extra, id) || contains(view_.main, id) ? SW_SHOWNA : SW_HIDE);
  }
  arrange();

  // The keyboard follows the main button, and is never left on one that is gone or switched off.
  const HWND active = GetActiveWindow() == window_ ? GetFocus() : focus_;
  const auto held = std::find_if(buttons_.begin(), buttons_.end(), [active](const auto& b) { return b.second == active; });
  if (now != before || held == buttons_.end() || !enabled(held->first)) {
    focus_ = now ? buttons_.at(now) : nullptr;
    if (GetActiveWindow() == window_) SetFocus(focus_ ? focus_ : window_);
  }

  const bool working = std::any_of(view_.rows.begin(), view_.rows.end(), [](const Row& r) { return r.mark == Mark::Working; });
  if (working && animationsWanted()) SetTimer(window_, kSpinTimer, 60, nullptr);
  else KillTimer(window_, kSpinTimer);
}

bool MainWindow::enabled(int id) const { return (contains(view_.extra, id) || contains(view_.main, id)) && !contains(view_.disabled, id); }

// ---- drawing ----

void MainWindow::drawMark(HDC dc, const RECT& at, Mark mark) const {
  using namespace Gdiplus;
  Painter g(dc);
  g.SetPixelOffsetMode(PixelOffsetModeHalf);
  const float x = static_cast<float>(at.left) * kFine, y = static_cast<float>(at.top) * kFine, d = static_cast<float>(at.right - at.left) * kFine;
  const auto line = [&](Color c, float width, std::initializer_list<PointF> points) {
    Pen pen(c, d * width);
    pen.SetStartCap(LineCapRound);
    pen.SetEndCap(LineCapRound);
    pen.SetLineJoin(LineJoinRound);
    std::vector<PointF> at_;
    for (const PointF& p : points) at_.emplace_back(x + p.X * d, y + p.Y * d);
    g.DrawLines(&pen, at_.data(), static_cast<INT>(at_.size()));
  };
  const auto disc = [&](COLORREF c) {
    const SolidBrush brush(color(c));
    g.FillEllipse(&brush, x, y, d, d);
  };
  const Color ink = color(kBack);
  switch (mark) {
    case Mark::Waiting: {
      const Pen pen(color(kRing), d * 0.08f);
      g.DrawEllipse(&pen, x + d * 0.12f, y + d * 0.12f, d * 0.76f, d * 0.76f);
      break;
    }
    case Mark::Working: {
      const Pen track(color(kEdge), d * 0.13f);
      Pen moving(color(kGold), d * 0.13f);
      moving.SetStartCap(LineCapRound);
      moving.SetEndCap(LineCapRound);
      g.DrawEllipse(&track, x + d * 0.1f, y + d * 0.1f, d * 0.8f, d * 0.8f);
      g.DrawArc(&moving, x + d * 0.1f, y + d * 0.1f, d * 0.8f, d * 0.8f, static_cast<float>(spin_ * 24 % 360) - 90, 100);
      break;
    }
    case Mark::Good:
      disc(kGreen);
      line(ink, 0.12f, {{0.28f, 0.53f}, {0.44f, 0.68f}, {0.72f, 0.36f}});
      break;
    case Mark::Warning:
      disc(kGold);
      line(ink, 0.13f, {{0.5f, 0.25f}, {0.5f, 0.54f}});
      line(ink, 0.13f, {{0.5f, 0.745f}, {0.5f, 0.75f}});
      break;
    case Mark::Bad:
      disc(kRed);
      line(color(RGB(255, 255, 255)), 0.12f, {{0.34f, 0.34f}, {0.66f, 0.66f}});
      line(color(RGB(255, 255, 255)), 0.12f, {{0.66f, 0.34f}, {0.34f, 0.66f}});
      break;
  }
}

void MainWindow::paint() {
  PAINTSTRUCT ps;
  const HDC target = BeginPaint(window_, &ps);
  {
    const Canvas canvas(target, ps.rcPaint);
    canvas.fill(kBack);
    const auto panel = [&](const RECT& area, COLORREF accent) {
      if (IsRectEmpty(&area)) return;
      Painter g(canvas.dc());
      Gdiplus::GraphicsPath shape;
      rounded(shape, canvas.at(area), px(12));
      const Gdiplus::SolidBrush brush(color(kPanel));
      const Gdiplus::Pen edge(color(kEdge), static_cast<float>(std::max(1, px(1))) * kFine);
      g.FillPath(&brush, &shape);
      if (accent != kPanel) {
        const RECT r = canvas.at(area);
        const Gdiplus::SolidBrush strip(color(accent));
        g.SetClip(&shape);
        g.FillRectangle(&strip, static_cast<float>(r.left) * kFine, static_cast<float>(r.top) * kFine, static_cast<float>(px(5)) * kFine, static_cast<float>(r.bottom - r.top) * kFine);
        g.ResetClip();
      }
      g.DrawPath(&edge, &shape);
    };
    panel(place_.list, kPanel);
    panel(place_.message, view_.tone == Tone::Good ? kGreen : view_.tone == Tone::Warning ? kGold : view_.tone == Tone::Bad ? kRed : kRing);
    for (size_t i = 0; i < place_.marks.size() && i < view_.rows.size(); i++) {
      if (RECT common; IntersectRect(&common, &place_.marks[i], &ps.rcPaint)) drawMark(canvas.dc(), canvas.at(place_.marks[i]), view_.rows[i].mark);
    }
    const RECT icon = canvas.at(place_.icon);
    if (fonts_->icon) DrawIconEx(canvas.dc(), icon.left, icon.top, fonts_->icon, icon.right - icon.left, icon.bottom - icon.top, 0, nullptr, DI_NORMAL);
  }
  EndPaint(window_, &ps);
}

void MainWindow::drawButton(const DRAWITEMSTRUCT& item) const {
  const int id = static_cast<int>(item.CtlID);
  const Canvas canvas(item.hDC, item.rcItem);
  const bool off = item.itemState & ODS_DISABLED, pressed = item.itemState & ODS_SELECTED, hot = hot_ == item.hwndItem;
  const COLORREF behind = contains(view_.extra, id) ? kPanel : kBack;
  COLORREF face = kButton, text = kText, edge = kEdge;
  if (off) face = behind, text = kFaint;
  else if (id == view_.primary) face = edge = kGold, text = kInk;
  else if (id == kEmergency) face = edge = kRed, text = RGB(255, 255, 255);
  if (!off && pressed) face = edge = blend(face, RGB(0, 0, 0), 22);
  else if (!off && hot) face = face == kButton ? kRaised : blend(face, RGB(255, 255, 255), 15);

  RECT area = canvas.at(item.rcItem);
  canvas.fill(behind);
  {
    Painter g(canvas.dc());
    if ((item.itemState & ODS_FOCUS) && !(item.itemState & ODS_NOFOCUSRECT)) {
      Gdiplus::GraphicsPath shape;
      RECT ring = area;
      InflateRect(&ring, -px(1) / 2, -px(1) / 2);
      rounded(shape, ring, px(11));
      const Gdiplus::SolidBrush brush(color(kGold)), inside(color(behind));
      g.FillPath(&brush, &shape);
      InflateRect(&ring, -px(2), -px(2));
      Gdiplus::GraphicsPath hole;
      rounded(hole, ring, px(9));
      g.FillPath(&inside, &hole);
    }
    InflateRect(&area, -px(4), -px(4));
    Gdiplus::GraphicsPath shape;
    rounded(shape, area, px(8));
    const Gdiplus::SolidBrush brush(color(face));
    const Gdiplus::Pen pen(color(edge), static_cast<float>(std::max(1, px(1))) * kFine);
    g.FillPath(&brush, &shape);
    g.DrawPath(&pen, &shape);
  }
  wchar_t label[64];
  GetWindowTextW(item.hwndItem, label, ARRAYSIZE(label));
  const HGDIOBJ old = SelectObject(canvas.dc(), fonts_->button);
  SetBkMode(canvas.dc(), TRANSPARENT);
  SetTextColor(canvas.dc(), text);
  if (pressed) OffsetRect(&area, 0, px(1));
  DrawTextW(canvas.dc(), label, -1, &area, DT_CENTER | DT_VCENTER | DT_SINGLELINE | (item.itemState & ODS_NOACCEL ? DT_HIDEPREFIX : 0));
  SelectObject(canvas.dc(), old);
}

// ---- messages ----

LRESULT CALLBACK MainWindow::route(HWND window, UINT message, WPARAM w, LPARAM l) {
  if (message == WM_NCCREATE) {
    auto* self = static_cast<MainWindow*>(reinterpret_cast<CREATESTRUCTW*>(l)->lpCreateParams);
    self->window_ = window;
    SetWindowLongPtrW(window, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(self));
  }
  auto* self = reinterpret_cast<MainWindow*>(GetWindowLongPtrW(window, GWLP_USERDATA));
  return self ? self->handle(message, w, l) : DefWindowProcW(window, message, w, l);
}

LRESULT CALLBACK MainWindow::buttonRoute(HWND window, UINT message, WPARAM w, LPARAM l, UINT_PTR, DWORD_PTR owner) {
  auto* self = reinterpret_cast<MainWindow*>(owner);
  if (message == WM_ERASEBKGND) return 1;
  if (message == WM_MOUSEMOVE && self->hot_ != window) {
    self->hot_ = window;
    TRACKMOUSEEVENT track{sizeof track, TME_LEAVE, window, 0};
    TrackMouseEvent(&track);
    InvalidateRect(window, nullptr, FALSE);
  } else if (message == WM_MOUSELEAVE) {
    self->hot_ = nullptr;
    InvalidateRect(window, nullptr, FALSE);
  } else if (message == WM_NCDESTROY) {
    RemoveWindowSubclass(window, buttonRoute, 1);
  }
  return DefSubclassProc(window, message, w, l);
}

LRESULT MainWindow::handle(UINT message, WPARAM w, LPARAM l) {
  if (message == commandMessage()) return static_cast<LRESULT>(events_.onCommand(static_cast<Command>(w)));
  switch (message) {
    case kMailMessage: events_.onMail(); return 0;
    case WM_COMMAND:
      if (HIWORD(w) == BN_CLICKED && l && enabled(LOWORD(w))) events_.onButton(LOWORD(w));
      return 0;
    case WM_TIMER:
      if (w == kSpinTimer) {
        spin_++;
        for (size_t i = 0; i < place_.marks.size() && i < view_.rows.size(); i++) {
          if (view_.rows[i].mark == Mark::Working) InvalidateRect(window_, &place_.marks[i], FALSE);
        }
      } else {
        events_.onTimer(w);
      }
      return 0;
    case WM_HOTKEY: events_.onHotkey(); return 0;
    case WM_CLOSE: events_.onClose(); return 0;
    case WM_QUERYENDSESSION: return TRUE;
    case WM_ENDSESSION:
      if (w) events_.onWindowsEnds();
      return 0;
    case WM_PAINT: paint(); return 0;
    case WM_ERASEBKGND: return 1;
    case WM_DRAWITEM: drawButton(*reinterpret_cast<DRAWITEMSTRUCT*>(l)); return TRUE;
    case WM_CTLCOLORSTATIC: {
      const HWND control = reinterpret_cast<HWND>(l);
      const HDC dc = reinterpret_cast<HDC>(w);
      const bool onBack = control == title_ || control == version_;
      COLORREF text = control == version_ ? kMuted : control == body_ ? kSoft : kText;
      for (size_t i = 0; i < rows_.size() && i < view_.rows.size(); i++) {
        if (control != rows_[i].second) continue;
        const Mark mark = view_.rows[i].mark;
        text = mark == Mark::Bad ? kLightRed : mark == Mark::Warning ? kGold : mark == Mark::Waiting ? kMuted : kSoft;
      }
      SetTextColor(dc, text);
      SetBkColor(dc, onBack ? kBack : kPanel);
      return reinterpret_cast<LRESULT>(onBack ? fonts_->back : fonts_->panel);
    }
    case WM_DPICHANGED:
      dpi_ = LOWORD(w);
      if (const RECT* to = reinterpret_cast<const RECT*>(l)) SetWindowPos(window_, nullptr, to->left, to->top, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
      setIcons();
      arrange();
      return 0;
    case WM_SIZE:
      if (w == SIZE_RESTORED && stale_) arrange();
      return 0;
    case WM_DISPLAYCHANGE: arrange(); return 0;
    case WM_ACTIVATE:
      if (LOWORD(w) == WA_INACTIVE) {
        if (const HWND now = GetFocus(); now && IsChild(window_, now)) focus_ = now;
      } else {
        events_.onActivated();
      }
      return DefWindowProcW(window_, message, w, l);
    case WM_NEXTDLGCTL:  // the arrow keys; Windows only answers this for its own dialogs
      if (const HWND next = LOWORD(l) ? reinterpret_cast<HWND>(w) : GetNextDlgTabItem(window_, GetFocus(), w != 0)) SetFocus(next);
      return 0;
    case WM_SETFOCUS:
      if (focus_ && IsWindowVisible(focus_) && IsWindowEnabled(focus_)) SetFocus(focus_);
      return 0;
    case WM_DESTROY: PostQuitMessage(0); return 0;
    case WM_NCDESTROY: {
      const HWND window = std::exchange(window_, nullptr);
      SetWindowLongPtrW(window, GWLP_USERDATA, 0);
      return DefWindowProcW(window, message, w, l);
    }
    default: return DefWindowProcW(window_, message, w, l);
  }
}

bool MainWindow::keyboard(MSG& message) {
  if (!window_ || (message.hwnd != window_ && !IsChild(window_, message.hwnd))) return false;
  // Windows would take a plain letter for Alt with this letter. This window can appear while somebody is typing elsewhere,
  // and a stray x must not end the program.
  if (message.message == WM_CHAR) return true;
  if (message.message == WM_KEYDOWN && message.wParam == VK_RETURN) {
    // Drawn buttons do not get Enter from Windows: the button with the keyboard focus wins, then the gold one.
    if (message.lParam & (1 << 30)) return true;  // the key is held down
    const int focused = GetDlgCtrlID(GetFocus()), id = buttons_.contains(focused) ? focused : view_.primary;
    if (id && enabled(id)) events_.onButton(id);
    return true;
  }
  return IsDialogMessageW(window_, &message);
}

void MainWindow::raise() const {
  // Windows does not let a background program take the front. Being on top for a moment is allowed and enough to be seen.
  SetWindowPos(window_, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
  SetWindowPos(window_, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
}

static void flash(HWND window) {
  FLASHWINFO info{sizeof info, window, FLASHW_TRAY, 4, 0};
  FlashWindowEx(&info);
}

void MainWindow::show() {
  ShowWindow(window_, IsIconic(window_) ? SW_RESTORE : SW_SHOW);
  raise();
  if (!SetForegroundWindow(window_)) flash(window_);
}

void MainWindow::showQuietly() {
  if (IsIconic(window_) || !IsWindowVisible(window_)) ShowWindow(window_, SW_SHOWNOACTIVATE);
  raise();
  if (GetForegroundWindow() != window_) flash(window_);
}

void MainWindow::minimise() {
  if (IsIconic(window_)) return;
  // SW_MINIMIZE passes the keyboard on to the next window, SW_SHOWMINNOACTIVE leaves it where it is.
  ShowWindow(window_, GetForegroundWindow() == window_ ? SW_MINIMIZE : SW_SHOWMINNOACTIVE);
}
