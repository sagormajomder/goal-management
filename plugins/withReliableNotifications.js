const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withMainApplication,
} = require('expo/config-plugins');

const RECEIVER_NAME = '.notifications.ReliableNotificationsService';
const EXACT_ALARM_PACKAGE_IMPORT = 'notifications.GoalExactAlarmPackage';

function ensurePermission(manifest, permissionName) {
  const manifestRoot = manifest.manifest;
  if (!Array.isArray(manifestRoot['uses-permission'])) {
    manifestRoot['uses-permission'] = [];
  }
  const exists = manifestRoot['uses-permission'].some(
    (entry) => entry?.$?.['android:name'] === permissionName,
  );
  if (!exists) {
    manifestRoot['uses-permission'].push({
      $: { 'android:name': permissionName },
    });
  }
}

function upsertReliableReceiver(manifest) {
  const mainApplication = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  if (!Array.isArray(mainApplication.receiver)) {
    mainApplication.receiver = [];
  }

  const existingIndex = mainApplication.receiver.findIndex(
    (rec) => rec?.$?.['android:name'] === RECEIVER_NAME,
  );

  const receiverEntry = {
    $: {
      'android:name': RECEIVER_NAME,
      'android:enabled': 'true',
      'android:exported': 'false',
    },
    'intent-filter': [
      {
        $: {
          'android:priority': '10',
        },
        action: [
          { $: { 'android:name': 'expo.modules.notifications.NOTIFICATION_EVENT' } },
          { $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } },
          { $: { 'android:name': 'android.intent.action.REBOOT' } },
          { $: { 'android:name': 'android.intent.action.QUICKBOOT_POWERON' } },
          { $: { 'android:name': 'com.htc.intent.action.QUICKBOOT_POWERON' } },
          { $: { 'android:name': 'android.intent.action.MY_PACKAGE_REPLACED' } },
        ],
      },
    ],
  };

  if (existingIndex >= 0) {
    mainApplication.receiver[existingIndex] = receiverEntry;
  } else {
    mainApplication.receiver.push(receiverEntry);
  }
}

function buildReliableServiceKotlin(packageName) {
  return `package ${packageName}.notifications

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationManagerCompat
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.notifications.model.NotificationBehaviorRecord
import expo.modules.notifications.notifications.triggers.DateTrigger
import expo.modules.notifications.service.NotificationsService
import expo.modules.notifications.service.delegates.ExpoHandlingDelegate
import expo.modules.notifications.service.delegates.ExpoPresentationDelegate
import expo.modules.notifications.service.interfaces.PresentationDelegate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlin.concurrent.thread

/**
 * Reliable presentation delegate that posts notifications synchronously before
 * BroadcastReceiver.goAsync().finish() allows Android's cached-app freezer to
 * suspend the process.
 */
class ReliablePresentationDelegate(
  context: Context,
  private val compatManager: NotificationManagerCompat = NotificationManagerCompat.from(context),
) : ExpoPresentationDelegate(context, compatManager) {

  @SuppressLint("MissingPermission")
  override fun presentNotification(
    notification: Notification,
    behavior: NotificationBehaviorRecord?,
  ) {
    if (behavior?.shouldPresentAlert == false) {
      if (behavior.shouldPlaySound) {
        val sound = resolveFallbackSound(notification) ?: Settings.System.DEFAULT_NOTIFICATION_URI
        runCatching {
          RingtoneManager.getRingtone(context, sound)?.play()
        }
      }
      return
    }

    runBlocking(Dispatchers.IO) {
      val androidNotification = createNotification(notification, behavior)
      val request = notification.notificationRequest
      val tag = request.identifier
      val id = getNotifyId(request)
      runCatching {
        compatManager.notify(tag, id, androidNotification)
      }.onFailure { t ->
        Log.w("ReliableNotifications", "Failed to post notification (permission may be revoked)", t)
      }
    }
  }

  private fun resolveFallbackSound(notification: Notification): Uri? {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      notification.notificationRequest.trigger?.getNotificationChannel()?.let { channelId ->
        compatManager.getNotificationChannel(channelId)?.sound
      }
    } else {
      null
    }
  }
}

/**
 * High-priority NotificationsService subclass that:
 * 1. Holds a brief PARTIAL_WAKE_LOCK across goAsync() execution.
 * 2. Fast-paths background TRIGGER events directly to synchronous presentation
 *    (eliminating multi-broadcast hops and async coroutine suspension).
 */
class ReliableNotificationsService : NotificationsService() {

  override fun getPresentationDelegate(context: Context): PresentationDelegate =
    ReliablePresentationDelegate(context)

  override fun onReceive(context: Context, intent: Intent?) {
    val pendingIntent = goAsync()
    // ProcessLifecycleOwner.currentState must be read on the main thread
    val isForeground = runCatching {
      ExpoHandlingDelegate(context).isAppInForeground()
    }.getOrDefault(false)
    val powerManager = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
    val wakeLock = runCatching {
      powerManager?.newWakeLock(
        PowerManager.PARTIAL_WAKE_LOCK,
        "\${context.packageName}:ReliableNotificationLock",
      )?.apply {
        setReferenceCounted(false)
        acquire(10_000L)
      }
    }.getOrNull()

    thread {
      try {
        intent?.let { handleIntentWithForegroundState(context, it, isForeground) }
      } catch (t: Throwable) {
        Log.e("ReliableNotifications", "Error handling notification intent", t)
      } finally {
        runCatching {
          if (wakeLock?.isHeld == true) {
            wakeLock.release()
          }
        }
        pendingIntent.finish()
      }
    }
  }

  override fun handleIntent(context: Context, intent: Intent) {
    handleIntentWithForegroundState(context, intent, false)
  }

  private fun handleIntentWithForegroundState(
    context: Context,
    intent: Intent,
    isForeground: Boolean,
  ) {
    if (intent.action == NOTIFICATION_EVENT_ACTION) {
      val eventType = intent.getStringExtra(EVENT_TYPE_KEY)
      if (eventType == "trigger") {
        if (!isForeground) {
          val identifier = intent.extras?.getString(IDENTIFIER_KEY)
          if (!identifier.isNullOrEmpty()) {
            val schedulingDelegate = getSchedulingDelegate(context)
            val request = schedulingDelegate.getScheduledNotification(identifier)
            if (request != null) {
              val content = request.content
              val hasVisibleText = !(content.title.isNullOrEmpty() && content.text.isNullOrEmpty())
              if (hasVisibleText) {
                getPresentationDelegate(context).presentNotification(Notification(request), null)
              }
              if (request.trigger is DateTrigger) {
                schedulingDelegate.removeScheduledNotifications(listOf(identifier))
              } else {
                schedulingDelegate.scheduleNotification(request)
              }
              return
            }
          }
        }
      }

      // Ensure parent NotificationsService's '===' check receives the canonical interned constant
      val normalizedIntent = if (intent.action === NOTIFICATION_EVENT_ACTION) {
        intent
      } else {
        Intent(intent).apply { action = NOTIFICATION_EVENT_ACTION }
      }
      super.handleIntent(context, normalizedIntent)
      return
    }

    super.handleIntent(context, intent)
  }
}
`;
}

