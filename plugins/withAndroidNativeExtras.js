const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withGradleProperties,
  withMainActivity,
  withMainApplication,
} = require('@expo/config-plugins');

const ANDROID_PACKAGE_PATH = 'com/pongploydev/technewsth/app';
const NOTIFICATION_CHANNEL_ID = 'news_alerts';

const CUSTOM_KOTLIN_FILES = [
  'InAppUpdateModule.kt',
  'InAppUpdatePackage.kt',
  'LocalNotificationModule.kt',
  'LocalNotificationPackage.kt',
];

function ensureImport(contents, importLine) {
  if (contents.includes(importLine)) {
    return contents;
  }
  const packageMatch = contents.match(/^package\s+[^\r\n]+/m);
  if (packageMatch) {
    const idx = packageMatch.index + packageMatch[0].length;
    return `${contents.slice(0, idx)}\n${importLine}${contents.slice(idx)}`;
  }
  return `${importLine}\n${contents}`;
}

/**
 * 1. Copy custom Kotlin native modules into android/app/src/main/java/<package>
 */
function withCustomKotlinModules(config) {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const sourceDir = path.join(projectRoot, 'plugins', 'android');
      const targetDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        ANDROID_PACKAGE_PATH
      );

      fs.mkdirSync(targetDir, { recursive: true });
      for (const fileName of CUSTOM_KOTLIN_FILES) {
        const src = path.join(sourceDir, fileName);
        const dest = path.join(targetDir, fileName);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, dest);
        }
      }

      return modConfig;
    },
  ]);
}

/**
 * 2. Ensure POST_NOTIFICATIONS permission and default FCM channel metadata in AndroidManifest.xml
 */
function withNotificationManifest(config) {
  return withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;

    if (!manifest.$) manifest.$ = {};
    if (!manifest.$['xmlns:tools']) {
      manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    }

    if (!Array.isArray(manifest['uses-permission'])) {
      manifest['uses-permission'] = [];
    }
    const hasPostNotifications = manifest['uses-permission'].some(
      (perm) => perm?.$?.['android:name'] === 'android.permission.POST_NOTIFICATIONS'
    );
    if (!hasPostNotifications) {
      manifest['uses-permission'].push({
        $: { 'android:name': 'android.permission.POST_NOTIFICATIONS' },
      });
    }

    const app = manifest.application?.[0];
    if (app) {
      if (!Array.isArray(app['meta-data'])) {
        app['meta-data'] = [];
      }
      const metaName = 'com.google.firebase.messaging.default_notification_channel_id';
      const existing = app['meta-data'].find((item) => item?.$?.['android:name'] === metaName);
      if (existing) {
        existing.$['android:value'] = NOTIFICATION_CHANNEL_ID;
        existing.$['tools:replace'] = 'android:value';
      } else {
        app['meta-data'].push({
          $: {
            'android:name': metaName,
            'android:value': NOTIFICATION_CHANNEL_ID,
            'tools:replace': 'android:value',
          },
        });
      }
    }

    return modConfig;
  });
}

/**
 * 3. Register InAppUpdatePackage + LocalNotificationPackage and create high-importance notification channel
 */
function withCustomMainApplication(config) {
  return withMainApplication(config, (modConfig) => {
    let contents = modConfig.modResults.contents;

    contents = ensureImport(contents, 'import android.app.NotificationChannel');
    contents = ensureImport(contents, 'import android.app.NotificationManager');
    contents = ensureImport(contents, 'import android.os.Build');

    if (!contents.includes('add(InAppUpdatePackage())')) {
      contents = contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        `PackageList(this).packages.apply {\n          add(InAppUpdatePackage())`
      );
    }

    if (!contents.includes('add(LocalNotificationPackage())')) {
      contents = contents.replace(
        /add\(InAppUpdatePackage\(\)\)/,
        `add(InAppUpdatePackage())\n          add(LocalNotificationPackage())`
      );
    }

    if (!contents.includes('createNewsNotificationChannel()')) {
      contents = contents.replace(
        /ApplicationLifecycleDispatcher\.onApplicationCreate\(this\)/,
        `ApplicationLifecycleDispatcher.onApplicationCreate(this)\n    createNewsNotificationChannel()`
      );
    }

    if (!contents.includes('private fun createNewsNotificationChannel()')) {
      const channelMethod = `
  private fun createNewsNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        "${NOTIFICATION_CHANNEL_ID}",
        "ข่าวด่วนไอที (News Alerts)",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "การแจ้งเตือนข่าวสารและสรุปข่าวเทคโนโลยีอัตโนมัติ"
        enableVibration(true)
      }
      val notificationManager = getSystemService(NotificationManager::class.java)
      notificationManager?.createNotificationChannel(channel)
    }
  }
`;
      const lastBrace = contents.lastIndexOf('}');
      if (lastBrace !== -1) {
        contents = `${contents.slice(0, lastBrace)}${channelMethod}\n${contents.slice(lastBrace)}`;
      }
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });
}

/**
 * 4. Add onResume() handler in MainActivity.kt for Google Play In-App Immediate Update resume
 */
