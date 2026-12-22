package com.pongploydev.technewsth.app

import android.app.Activity
import android.content.Intent
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.android.play.core.appupdate.AppUpdateInfo
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.ActivityResult
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability

class InAppUpdateModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext), ActivityEventListener {

    private val appUpdateManager: AppUpdateManager by lazy {
        AppUpdateManagerFactory.create(reactContext)
    }

    private var pendingUpdatePromise: Promise? = null
    private var cachedAppUpdateInfo: AppUpdateInfo? = null

    companion object {
        const val NAME = "InAppUpdateModule"
        const val REQUEST_CODE_IN_APP_UPDATE = 42109
    }

    init {
        reactContext.addActivityEventListener(this)
    }

    override fun getName(): String = NAME

    override fun getConstants(): MutableMap<String, Any> {
        val constants = HashMap<String, Any>()
        constants["UPDATE_UNKNOWN"] = UpdateAvailability.UNKNOWN
        constants["UPDATE_NOT_AVAILABLE"] = UpdateAvailability.UPDATE_NOT_AVAILABLE
        constants["UPDATE_AVAILABLE"] = UpdateAvailability.UPDATE_AVAILABLE
        constants["DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS"] = UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS

        constants["INSTALL_STATUS_UNKNOWN"] = InstallStatus.UNKNOWN
        constants["INSTALL_STATUS_PENDING"] = InstallStatus.PENDING
        constants["INSTALL_STATUS_DOWNLOADING"] = InstallStatus.DOWNLOADING
        constants["INSTALL_STATUS_DOWNLOADED"] = InstallStatus.DOWNLOADED
        constants["INSTALL_STATUS_INSTALLING"] = InstallStatus.INSTALLING
        constants["INSTALL_STATUS_INSTALLED"] = InstallStatus.INSTALLED
        constants["INSTALL_STATUS_FAILED"] = InstallStatus.FAILED
        constants["INSTALL_STATUS_CANCELED"] = InstallStatus.CANCELED
        return constants
    }

    @ReactMethod
    fun checkUpdate(promise: Promise) {
        try {
            val appUpdateInfoTask = appUpdateManager.appUpdateInfo
            appUpdateInfoTask.addOnSuccessListener { info ->
                cachedAppUpdateInfo = info
                val map = Arguments.createMap().apply {
                    putInt("updateAvailability", info.updateAvailability())
                    putInt("availableVersionCode", info.availableVersionCode())
                    putBoolean("isImmediateAllowed", info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE))
                    putBoolean("isFlexibleAllowed", info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE))
                    val staleness = info.clientVersionStalenessDays()
                    putInt("clientVersionStalenessDays", staleness ?: -1)
                    putInt("updatePriority", info.updatePriority())
                    putInt("installStatus", info.installStatus())
                }
                promise.resolve(map)
            }.addOnFailureListener { exception ->
                promise.reject("CHECK_UPDATE_FAILED", exception.message ?: "Failed to check update", exception)
            }
        } catch (e: Exception) {
            promise.reject("CHECK_UPDATE_ERROR", e.message ?: "Error checking update", e)
        }
    }

    @ReactMethod
    fun startUpdate(type: String, promise: Promise) {
        val currentAct = reactContext.currentActivity
        if (currentAct == null) {
            promise.reject("ACTIVITY_NULL", "Current Activity is null")
            return
        }

        val updateType = if (type.equals("FLEXIBLE", ignoreCase = true)) {
            AppUpdateType.FLEXIBLE
        } else {
            AppUpdateType.IMMEDIATE
        }

        // Always check latest info before launching flow
        appUpdateManager.appUpdateInfo.addOnSuccessListener { info ->
            cachedAppUpdateInfo = info
            if (!info.isUpdateTypeAllowed(updateType)) {
                promise.reject(
                    "UPDATE_TYPE_NOT_ALLOWED",
                    "Update type $updateType is not allowed (UpdateAvailability: ${info.updateAvailability()})"
                )
                return@addOnSuccessListener
            }

            pendingUpdatePromise = promise
            val options = AppUpdateOptions.newBuilder(updateType).build()
            try {
                val started = appUpdateManager.startUpdateFlowForResult(
                    info,
                    currentAct,
                    options,
                    REQUEST_CODE_IN_APP_UPDATE
                )
                if (!started) {
                    pendingUpdatePromise = null
                    promise.reject("FLOW_NOT_STARTED", "startUpdateFlowForResult returned false")
                }
            } catch (e: Exception) {
                pendingUpdatePromise = null
                promise.reject("START_FLOW_EXCEPTION", e.message ?: "Failed to start update flow", e)
            }
        }.addOnFailureListener { exception ->
            promise.reject("CHECK_UPDATE_FAILED", exception.message ?: "Failed to get AppUpdateInfo", exception)
        }
    }

    @ReactMethod
    fun completeFlexibleUpdate(promise: Promise) {
        try {
            appUpdateManager.completeUpdate().addOnSuccessListener {
                promise.resolve(true)
            }.addOnFailureListener { e ->
                promise.reject("COMPLETE_UPDATE_FAILED", e.message ?: "Failed to complete update", e)
            }
        } catch (e: Exception) {
            promise.reject("COMPLETE_UPDATE_ERROR", e.message ?: "Error completing update", e)
        }
    }

    @ReactMethod
    fun exitApp() {
        val act = reactContext.currentActivity
        act?.runOnUiThread {
            act.finishAffinity()
        } ?: run {
            System.exit(0)
        }
    }

    override fun onActivityResult(
        activity: Activity,
        requestCode: Int,
        resultCode: Int,
        data: Intent?
    ) {
        if (requestCode == REQUEST_CODE_IN_APP_UPDATE) {
            val promise = pendingUpdatePromise
            pendingUpdatePromise = null
            if (promise != null) {
                val map = Arguments.createMap()
                map.putInt("resultCode", resultCode)
                when (resultCode) {
                    Activity.RESULT_OK -> {
                        map.putString("status", "completed")
                        promise.resolve(map)
                    }
                    Activity.RESULT_CANCELED -> {
                        map.putString("status", "cancelled")
                        promise.resolve(map)
                    }
                    ActivityResult.RESULT_IN_APP_UPDATE_FAILED -> {
                        map.putString("status", "failed")
                        promise.resolve(map)
                    }
                    else -> {
                        map.putString("status", "unknown")
                        promise.resolve(map)
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        // No-op
    }
}
