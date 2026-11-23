package live.pinglet.app.auth

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.first
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

interface TokenStore {
    suspend fun save(tokens: AuthTokens)
    suspend fun read(): AuthTokens?
    suspend fun clear()
}

private val Context.tokenDataStore by preferencesDataStore(name = "encrypted_tokens")

class EncryptedTokenStore private constructor(private val context: Context) : TokenStore {

    companion object {
        @Volatile
        private var instance: EncryptedTokenStore? = null
        const val KEY_ALIAS = "pinglet_auth_tokens"

        fun getInstance(context: Context): EncryptedTokenStore {
            return instance ?: synchronized(this) {
                instance ?: EncryptedTokenStore(context.applicationContext).also { instance = it }
            }
        }
    }

    override suspend fun save(tokens: AuthTokens) {
        val access = encrypt(tokens.accessToken)
        val refresh = encrypt(tokens.refreshToken)
        context.tokenDataStore.edit {
            it[stringPreferencesKey("access")] = access
            it[stringPreferencesKey("refresh")] = refresh
        }
    }

    override suspend fun read(): AuthTokens? {
        val prefs = context.tokenDataStore.data.first()
        val access = prefs[stringPreferencesKey("access")]
        val refresh = prefs[stringPreferencesKey("refresh")]
        if (access == null || refresh == null) {
            return null
        }
        return try {
            AuthTokens(decrypt(access), decrypt(refresh))
        } catch (error: Exception) {
            clear()
            null
        }
    }

    override suspend fun clear() {
        context.tokenDataStore.edit {
            it.remove(stringPreferencesKey("access"))
            it.remove(stringPreferencesKey("refresh"))
        }
    }

    private fun encrypt(value: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val encrypted = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
        return "${Base64.encodeToString(cipher.iv, Base64.NO_WRAP)}:${Base64.encodeToString(encrypted, Base64.NO_WRAP)}"
    }

    private fun decrypt(value: String): String {
        val parts = value.split(':', limit = 2)
        require(parts.size == 2) { "Invalid encrypted token format" }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(
            Cipher.DECRYPT_MODE,
            key(),
            GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP))
        )
        return cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)).toString(Charsets.UTF_8)
    }

    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            ).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build()
        )
        return generator.generateKey()
    }
}

fun Context.defaultTokenStore(): TokenStore = EncryptedTokenStore.getInstance(this)
