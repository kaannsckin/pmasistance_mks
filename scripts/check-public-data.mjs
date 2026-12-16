import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';
import { createPrivateTermMatcher, isTextContent, parseDigests, PRIVATE_TERMS_ENV } from './private-terms.mjs';

const workbookTemplate = 'tests/fixtures/rc-plan/template.xlsx';
// Yalnız boş, gözden geçirilmiş çalışma kitabı bu denetimden geçer.
const workbookDigest = '377a83c76e65ba3231c9878879a80a7f24ab831f95c3988dd8eba983fc2e78d4';
const institutionalData = /(?:\bt[üu]b[iİı]tak\b|\bb[iİı]lgem\b|g[iİı]b\.gov\.tr|Gelir\s+[İI]daresi\s+Ba[şs]kanl[ıi][ğg][ıi]|\bM[PK]S[-_–]\s*\d|\bLEE-LOCAL-\d+\b)/iu;
// Büyük/küçük harf duyarlı: büyük harfli müşteri kısaltması ve küçük harfli eski içe aktarım kimliği öneki.
// Harf ya da rakamla bitişik eşleşmez ("gibi" sözcüğü, büyük harfle de, geçer).
const customerData = /(?<![\p{L}\p{N}_])(?:G[İI]B(?![\p{L}\p{N}_])|g[iı]b-)/u;
const isProtected = text => institutionalData.test(text) || customerData.test(text);
const secret = /(?:-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----\s+[A-Za-z0-9+/]{24}|(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{45,}|sb_secret_[A-Za-z0-9_-]{20,}|xox[baprs]-[A-Za-z0-9-]{18,}|AKIA[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{35}|sk-(?:proj-)?[A-Za-z0-9_-]{32,})\b)/;
const inactivePaths = /^(docs\/g[iı]b-aralik|tests\/fixtures\/g[iı]b|kurum-ici|pilot-data|planasistan-veri)\//;
const privateFile = /(?:\.(?:xlsx?|xlsm|xlsb|xltx|ods|numbers|docx?|docm|dotx|odt|pages|ppt[xm]?|odp|key|pdf|zip|7z|rar|tar|gz|bz2|xz|pem|crt|p12|pfx|sqlite3?|db|bak|dump|eml|msg|mbox|exe|dll|msi)$|^\.env(?:\.|$)|^planasistan\.env$)/i;
const image = /\.(?:png|jpe?g|webp|tiff?|bmp|gif|ico|avif|heic)$/i;
const binaryContainer = /^(?:PK\x03\x04|%PDF-|SQLite format 3\x00|\xD0\xCF\x11\xE0|\x1F\x8B|7z\xBC\xAF\x27\x1C|Rar!\x1A\x07)/;
const args = process.argv.slice(2);
const ocr = args.includes('--ocr');
const roots = args.filter(arg => arg !== '--ocr');
const languages = process.env.PLANASISTAN_OCR_LANGUAGES || 'tur+eng';
const issues = [];
const reviewedImages = new Map();
// Özel terimler (izlenen proje adları gibi) yalnız özetleriyle, gizli değişkenden gelir: scripts/private-terms.mjs
let privateTerms = null;
try {
    const digests = parseDigests(process.env[PRIVATE_TERMS_ENV]);
    if (digests) privateTerms = createPrivateTermMatcher(digests);
} catch (error) {
    issues.push(error.message);
}
// Derleme çıktısında kısa terim aranmaz: küçültülmüş kod üç harfli adları rastgele üretir
const reportPrivateTerms = (text, output, describe) => {
    for (const [n, line] of privateTerms?.find(text, { withShort: !output }) ?? []) issues.push(describe(n, line));
};
const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' });

const inspect = (name, path = name, output = false) => {
    reportPrivateTerms(name, output, n => `Dosya adında özel terim #${n}: ${path}`);
    if (name === workbookTemplate) {
        if (createHash('sha256').update(readFileSync(path)).digest('hex') !== workbookDigest) {
            issues.push('Boş Excel şablonu değişti. Arşiv içeriğini ve şablon verilerini doğrulayın.');
        }
        return;
    }
    if (inactivePaths.test(name) || (name !== '.env.example' && privateFile.test(basename(path)))) {
        issues.push('Yayın kapsamı dışındaki dosya: ' + path);
        return;
    }
    const content = readFileSync(path);
    if (binaryContainer.test(content.subarray(0, 16).toString('latin1'))) {
        issues.push('Yayın kapsamı dışındaki belge veya arşiv: ' + path);
        return;
    }
    const source = content.toString('utf8');
    if (privateTerms && isTextContent(content)) {
        reportPrivateTerms(source, output, (n, line) => `Özel terim #${n}: ${path}:${line}`);
        if (privateTerms.leaksDigest(source)) issues.push('Özel terim özeti: ' + path);
    }
    if (name === 'scripts/check-public-data.mjs') return;
    if (isProtected(name) || isProtected(source)) issues.push('Kurumsal tanımlayıcı: ' + path);
    if (secret.test(source)) issues.push('Olası gizli anahtar: ' + path);
    if (ocr && image.test(path)) {
        try {
            const digest = createHash('sha256').update(content).digest('hex');
            if (!reviewedImages.has(digest)) {
                const recognized = execFileSync('tesseract', [path, 'stdout', '-l', languages], {
                    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60_000,
                    env: { ...process.env, OMP_THREAD_LIMIT: process.env.OMP_THREAD_LIMIT || '1' },
                });
                reviewedImages.set(digest, recognized);
            }
            const recognized = reviewedImages.get(digest);
            if (isProtected(recognized) || secret.test(recognized)) issues.push('Görselde korumalı içerik: ' + path);
            reportPrivateTerms(recognized, output, n => `Görselde özel terim #${n}: ${path}`);
        } catch {
            issues.push('Görsel taranamadı: ' + path);
        }
    }
};

for (const path of new Set(tracked.split('\0').filter(Boolean))) {
    // İç içe git çalışma kopyası (ör. araç klasörü) izlenmeyen dizin olarak listelenir: yalnız dosyalar taranır
    if (existsSync(path) && statSync(path).isFile()) inspect(path);
}
if (!existsSync(workbookTemplate)) issues.push('Boş Excel şablonu eksik.');

for (const root of roots) {
    for (const file of readdirSync(root, { recursive: true, withFileTypes: true })) {
        const path = join(file.parentPath, file.name);
        if (file.isFile()) inspect(relative(root, path), path, true);
    }
}

if (issues.length) {
    console.error(issues.join('\n'));
    process.exitCode = 1;
} else {
    console.log('Kaynak, Excel şablonu ve verilen derleme çıktıları yayın taramasından geçti.' + (ocr ? ' Görseller OCR ile denetlendi.' : '')
        + (privateTerms ? ` ${privateTerms.size} özel terimle de tarandı${privateTerms.shortCount ? ` (${privateTerms.shortCount} kısa terim yalnız depoda)` : ''}.` : ` Özel terim listesi verilmedi (${PRIVATE_TERMS_ENV}); o tarama atlandı.`));
}
