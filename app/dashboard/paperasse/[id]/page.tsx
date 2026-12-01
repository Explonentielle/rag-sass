import { redirect } from 'next/navigation';

// Un analyseur de documents s'ouvre maintenant sur la page commune des corpus.
export default async function DigitizerPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  redirect(`/dashboard/chatbots/${params.id}`);
}
