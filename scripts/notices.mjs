import { readFile, readdir, writeFile } from 'node:fs/promises'

// The browser bundle ships these packages. PDF.js keeps additional font,
// character map and decoder licenses next to the files in dist/pdf.
const bundled = [
  '@fontsource-variable/inter',
  '@noble/hashes',
  'fflate',
  'lucide-react',
  'pdf-lib',
  '@pdf-lib/standard-fonts',
  '@pdf-lib/upng',
  'pako',
  'tslib',
  'pdfjs-dist',
  'react',
  'react-dom',
  'scheduler',
  'saxes',
  'xmlchars',
]
const notices = ['AV Annotator', await readFile('LICENSE', 'utf8')]
for (const name of bundled) {
  const dir = 'node_modules/' + name + '/'
  const manifest = JSON.parse(await readFile(dir + 'package.json', 'utf8'))
  notices.push('='.repeat(64), name + ' ' + manifest.version)
  const files = (await readdir(dir))
    .filter((f) => /^(license|copyrightnotice)(\.md|\.txt)?$/i.test(f))
    .map((f) => dir + f)
  // The ISC license is in the upstream tag, omitted in the npm distribution.
  // https://github.com/lddubeau/saxes/blob/v6.0.0/LICENSE
  if (name === 'saxes' && manifest.version === '6.0.0') files.push('scripts/saxes-LICENSE.txt')
  if (!files.length) throw Error('Missing license for ' + name)
  for (const file of files) notices.push(await readFile(file, 'utf8'))
}
await writeFile('dist/third-party-notices.txt', notices.join('\n\n'))
