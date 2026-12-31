import { redirect } from 'next/navigation';

export default async function AcceptInviteRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; token?: string }>;
}) {
  const params = await searchParams;
  const email = params.email ? `?email=${encodeURIComponent(params.email)}` : '';
  redirect(`/ativar-conta${email}`);
}
