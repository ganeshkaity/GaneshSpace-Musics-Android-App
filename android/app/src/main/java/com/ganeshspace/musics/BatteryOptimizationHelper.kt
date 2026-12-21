package com.ganeshspace.musics

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings

object BatteryOptimizationHelper {

    fun getStatus(context: Context): String {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            return "unsupported"
        }
        return try {
            val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
                ?: return "unsupported"
            if (pm.isIgnoringBatteryOptimizations(context.packageName)) "exempt" else "restricted"
        } catch (_: Throwable) {
            "unsupported"
        }
    }

    fun openBatterySettings(activity: Activity): Boolean {
        if (activity.isFinishing) return false
        val packageName = activity.packageName
        val packageUri = Uri.fromParts("package", packageName, null)
        val pm = activity.packageManager

        // 1. Direct system exemption dialog when supported and not yet exempt
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && getStatus(activity) == "restricted") {
            val directIntent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                data = packageUri
            }
            if (tryStartActivity(activity, pm, directIntent)) return true
        }

        // 2. OEM-specific MIUI background activity screen if available
        if (tryOpenMiuiBackgroundSettings(activity, pm, packageName)) return true

        // 3. App-specific App Info screen (App Info -> Battery Usage -> Unrestricted)
        val detailsIntent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = packageUri
        }
        if (tryStartActivity(activity, pm, detailsIntent)) return true

        // 4. Fallback: standard Battery Optimization list
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val listIntent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
            if (tryStartActivity(activity, pm, listIntent)) return true
        }
        return false
    }

    private fun tryOpenMiuiBackgroundSettings(
        activity: Activity,
        pm: PackageManager?,
        packageName: String
    ): Boolean {
        return try {
            val intent = Intent().apply {
                component = ComponentName(
                    "com.miui.powerkeeper",
                    "com.miui.powerkeeper.ui.HiddenAppsConfigActivity"
                )
                putExtra("package_name", packageName)
                putExtra("package_label", "GS Music")
            }
            tryStartActivity(activity, pm, intent)
        } catch (_: Throwable) {
            false
        }
    }

    private fun tryStartActivity(
        activity: Activity,
        pm: PackageManager?,
        intent: Intent
    ): Boolean {
        return try {
            if (pm == null || intent.resolveActivity(pm) == null) {
                false
            } else {
                activity.startActivity(intent)
                true
            }
        } catch (_: ActivityNotFoundException) {
            false
        } catch (_: SecurityException) {
            false
        } catch (_: Throwable) {
            false
        }
    }
}
