/** Puts the compiler and the types next to the website, which runs them in the browser. */
import {
	copyFileSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const generated = path.join(root, 'site/generated');

const files: Record<string, string> = {};
for (const directory of ['src', 'examples']) {
	for (const name of readdirSync(path.join(root, directory))) {
		const text = readFileSync(path.join(root, directory, name), 'utf8').replaceAll('\r\n', '\n');
		// checking an example would also run the game that it comes with
		files[`/${directory}/${name}`] = name.endsWith('.ts') ? `// @ts-nocheck\n${text}` : text;
	}
}

rmSync(generated, { recursive: true, force: true });
mkdirSync(path.join(generated, 'tsrs'), { recursive: true });
for (const name of ['browser.js', 'core.js', 'tsrs.wasm', 'LICENSE', 'NOTICE.txt']) {
	copyFileSync(path.join(root, 'node_modules/@tsrs/wasm', name), path.join(generated, 'tsrs', name));
}
writeFileSync(path.join(generated, 'files.json'), JSON.stringify(files));
