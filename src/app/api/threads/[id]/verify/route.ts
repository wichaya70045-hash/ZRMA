import { NextRequest, NextResponse } from 'next/server';
import { getThreadById } from '@/lib/db';
import { verifyThreadReferences } from '@/lib/factCheck';
import { formatDbError } from '@/lib/prisma';
import type { VerificationMode } from '@/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const mode: VerificationMode = body?.mode === 'deep' ? 'deep' : 'standard';
    const forceRefresh = Boolean(body?.force);

    const thread = await getThreadById(id);
    if (!thread) {
      return NextResponse.json(
        { error: 'ไม่พบกระทู้ที่ต้องการตรวจสอบ หรือกระทู้อาจหมดอายุแล้ว' },
        { status: 404 }
      );
    }

    const verification = await verifyThreadReferences(thread, mode, { forceRefresh });
    return NextResponse.json({ success: true, verification });
  } catch (err: any) {
    console.error('POST /api/threads/[id]/verify error:', err?.message || err);

    const msg = String(err?.message || '');
    if (msg.includes('Google API Key') || msg.includes('API_KEY_ENCRYPTION_SECRET')) {
      return NextResponse.json({ error: msg }, { status: 500 });
    }
    if (err?.code && String(err.code).startsWith('P')) {
      return NextResponse.json({ error: formatDbError(err) }, { status: 500 });
    }
    if (err?.status === 429 || /quota|rate limit/i.test(msg)) {
      return NextResponse.json(
        { error: 'ระบบ AI ถูกใช้งานเต็มโควตาชั่วคราว กรุณารอสักครู่แล้วลองใหม่อีกครั้ง' },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { error: 'ไม่สามารถตรวจสอบข้อมูลอ้างอิงได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง' },
      { status: 500 }
    );
  }
}
