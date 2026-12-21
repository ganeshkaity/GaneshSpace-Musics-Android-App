package com.ganeshspace.musics

import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * Native Android Google Sign-In via Credential Manager for reliable OAuth inside System WebView.
 * Requires the Firebase project's Web OAuth Client ID (passed via NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID
 * or optional `default_web_client_id` Android string resource from google-services.json).
 */
@CapacitorPlugin(name = "NativeGoogleAuth")
class NativeGoogleAuthPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    @PluginMethod
    fun signIn(call: PluginCall) {
        val currentActivity = activity
        if (currentActivity == null) {
            call.reject("Activity unavailable for Google Sign-In.")
            return
        }

        var serverClientId = call.getString("serverClientId")?.trim().orEmpty()
        if (serverClientId.isEmpty()) {
            val resId = context.resources.getIdentifier(
                "default_web_client_id",
                "string",
                context.packageName
            )
            if (resId != 0) {
                serverClientId = context.getString(resId).trim()
            }
        }

        if (serverClientId.isEmpty()) {
            call.reject(
                "Native Google Sign-In requires NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID (or google-services.json with default_web_client_id). Please sign in with Email & Password or configure the Web OAuth Client ID."
            )
            return
        }

        val credentialManager = CredentialManager.create(currentActivity)
        val googleIdOption = GetGoogleIdOption.Builder()
            .setFilterByAuthorizedAccounts(false)
            .setServerClientId(serverClientId)
            .setAutoSelectEnabled(false)
            .build()

        val request = GetCredentialRequest.Builder()
            .addCredentialOption(googleIdOption)
            .build()

        scope.launch {
            try {
                val result = credentialManager.getCredential(
                    request = request,
                    context = currentActivity
                )
                val credential = result.credential
                if (credential is CustomCredential &&
                    credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
                ) {
                    val googleCred = GoogleIdTokenCredential.createFrom(credential.data)
                    val ret = JSObject().apply {
                        put("idToken", googleCred.idToken)
                        put("email", googleCred.id)
                        put("displayName", googleCred.displayName ?: "")
                        put("photoUrl", googleCred.profilePictureUri?.toString() ?: "")
                    }
                    call.resolve(ret)
                } else {
                    call.reject("Unexpected credential type returned by Google Sign-In.")
                }
            } catch (_: GetCredentialCancellationException) {
                call.reject("Sign-in window was closed before completing authentication.")
            } catch (e: GetCredentialException) {
                call.reject(e.message ?: "Google Sign-In failed.")
            } catch (t: Throwable) {
                call.reject(t.message ?: "Google Sign-In error.")
            }
        }
    }
}
