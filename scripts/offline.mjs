import { createHash } from 'node:crypto'
import { relative, join, sep } from 'node:path'
import { readdir, readFile, writeFile } from 'node:fs/promises'

// Precache only our immutable application shell. Never intercept file blobs,
// third-party URLs, authentication routes or requests with user parameters.
const assets = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && entry.name !== 'sw.js')
  .map((entry) => './' + relative('dist', join(entry.parentPath, entry.name)).split(sep).join('/'))
  .sort()
const hash = createHash('sha256')
for (const file of assets) hash.update(file).update(await readFile('dist/' + file))
const source = await readFile('scripts/service-worker.js', 'utf8')
const rev = hash.update(source).digest('hex').slice(0, 14)
await writeFile(
  'dist/sw.js',
  'const VERSION = ' +
    JSON.stringify(rev) +
    ';\nconst ASSETS = ' +
    JSON.stringify(assets) +
    ';\n' +
    source,
)
console.log('Offline cache', rev, '·', assets.length, 'assets')
