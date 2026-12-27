-- An interpreter for another language, so this is a type that runs a program that runs a program
local source = "++++++++[>+++++++++<-]>.<+++++[>++++++<-]>-.+++++++..+++.>+++[>+++++++++++<-]>."
local ops, jumps, stack = {}, {}, {}
for i = 1, #source do
	local op = source:sub(i, i)
	ops[i] = op
	if op == "[" then
		stack[#stack + 1] = i
	elseif op == "]" then
		local start = table.remove(stack)
		jumps[i], jumps[start] = start, i
	end
end

local tape, at, pc, out = {}, 1, 1, ""
while ops[pc] do
	local op, cell = ops[pc], tape[at] or 0
	if op == "+" then
		tape[at] = cell + 1
	elseif op == "-" then
		tape[at] = cell - 1
	elseif op == ">" then
		at = at + 1
	elseif op == "<" then
		at = at - 1
	elseif op == "." then
		out = out .. string.char(cell)
	elseif op == "[" then
		if cell == 0 then pc = jumps[pc] end
	elseif cell ~= 0 then
		pc = jumps[pc]
	end
	pc = pc + 1
end
print(out)
