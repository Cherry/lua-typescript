-- continue, breaking out of several loops, and going back
for i = 1, 6 do
	if i % 2 == 0 then goto continue end
	print(i)
	::continue::
end
for i = 1, 3 do
	for j = 1, 3 do
		if i * j == 4 then goto done end
		print(i, j)
	end
end
::done::
do
	local n = 0
	::again::
	n = n + 1
	if n < 4 then goto again end
	print(n)
end
-- a label can have the same name in another block
do goto same; print("skipped") ::same:: print("first") end
do goto same; print("skipped") ::same:: print("second") end
-- each time around makes a new variable
local functions = {}
do
	local i = 1
	::top::
	local own = i * 10
	functions[i] = function() own = own + 1 return own end
	i = i + 1
	if i <= 3 then goto top end
end
print(functions[1](), functions[1](), functions[2](), functions[3]())
local x = 0
while true do
	x = x + 1
	if x == 2 then goto next end
	if x > 4 then break end
	print("x", x)
	::next::
end
repeat
	if x then goto out end
	print("never")
	::out::
until true
print((function() goto over do return 1 end ::over:: return 2 end)())

-- Trailing labels are outside the scope of locals in this block.
do goto finish local skipped = 1 ::finish:: ; ::also:: ; end
for i = 1, 3 do
	if i == 1 then goto next end
	local n = i * 10
	print(n)
	::next::
end
if true then goto same ::same:: print("then") else ::same:: print("else") end
