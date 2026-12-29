-- length
do
print(#"é", #"€", #"🟩", #"abc", #"héllo wörld", #"日本語")
end
-- roundtrip
do
print("é€🟩 日本語 ‹›⟨⟩¦ ⣂⡀⠁ ñ α я ש ع ह 한글 ♟♜ ⌛ ﷽ 𝔸 🇳🇿 👨‍👩‍👧 ½ ÷ \u{1F600}")
end
-- escapes
do
print("\xE2\x82\xAC", "\226\130\172", "\u{20AC}", "\u{48}\u{e9}\u{1F7E9}", "\065\10b")
end
-- byte
do
print(("é"):byte(1, -1)) print(("🟩"):byte(1, -1)) print(string.byte("\0\1\127\128\255", 1, 5))
end
-- char
do
print(string.char(72, 105), string.char(195, 169), string.char(), #string.char(0, 200, 255)) print(pcall(string.char, 256)) print(pcall(string.char, -1))
end
-- sub
do
local s = "añb" print(#s, s:sub(1, 1), s:sub(2, 3), s:sub(4), s:sub(-1))
end
-- reverse upper
do
local s = "é" print(s:reverse():reverse() == s, s:upper() == s, ("aé"):upper(), #s:rep(3), s:rep(2, "¦"))
end
-- compare
do
print("é" > "z", "a" < "é", "é" == "\u{e9}", "€" > "é", "\1" < "\2", "\t" < " ", "" < "\0", "Z" < "a")
end
-- keys
do
local t = {["é"] = 1, ["¦"] = 2} print(t["é"], t["¦"], t["\xC3\xA9"]) t["›"] = 3 print(t["›"])
end
-- tostring numbers in strings
do
print("¦" .. 5 .. "‹x›" .. 1.5)
end
-- long bracket
do
print([[é ‹a›
second ¦ line]], #[==[
é]==])
end
-- comment
do
-- ‹é› ¦ ⟨
print(1) --[[ ¦ ]] print(2)
end
-- find plain
do
print(("aéb"):find("b", 1, true), ("aéb"):find("é", 1, true))
end
-- concat
do
local t = {} for i = 1, 3 do t[i] = "█" end print(table.concat(t, "·"), #table.concat(t))
end
-- big escapes
do
print(#"\u{7FFFFFFF}", #"\u{10FFFF}", #"\u{800}", #"\u{7FF}", #"\u{7F}", #"\u{80}", #"\u{200000}", #"\u{3FFFFFF}", #"\u{4000000}")
print(("\u{7FFFFFFF}"):byte(1, -1))
end
-- z escape
do
print("a\z
       é\z   b", '\'"', "\"'")
end
-- raw line
do
print("a\
é")
end
-- utf8.char
do
print(utf8.char(72, 228, 8364, 128512), utf8.char(), #utf8.char(0x7FFFFFFF), utf8.char(65)) print(pcall(utf8.char, -1))
end
-- utf8.len
do
print(utf8.len("héllo"), utf8.len(""), utf8.len("日本語"), utf8.len("a\xffb"), utf8.len("héllo", 2), utf8.len("héllo", 3)) print(utf8.len("héllo", -2), utf8.len("abc", 4), utf8.len("abc", 1, 2)) print(pcall(utf8.len, "abc", 5))
end
-- utf8.codepoint
do
print(utf8.codepoint("héllo", 1, -1)) print(utf8.codepoint("€")) print(utf8.codepoint("abc", 2)) print(pcall(utf8.codepoint, "\xff")) print(pcall(utf8.codepoint, "abc", 4))
end
-- utf8.offset
do
print(utf8.offset("héllo", 3), utf8.offset("héllo", -1), utf8.offset("héllo", 0, 3), utf8.offset("abc", 4), utf8.offset("abc", 5), utf8.offset("héllo", 1)) print(pcall(utf8.offset, "é", 1, 2))
end
-- utf8.codes
do
for p, c in utf8.codes("hé€🟩") do io.write(p, ":", c, " ") end print() print(pcall(function() for p, c in utf8.codes("a\xffb") do io.write(p, " ") end end))
end
-- utf8.codes utf8.char
do
for _, c in utf8.codes("añ") do io.write(utf8.char(c), "|") end print()
end
-- charpattern
do
print(utf8.charpattern == "[\0-\x7F\xC2-\xFD][\x80-\xBF]*", #utf8.charpattern)
end
-- gmatch charpattern
do
for c in ("hé€"):gmatch(utf8.charpattern) do io.write(c, "|") end print()
end
-- utf8 lax
do
print(utf8.len("\u{7FFFFFFF}"), utf8.len("\u{7FFFFFFF}", 1, -1, true), utf8.codepoint("\u{7FFFFFFF}", 1, 1, true)) print(utf8.len("\xed\xa0\x80"), utf8.len("\xc0\x80"))
end
-- nul
do
print(#"a\0b", ("a\0b"):byte(2), "a\0b" == "a\0b", "a\0b" < "a\0c")
end
-- controls
do
print(("\1\31"):byte(1, -1), #"\r\n", ("\r"):byte())
end
-- characters that stand for bytes
do
print(("⢀x"):rep(3), ("⣿⡀"):rep(4), #("⢀x"):rep(3), ("⣂⢀"):byte(1, -1))
end
