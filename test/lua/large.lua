-- lines
do
x = 0 load(("x = x + 1\n"):rep(1100))() print(x)
end
-- one line
do
x = 0 load(("x = x + 1 "):rep(250))() print(x)
end
-- list
do
local parts = {} for i = 1, 150 do parts[i] = i end local text = table.concat(parts, ",") local t = load("return {" .. text .. "}")() print(#t, t[94], t[95], t[150]) print(select("#", load("return " .. text)()), (select(120, table.unpack(t))))
end
-- line of an error
do
print(load(("x = x + 1\n"):rep(950) .. "x = = 1", "=long"))
end
-- long string
do
local text = load("return '" .. ("abcdefg "):rep(1200) .. "é'")() print(#text, text:sub(-10)) print(text)
end
