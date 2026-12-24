import { NextRequest, NextResponse } from 'next/server';
import { validateAppsScriptUrl } from '@/lib/sheets';

function isHtmlBody(text: string, contentType: string | null): boolean {
  const trimmed = text.trimStart().toLowerCase();
  if (contentType && contentType.toLowerCase().includes('text/html')) return true;
  return trimmed.startsWith('<!doctype') || trimmed.startsWith('<html') || trimmed.startsWith('<');
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { webAppUrl, apiKey, action, data } = body || {};

    if (!webAppUrl || typeof webAppUrl !== 'string') {
      return NextResponse.json(
        {
          ok: false,
          error: 'URL Web App Google Apps Script (/exec) wajib diisi.',
        },
        { status: 400 }
      );
    }

    const validated = validateAppsScriptUrl(webAppUrl);
    if (!validated.ok) {
      return NextResponse.json({ ok: false, error: validated.error }, { status: 400 });
    }

    if (action === 'ping' || action === 'pullAll') {
      const target = new URL(validated.url);
      target.searchParams.set('action', action);
      if (apiKey) {
        target.searchParams.set('token', String(apiKey));
      }
      const res = await fetch(target.toString(), {
        method: 'GET',
        redirect: 'follow',
        cache: 'no-store',
      });
      const text = await res.text();
      if (isHtmlBody(text, res.headers.get('content-type'))) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Google Apps Script mengembalikan halaman HTML, bukan JSON. Pastikan Web App di-deploy dengan akses "Siapa saja (Anyone)", URL berakhiran /exec, dan sudah diperbarui ke Versi Baru.',
          },
          { status: 502 }
        );
      }
      try {
        const parsed = JSON.parse(text);
        return NextResponse.json(parsed);
      } catch {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Respons dari Apps Script bukan JSON valid. Pastikan Web App di-deploy dengan akses "Anyone" (Siapa saja).',
          },
          { status: 502 }
        );
      }
    }

    if (action === 'syncAll' || action === 'seedDemo') {
      const res = await fetch(validated.url, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action,
          token: apiKey || '',
          data: data || {},
        }),
      });
      const text = await res.text();
      if (isHtmlBody(text, res.headers.get('content-type'))) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Google Apps Script mengembalikan halaman HTML, bukan JSON. Pastikan Web App di-deploy dengan "Yang memiliki akses: Siapa saja (Anyone)" dan izin Spreadsheet sudah disetujui.',
          },
          { status: 502 }
        );
      }
      try {
        const parsed = JSON.parse(text);
        return NextResponse.json(parsed);
      } catch {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Gagal memproses respons Code.gs. Pastikan deployment Web App aktif dan izin Spreadsheet sudah disetujui.',
          },
          { status: 502 }
        );
      }
    }

    return NextResponse.json({ ok: false, error: 'Aksi tidak dikenal.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Kesalahan jaringan saat menghubungkan Spreadsheet.',
      },
      { status: 500 }
    );
  }
}
