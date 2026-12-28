-- every sign and size of dividend and divisor, and products, which division has to undo
for _, a in ipairs({ 0, 1, 7, 9, 10, 20, 99, 100, 101, 250, 999, 1000, 1001, 12000, 98765, 100000 }) do
	for _, b in ipairs({ 1, 2, 3, 7, 9, 10, 20, 25, 99, 100, 130, 300, 1000, 1200 }) do
		print(a // b, a % b, -a // b, -a % b, a // -b, a % -b, -a // -b, -a % -b, a * b, -a * b, a * b // b == a)
	end
end
