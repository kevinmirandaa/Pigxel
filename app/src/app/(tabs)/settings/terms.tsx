import { LegalScreen } from '@/core/legal/LegalScreen';
import { TERMS_OF_USE } from '@/features/settings';

export default function TermsScreen() {
  return <LegalScreen doc={TERMS_OF_USE} />;
}
