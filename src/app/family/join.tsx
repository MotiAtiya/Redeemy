import { useRouter } from 'expo-router';
import { JoinFamily } from '@/components/redeemy/family/JoinFamily';
import { exitScreen } from '@/lib/exitScreen';

export default function JoinFamilyScreen() {
  const router = useRouter();
  return <JoinFamily onBack={() => exitScreen('/settings')} onFinish={() => router.replace('/(tabs)')} />;
}
