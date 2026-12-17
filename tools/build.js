// Bundle the simulator into one offline file. No external dependencies.
const fs = require('node:fs');
const path = require('node:path');
const read = (name) =>
  fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const out = path.join(__dirname, '..', 'dist');
fs.mkdirSync(out, { recursive: true });
const page = read('index.html')
  .replace(
    /<link rel="stylesheet" href="style.css"\s*\/?>/,
    () => '<style>' + read('style.css') + '</style>',
  )
  .replace(
    /<script src="(engine|app).js"><\/script>/g,
    (_, name) => '<script>' + read(name + '.js') + '</script>',
  );
if (page.includes('src=') || page.includes('href="style.css"'))
  throw Error('Incomplete bundle');
fs.writeFileSync(path.join(out, 'SpareLane.html'), page);
