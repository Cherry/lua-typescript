local t = {5, 2, 8, 1, 9, 3}
table.sort(t)
print(table.concat(t, " "))
table.sort(t, function(a, b) return a > b end)
print(table.concat(t, " "))
local names = {"pear", "apple", "fig"}
table.sort(names)
print(table.concat(names, " "))
local people = {{name = "Ann", age = 30}, {name = "Bob", age = 25}}
table.sort(people, function(a, b) return a.age < b.age end)
print(people[1].name, people[2].name)
