const fs = require('fs');
const path = require('path');

function walkDir(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat && stat.isDirectory()) {
      if (file !== 'node_modules' && file !== '.git' && file !== 'dist') {
        walkDir(filePath, fileList);
      }
    } else if (filePath.endsWith('.js') || filePath.endsWith('.jsx') || filePath.endsWith('.ts') || filePath.endsWith('.tsx')) {
      fileList.push(filePath);
    }
  }
  return fileList;
}

// Adjusted for new location in management/scripts/utils/
const projectRoot = path.join(__dirname, '../../../');
const srcDir = path.join(projectRoot, 'PortalFrontEnd/src');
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
          file: path.relative(projectRoot, filePath),
          line: index + 1,
          url: url,
          context: line.trim()
        });
      });
    }
  });
});

const output = JSON.stringify(urls, null, 2);
const outputPath = path.join(projectRoot, 'management/tests/data/extracted_urls.json');
fs.writeFileSync(outputPath, output, 'utf8');

console.log(`Extracted ${urls.length} URLs to ${path.relative(projectRoot, outputPath)}`);
console.log(urls);