function buildExactAlarmModuleKotlin(packageName) {
  return `package ${packageName}.notifications

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

class GoalExactAlarmModule(
  private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "GoalExactAlarm"

  @ReactMethod
  fun canScheduleExactAlarms(promise: Promise) {
    try {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
        promise.resolve(true)
        return
      }
      val alarmManager =
        reactContext.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
      promise.resolve(alarmManager?.canScheduleExactAlarms() ?: false)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun openExactAlarmSettings(promise: Promise) {
    try {
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
          data = Uri.parse("package:\${reactContext.packageName}")
        }
      } else {
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
          data = Uri.parse("package:\${reactContext.packageName}")
        }
      }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun isIgnoringBatteryOptimizations(promise: Promise) {
    try {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
        promise.resolve(true)
        return
      }
      val powerManager =
        reactContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
      promise.resolve(
        powerManager?.isIgnoringBatteryOptimizations(reactContext.packageName) ?: false
      )
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun openBatteryOptimizationSettings(promise: Promise) {
    try {
      val appDetailsIntent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
        data = Uri.parse("package:\${reactContext.packageName}")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(appDetailsIntent)
      promise.resolve(true)
    } catch (e: Exception) {
      try {
        val batteryListIntent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactContext.startActivity(batteryListIntent)
        promise.resolve(true)
      } catch (fallbackError: Exception) {
        promise.resolve(false)
      }
    }
  }
}

class GoalExactAlarmPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(GoalExactAlarmModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;
}

module.exports = function withReliableNotifications(config) {
  config = withAndroidManifest(config, (modConfig) => {
    ensurePermission(modConfig.modResults, 'android.permission.SCHEDULE_EXACT_ALARM');
    ensurePermission(modConfig.modResults, 'android.permission.WAKE_LOCK');
    upsertReliableReceiver(modConfig.modResults);
    return modConfig;
  });

  config = withAppBuildGradle(config, (modConfig) => {
    const dependency = 'compileOnly("io.github.expo.pika:pika-api:1.1.0")';
    if (!modConfig.modResults.contents.includes('io.github.expo.pika:pika-api')) {
      modConfig.modResults.contents = modConfig.modResults.contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n    ${dependency}`,
      );
    }
    return modConfig;
  });

  config = withMainApplication(config, (modConfig) => {
    const packageName = modConfig.android?.package || 'com.sagormajomder.goalmanagement';
    let contents = modConfig.modResults.contents;
    const fullImport = `${packageName}.${EXACT_ALARM_PACKAGE_IMPORT}`;

    if (modConfig.modResults.language === 'kt') {
      if (!contents.includes(fullImport)) {
        contents = contents.replace(
          /^(package\s+[^\r\n]+)/,
          `$1\n\nimport ${fullImport}`,
        );
      }
      if (!contents.includes('GoalExactAlarmPackage()')) {
        contents = contents.replace(
          /PackageList\(this\)\.packages\.apply\s*\{/,
          `PackageList(this).packages.apply {\n              add(GoalExactAlarmPackage())`,
        );
      }
    } else {
      if (!contents.includes(fullImport)) {
        contents = contents.replace(
          /^(package\s+[^;]+;)/,
          `$1\n\nimport ${fullImport};`,
        );
      }
      if (!contents.includes('new GoalExactAlarmPackage()')) {
        contents = contents.replace(
          /List<ReactPackage>\s+packages\s*=\s*new\s+PackageList\(this\)\.getPackages\(\);/,
          `List<ReactPackage> packages = new PackageList(this).getPackages();\n      packages.add(new GoalExactAlarmPackage());`,
        );
      }
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const packageName = modConfig.android?.package || 'com.sagormajomder.goalmanagement';
      const packagePath = packageName.replace(/\./g, '/');
      const targetDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        packagePath,
        'notifications',
      );
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(
        path.join(targetDir, 'ReliableNotificationsService.kt'),
        buildReliableServiceKotlin(packageName),
        'utf8',
      );
      fs.writeFileSync(
        path.join(targetDir, 'GoalExactAlarmModule.kt'),
        buildExactAlarmModuleKotlin(packageName),
        'utf8',
      );
      return modConfig;
    },
  ]);

  return config;
};
