local t = {10, 20, 30}
print(#t, t[1], t[3], t[4])
t[#t + 1] = 40
print(#t, t[4])
t[2] = nil
print(t[2], t[1])
t = {x = 1, y = 2, ["a b"] = 3, [10] = "ten"}
print(t.x, t.y, t["a b"], t[10], t.z)
t.x = t.x + 5
t.z = "new"
print(t.x, t.z)
t.inner = {value = {deep = "found"}}
print(t.inner.value.deep)
local matrix = {}
for i = 1, 3 do matrix[i] = {} for j = 1, 3 do matrix[i][j] = i * j end end
print(matrix[2][3], matrix[3][3], #matrix, #matrix[1])
local alias = matrix
alias[1][1] = 99
print(matrix[1][1])
local list = {}
for i = 1, 25 do list[i] = i * i end
print(#list, list[10], list[25])
table.insert(list, "last") table.insert(list, 1, "first")
print(#list, list[1], list[2], list[27])
print(table.remove(list), table.remove(list, 1), #list, list[1])
print(table.concat({1, 2, 3}, ", "), table.concat({"a", "b"}), table.concat({}, "x"))
local stack = {}
for i = 1, 5 do stack[#stack + 1] = i end
while #stack > 0 do io.write(stack[#stack], " ") stack[#stack] = nil end print(#stack)
stack[1] = "again" stack[2] = "more"
print(#stack, stack[1], stack[2])
local holes = {}
holes[3] = 3 holes[2] = 2 holes[1] = 1
print(#holes)
print(#{1, 2, nil, 4} >= 2, #"hello", #"")
local mixed = {1, 2, x = "x", 3, }
print(#mixed, mixed.x, mixed[3])
t = {[1] = "a", [2] = "b"}
print(#t)
local key = {}
t[key] = "by table" t[true] = "by boolean"
print(t[key], t[true], t[false])
local created = table.create(3)
print(#created, created[1])
created[1] = "x"
print(#created, created[1], #table.create(2, 2))
