// Expo SDK 50's Android downloadSQLite task skips an existing archive (overwrite=false).
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

if (process.env.EAS_BUILD_PLATFORM === 'ios') process.exit(0);
// https://www.sqlite.org/2023/sqlite-amalgamation-3420000.zip
const name = 'sqlite-amalgamation-3420000.zip';
const source = path.join(__dirname, '../vendor', name);
const hash = createHash('sha256').update(fs.readFileSync(source)).digest('hex');
if (hash !== '1cc824d0f5e675829fa37018318fda833ea56f7e9de2b41eddd9f7643b5ec29e') {
  throw new Error('SQLite source archive failed checksum verification');
}
const android = require.resolve.paths('expo-sqlite')
  .map(dir => path.join(dir, 'expo-sqlite/android'))
  .find(dir => fs.existsSync(path.join(dir, 'build.gradle')));
if (!android) throw new Error('Missing expo-sqlite Android package');
const downloads = path.join(android, 'build/downloads');
fs.mkdirSync(downloads, { recursive: true });
fs.copyFileSync(source, path.join(downloads, name));
console.log('Prepared verified SQLite source for Android');
