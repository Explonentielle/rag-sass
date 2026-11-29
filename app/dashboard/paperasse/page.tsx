import { redirect } from 'next/navigation';

// Les analyseurs de documents font désormais partie de la liste unique des corpus.
export default function PaperasseListPage() {
  redirect('/dashboard/chatbots?type=analyse');
}
