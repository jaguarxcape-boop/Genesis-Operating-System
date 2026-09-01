const fs = require('fs');
const path = require('path');

function walkDir(dir, callback) {
    fs.readdirSync(dir).forEach(f => {
        let dirPath = path.join(dir, f);
        let isDirectory = fs.statSync(dirPath).isDirectory();
        isDirectory ? walkDir(dirPath, callback) : callback(path.join(dir, f));
    });
}

walkDir('PortalFrontEnd/src/pages/Staff', function(filePath) {
    if (filePath.endsWith('.css') && !filePath.includes('AttendanceRegister.css')) {
        let content = fs.readFileSync(filePath, 'utf8');
        
        let modified = content
            .replace(/var\(--color-surface\)/g, 'var(--neu-surface)')
            .replace(/var\(--color-surface-hover\)/g, 'var(--neu-surface-raised)')
            .replace(/var\(--color-surface-soft\)/g, 'var(--neu-surface)')
            .replace(/var\(--glass-shadow\)/g, 'var(--neu-shadow-raised)')
            .replace(/var\(--glass-bg\)/g, 'var(--neu-surface)')
            .replace(/border:\s*1px\s*solid\s*var\(--border-color\);?/g, 'border: none;')
            .replace(/border:\s*1px\s*solid\s*var\(--glass-border\);?/g, 'border: none;')
            .replace(/border-bottom:\s*1px\s*solid\s*var\(--border-color\);?/g, 'border-bottom: none;')
            .replace(/backdrop-filter:[^;]+;/g, '')
            .replace(/-webkit-backdrop-filter:[^;]+;/g, '')
            .replace(/var\(--color-background\)/g, 'var(--neu-surface-inset)');
            
        fs.writeFileSync(filePath, modified, 'utf8');
        console.log('Processed:', filePath);
    }
});
