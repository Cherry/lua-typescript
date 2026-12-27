/* global ts */
// The TypeScript compiler, away from the page so that a long program does not freeze it.
importScripts('/generated/typescript.js');

// the interpreter needs very little of the standard library, and the whole of it takes longer to load than a game
const LIBRARY = `
interface Array<T> { length: number; [index: number]: T }
interface ReadonlyArray<T> { readonly length: number; readonly [index: number]: T }
interface Boolean {} interface CallableFunction {} interface Function {} interface IArguments {}
interface NewableFunction {} interface Number {} interface Object {} interface RegExp {} interface String {}
type Exclude<T, U> = T extends U ? never : T;
type Record<Keys extends keyof any, T> = { [Key in Keys]: T };
type Uppercase<S extends string> = intrinsic;
type Lowercase<S extends string> = intrinsic;
`;
const options = {
	noLib: true,
	noEmit: true,
	strict: true,
	allowImportingTsExtensions: true,
	module: ts.ModuleKind.ESNext,
	moduleResolution: ts.ModuleResolutionKind.Bundler,
	target: ts.ScriptTarget.ESNext,
};

const files = fetch('/generated/files.json').then(response => response.json());
const parsed = new Map();

function sourceFile(name, text) {
	const known = parsed.get(name);
	if (known?.text === text) {
		return known;
	}
	const file = ts.createSourceFile(name, text, options.target);
	parsed.set(name, file);
	return file;
}

/** The lines of a string, or of a `Screen`. */
function linesOf(checker, type, node) {
	if (type.isStringLiteral()) {
		return type.value.split('\n');
	}
	const lines = checker.getPropertiesOfType(type).map(property => checker.getTypeOfSymbolAtLocation(property, node));
	if (lines.length > 0 && lines.every(line => line.isStringLiteral())) {
		return lines.map(line => line.value);
	}
	const written = checker.typeToTypeNode(type, node, ts.NodeBuilderFlags.NoTruncation);
	return ts.createPrinter().printNode(ts.EmitHint.Unspecified, written, node).split('\n');
}

function evaluate(source, all) {
	const contents = { ...all, '/lib.d.ts': LIBRARY, '/main.ts': source };
	const start = performance.now();
	const program = ts.createProgram(['/lib.d.ts', '/main.ts'], options, {
		getSourceFile: name => (name in contents ? sourceFile(name, contents[name]) : undefined),
		fileExists: name => name in contents,
		readFile: name => contents[name],
		directoryExists: () => true,
		getDirectories: () => [],
		getDefaultLibFileName: () => '/lib.d.ts',
		getCurrentDirectory: () => '/',
		getCanonicalFileName: name => name,
		useCaseSensitiveFileNames: () => true,
		getNewLine: () => '\n',
		writeFile() {},
	});
	const main = program.getSourceFile('/main.ts');
	const result = main.statements.find(statement => ts.isTypeAliasDeclaration(statement));
	const checker = program.getTypeChecker();
	const type = checker.getTypeAtLocation(result.name);
	const lines = linesOf(checker, type, main);
	// what the checker makes of a type that it gave up on
	const tooDeep = (type.flags & ts.TypeFlags.Any) !== 0;
	return {
		lines: tooDeep ? ['error TS2589: Type instantiation is excessively deep and possibly infinite.'] : lines,
		milliseconds: Math.round(performance.now() - start),
		instantiations: program.getInstantiationCount(),
	};
}

addEventListener('message', async ({ data: { id, source } }) => {
	try {
		postMessage({ id, ...evaluate(source, await files) });
	} catch (error) {
		postMessage({ id, lines: [String(error)], milliseconds: 0, instantiations: 0 });
	}
});
