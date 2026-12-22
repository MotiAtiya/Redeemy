import { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/components/redeemy/Avatar';
import { useTranslation } from 'react-i18next';
import { isEmailUser, updateDisplayName, changePassword, reauthenticateForDeletion, deleteAccount, signOut } from '@/lib/auth';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useFamilyStore } from '@/stores/familyStore';
import { deleteAllUserData, removeUserItemsFromStores } from '@/lib/userDataCleanup';
import { cancelAllNotifications } from '@/lib/notifications';
import { findFamilyId, leaveFamily } from '@/lib/firestoreFamilies';
import { leaveAllOccasionLists } from '@/lib/firestoreOccasionLists';
import { useAppTheme } from '@/hooks/useAppTheme';
import { exitScreen } from '@/lib/exitScreen';
import { textStart } from '@/lib/textStart';
import { BottomSheet } from '@/components/redeemy/BottomSheet';
import { FormField } from '@/components/redeemy/FormField';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { ScreenHeader } from '@/components/redeemy/ScreenHeader';
import { DangerRow, RowSeparator, SectionTitle, SettingsCard, SettingsRow } from '@/components/redeemy/SettingsList';
import type { AppColors } from '@/constants/colors';

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    container: { paddingHorizontal: 16, paddingBottom: 32 },
    // Avatar card
    avatarCard: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      alignItems: 'center',
      padding: 24,
      marginBottom: 20,
    },
    avatar: { marginBottom: 12 },
    displayName: { fontSize: 18, fontWeight: '700', color: colors.textPrimary, marginBottom: 4 },
    email: { fontSize: 14, color: colors.textSecondary },
    sheetMessage: { fontSize: 14, lineHeight: 20, color: colors.textSecondary, marginBottom: 16, ...textStart },
    sheetField: { marginBottom: 12 },
  });
}

