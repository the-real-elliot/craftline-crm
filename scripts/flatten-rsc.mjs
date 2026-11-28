import { copyFileSync, existsSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const OUT_DIR = join(process.cwd(), 'out');

function walk(dir, callback) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, callback);
    } else if (entry.isFile()) {
      callback(fullPath);
    }
  }
}

if (existsSync(OUT_DIR)) {
  let copied = 0;

  walk(OUT_DIR, (filePath) => {
    if (!filePath.endsWith('.txt')) return;

    const rel = relative(OUT_DIR, filePath);
    const parts = rel.split(sep);
    const nextIdx = parts.findIndex((p) => p.startsWith('__next.'));
    if (nextIdx === -1 || nextIdx === parts.length - 1) return;

    const parentDir = join(OUT_DIR, ...parts.slice(0, nextIdx));
    const flattenedName = parts.slice(nextIdx).join('.');
    const targetPath = join(parentDir, flattenedName);

    if (!existsSync(targetPath)) {
      copyFileSync(filePath, targetPath);
      copied += 1;
    }
  });

  console.log(`flatten-rsc: copied ${copied} RSC prefetch file(s).`);
}