function withCustomMainActivity(config) {
  return withMainActivity(config, (modConfig) => {
    let contents = modConfig.modResults.contents;

    contents = ensureImport(contents, 'import com.google.android.play.core.appupdate.AppUpdateManagerFactory');
    contents = ensureImport(contents, 'import com.google.android.play.core.appupdate.AppUpdateOptions');
    contents = ensureImport(contents, 'import com.google.android.play.core.install.model.AppUpdateType');
    contents = ensureImport(contents, 'import com.google.android.play.core.install.model.UpdateAvailability');

    if (!contents.includes('DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS')) {
      const onResumeBlock = `
  override fun onResume() {
    super.onResume()
    try {
      val appUpdateManager = AppUpdateManagerFactory.create(this)
      appUpdateManager.appUpdateInfo.addOnSuccessListener { appUpdateInfo ->
        if (appUpdateInfo.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS) {
          try {
            appUpdateManager.startUpdateFlowForResult(
              appUpdateInfo,
              this,
              AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build(),
              InAppUpdateModule.REQUEST_CODE_IN_APP_UPDATE
            )
          } catch (_: Exception) {
            // Update flow cannot be resumed
          }
        }
      }
    } catch (_: Exception) {
      // InAppUpdate manager error
    }
  }
`;
      const onCreateEndMatch = contents.match(/super\.onCreate\(null\)\s*\n\s*\}/);
      if (onCreateEndMatch) {
        const insertAt = onCreateEndMatch.index + onCreateEndMatch[0].length;
        contents = `${contents.slice(0, insertAt)}\n${onResumeBlock}${contents.slice(insertAt)}`;
      } else {
        const lastBrace = contents.lastIndexOf('}');
        if (lastBrace !== -1) {
          contents = `${contents.slice(0, lastBrace)}${onResumeBlock}\n${contents.slice(lastBrace)}`;
        }
      }
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });
}

/**
 * 5. Add Play In-App Update dependencies, release signingConfig, and bundle/lint settings in android/app/build.gradle
 */
function withCustomAppBuildGradle(config) {
  return withAppBuildGradle(config, (modConfig) => {
    let contents = modConfig.modResults.contents;

    // 5a. Add release signing config using Gradle properties (populated via -P flags in CI or gradle.properties locally)
    if (!contents.includes('MYAPP_UPLOAD_STORE_FILE')) {
      contents = contents.replace(
        /signingConfigs\s*\{\s*debug\s*\{[\s\S]*?\}\s*\}/,
        (match) => {
          const closingBraceIdx = match.lastIndexOf('}');
          const releaseBlock = `        release {
            if (project.hasProperty('MYAPP_UPLOAD_STORE_FILE')) {
                storeFile file(MYAPP_UPLOAD_STORE_FILE)
                storePassword MYAPP_UPLOAD_STORE_PASSWORD
                keyAlias MYAPP_UPLOAD_KEY_ALIAS
                keyPassword MYAPP_UPLOAD_KEY_PASSWORD
            }
        }
    `;
          return `${match.slice(0, closingBraceIdx)}${releaseBlock}}`;
        }
      );

      contents = contents.replace(
        /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/,
        `$1signingConfig project.hasProperty('MYAPP_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug`
      );
    }

    // 5b. Keep Thai/English translations in AAB (disable language splits)
    if (!contents.includes('enableSplit = false')) {
      contents = contents.replace(
        /androidResources\s*\{/,
        `bundle {
        language {
            enableSplit = false
        }
        density {
            enableSplit = true
        }
        abi {
            enableSplit = true
        }
    }
    androidResources {`
      );
    }

    // 5c. Add Google Play In-App Update libraries
    if (!contents.includes('com.google.android.play:app-update:')) {
      contents = contents.replace(
        /dependencies\s*\{/,
        `dependencies {
    implementation("com.google.android.play:app-update:2.1.0")
    implementation("com.google.android.play:app-update-ktx:2.1.0")`
      );
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });
}

/**
 * 6. Keep Gradle JVM memory safe for both local machines and GitHub Actions (7GB RAM runners)
 */
function withCiSafeGradleProperties(config) {
  return withGradleProperties(config, (modConfig) => {
    const props = modConfig.modResults;
    const isCi = process.env.CI === 'true';
    if (isCi) {
      const jvmProp = props.find((p) => p.type === 'property' && p.key === 'org.gradle.jvmargs');
      if (jvmProp) {
        jvmProp.value = '-Xmx4096m -XX:MaxMetaspaceSize=1024m -XX:+UseG1GC';
      } else {
        props.push({
          type: 'property',
          key: 'org.gradle.jvmargs',
          value: '-Xmx4096m -XX:MaxMetaspaceSize=1024m -XX:+UseG1GC',
        });
      }
    }
    return modConfig;
  });
}

module.exports = function withAndroidNativeExtras(config) {
  config = withCustomKotlinModules(config);
  config = withNotificationManifest(config);
  config = withCustomMainApplication(config);
  config = withCustomMainActivity(config);
  config = withCustomAppBuildGradle(config);
  config = withCiSafeGradleProperties(config);
  return config;
};
