// Backend (4000-port) va Expo web (8081-port) ni birga ishga tushiradi
import { spawn } from 'node:child_process';
const run = (name, cmd, args) => {
  const p = spawn(cmd, args, { stdio: 'inherit', shell: true });
  p.on('exit', (code) => { console.log(`[${name}] to'xtadi (${code})`); process.exit(code ?? 0); });
  return p;
};
const api = run('api', 'node', ['server/index.mjs']);
const web = run('web', 'npx', ['expo', 'start', '--web', '--port', '8081']);
process.on('SIGINT', () => { api.kill(); web.kill(); process.exit(0); });
