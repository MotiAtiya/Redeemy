import { useState, useMemo, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { createFamily, familyDisplayName } from '@/lib/firestoreFamilies';
import { shareItemsWithFamily } from '@/lib/familyItems';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useAppTheme } from '@/hooks/useAppTheme';
import { exitScreen } from '@/lib/exitScreen';
import { textStart } from '@/lib/textStart';
import { FormField } from '@/components/redeemy/FormField';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { ScreenHeader } from '@/components/redeemy/ScreenHeader';
import type { AppColors } from '@/constants/colors';

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    keyboardAvoid: { flex: 1 },
    content: {
      flex: 1,
      paddingHorizontal: 16,
      paddingTop: 24,
    },
    description: {
      fontSize: 14,
      color: colors.textSecondary,
      marginBottom: 24,
      lineHeight: 20,
      ...textStart,
    },
    label: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 8,
      marginStart: 4,
      alignSelf: 'flex-start',
    },
    note: { fontSize: 14, lineHeight: 20, color: colors.textSecondary, marginTop: 16, ...textStart },
    button: { marginTop: 24 },
  });
}

export default function CreateFamilyScreen() {
  const router = useRouter();
  const colors = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { t } = useTranslation();

  const currentUser = useAuthStore((s) => s.currentUser);
  const setFamilyId = useSettingsStore((s) => s.setFamilyId);

  const [name, setName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    // Auto-focus on mount
    const timer = setTimeout(() => inputRef.current?.focus(), 100);
    return () => clearTimeout(timer);
  }, []);

  async function handleCreate() {
    const trimmed = name.trim();
    if (!trimmed || !currentUser || isLoading) return;

    setIsLoading(true);
    setError(null);

    try {
      const familyId = await createFamily(trimmed, currentUser);
      // The family exists from here on. If sharing the items fails, carry on —
      // useFamilyMigration tries again.
      await shareItemsWithFamily(currentUser.uid, familyId, familyDisplayName(currentUser))
        .catch(() => { /* silent */ });
      setFamilyId(familyId);
      router.replace(`/family/${familyId}?created=1`);
    } catch {
      setError(t('family.errors.createFailed'));
      setIsLoading(false);
    }
  }

  const canCreate = name.trim().length > 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScreenHeader title={t('family.createScreen.title')} onBack={() => exitScreen('/(tabs)/more')} />

        <View style={styles.content}>
          <Text style={styles.description}>{t('family.createScreen.description')}</Text>
          <Text style={styles.label}>{t('family.createScreen.namePlaceholder')}</Text>
          <FormField
            ref={inputRef}
            label={t('family.createScreen.namePlaceholder')}
            error={error}
            value={name}
            onChangeText={(text) => {
              setName(text);
              if (error) setError(null);
            }}
            placeholder={t('family.createScreen.nameHelper')}
            maxLength={40}
            returnKeyType="done"
            onSubmitEditing={canCreate ? handleCreate : undefined}
            editable={!isLoading}
          />
          <Text style={styles.note}>{t('family.visibilityNote')}</Text>

          <PrimaryButton
            style={styles.button}
            label={t('family.createScreen.createButton')}
            onPress={handleCreate}
            disabled={!canCreate}
            loading={isLoading}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
