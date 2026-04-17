const fs = require('fs');
const path = require('path');

function walkDir(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat && stat.isDirectory()) {
      walkDir(filePath, fileList);
    } else if (filePath.endsWith('.js') || filePath.endsWith('.jsx')) {
      fileList.push(filePath);
    }
  }
  return fileList;
}

const srcDir = path.join(__dirname, '../src');
const jsFiles = walkDir(srcDir);

const urls = [];

const urlRegex = /['"`](https?:\/\/[^'"`]+|localhost:\d+|\/api[^'"`]+)['"`]/g;

jsFiles.forEach((filePath) => {
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');
  lines.forEach((line, index) => {
    const matches = line.match(urlRegex);
    if (matches) {
      matches.forEach((match) => {
        const url = match.slice(1, -1);
        urls.push({
          file: path.relative(path.join(__dirname, '..'), filePath),
          line: index + 1,
          url: url,
          context: line.trim()
        });
      });
    }
  });
});

const output = JSON.stringify(urls, null, 2);
fs.writeFileSync(path.join(__dirname, '../urls.json'), output, 'utf8');



console.log(`Extracted ${urls.length} URLs to PortalFrontEnd/urls.json`);
console.log(urls);