export default function AccountScreen() {
  const colors = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { t } = useTranslation();

  const currentUser = useAuthStore((s) => s.currentUser);
  const emailUser = isEmailUser();
  const [signingOut, setSigningOut] = useState(false);
  const [deletingData, setDeletingData] = useState(false);

  // Edit name sheet
  const [showEditNameSheet, setShowEditNameSheet] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newDisplayNameError, setNewDisplayNameError] = useState('');
  const [savingName, setSavingName] = useState(false);

  // Delete account sheet (email users need password confirmation)
  const [showDeleteAccountSheet, setShowDeleteAccountSheet] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletePasswordError, setDeletePasswordError] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Change password sheet
  const [showChangePasswordSheet, setShowChangePasswordSheet] = useState(false);
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [currentPasswordError, setCurrentPasswordError] = useState('');
  const [newPasswordError, setNewPasswordError] = useState('');
  const [confirmPasswordError, setConfirmPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  function openDeleteAccountSheet() {
    setDeletePassword('');
    setDeletePasswordError('');
    setShowDeleteAccountSheet(true);
  }

  async function performAccountDeletion(password?: string) {
    const uid = currentUser?.uid;
    if (!uid) return;

    setDeletingAccount(true);
    try {
      // Step 1: Reauthenticate FIRST — throws immediately if password is wrong.
      // No data is touched until this succeeds.
      const confirmed = await reauthenticateForDeletion(password);
      if (!confirmed) {
        setDeletingAccount(false);
        return; // cancelled
      }

      // Step 2: Leave the family. Stop if that fails: going on would leave a
      // member, or even an admin, who no longer exists.
      try {
        const familyId = useSettingsStore.getState().familyId ?? (await findFamilyId(uid));
        if (familyId) {
          await leaveFamily(familyId, uid, { keepItemsShared: true });
          useFamilyStore.getState().setFamily(null);
          useSettingsStore.getState().setFamilyId(null);
        }
      } catch {
        setDeletingAccount(false);
        setShowDeleteAccountSheet(false);
        Alert.alert(t('common.error'), t('account.deleteAccount.leaveFamilyFailed'));
        return;
      }

      // Shared lists: the occasions others use stay with them; a list left empty goes
      await leaveAllOccasionLists(uid);

      // Step 3: Delete all user data.
      await deleteAllUserData(uid);

      // Step 4: Delete Firebase Auth user + Firestore user doc. That signs the
      // user out, and useAuthState then clears all local stores.
      await deleteAccount();
    } catch (err: any) {
      setDeletingAccount(false);
      const code = err?.code ?? '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setDeletePasswordError(t('account.deleteAccount.wrongPassword'));
      } else {
        Alert.alert(t('common.error'), t('account.deleteAccount.error'));
        setShowDeleteAccountSheet(false);
      }
    }
  }

  /** Deleting works on the server, so it must not start without a connection. */
  function isOffline(): boolean {
    if (!useUIStore.getState().offlineMode) return false;
    Alert.alert(t('offline.title'), t('offline.cannotDelete'));
    return true;
  }

  function handleDeleteAllData() {
    if (isOffline()) return;
    Alert.alert(t('more.deleteData.title'), t('more.deleteData.message'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('more.deleteData.confirm'),
        style: 'destructive',
        onPress: async () => {
          if (!currentUser?.uid) return;
          setDeletingData(true);
          try {
            await cancelAllNotifications();
            await deleteAllUserData(currentUser.uid);
            removeUserItemsFromStores(currentUser.uid);
            setDeletingData(false);
            Alert.alert(t('more.deleteData.successTitle'), t('more.deleteData.successMessage'));
          } catch {
            setDeletingData(false);
            Alert.alert(t('common.error'), t('more.deleteData.error'));
          }
        },
      },
    ]);
  }

  function handleDeleteAccount() {
    if (isOffline()) return;
    if (emailUser) {
      openDeleteAccountSheet();
    } else {
      Alert.alert(
        t('account.deleteAccount.reauthTitle'),
        t('account.deleteAccount.reauthMessage'),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('account.deleteAccount.confirm'),
            style: 'destructive',
            onPress: () => performAccountDeletion(),
          },
        ]
      );
    }
  }

  async function handleConfirmDeleteWithPassword() {
    if (deletingAccount) return;
    if (!deletePassword) {
      setDeletePasswordError(t('account.deleteAccount.passwordRequired'));
      return;
    }
    await performAccountDeletion(deletePassword);
  }

  function handleSignOut() {
    Alert.alert(t('more.signOut.title'), t('more.signOut.message'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('more.signOut.button'),
        style: 'destructive',
        onPress: async () => {
          setSigningOut(true);
          try {
            // useAuthState clears the local stores once this succeeded
            await signOut();
          } catch {
            setSigningOut(false);
            Alert.alert(t('common.error'), t('more.signOut.error'));
          }
        },
      },
    ]);
  }

  function openEditNameSheet() {
    setNewDisplayName(currentUser?.displayName ?? '');
    setNewDisplayNameError('');
    setShowEditNameSheet(true);
  }

  async function handleSaveName() {
    const trimmed = newDisplayName.trim();
    if (!trimmed) {
      setNewDisplayNameError(t('auth.validation.displayNameRequired'));
      return;
    }
    setSavingName(true);
    try {
      await updateDisplayName(trimmed);
      useAuthStore.getState().setCurrentUser({ ...currentUser!, displayName: trimmed });
      setShowEditNameSheet(false);
    } catch {
      setNewDisplayNameError(t('common.saveFailed'));
    } finally {
      setSavingName(false);
    }
  }

  function openChangePasswordSheet() {
    setCurrentPasswordInput('');
    setNewPasswordInput('');
    setConfirmPasswordInput('');
    setCurrentPasswordError('');
    setNewPasswordError('');
    setConfirmPasswordError('');
    setShowChangePasswordSheet(true);
  }

  async function handleSavePassword() {
    let hasError = false;
    if (!currentPasswordInput) {
      setCurrentPasswordError(t('more.changePassword.currentRequired'));
      hasError = true;
    }
    if (!newPasswordInput || newPasswordInput.length < 8) {
      setNewPasswordError(t('auth.validation.passwordMin'));
      hasError = true;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setConfirmPasswordError(t('auth.validation.passwordMismatch'));
      hasError = true;
    }
    if (hasError) return;

    setSavingPassword(true);
    try {
      await changePassword(currentPasswordInput, newPasswordInput);
      setShowChangePasswordSheet(false);
      Alert.alert(t('more.changePassword.successTitle'), t('more.changePassword.successMessage'));
    } catch (err: any) {
      if (err?.code === 'auth/wrong-password' || err?.code === 'auth/invalid-credential') {
        setCurrentPasswordError(t('more.changePassword.wrongPassword'));
      } else {
        setCurrentPasswordError(t('common.saveFailed'));
      }
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader title={t('account.title')} onBack={() => exitScreen('/settings')} />
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Avatar card */}
        <View style={styles.avatarCard}>
          <Avatar
            photoURL={currentUser?.photoURL}
            name={currentUser?.displayName ?? currentUser?.email}
            uid={currentUser?.uid}
            size={72}
            style={styles.avatar}
          />
          {currentUser?.displayName ? (
            <Text style={styles.displayName}>{currentUser.displayName}</Text>
          ) : null}
          <Text style={styles.email}>{currentUser?.email ?? ''}</Text>
        </View>

        <SectionTitle>{t('more.sections.account')}</SectionTitle>
        <SettingsCard>
          <SettingsRow icon="person-outline" label={t('more.editName.label')} onPress={openEditNameSheet} />
          {emailUser && (
            <>
              <RowSeparator />
              <SettingsRow icon="lock-closed-outline" label={t('more.changePassword.label')} onPress={openChangePasswordSheet} />
            </>
          )}
        </SettingsCard>

        <SettingsCard>
          <DangerRow icon="log-out-outline" label={t('more.signOut.button')} onPress={handleSignOut} loading={signingOut} />
        </SettingsCard>

        <SectionTitle>{t('more.deleteData.sectionLabel')}</SectionTitle>
        <SettingsCard>
          <DangerRow
            icon="trash-outline"
            label={t('more.deleteData.button')}
            onPress={handleDeleteAllData}
            disabled={signingOut || deletingAccount}
            loading={deletingData}
          />
          <RowSeparator />
          <DangerRow
            icon="person-remove-outline"
            label={t('account.deleteAccount.button')}
            onPress={handleDeleteAccount}
            disabled={signingOut || deletingData}
            loading={deletingAccount}
          />
        </SettingsCard>
      </ScrollView>

      <BottomSheet visible={showEditNameSheet} title={t('more.editName.title')} onClose={() => setShowEditNameSheet(false)}>
        <FormField
          style={styles.sheetField}
          value={newDisplayName}
          onChangeText={(v) => { setNewDisplayName(v); setNewDisplayNameError(''); }}
          placeholder={t('auth.displayName')}
          error={newDisplayNameError}
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={handleSaveName}
        />
        <PrimaryButton label={t('more.editName.save')} onPress={handleSaveName} loading={savingName} />
      </BottomSheet>

      {/* Email users only */}
      <BottomSheet
        visible={showDeleteAccountSheet}
        title={t('account.deleteAccount.passwordTitle')}
        onClose={() => setShowDeleteAccountSheet(false)}
      >
        <Text style={styles.sheetMessage}>{t('account.deleteAccount.passwordMessage')}</Text>
        <FormField
          style={styles.sheetField}
          password
          value={deletePassword}
          onChangeText={(v) => { setDeletePassword(v); setDeletePasswordError(''); }}
          placeholder={t('account.deleteAccount.passwordPlaceholder')}
          error={deletePasswordError}
          returnKeyType="done"
          onSubmitEditing={handleConfirmDeleteWithPassword}
        />
        <PrimaryButton
          variant="danger"
          label={t('account.deleteAccount.confirm')}
          onPress={handleConfirmDeleteWithPassword}
          loading={deletingAccount}
        />
      </BottomSheet>

      <BottomSheet
        visible={showChangePasswordSheet}
        title={t('more.changePassword.title')}
        onClose={() => setShowChangePasswordSheet(false)}
      >
        {/* Hidden username field — required for iOS Password AutoFill to offer "Update Password" */}
        <TextInput
          style={{ height: 0, opacity: 0 }}
          value={currentUser?.email ?? ''}
          textContentType="username"
          autoComplete="username"
          importantForAutofill="yes"
          aria-hidden
          tabIndex={-1}
        />
        <FormField
          style={styles.sheetField}
          password
          value={currentPasswordInput}
          onChangeText={(v) => { setCurrentPasswordInput(v); setCurrentPasswordError(''); }}
          placeholder={t('more.changePassword.current')}
          error={currentPasswordError}
          textContentType="password"
          returnKeyType="next"
        />
        <FormField
          style={styles.sheetField}
          password
          value={newPasswordInput}
          onChangeText={(v) => { setNewPasswordInput(v); setNewPasswordError(''); }}
          placeholder={t('more.changePassword.new')}
          error={newPasswordError}
          textContentType="newPassword"
          returnKeyType="next"
        />
        <FormField
          style={styles.sheetField}
          password
          value={confirmPasswordInput}
          onChangeText={(v) => { setConfirmPasswordInput(v); setConfirmPasswordError(''); }}
          placeholder={t('more.changePassword.confirm')}
          error={confirmPasswordError}
          textContentType="newPassword"
          returnKeyType="done"
          onSubmitEditing={handleSavePassword}
        />
        <PrimaryButton label={t('more.changePassword.save')} onPress={handleSavePassword} loading={savingPassword} />
      </BottomSheet>
    </SafeAreaView>
  );
}
