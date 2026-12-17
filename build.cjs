const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
let html = fs.readFileSync(path.join(root,'src','index.html'),'utf8');
for (const [name, source] of Object.entries({CSS:'style.css',MATH:'math.js',APP:'app.js'})) {
  html = html.replace('/*__'+name+'__*/', () => fs.readFileSync(path.join(root,'src',source), 'utf8'));
}
const output = path.join(root,'Vault-Vernier.html');
if (process.argv.includes('--check')) {
  if (!fs.existsSync(output) || fs.readFileSync(output,'utf8') !== html) {
    console.error('Vault-Vernier.html is stale; run node build.cjs.');
    process.exitCode = 1;
  }
} else fs.writeFileSync(output,html);
