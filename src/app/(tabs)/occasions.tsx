import { OccasionsList } from '@/components/redeemy/lists/OccasionsList';
import { MasterDetail, useMasterDetail } from '@/components/redeemy/MasterDetail';

export default function OccasionsScreen() {
  return useMasterDetail() ? <MasterDetail feature="occasions" /> : <OccasionsList />;
}
