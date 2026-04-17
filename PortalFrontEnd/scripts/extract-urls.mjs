import { readdirSync, statSync, readFileSync, writeFileSync } from 'fs';
import { join, relative } from 'path';

function walkDir(dir, fileList = []) {
  const files = readdirSync(dir);
  for (const file of files) {
    const filePath = join(dir, file);
    const stat = statSync(filePath);
    if (stat && stat.isDirectory()) {
      walkDir(filePath, fileList);
    } else if (filePath.endsWith('.js') || filePath.endsWith('.jsx')) {
      fileList.push(filePath);
    }
  }
  return fileList;
}

const srcDir = join(process.cwd(), 'src');
const jsFiles = walkDir(srcDir);

const urls = [];

const urlRegex = /['"`](https?:\/\/[^'"`]+|localhost:\d+|\/api[^'"`]+)['"`]/g;

jsFiles.forEach((filePath) => {
  const content = readFileSync(filePath, 'utf8');
  const lines = content.split('\n');
  lines.forEach((line, index) => {
    let match;
    while ((match = urlRegex.exec(line)) !== null) {
      const fullMatch = match[0];
      const url = fullMatch.slice(1, -1);
      urls.push({
        file: relative(process.cwd(), filePath),
        line: index + 1,
        fullMatch,
        url,
        context: line.trim()
      });
    }
  });
});

const outputPath = join(process.cwd(), 'urls.json');
writeFileSync(outputPath, JSON.stringify(urls, null, 2), 'utf8');

console.log(`Extracted ${urls.length} URLs to ${outputPath}`);
console.log(JSON.stringify(urls, null, 2));


