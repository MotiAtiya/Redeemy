/**
 * Locking the vault in the browser, with a passkey kept by the device (Face ID,
 * a fingerprint or the device's own code). The browser asks for it; the app only
 * learns whether the person passed. Nothing leaves the device and nothing is sent
 * to a server: this locks the screen, it does not encrypt the files.
 */

export type EnableResult = 'on' | 'unsupported' | 'cancelled';

const CREDENTIAL_KEY = '@redeemy/vault-credential';

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(length));
  crypto.getRandomValues(bytes);
  return bytes;
}

const toBase64 = (buffer: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** True where the device itself can confirm who is holding it. */
export async function vaultLockSupported(): Promise<boolean> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** Creates this device's key for the vault. The browser shows its own Face ID / fingerprint prompt. */
export async function enableVaultLock(userName: string): Promise<EnableResult> {
  if (!(await vaultLockSupported())) return 'unsupported';
  try {
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: randomBytes(32),
        rp: { name: 'Redeemy' },
        user: { id: randomBytes(16), name: userName, displayName: userName },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        attestation: 'none',
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
    if (!credential) return 'cancelled';
    localStorage.setItem(CREDENTIAL_KEY, toBase64(credential.rawId));
    return 'on';
  } catch {
    return 'cancelled';
  }
}

/** Asks for Face ID / a fingerprint. False when the person cancelled, failed, or the key is gone. */
export async function unlockVault(): Promise<boolean> {
  const id = localStorage.getItem(CREDENTIAL_KEY);
  if (!id) return false;
  try {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32),
        allowCredentials: [{ type: 'public-key', id: fromBase64(id) }],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
    return !!assertion;
  } catch {
    return false;
  }
}

export function forgetVaultLock(): void {
  localStorage.removeItem(CREDENTIAL_KEY);
}
