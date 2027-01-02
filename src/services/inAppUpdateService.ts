import { NativeModules, Platform, Linking } from 'react-native';
import appConfig from '../../app.json';
import { RemoteAppSettings } from '../types';

export const CURRENT_APP_VERSION = appConfig?.expo?.version || '1.1.0';
export const CURRENT_VERSION_CODE = Number(appConfig?.expo?.android?.versionCode) || 19;
export const PLAY_STORE_PACKAGE_NAME = 'com.pongploydev.technewsth.app';
export const PLAY_STORE_WEB_URL = `https://play.google.com/store/apps/details?id=${PLAY_STORE_PACKAGE_NAME}`;
export const PLAY_STORE_MARKET_URI = `market://details?id=${PLAY_STORE_PACKAGE_NAME}`;

export type UpdateHighlightCategory = 'new' | 'video' | 'ui' | 'fix' | 'ai' | 'system';

export interface UpdateHighlightItem {
  category: UpdateHighlightCategory;
  badge: string;
  text: string;
}

export const DEFAULT_UPDATE_HIGHLIGHTS: UpdateHighlightItem[] = [
  {
    category: 'video',
    badge: 'วิดีโอ',
    text: 'หน้าวิดีโอข่าวเต็มจอ ปัดซ้าย-ขวาดูคลิปข่าวจริงจากช่อง YouTube สำนักข่าวไทย พร้อมแก้ปัญหาเล่นวิดีโอไม่ได้',
  },
  {
    category: 'ui',
    badge: 'ดีไซน์',
    text: 'ปรับโฉมหน้าแรก หน้าข่าวที่บันทึก และจัดขนาดแบนเนอร์ให้กระชับ อ่านข่าวได้เต็มตามากขึ้น',
  },
  {
    category: 'ai',
    badge: 'AI',
    text: 'ปรับปรุงหน้าอ่านข่าว ระบบสรุปข่าว AI อ่านออกเสียง และการนำทางระหว่างข่าวให้ลื่นไหลกว่าเดิม',
  },
  {
    category: 'fix',
    badge: 'แก้ไข',
    text: 'เพิ่มความเสถียรในการโหลดภาพข่าว การแจ้งเตือนข่าวด่วน และแก้บั๊กการแสดงผลในหลายจุด',
  },
];

/**
 * Formats an update version string cleanly without producing malformed labels like "vbuild 33".
 */
export function formatUpdateVersionLabel(
  targetVersion?: string | null,
  availableVersionCode?: number,
): string {
  const raw = (targetVersion || '').trim();
  const buildMatch = raw.match(/^v?build\s*#?(\d+)$/i);
  if (buildMatch) {
    return `Build ${buildMatch[1]}`;
  }
  if (availableVersionCode && (!raw || raw === CURRENT_APP_VERSION)) {
    return `Build ${availableVersionCode}`;
  }
  if (!raw) {
    return `v${CURRENT_APP_VERSION}`;
  }
  if (/^\d+(\.\d+)*$/.test(raw)) {
    return `v${raw}`;
  }
  if (/^v\d+(\.\d+)*$/i.test(raw)) {
    return `v${raw.slice(1)}`;
  }
  return raw;
}

function classifyHighlightLine(rawLine: string): UpdateHighlightItem {
  let text = rawLine.replace(/^[\s•\-\*▪▸➤✓✔]+/, '').replace(/^\d+[\.)]\s*/, '').trim();

  // Support explicit prefixes from Admin Panel (e.g. "NEW:", "UI:", "FIX:", "วิดีโอ:")
  const prefixRules: Array<{ pattern: RegExp; category: UpdateHighlightCategory; badge: string }> = [
    { pattern: /^(?:video|วิดีโอ)\s*[:：\-]\s*/i, category: 'video', badge: 'วิดีโอ' },
    { pattern: /^(?:ui|design|ดีไซน์|หน้าตา)\s*[:：\-]\s*/i, category: 'ui', badge: 'ดีไซน์' },
    { pattern: /^(?:fix|bug|แก้ไข|แก้บั๊ก)\s*[:：\-]\s*/i, category: 'fix', badge: 'แก้ไข' },
    { pattern: /^(?:ai|เอไอ)\s*[:：\-]\s*/i, category: 'ai', badge: 'AI' },
    { pattern: /^(?:perf|system|ระบบ|ประสิทธิภาพ)\s*[:：\-]\s*/i, category: 'system', badge: 'ระบบ' },
    { pattern: /^(?:new|feat|ใหม่|ฟีเจอร์ใหม่)\s*[:：\-]\s*/i, category: 'new', badge: 'ใหม่' },
  ];

  for (const rule of prefixRules) {
    if (rule.pattern.test(text)) {
      return {
        category: rule.category,
        badge: rule.badge,
        text: text.replace(rule.pattern, '').trim(),
      };
    }
  }

  // Smart auto-classification by Thai/English keywords
  if (/วิดีโอ|youtube|คลิป|video/i.test(text)) {
    return { category: 'video', badge: 'วิดีโอ', text };
  }
  if (/ui|ดีไซน์|หน้าจอ|หน้าแรก|หน้าตา|แบนเนอร์|โฆษณา|รูปภาพ|โฉม/i.test(text)) {
    return { category: 'ui', badge: 'ดีไซน์', text };
  }
  if (/แก้ไข|แก้บั๊ก|ปัญหา|error|บั๊ก|fix/i.test(text)) {
    return { category: 'fix', badge: 'แก้ไข', text };
  }
  if (/\bai\b|สรุปข่าว|อ่านออกเสียง|เสียง/i.test(text)) {
    return { category: 'ai', badge: 'AI', text };
  }
  if (/เร็ว|ลื่น|เสถียร|ปลอดภัย|แจ้งเตือน|ระบบ/i.test(text)) {
    return { category: 'system', badge: 'ระบบ', text };
  }
  return { category: 'new', badge: 'ใหม่', text };
}

