import { LegalScreen } from '@/core/legal/LegalScreen';
import { PRIVACY_POLICY } from '@/features/settings';

export default function PrivacyPolicyScreen() {
  return <LegalScreen doc={PRIVACY_POLICY} />;
}
