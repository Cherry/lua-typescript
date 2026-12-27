-- Eight queens that cannot take each other
local size = 8
local rows, columns, up, down = {}, {}, {}, {}

local function place(row)
	if row > size then return true end
	for column = 1, size do
		if not (columns[column] or up[row + column] or down[row - column]) then
			rows[row], columns[column], up[row + column], down[row - column] = column, true, true, true
			if place(row + 1) then return true end
			columns[column], up[row + column], down[row - column] = nil, nil, nil
		end
	end
	return false
end

place(1)
for _, column in ipairs(rows) do
	print(("· "):rep(column - 1) .. "♛ " .. ("· "):rep(size - column))
end
