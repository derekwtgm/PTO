#include "json.h"

#include <charconv>
#include <cmath>

#include "base.h"

const Json* Json::get(std::string_view key) const {
  if (type != Type::Object) return nullptr;
  for (const auto& [name, value] : members) {
    if (name == key) return &value;
  }
  return nullptr;
}

std::optional<std::string> Json::text(std::string_view key) const {
  const Json* v = get(key);
  if (!v || v->type != Type::String) return std::nullopt;
  return v->string;
}

std::optional<int64_t> Json::whole(std::string_view key, int64_t low, int64_t high) const {
  const Json* v = get(key);
  if (!v || v->type != Type::Number || v->number != std::floor(v->number)) return std::nullopt;
  if (v->number < static_cast<double>(low) || v->number > static_cast<double>(high)) return std::nullopt;
  return static_cast<int64_t>(v->number);
}

std::optional<bool> Json::yes(std::string_view key) const {
  const Json* v = get(key);
  if (!v || v->type != Type::Bool) return std::nullopt;
  return v->boolean;
}

namespace {

class Reader {
 public:
  explicit Reader(std::string_view text) : at_(text.data()), end_(text.data() + text.size()) {}

  bool whole(Json& out) {
    space();
    if (!value(out, 0)) return false;
    space();
    return at_ == end_;
  }

 private:
  static constexpr int kDepth = 16;

  void space() {
    while (at_ < end_ && (*at_ == ' ' || *at_ == '\t' || *at_ == '\n' || *at_ == '\r')) at_++;
  }

  bool take(char c) {
    if (at_ == end_ || *at_ != c) return false;
    at_++;
    return true;
  }

  bool word(std::string_view w) {
    if (static_cast<size_t>(end_ - at_) < w.size() || std::string_view(at_, w.size()) != w) return false;
    at_ += w.size();
    return true;
  }

  bool value(Json& out, int depth) {
    if (at_ == end_ || depth > kDepth) return false;
    switch (*at_) {
      case '{': return object(out, depth);
      case '[': return array(out, depth);
      case '"': out.type = Json::Type::String; return string(out.string);
      case 't': out.type = Json::Type::Bool; out.boolean = true; return word("true");
      case 'f': out.type = Json::Type::Bool; return word("false");
      case 'n': return word("null");
      default: return number(out);
    }
  }

  bool object(Json& out, int depth) {
    out.type = Json::Type::Object;
    take('{');
    space();
    if (take('}')) return true;
    do {
      space();
      auto& member = out.members.emplace_back();
      if (!string(member.first)) return false;
      space();
      if (!take(':')) return false;
      space();
      if (!value(member.second, depth + 1)) return false;
      space();
    } while (take(','));
    return take('}');
  }

  bool array(Json& out, int depth) {
    out.type = Json::Type::Array;
    take('[');
    space();
    if (take(']')) return true;
    do {
      space();
      if (!value(out.items.emplace_back(), depth + 1)) return false;
      space();
    } while (take(','));
    return take(']');
  }

  bool digits() {
    const char* from = at_;
    while (at_ < end_ && *at_ >= '0' && *at_ <= '9') at_++;
    return at_ > from;
  }

  bool number(Json& out) {
    out.type = Json::Type::Number;
    const char* from = at_;
    take('-');
    if (!take('0') && !digits()) return false;
    if (take('.') && !digits()) return false;
    if (take('e') || take('E')) {
      if (!take('+')) take('-');
      if (!digits()) return false;
    }
    const auto [end, error] = std::from_chars(from, at_, out.number);
    return error == std::errc() && end == at_ && std::isfinite(out.number);
  }

  bool four(unsigned& out) {
    if (end_ - at_ < 4) return false;
    const auto [end, error] = std::from_chars(at_, at_ + 4, out, 16);
    if (error != std::errc() || end != at_ + 4) return false;
    at_ += 4;
    return true;
  }

  static void put(std::string& out, unsigned c) {
    const auto add = [&out](unsigned b) { out += static_cast<char>(b); };
    if (c < 0x80) {
      add(c);
    } else if (c < 0x800) {
      add(0xc0 | (c >> 6));
      add(0x80 | (c & 63));
    } else if (c < 0x10000) {
      add(0xe0 | (c >> 12));
      add(0x80 | ((c >> 6) & 63));
      add(0x80 | (c & 63));
    } else {
      add(0xf0 | (c >> 18));
      add(0x80 | ((c >> 12) & 63));
      add(0x80 | ((c >> 6) & 63));
      add(0x80 | (c & 63));
    }
  }

  bool string(std::string& out) {
    if (!take('"')) return false;
    while (at_ < end_) {
      const char c = *at_++;
      if (c == '"') return true;
      if (static_cast<unsigned char>(c) < 0x20) return false;
      if (c != '\\') {
        out += c;
        continue;
      }
      if (at_ == end_) return false;
      switch (*at_++) {
        case '"': out += '"'; break;
        case '\\': out += '\\'; break;
        case '/': out += '/'; break;
        case 'b': out += '\b'; break;
        case 'f': out += '\f'; break;
        case 'n': out += '\n'; break;
        case 'r': out += '\r'; break;
        case 't': out += '\t'; break;
        case 'u': {
          unsigned first = 0, second = 0;
          if (!four(first)) return false;
          if (first >= 0xd800 && first < 0xdc00 && word("\\u")) {
            if (!four(second)) return false;
            if (second >= 0xdc00 && second < 0xe000) {
              put(out, 0x10000 + ((first - 0xd800) << 10) + (second - 0xdc00));
              break;
            }
            put(out, 0xfffd);
            first = second;
          }
          put(out, first >= 0xd800 && first < 0xe000 ? 0xfffd : first);
          break;
        }
        default: return false;
      }
    }
    return false;
  }

  const char* at_;
  const char* end_;
};

}  // namespace

std::optional<Json> parseJson(std::string_view text) {
  Json out;
  if (!validUtf8(text) || !Reader(text).whole(out)) return std::nullopt;
  return out;
}

std::string jsonText(std::wstring_view text) {
  std::string out = "\"";
  const auto escape = [&out](wchar_t c) {
    static constexpr char digits[] = "0123456789abcdef";
    out += "\\u";
    for (int shift = 12; shift >= 0; shift -= 4) out += digits[(c >> shift) & 15];
  };
  for (size_t i = 0; i < text.size(); i++) {
    const wchar_t c = text[i];
    if (c == L'"' || c == L'\\') (out += '\\') += static_cast<char>(c);
    else if (c < 0x20 || c == 0x7f) escape(c);
    else if (c < 0x80) out += static_cast<char>(c);
    else if (IS_HIGH_SURROGATE(c) && i + 1 < text.size() && IS_LOW_SURROGATE(text[i + 1])) out += utf8(text.substr(i++, 2));
    else if (IS_HIGH_SURROGATE(c) || IS_LOW_SURROGATE(c)) escape(c);
    else out += utf8(text.substr(i, 1));
  }
  return out + "\"";
}

std::string jsonText(std::string_view utf8Text) { return jsonText(std::wstring_view(wide(utf8Text))); }
