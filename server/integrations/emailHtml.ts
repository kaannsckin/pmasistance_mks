/**
 * Bildirim e-postasının HTML gövdesi istemciden gelir (haftalık birleşik rapor).
 * Sunucu yalnız biçim etiketlerini geçirir: bağlantı, görsel, form, betik, iframe
 * ve dış kaynak taşıyan stil atılır. Böylece yetkili bir hesap kurum içi
 * alıcılara gerçek görünümlü bir kimlik avı e-postası gönderemez; metin korunur.
 */

const ALLOWED_TAGS = new Set([
    'html', 'head', 'meta', 'title', 'body',
    'h1', 'h2', 'h3', 'h4', 'p', 'div', 'span', 'br', 'hr',
    'ul', 'ol', 'li', 'b', 'strong', 'i', 'em', 'u', 'small', 'sub', 'sup',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
]);

/** İçeriğiyle birlikte atılan etiketler */
const DROPPED_WITH_CONTENT = /<(script|style|iframe|object|embed|noscript|template|svg|math|textarea|select|button)\b[\s\S]*?<\/\1\s*>/gi;

const ALLOWED_ATTRS: Record<string, RegExp> = {
    style: /^[^]*$/,
    lang: /^[a-z]{2,3}(-[a-z0-9]{2,8})?$/i,
    charset: /^utf-8$/i,
    colspan: /^\d{1,2}$/,
    rowspan: /^\d{1,2}$/,
    align: /^(left|right|center)$/i,
};

/** Stil yalnız düz değerler taşır: adres, ifade, içe aktarma ve kaçış dizisi yok */
const safeStyle = (value: string): string | null =>
    /url\s*\(|expression\s*\(|@import|javascript:|behavior\s*:|-moz-binding|\\|<|>|position\s*:\s*(fixed|absolute)/i.test(value) ? null : value;

const escapeText = (s: string) => s.replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const decodeAttr = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

const ATTR_RE = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

const cleanAttrs = (raw: string): string => {
    const out: string[] = [];
    for (const m of raw.matchAll(ATTR_RE)) {
        const name = m[1].toLowerCase();
        const rule = ALLOWED_ATTRS[name];
        const value = decodeAttr(m[2] ?? m[3] ?? m[4] ?? '');
        if (!rule || !rule.test(value)) continue;
        const v = name === 'style' ? safeStyle(value) : value;
        if (v !== null) out.push(` ${name}="${escapeAttr(v)}"`);
    }
    return out.join('');
};

export const sanitizeEmailHtml = (html: string): string => {
    const input = html.replace(/<!--[\s\S]*?-->/g, '').replace(DROPPED_WITH_CONTENT, '');
    const TAG_RE = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>|<!doctype[^>]*>/gi;
    let out = '';
    let last = 0;
    for (const m of input.matchAll(TAG_RE)) {
        out += escapeText(input.slice(last, m.index));
        last = m.index! + m[0].length;
        if (!m[2]) { out += '<!doctype html>'; continue; }
        const tag = m[2].toLowerCase();
        if (!ALLOWED_TAGS.has(tag)) continue;
        out += m[1] ? `</${tag}>` : `<${tag}${cleanAttrs(m[3] || '')}>`;
    }
    return out + escapeText(input.slice(last));
};
