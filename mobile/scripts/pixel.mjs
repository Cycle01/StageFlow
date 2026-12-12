// Run from mobile with npm run pixel. The emulator and local API should already be running.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT ||
  (process.platform === 'win32' ? join(process.env.LOCALAPPDATA, 'Android', 'Sdk')
    : process.platform === 'darwin' ? join(homedir(), 'Library', 'Android', 'sdk') : join(homedir(), 'Android', 'Sdk'));
if (existsSync(sdk)) {
  process.env.ANDROID_HOME = sdk;
  process.env.PATH = [join(sdk, 'platform-tools'), join(sdk, 'emulator'), process.env.PATH].join(delimiter);
}
function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exit(result.status ?? 1);
}
for (const port of [8000, 8083]) {
  run('adb', ['-e', 'reverse', 'tcp:' + port, 'tcp:' + port]);
}
process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:8000';
process.env.EXPO_PUBLIC_USE_MOCKS = 'false';
const require = createRequire(import.meta.url);
run(process.execPath, [require.resolve('expo/bin/cli'), 'start', '--localhost', '--go', '--android', '--port', '8083']);
