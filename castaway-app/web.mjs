// Copies the game into the app. The game itself lives in ../castaway and is never edited here
import { rmSync, cpSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), from = join(here, '../castaway'), to = join(here, 'www'), skip = new Set(['look']);
rmSync(to, { recursive: true, force: true });
for (const f of readdirSync(from)) if (!skip.has(f) && !f.endsWith('.md')) cpSync(join(from, f), join(to, f), { recursive: true });
console.log('Game copied into www');
