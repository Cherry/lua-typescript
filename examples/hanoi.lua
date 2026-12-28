local moves = 0
local function hanoi(n, from, to, spare)
	if n == 0 then return end
	hanoi(n - 1, from, spare, to)
	moves = moves + 1
	if moves <= 7 then print("move disk " .. n .. " from " .. from .. " to " .. to) end
	hanoi(n - 1, spare, to, from)
end
hanoi(6, "A", "C", "B")
print("... " .. moves .. " moves")
