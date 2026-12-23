import { NextRequest, NextResponse } from 'next/server';

function isValidAppsScriptUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return (
      u.protocol === 'https:' &&
      (u.hostname === 'script.google.com' || u.hostname === 'script.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { webAppUrl, apiKey, action, data } = body || {};

    if (!webAppUrl || typeof webAppUrl !== 'string' || !isValidAppsScriptUrl(webAppUrl)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'URL Web App Google Apps Script tidak valid. Harus diawali https://script.google.com/macros/s/...',
        },
        { status: 400 }
      );
    }

    if (action === 'ping' || action === 'pullAll') {
      const target = new URL(webAppUrl);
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
      try {
        const parsed = JSON.parse(text);
        return NextResponse.json(parsed);
      } catch {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Respons dari Apps Script bukan JSON. Pastikan Web App di-deploy dengan akses "Anyone" (Siapa saja).',
          },
          { status: 502 }
        );
      }
    }

    if (action === 'syncAll') {
      const res = await fetch(webAppUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'syncAll',
          token: apiKey || '',
          data: data || {},
        }),
      });
      const text = await res.text();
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
