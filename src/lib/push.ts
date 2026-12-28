import type { ReminderSettings } from './reminders/computeReminders';

/** 'needs-install': iPhone/iPad in a normal Safari tab, where it works only from the home screen. */
export type PushState = 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on';

/* The phone apps schedule reminders on the device, so browser push does not exist there. */
export async function getPushState(): Promise<PushState> { return 'unsupported'; }
export async function enablePush(_userId: string, _language: string, _settings: ReminderSettings): Promise<PushState> { return 'unsupported'; }
export async function refreshPush(_userId: string, _language: string, _settings: ReminderSettings): Promise<void> {}
export async function disablePush(): Promise<void> {}
export async function setNextReminder(_next: Date | null): Promise<void> {}
