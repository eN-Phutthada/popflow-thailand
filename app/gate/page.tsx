'use client';

import { type FormEvent, Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SegmentedPillSwitch } from '@/components/ui/segmented-pill-switch';
import { useLocale } from '../i18n';
import { sanitizeRedirectPath } from '../utils/gateAuth';

function GateForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale, setLocale } = useLocale();
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isEn = locale === 'en';
  const nextPath = sanitizeRedirectPath(searchParams.get('next'));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!passcode.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      if (res.ok) {
        router.replace(nextPath);
        router.refresh();
        return;
      }
      if (res.status === 429) {
        setError(
          isEn
            ? 'Too many attempts. Please wait a few minutes and try again.'
            : 'ลองรหัสผิดเกินจำนวนที่กำหนด กรุณารอสักครู่แล้วลองใหม่',
        );
      } else {
        setError(
          isEn
            ? 'Incorrect passcode. Please check and try again.'
            : 'รหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบแล้วลองใหม่อีกครั้ง',
        );
      }
    } catch {
      setError(
        isEn
          ? 'Unable to reach server. Please try again.'
          : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-zinc-950 px-4 py-8">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base font-bold text-zinc-900">
                PopFlow Thailand
              </h1>
              <p className="text-xs text-zinc-600">
                {isEn ? 'Internal Demo Access' : 'เข้าสู่ระบบสาธิตภายใน'}
              </p>
            </div>
          </div>
          <SegmentedPillSwitch
            value={locale}
            onChange={setLocale}
            size="xs"
            ariaLabel={isEn ? 'Switch language' : 'สลับภาษา'}
            options={[
              { value: 'th', label: 'TH' },
              { value: 'en', label: 'EN' },
            ]}
          />
        </div>

        <p className="mt-4 text-xs leading-relaxed text-zinc-600">
          {isEn
            ? 'Enter the demo access passcode to open the spatiotemporal population and mobility analytics map.'
            : 'กรุณากรอกรหัสผ่านสำหรับผู้รับชม Demo เพื่อเข้าใช้งานแผนที่วิเคราะห์ประชากรและการเดินทาง'}
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="space-y-1.5">
            <label
              htmlFor="gate-passcode"
              className="block text-xs font-semibold text-zinc-800"
            >
              {isEn ? 'Access Passcode' : 'รหัสผ่านเข้าชม'}
            </label>
            <Input
              id="gate-passcode"
              type="password"
              autoComplete="current-password"
              autoFocus
              required
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder={isEn ? 'Enter passcode...' : 'กรอกรหัสผ่าน...'}
              className="h-10 text-sm"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {error}
            </p>
          )}

          <Button
            type="submit"
            disabled={submitting || !passcode.trim()}
            className="h-10 w-full rounded-xl bg-zinc-900 text-sm font-semibold text-white hover:bg-zinc-800"
          >
            {submitting
              ? isEn
                ? 'Verifying...'
                : 'กำลังตรวจสอบ...'
              : isEn
                ? 'Unlock Demo'
                : 'เข้าสู่ระบบ'}
          </Button>
        </form>
      </div>
    </main>
  );
}

export default function GatePage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-zinc-950" />}>
      <GateForm />
    </Suspense>
  );
}
