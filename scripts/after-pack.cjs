// Signs the Mac app "ad hoc" (for no named developer), which an Apple chip insists on before it will run anything. For a
// universal app this is called for each chip's half and then for the two joined up: only the joined one is signed.
const path = require('node:path');
const { execFileSync } = require('node:child_process');

module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return;
  // The halves are built in folders ending "-temp".
  if (context.appOutDir.endsWith('-temp')) return;
  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
  const chips = execFileSync('lipo', ['-archs', path.join(app, 'Contents/MacOS', context.packager.appInfo.productFilename)]).toString();
  if (!chips.includes('x86_64') || !chips.includes('arm64')) throw new Error(`The Mac app should hold both chips, not: ${chips}`);
};
