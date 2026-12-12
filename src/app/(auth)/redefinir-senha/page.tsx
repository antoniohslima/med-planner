import type { Metadata } from 'next';

import { ResetPasswordForm } from './ResetPasswordForm';

export const metadata: Metadata = {
  referrer: 'no-referrer',
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === 'string' ? params.token : '';
  return <ResetPasswordForm token={token} />;
}
