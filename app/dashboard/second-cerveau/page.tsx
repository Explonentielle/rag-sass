import { redirect } from 'next/navigation';

// Les assistants d'équipe font désormais partie de la liste unique des corpus.
export default function SecondCerveauPage() {
  redirect('/dashboard/chatbots?type=equipe');
}
