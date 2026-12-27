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
		files[`/${directory}/${name}`] = readFileSync(path.join(root, directory, name), 'utf8').replaceAll('\r\n', '\n');
	}
}

rmSync(generated, { recursive: true, force: true });
mkdirSync(generated, { recursive: true });
copyFileSync(path.join(root, 'node_modules/typescript/lib/typescript.js'), path.join(generated, 'typescript.js'));
writeFileSync(path.join(generated, 'files.json'), JSON.stringify(files));
