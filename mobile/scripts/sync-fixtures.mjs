import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const fixtures = fileURLToPath(new URL('../../shared/fixtures/', import.meta.url));
const mocks = fileURLToPath(new URL('../mocks/', import.meta.url));
const map = new URL('../../map3d/data/mapmd_spec.json', import.meta.url);

await mkdir(mocks, { recursive: true });
const files = (await readdir(fixtures)).filter((file) => file.endsWith('.json'));
await Promise.all(files.map((file) => copyFile(join(fixtures, file), join(mocks, file))));

const { decorative } = JSON.parse(await readFile(map, 'utf8'));
await writeFile(join(mocks, 'map-decorative.json'), JSON.stringify(decorative, null, 2) + '\n');
console.log(`Synced ${files.length} fixtures and the 2D map geometry.`);
