package app.habka.mobile;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "HabkaKey")
public class HabkaKey extends Plugin {
    private static final String ALIAS = "habka.local.v1";

    // Only the random local data key is wrapped here, never an entire book.
    @PluginMethod
    public void localKey(PluginCall call) {
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            String wrapped = call.getString("wrapped");
            if (!ks.containsAlias(ALIAS) && wrapped == null) {
                KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
                gen.init(new KeyGenParameterSpec.Builder(ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256).build());
                gen.generateKey();
            }
            SecretKey key = (SecretKey) ks.getKey(ALIAS, null);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            JSObject result = new JSObject();
            byte[] raw;
            if (wrapped == null) {
                raw = new byte[32];
                new java.security.SecureRandom().nextBytes(raw);
                cipher.init(Cipher.ENCRYPT_MODE, key);
                result.put("wrapped", Base64.encodeToString(cipher.doFinal(raw),Base64.NO_WRAP));
                result.put("iv", Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP));
            } else {
                byte[] iv = Base64.decode(call.getString("iv"),Base64.NO_WRAP);
                cipher.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,iv));
                raw = cipher.doFinal(Base64.decode(wrapped,Base64.NO_WRAP));
            }
            result.put("key", Base64.encodeToString(raw,Base64.NO_WRAP));
            call.resolve(result);
        } catch (Exception e) {
            call.reject("تعذر فتح مفتاح الهاتف");
        }
    }
}
