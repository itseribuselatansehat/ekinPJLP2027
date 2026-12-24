import { cpSync, existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';

const rootDir = process.cwd();
const standaloneDir = path.join(rootDir, '.next', 'standalone');
const standaloneServer = path.join(standaloneDir, 'server.js');
const staticSrc = path.join(rootDir, '.next', 'static');
const staticDest = path.join(standaloneDir, '.next', 'static');
const publicSrc = path.join(rootDir, 'public');
const publicDest = path.join(standaloneDir, 'public');

function copyStandaloneAssets() {
  if (!existsSync(standaloneDir)) return;
  if (existsSync(staticSrc)) {
    cpSync(staticSrc, staticDest, { recursive: true, force: true });
  }
  if (existsSync(publicSrc)) {
    cpSync(publicSrc, publicDest, { recursive: true, force: true });
  }
}

const prepareOnly = process.argv.includes('--prepare-only');
copyStandaloneAssets();

if (prepareOnly) {
  process.exit(0);
}

const port = process.env.PORT || '3000';
const hostname = process.env.HOSTNAME || '0.0.0.0';
process.env.NODE_ENV = process.env.NODE_ENV || 'production';
process.env.PORT = port;
process.env.HOSTNAME = hostname;

if (existsSync(standaloneServer)) {
  await import(pathToFileURL(standaloneServer).href);
} else {
  const nextBin = path.join(rootDir, 'node_modules', '.bin', 'next');
  const child = spawn(nextBin, ['start', '-H', hostname, '-p', port], {
    stdio: 'inherit',
    env: process.env,
    shell: process.platform === 'win32',
  });
  child.on('exit', (code) => process.exit(code ?? 0));
}
