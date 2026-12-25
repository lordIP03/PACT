// Keep the verified SQLite source outside Gradle's disposable build directory.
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
const gradle = path.join(android, 'build.gradle');
const original = fs.readFileSync(gradle, 'utf8');
const relative = path.relative(android, source).split(path.sep).join('/');
const local = "from(zipTree(project.file('" + relative + "')))";
const updated = original
  .replace('dependsOn(downloadSQLite)', 'dependsOn(createNativeDepsDirectories)')
  .replace('from(zipTree(downloadSQLite.dest))', local);
if (!updated.includes(local) || updated.includes('dependsOn(downloadSQLite)')) {
  throw new Error('Unexpected expo-sqlite Gradle script. Review the offline source override.');
}
if (updated !== original) fs.writeFileSync(gradle, updated);
console.log('Prepared verified SQLite source for Android');
