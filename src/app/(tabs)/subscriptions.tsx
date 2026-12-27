import { SubscriptionsList } from '@/components/redeemy/lists/SubscriptionsList';
import { MasterDetail, useMasterDetail } from '@/components/redeemy/MasterDetail';

export default function SubscriptionsScreen() {
  return useMasterDetail() ? <MasterDetail feature="subscriptions" /> : <SubscriptionsList />;
}
