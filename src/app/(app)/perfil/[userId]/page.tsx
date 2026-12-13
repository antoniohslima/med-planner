import { ProfileView } from '../profile-view';

export default async function PerfilAlunoPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  return <ProfileView endpoint={`/api/v1/profile/${encodeURIComponent(userId)}`} />;
}
