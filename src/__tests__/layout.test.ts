import { isFormPath, isWideScreen, layoutSize, showsSidebar, sidebarSection } from '@/lib/layout';

describe('layoutSize', () => {
  it('is always phone in the phone app', () => {
    expect(layoutSize(1400, false)).toBe('phone');
  });

  it('picks by width in the browser', () => {
    expect(layoutSize(390, true)).toBe('phone');
    expect(layoutSize(767, true)).toBe('phone');
    expect(layoutSize(768, true)).toBe('tablet');
    expect(layoutSize(1099, true)).toBe('tablet');
    expect(layoutSize(1100, true)).toBe('desktop');
    expect(layoutSize(2560, true)).toBe('desktop');
  });
});

describe('showsSidebar', () => {
  it('is hidden before signing in, on the tour and on an invite', () => {
    expect(showsSidebar('/auth/sign-in')).toBe(false);
    expect(showsSidebar('/onboarding')).toBe(false);
    expect(showsSidebar('/invite/ABC123')).toBe(false);
  });

  it('is shown everywhere else', () => {
    expect(showsSidebar('/')).toBe(true);
    expect(showsSidebar('/credit/abc')).toBe(true);
    expect(showsSidebar('/settings')).toBe(true);
  });
});

describe('sidebarSection', () => {
  it('marks home', () => {
    expect(sidebarSection('/')).toBe('home');
  });

  it('marks the feature of a list, an item and its form', () => {
    expect(sidebarSection('/credits')).toBe('credits');
    expect(sidebarSection('/credit/abc')).toBe('credits');
    expect(sidebarSection('/add-credit')).toBe('credits');
    expect(sidebarSection('/stores')).toBe('credits');
    expect(sidebarSection('/store/Zara')).toBe('credits');
    expect(sidebarSection('/subscription/x')).toBe('subscriptions');
    expect(sidebarSection('/occasion-lists/abc')).toBe('occasions');
    expect(sidebarSection('/occasion/abc')).toBe('occasions');
  });

  it('splits the vault into warranties and documents', () => {
    expect(sidebarSection('/vault')).toBe('documents');
    expect(sidebarSection('/vault', 'documents')).toBe('documents');
    expect(sidebarSection('/vault', 'warranties')).toBe('warranties');
    expect(sidebarSection('/warranty/abc')).toBe('warranties');
    expect(sidebarSection('/document/abc')).toBe('documents');
    expect(sidebarSection('/add-warranty')).toBe('warranties');
  });

  it('marks settings for the screens behind it', () => {
    expect(sidebarSection('/settings')).toBe('settings');
    expect(sidebarSection('/family/create')).toBe('settings');
    expect(sidebarSection('/privacy')).toBe('settings');
  });

  it('marks nothing it does not know', () => {
    expect(sidebarSection('/something')).toBeNull();
  });
});

describe('isWideScreen', () => {
  it('gives home, the lists and the items the width', () => {
    expect(isWideScreen('/')).toBe(true);
    expect(isWideScreen('/credits')).toBe(true);
    expect(isWideScreen('/vault')).toBe(true);
    expect(isWideScreen('/document/abc')).toBe(true);
  });

  it('knows the forms, whose width is the screen under them', () => {
    expect(isFormPath('/add-credit')).toBe(true);
    expect(isFormPath('/add-document')).toBe(true);
    expect(isFormPath('/credits')).toBe(false);
    expect(isFormPath('/add-credits')).toBe(false);
  });

  it('keeps everything else one column', () => {
    expect(isWideScreen('/settings')).toBe(false);
    expect(isWideScreen('/stores')).toBe(false);
    expect(isWideScreen('/occasion-lists')).toBe(false);
  });
});
