// Tiny client for the BlenderMCP addon socket: node bmcp.js <python-file>  (runs the file inside Blender)
const net = require('net');
const file = process.argv[2];
const code = `exec(compile(open(r"${file}", encoding="utf-8").read(), r"${file}", "exec"))`;
const sock = net.connect(9876, '127.0.0.1', () => sock.write(JSON.stringify({ type: 'execute_code', params: { code } })));
let buf = '';
sock.setTimeout(600000);
sock.on('data', (d) => {
  buf += d;
  try { const r = JSON.parse(buf); console.log(JSON.stringify(r, null, 1).slice(0, 4000)); sock.end(); } catch (e) { /* wait for more */ }
});
sock.on('timeout', () => { console.log('timeout'); sock.destroy(); });
sock.on('error', (e) => console.log('error', e.message));
