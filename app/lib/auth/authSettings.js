export const DEFAULT_APK_DOWNLOAD_URL =
  'https://github.com/ganeshkaity/GaneshSpace-Musics/releases/download/v1.2-renamed/GS_Music.apk';
export const DEFAULT_LATEST_APK_VERSION_CODE = 13;
export const DEFAULT_LATEST_APK_VERSION_NAME = '2.4';

export const DEFAULT_AUTH_SETTINGS = {
  methods: {
    email: true, // Mandatory: cannot be opted out
    phone: true,
    google: true,
    facebook: true,
    apple: true,
  },
  passwordRules: {
    minLength: 8,
    requireAlphabet: true,
    requireUppercase: false,
    requireLowercase: false,
    requireNumber: false,
    requireSpecialChar: false,
    requireNumberOrSpecial: true,
  },
  apkDownloadUrl: DEFAULT_APK_DOWNLOAD_URL,
  latestApkVersionCode: DEFAULT_LATEST_APK_VERSION_CODE,
  latestApkVersionName: DEFAULT_LATEST_APK_VERSION_NAME,
};

export function normalizeApkVersionCode(raw) {
  const num = Number(raw);
  if (Number.isFinite(num) && num >= 1) {
    return Math.min(999999, Math.floor(num));
  }
  return DEFAULT_LATEST_APK_VERSION_CODE;
}

export function normalizeApkVersionName(raw) {
  if (typeof raw !== 'string') return DEFAULT_LATEST_APK_VERSION_NAME;
  const trimmed = raw.trim().slice(0, 24);
  return trimmed || DEFAULT_LATEST_APK_VERSION_NAME;
}

export function isValidApkDownloadUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeApkDownloadUrl(rawUrl) {
  return isValidApkDownloadUrl(rawUrl) ? rawUrl.trim() : DEFAULT_APK_DOWNLOAD_URL;
}

export function normalizeAuthSettings(raw = {}) {
  const m = raw?.methods && typeof raw.methods === 'object' ? raw.methods : {};
  const p = raw?.passwordRules && typeof raw.passwordRules === 'object' ? raw.passwordRules : {};

  const parsedLen = Number(p.minLength);
  const minLength =
    Number.isFinite(parsedLen) && parsedLen >= 6
      ? Math.min(64, Math.floor(parsedLen))
      : DEFAULT_AUTH_SETTINGS.passwordRules.minLength;

  return {
    methods: {
      email: true, // Always enforced as mandatory
      phone: typeof m.phone === 'boolean' ? m.phone : DEFAULT_AUTH_SETTINGS.methods.phone,
      google: typeof m.google === 'boolean' ? m.google : DEFAULT_AUTH_SETTINGS.methods.google,
      facebook: typeof m.facebook === 'boolean' ? m.facebook : DEFAULT_AUTH_SETTINGS.methods.facebook,
      apple: typeof m.apple === 'boolean' ? m.apple : DEFAULT_AUTH_SETTINGS.methods.apple,
    },
    passwordRules: {
      minLength,
      requireAlphabet:
        typeof p.requireAlphabet === 'boolean'
          ? p.requireAlphabet
          : DEFAULT_AUTH_SETTINGS.passwordRules.requireAlphabet,
      requireUppercase:
        typeof p.requireUppercase === 'boolean'
          ? p.requireUppercase
          : DEFAULT_AUTH_SETTINGS.passwordRules.requireUppercase,
      requireLowercase:
        typeof p.requireLowercase === 'boolean'
          ? p.requireLowercase
          : DEFAULT_AUTH_SETTINGS.passwordRules.requireLowercase,
      requireNumber:
        typeof p.requireNumber === 'boolean'
          ? p.requireNumber
          : DEFAULT_AUTH_SETTINGS.passwordRules.requireNumber,
      requireSpecialChar:
        typeof p.requireSpecialChar === 'boolean'
          ? p.requireSpecialChar
          : DEFAULT_AUTH_SETTINGS.passwordRules.requireSpecialChar,
      requireNumberOrSpecial:
        typeof p.requireNumberOrSpecial === 'boolean'
          ? p.requireNumberOrSpecial
          : DEFAULT_AUTH_SETTINGS.passwordRules.requireNumberOrSpecial,
    },
    apkDownloadUrl: normalizeApkDownloadUrl(raw?.apkDownloadUrl),
    latestApkVersionCode: normalizeApkVersionCode(raw?.latestApkVersionCode),
    latestApkVersionName: normalizeApkVersionName(raw?.latestApkVersionName),
  };
}

export function evaluatePasswordRules(password = '', rulesInput = DEFAULT_AUTH_SETTINGS.passwordRules) {
  const pwd = String(password || '');
  const rules = normalizeAuthSettings({ passwordRules: rulesInput }).passwordRules;
  const items = [];

  items.push({
    key: 'minLength',
    label: `At least ${rules.minLength} characters`,
    ok: pwd.length >= rules.minLength,
  });

  if (rules.requireAlphabet) {
    items.push({
      key: 'requireAlphabet',
      label: '1 alphabet letter (A-Z or a-z)',
      ok: /[a-zA-Z]/.test(pwd),
    });
  }

  if (rules.requireUppercase) {
    items.push({
      key: 'requireUppercase',
      label: '1 capital letter (A-Z)',
      ok: /[A-Z]/.test(pwd),
    });
  }

  if (rules.requireLowercase) {
    items.push({
      key: 'requireLowercase',
      label: '1 small letter (a-z)',
      ok: /[a-z]/.test(pwd),
    });
  }

  if (rules.requireNumber) {
    items.push({
      key: 'requireNumber',
      label: '1 number (0-9)',
      ok: /[0-9]/.test(pwd),
    });
  }

  if (rules.requireSpecialChar) {
    items.push({
      key: 'requireSpecialChar',
      label: '1 special character (# ? ! @ $ % ^ & *)',
      ok: /[^a-zA-Z0-9\s]/.test(pwd),
    });
  }

  if (rules.requireNumberOrSpecial) {
    items.push({
      key: 'requireNumberOrSpecial',
      label: '1 number or special character (example: # ? ! &)',
      ok: /[0-9!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?`~]/.test(pwd),
    });
  }

  return {
    items,
    allOk: items.every((item) => item.ok),
  };
}
