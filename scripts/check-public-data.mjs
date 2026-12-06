import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import JSZip from 'jszip';

const workbookTemplate = 'tests/fixtures/rc-plan/template.xlsx';
// Depodan kaldırılan kurum adresleri ve proje anahtarları. Eski biçim okuyucularındaki takma adlar kapsam dışı.
const institutionalData = /(?:tubitak\.gov\.tr|Gelir İdaresi Başkanlığı|\bMPS-\d{3,}\b|\bLEE-LOCAL-\d+\b)/iu;
const documentFile = /\.(?:xlsx?|xlsm|xlsb|xltx|ods|docx?|pptx?|pdf|pem|p12|pfx|sqlite|bak|dump)$/i;
const textExtensions = new Set(['.ts', '.tsx', '.mjs', '.js', '.cjs', '.md', '.txt', '.json', '.html', '.csv', '.sql', '.yml', '.yaml']);
const issues = [];
const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' });

for (const path of new Set(tracked.split('\0').filter(Boolean))) {
    if (!existsSync(path)) continue;
    if (/^(docs\/gib-aralik|tests\/fixtures\/gib|kurum-ici)\//.test(path) || (documentFile.test(path) && path !== workbookTemplate)) {
        issues.push(`Yayın kapsamı dışındaki dosya: ${path}`);
    } else if (path !== 'scripts/check-public-data.mjs' && (textExtensions.has(extname(path)) || path === '.env.example')) {
        if (institutionalData.test(readFileSync(path, 'utf8'))) issues.push(`Kurumsal tanımlayıcı: ${path}`);
    }
}

const template = await JSZip.loadAsync(readFileSync(workbookTemplate));
for (const [name, file] of Object.entries(template.files)) {
    if (!file.dir && /(?:externalLinks|pivotCache|comments|customXml|vbaProject)/i.test(name)) issues.push(`Şablonda ek içerik: ${name}`);
    if (!file.dir && name.endsWith('.xml') && institutionalData.test(await file.async('string'))) issues.push(`Şablonda kurumsal tanımlayıcı: ${name}`);
}

for (const root of process.argv.slice(2)) {
    for (const file of readdirSync(root, { recursive: true, withFileTypes: true })) {
        if (!file.isFile()) continue;
        const filePath = join(file.parentPath, file.name);
        if (documentFile.test(file.name) || (textExtensions.has(extname(file.name)) && institutionalData.test(readFileSync(filePath, 'utf8')))) {
            issues.push(`Dağıtımda kurumsal içerik: ${filePath}`);
        }
    }
}

if (issues.length) {
    console.error(issues.join('\n'));
    process.exitCode = 1;
} else {
    console.log('Kaynak, Excel şablonu ve verilen derleme çıktıları temiz.');
}
