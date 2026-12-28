global print, x, tostring
x = 1
print(x)
do
	global y = 5
	print(y)
	global function double(n) return n * 2 end
	print(double(21))
end
global<const> pairs
global *
z = 3
print(z, tostring(x))
