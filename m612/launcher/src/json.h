// The little JSON the launcher needs: a strict reader for messages from outside and safe text output.
#pragma once
#include <cstdint>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

struct Json {
  enum class Type { Null, Bool, Number, String, Array, Object };
  Type type = Type::Null;
  bool boolean = false;
  double number = 0;
  std::string string;  // UTF-8
  std::vector<Json> items;
  std::vector<std::pair<std::string, Json>> members;

  const Json* get(std::string_view key) const;  // nullptr when missing or when this is no object
  /** The text of a member, or nothing when it is missing or no text. */
  std::optional<std::string> text(std::string_view key) const;
  /** A whole number between low and high, or nothing. */
  std::optional<int64_t> whole(std::string_view key, int64_t low, int64_t high) const;
  std::optional<bool> yes(std::string_view key) const;
};

/** Reads one complete JSON text. Anything not allowed by RFC 8259, or nested too deeply, is refused. */
std::optional<Json> parseJson(std::string_view text);

/** Quotation marks and escapes included. Windows names can hold half characters: they survive as \udXXX. */
std::string jsonText(std::wstring_view text);
std::string jsonText(std::string_view utf8Text);