/**
 * Parses Supabase force_update_message into an optional intro subtitle and structured changelog items.
 * Falls back cleanly to DEFAULT_UPDATE_HIGHLIGHTS when remote message is a single generic sentence.
 */
export function parseUpdateReleaseNotes(rawMessage?: string | null): {
  subtitle: string;
  items: UpdateHighlightItem[];
} {
  const defaultSubtitle = 'อัปเดตเพื่อรับฟีเจอร์ใหม่และประสบการณ์การอ่านข่าวที่ลื่นไหลยิ่งขึ้น';
  const cleaned = (rawMessage || '').trim();
  if (!cleaned) {
    return { subtitle: defaultSubtitle, items: DEFAULT_UPDATE_HIGHLIGHTS };
  }

  const lines = cleaned
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const bulletPattern = /^(?:[•\-\*▪▸➤✓✔]|\d+[\.)]|(?:new|feat|ui|design|fix|bug|video|ai|perf|system|ใหม่|ดีไซน์|แก้ไข|วิดีโอ|ระบบ)\s*[:：\-])/i;

  if (lines.length === 1) {
    if (bulletPattern.test(lines[0])) {
      return {
        subtitle: defaultSubtitle,
        items: [classifyHighlightLine(lines[0])],
      };
    }
    return {
      subtitle: lines[0],
      items: DEFAULT_UPDATE_HIGHLIGHTS,
    };
  }

  // Multi-line message from Admin Panel: if line 1 is plain intro text and line 2+ are bullets, split cleanly
  let subtitle = defaultSubtitle;
  let itemLines = lines;
  if (!bulletPattern.test(lines[0]) && lines.slice(1).some((l) => bulletPattern.test(l))) {
    subtitle = lines[0];
    itemLines = lines.slice(1);
  }

  const parsedItems = itemLines
    .map(classifyHighlightLine)
    .filter((item) => item.text.length > 0);

  return {
    subtitle,
    items: parsedItems.length > 0 ? parsedItems : DEFAULT_UPDATE_HIGHLIGHTS,
  };
}

export enum UpdateAvailability {
  UNKNOWN = 0,
  UPDATE_NOT_AVAILABLE = 1,
  UPDATE_AVAILABLE = 2,
  DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS = 3,
}

export enum InstallStatus {
  UNKNOWN = 0,
  PENDING = 1,
  DOWNLOADING = 2,
  DOWNLOADED = 11,
  INSTALLING = 3,
  INSTALLED = 4,
  FAILED = 5,
  CANCELED = 6,
}

