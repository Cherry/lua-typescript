-- The Mandelbrot set, with numbers counted in thousandths because there are no floats
local one, shades = 1000, " .:-=+*#%@"

local function escape(cr, ci)
	local zr, zi = 0, 0
	for n = 1, 9 do
		local r2, i2 = zr * zr // one, zi * zi // one
		if r2 + i2 > 4 * one then return n end
		zr, zi = r2 - i2 + cr, 2 * zr * zi // one + ci
	end
	return 10
end

-- the lower half is the upper half in a mirror
local rows, middle = {}, 6
for y = 1, middle do
	local row = ""
	for x = 1, 30 do
		local shade = escape(x * 100 - 2200, (middle - y) * 210)
		row = row .. shades:sub(shade, shade)
	end
	rows[y], rows[2 * middle - y] = row, row
end
for _, row in ipairs(rows) do print(row) end
