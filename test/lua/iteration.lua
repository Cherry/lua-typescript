for i, v in ipairs({"a", "b", "c"}) do io.write(i, v, " ") end print()
for i, v in ipairs({1, 2, nil, 4}) do io.write(i, v, " ") end print()
for k, v in pairs({1, 2, 3}) do io.write(k, ":", v, " ") end print()
local t, n = {a = 1, b = 2, c = 3}, 0
for k, v in pairs(t) do n = n + v end print(n)
for k in pairs(t) do t[k] = nil end
print(next(t))
print(next({}), next({5}))
local function range(n) local i = 0 return function() i = i + 1 if i <= n then return i end end end
for i in range(4) do io.write(i, " ") end print()
local function step(limit, i) if i < limit then return i + 1, i * i end end
for i, square in step, 5, 0 do io.write(i, "=", square, " ") end print()
for i, row in ipairs({{1, 2}, {3, 4}}) do for j, v in ipairs(row) do io.write(v, " ") end end print()