export interface InAppUpdateInfo {
  updateAvailability: UpdateAvailability;
  availableVersionCode: number;
  isImmediateAllowed: boolean;
  isFlexibleAllowed: boolean;
  clientVersionStalenessDays: number;
  updatePriority: number;
  installStatus: InstallStatus;
}

export interface UpdateFlowResult {
  status: 'completed' | 'cancelled' | 'failed' | 'unknown';
  resultCode: number;
}

export interface CheckUpdateStatus {
  isUpdateAvailable: boolean;
  isForceUpdate: boolean;
  source: 'google_play' | 'remote_config' | 'none';
  playUpdateInfo?: InAppUpdateInfo;
  remoteSettings?: RemoteAppSettings;
  currentVersion: string;
  currentVersionCode: number;
  targetVersion?: string;
  title: string;
  message: string;
}

const { InAppUpdateModule } = NativeModules;

/**
 * Compare two semver strings (e.g. "1.0.0" and "1.0.1").
 * Returns:
 *   -1 if v1 < v2
 *    1 if v1 > v2
 *    0 if v1 === v2
 */
export function compareSemver(v1: string, v2: string): number {
  const p1 = (v1 || '').split('.').map((n) => parseInt(n, 10) || 0);
  const p2 = (v2 || '').split('.').map((n) => parseInt(n, 10) || 0);
  const maxLen = Math.max(p1.length, p2.length);

  for (let i = 0; i < maxLen; i++) {
    const num1 = p1[i] ?? 0;
    const num2 = p2[i] ?? 0;
    if (num1 < num2) return -1;
    if (num1 > num2) return 1;
  }
  return 0;
}

class InAppUpdateService {
  private playNotOwnedOnDevice = false;

  /**
   * Check whether native InAppUpdateModule is supported on this platform.
   */
  public isSupported(): boolean {
    return Platform.OS === 'android' && Boolean(InAppUpdateModule);
  }

