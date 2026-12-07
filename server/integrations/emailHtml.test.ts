import { describe, expect, it } from 'vitest';
import { renderReportHtml } from '../../utils/weeklyReport';
import { sanitizeEmailHtml } from './emailHtml';

describe('bildirim e-postası HTML süzgeci', () => {
    it('haftalık rapor gövdesini değiştirmeden geçirir', () => {
        const html = renderReportHtml([{ code: 'B1', name: 'Bölüm & Ekip', projects: [] } as never], [{ abbr: 'PY', expansion: 'Proje <Yöneticisi>' } as never], 2026, 49);
        expect(sanitizeEmailHtml(html)).toBe(html);
    });

    it('bağlantı, görsel, form, betik ve olay özniteliklerini atar; metni korur', () => {
        const out = sanitizeEmailHtml('<p onclick="x()">Parolanızı <a href="https://kotu.example/giris">buradan</a> yenileyin<img src="https://iz.example/p.gif" onerror="y()"></p>'
            + '<script>alert(1)</script><form action="https://kotu.example"><input name="p"></form><iframe src="https://kotu.example"></iframe>');
        expect(out).toBe('<p>Parolanızı buradan yenileyin</p>');
    });

    it('dış kaynak yükleyen stili atar, düz stili korur', () => {
        expect(sanitizeEmailHtml('<div style="background:url(https://iz.example/a.png)">a</div>')).toBe('<div>a</div>');
        expect(sanitizeEmailHtml('<div style="color:#333;font-weight:600">a</div>')).toBe('<div style="color:#333;font-weight:600">a</div>');
    });

    it('etiket olmayan açılı ayraçları kaçırır', () => {
        expect(sanitizeEmailHtml('<p>3 < 5 ve <b>kalın</b> > ince</p>')).toBe('<p>3 &lt; 5 ve <b>kalın</b> &gt; ince</p>');
    });
});
