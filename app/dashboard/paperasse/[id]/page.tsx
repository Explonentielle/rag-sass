import { redirect } from 'next/navigation';

// Un analyseur de documents s'ouvre maintenant sur la page commune des corpus.
export default function DigitizerPage({ params }: { params: { id: string } }) {
  redirect(`/dashboard/chatbots/${params.id}`);
}
