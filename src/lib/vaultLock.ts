/**
 * Locking the vault with Face ID / a fingerprint. The phone apps would need
 * expo-local-authentication, so a new store build; until then only the browser
 * version offers it (see vaultLock.web.ts).
 */

export type EnableResult = 'on' | 'unsupported' | 'cancelled';

export async function vaultLockSupported(): Promise<boolean> {
  return false;
}

export async function enableVaultLock(_userName: string): Promise<EnableResult> {
  return 'unsupported';
}

export async function unlockVault(): Promise<boolean> {
  return false;
}

export function forgetVaultLock(): void {}
