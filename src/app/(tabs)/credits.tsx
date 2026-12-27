import { CreditsList } from '@/components/redeemy/lists/CreditsList';
import { MasterDetail, useMasterDetail } from '@/components/redeemy/MasterDetail';

export default function CreditsScreen() {
  return useMasterDetail() ? <MasterDetail feature="credits" /> : <CreditsList />;
}
