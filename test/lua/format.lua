-- basic
do
print(string.format("%d %s %i %%", 42, "x", 7), string.format("no"), string.format("%s", nil), string.format("%s %s", true, 1.5), string.format("%d", 3.0), string.format("%d", "10"))
end
-- width
do
print(string.format("[%5d][%-5d][%05d][%+d][% d][%+05d][%5s][%-5s][%.2s][%5.1s]", 42, 42, 42, 42, 42, 42, "ab", "ab", "abc", "xyz"))
end
-- negative
do
print(string.format("[%5d][%-5d][%05d][%+d][% d][%.4d][%8.4d][%-8.4d|][%08.4d]", -42, -42, -42, -42, -42, -42, -42, -42, 42))
end
-- hex
do
print(string.format("%x %X %#x %#X %o %#o %08x %.4x %5x|%-5x|", 255, 255, 255, 255, 8, 8, 48879, 10, 10, 10), string.format("%x", -1), string.format("%#x", 0), string.format("%o", -1), string.format("%u", 5))
end
-- float f
do
print(string.format("%f %.2f %.0f %5.1f|%-8.2f|%08.3f %+.1f %.10f", 3.14159, 2.005, 2.5, 3.14159, 1.5, -3.14159, 2.0, 0.1), string.format("%.3f", 2/3), string.format("%.0f", 0.5), string.format("%.0f", 1.5), string.format("%#.0f", 3), string.format("%.2f", 1e15), string.format("%f", 5), string.format("%.1f", 0.05), string.format("%.3f", -0.0001))
end
-- float e
do
print(string.format("%e %.2e %E %.0e %#.0e", 12345.678, 0.00012345, 1e100, 15000, 3), string.format("%e", 0), string.format("%.3e", 9.9996), string.format("%10.1e|%-12.1e|", 1.5, 1.5))
end
-- float g
do
print(string.format("%g %g %g %g %.3g %.10g %G %#g %#.3g", 100000, 1e6, 0.0001, 0.00001, 1234.5, 0.1, 1e-10, 1, 1), string.format("%g", 0), string.format("%g", 1e20), string.format("%.0g", 15), string.format("%.14g", 3.14159265358979), string.format("%.17g", 0.1), string.format("%g", 123456789))
end
-- special
do
local run, message = load([==[
print(string.format("%f %e %g %.1f %5f|%05f|%-5f|%+f", 1/0, -1/0, 0/0, 1/0, 1/0, 1/0, 1/0, 1/0), string.format("%F %G %E", 1/0, 1/0, -(0/0)))
]==], "=part")
if run then print(pcall(run)) else print(message) end
end
-- hexfloat
do
print(string.format("%a %A %a %a %a", 1, 0.1, 0.5, -3.75, 0), string.format("%a", 1e300), string.format("%a", 1/3))
end
-- char
do
print(string.format("%c%c%c", 76, 117, 97), string.format("[%3c][%-3c]", 65, 66))
end
-- quoted
do
print(string.format("%q", 'he said "hi"\n\\ \r\0001\1x\127'), string.format("%q %q %q %q", 1, 1.5, true, nil), string.format("%q", 1/3), string.format("%q %q %q", 1/0, -1/0, 0/0), string.format("%q", math.mininteger), string.format("%q", 0.0))
end
-- tostring
do
print(string.format("%s", setmetatable({}, {__tostring = function() return "obj" end})), string.format("%-6s|", setmetatable({}, {__tostring = function() return "obj" end})), string.format("%s", print) ~= nil)
end
-- errors
do
print(pcall(string.format, "%y", 1)) print(pcall(string.format, "%", 1)) print(pcall(string.format, "%123d", 1)) print(pcall(string.format, "%d")) print(pcall(string.format, "%d", "x")) print(pcall(string.format, "%d", 1.5)) print(pcall(string.format, "%#d", 1)) print(pcall(string.format, "%10q", "x")) print(pcall(string.format, "%.123f", 1)) print(pcall(string.format, "%q", {})) print(pcall(string.format, "%d %d", 1)) print(pcall(string.format, "%.5c", 1)) print(pcall(string.format, "%s")) print(pcall(string.format, "%d", {}))
end
-- error names
do
print(pcall(function() string.format("%d", "x") end)) print(pcall(function() ("%d"):format("x") end)) print(pcall(function() return ("%d"):format("x") end))
end
-- utf8 in format
do
print(string.format("%5s|%.2s|", "é", "é"), string.format("%s", "日本"))
end
-- money
do
local function money(n) local s = string.format("%.2f", n) local k repeat s, k = s:gsub("^(-?%d+)(%d%d%d)", "%1,%2") until k == 0 return s end print(money(1234567.891), money(-1234.5), money(12))
end