  /**
   * Query Google Play In-App Updates API for update availability on Android.
   */
  public async getPlayUpdateInfo(): Promise<InAppUpdateInfo | null> {
    if (!this.isSupported() || this.playNotOwnedOnDevice) {
      return null;
    }

    try {
      const info: InAppUpdateInfo = await InAppUpdateModule.checkUpdate();
      return info;
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.includes('ERROR_APP_NOT_OWNED') || msg.includes('-10')) {
        this.playNotOwnedOnDevice = true;
        return null;
      }
      if (!__DEV__) {
        console.warn('[InAppUpdateService] checkUpdate failed:', msg);
      }
      return null;
    }
  }

  /**
   * Comprehensive check evaluating both Google Play In-App Updates and Supabase Remote Config.
   * Follows Jake Lee's Google Play Force Update architecture.
   */
  public async evaluateUpdateStatus(remoteSettings?: RemoteAppSettings | null): Promise<CheckUpdateStatus> {
    const playInfo = await this.getPlayUpdateInfo();

    const minVersion = remoteSettings?.min_supported_version || '1.0.4';
    const latestVersion = remoteSettings?.latest_version || '1.0.4';
    const remoteMinVersionCode = (remoteSettings as any)?.min_version_code as number | undefined;

    // Check if remote configuration enforces a mandatory update
    const isOutdatedBySemver = compareSemver(CURRENT_APP_VERSION, minVersion) < 0;
    const isOutdatedByVersionCode =
      typeof remoteMinVersionCode === 'number' && remoteMinVersionCode > CURRENT_VERSION_CODE;
    const isRemoteForceUpdateRequired = isOutdatedBySemver || isOutdatedByVersionCode;

    // Check Google Play In-App Updates status
    const isPlayUpdateAvailable =
      playInfo?.updateAvailability === UpdateAvailability.UPDATE_AVAILABLE ||
      playInfo?.updateAvailability === UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS;

    const isPlayImmediateAllowed = Boolean(playInfo?.isImmediateAllowed);

    const title =
      remoteSettings?.force_update_title ||
      'มีเวอร์ชันใหม่พร้อมใช้งาน';
    const message =
      remoteSettings?.force_update_message ||
      'กรุณาอัปเดตเป็นเวอร์ชันล่าสุดเพื่อการใช้งานที่ราบรื่น ปลอดภัย และสัมผัสฟีเจอร์ใหม่ก่อนใคร';

    // Scenario 1: Google Play says update available
    if (isPlayUpdateAvailable) {
      const isForce = false;

      return {
        isUpdateAvailable: true,
        isForceUpdate: isForce,
        source: 'google_play',
        playUpdateInfo: playInfo,
        remoteSettings: remoteSettings || undefined,
        currentVersion: CURRENT_APP_VERSION,
        currentVersionCode: CURRENT_VERSION_CODE,
        targetVersion: playInfo?.availableVersionCode ? `build ${playInfo.availableVersionCode}` : latestVersion,
        title,
        message,
      };
    }

    // Scenario 2: Remote configuration indicates update
    if (isRemoteForceUpdateRequired) {
      return {
        isUpdateAvailable: true,
        isForceUpdate: false,
        source: 'remote_config',
        playUpdateInfo: playInfo || undefined,
        remoteSettings: remoteSettings || undefined,
        currentVersion: CURRENT_APP_VERSION,
        currentVersionCode: CURRENT_VERSION_CODE,
        targetVersion: latestVersion,
        title,
        message,
      };
    }

    // Scenario 3: Optional update indicated by latest_version in remote config
    const isNewerVersionAvailable = compareSemver(CURRENT_APP_VERSION, latestVersion) < 0;
    if (isNewerVersionAvailable) {
      return {
        isUpdateAvailable: true,
        isForceUpdate: false,
        source: 'remote_config',
        playUpdateInfo: playInfo || undefined,
        remoteSettings: remoteSettings || undefined,
        currentVersion: CURRENT_APP_VERSION,
        currentVersionCode: CURRENT_VERSION_CODE,
        targetVersion: latestVersion,
        title: 'มีการอัปเดตใหม่',
        message: 'เวอร์ชันใหม่พร้อมให้ดาวน์โหลดแล้วเพื่อความเสถียรยิ่งขึ้น',
      };
    }

    return {
      isUpdateAvailable: false,
      isForceUpdate: false,
      source: 'none',
      currentVersion: CURRENT_APP_VERSION,
      currentVersionCode: CURRENT_VERSION_CODE,
      title,
      message,
    };
  }

  /**
   * Launch Google's official Immediate In-App Update flow.
   * Displays Google's full-screen native update prompt.
   */
  public async startImmediateUpdate(): Promise<UpdateFlowResult> {
    if (!this.isSupported()) {
      throw new Error('Google Play In-App Updates is only supported on Android devices with Google Play.');
    }

    return await InAppUpdateModule.startUpdate('IMMEDIATE');
  }

  /**
   * Launch Google's official Flexible In-App Update flow.
   * Downloads in background while user continues browsing.
   */
  public async startFlexibleUpdate(): Promise<UpdateFlowResult> {
    if (!this.isSupported()) {
      throw new Error('Google Play In-App Updates is only supported on Android devices with Google Play.');
    }

    return await InAppUpdateModule.startUpdate('FLEXIBLE');
  }

  /**
   * Complete flexible update (restarts app to apply downloaded update).
   */
  public async completeFlexibleUpdate(): Promise<boolean> {
    if (!this.isSupported()) return false;
    return await InAppUpdateModule.completeFlexibleUpdate();
  }

  /**
   * Open the app listing directly in Google Play Store.
   * Uses market:// scheme with https fallback.
   */
  public async openPlayStore(customUrl?: string | null): Promise<void> {
    const targetUrl = customUrl || PLAY_STORE_MARKET_URI;
    try {
      const canOpen = await Linking.canOpenURL(targetUrl);
      if (canOpen) {
        await Linking.openURL(targetUrl);
        return;
      }
    } catch {
      // Ignore and fallback
    }

    try {
      await Linking.openURL(PLAY_STORE_WEB_URL);
    } catch (e: any) {
      console.warn('[InAppUpdateService] Failed to open Google Play Store URL:', e?.message);
    }
  }

  /**
   * Exit the app (for mandatory force updates when user refuses or cancels).
   */
  public exitApp(): void {
    if (this.isSupported() && typeof InAppUpdateModule.exitApp === 'function') {
      InAppUpdateModule.exitApp();
    }
  }
}

export const inAppUpdateService = new InAppUpdateService();
