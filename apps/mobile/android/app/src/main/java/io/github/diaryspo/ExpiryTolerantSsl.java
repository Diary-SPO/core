package io.github.diaryspo;

import android.content.Context;
import android.util.Log;
import java.io.BufferedInputStream;
import java.io.InputStream;
import java.security.KeyStore;
import java.security.cert.CertPath;
import java.security.cert.CertPathValidator;
import java.security.cert.CertificateException;
import java.security.cert.CertificateExpiredException;
import java.security.cert.CertificateFactory;
import java.security.cert.PKIXParameters;
import java.security.cert.TrustAnchor;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;

/**
 * CapacitorHttp ходит через HttpsURLConnection. Обычный trust (system + НУЦ из
 * network_security_config) оставляем; если упали только на NotAfter — проверяем
 * цепочку ещё раз с «сейчас» = notBefore листа. Trust-all не делаем.
 */
public final class ExpiryTolerantSsl {
    private static final String TAG = "ExpiryTolerantSsl";

    private static final int[] MINCIFRY_RAW = {
        R.raw.russian_trusted_root_ca,
        R.raw.russian_trusted_sub_ca,
        R.raw.russian_trusted_sub_ca_2024
    };

    private ExpiryTolerantSsl() {}

    public static void install(Context context) {
        try {
            X509TrustManager platform = platformTrustManager();
            KeyStore fallbackStore = buildFallbackStore(context.getApplicationContext());
            X509TrustManager tolerant =
                    new ExpiryTolerantTrustManager(platform, fallbackStore);
            SSLContext sslContext = SSLContext.getInstance("TLS");
            sslContext.init(null, new TrustManager[] {tolerant}, null);
            SSLContext.setDefault(sslContext);
            HttpsURLConnection.setDefaultSSLSocketFactory(sslContext.getSocketFactory());
        } catch (Exception e) {
            Log.e(TAG, "SSL install failed, keeping platform defaults", e);
        }
    }

    private static X509TrustManager platformTrustManager() throws Exception {
        TrustManagerFactory factory =
                TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        factory.init((KeyStore) null);
        for (TrustManager manager : factory.getTrustManagers()) {
            if (manager instanceof X509TrustManager) {
                return (X509TrustManager) manager;
            }
        }
        throw new IllegalStateException("No X509TrustManager");
    }

    /** System CA + НУЦ — тот же набор, что network_security_config, для fallback. */
    static KeyStore buildFallbackStore(Context context) throws Exception {
        KeyStore store = KeyStore.getInstance(KeyStore.getDefaultType());
        store.load(null, null);

        KeyStore platformStore = KeyStore.getInstance("AndroidCAStore");
        platformStore.load(null);
        Enumeration<String> aliases = platformStore.aliases();
        int index = 0;
        while (aliases.hasMoreElements()) {
            String alias = aliases.nextElement();
            if (platformStore.isCertificateEntry(alias)) {
                store.setCertificateEntry(
                        "system-" + index++, platformStore.getCertificate(alias));
            }
        }

        CertificateFactory certificateFactory = CertificateFactory.getInstance("X.509");
        int mincifryIndex = 0;
        for (int rawId : MINCIFRY_RAW) {
            try (InputStream in =
                    new BufferedInputStream(context.getResources().openRawResource(rawId))) {
                store.setCertificateEntry(
                        "mincifry-" + mincifryIndex++,
                        certificateFactory.generateCertificate(in));
            }
        }
        return store;
    }

    static boolean isExpiryFailure(Throwable error) {
        for (Throwable t = error; t != null; t = t.getCause()) {
            if (t instanceof CertificateExpiredException) {
                return true;
            }
            String message = t.getMessage();
            if (message == null) {
                continue;
            }
            String lower = message.toLowerCase(Locale.US);
            if (lower.contains("certificate expired")
                    || lower.contains("notafter")
                    || lower.contains("validity check failed")) {
                return true;
            }
        }
        return false;
    }

    static void validateChainIgnoringExpiry(X509Certificate[] chain, KeyStore trustStore)
            throws CertificateException {
        if (chain == null || chain.length == 0) {
            throw new CertificateException("Empty certificate chain");
        }
        try {
            Set<TrustAnchor> anchors = new HashSet<>();
            Enumeration<String> aliases = trustStore.aliases();
            while (aliases.hasMoreElements()) {
                String alias = aliases.nextElement();
                if (!trustStore.isCertificateEntry(alias)) {
                    continue;
                }
                java.security.cert.Certificate certificate = trustStore.getCertificate(alias);
                if (certificate instanceof X509Certificate) {
                    anchors.add(new TrustAnchor((X509Certificate) certificate, null));
                }
            }
            if (anchors.isEmpty()) {
                throw new CertificateException("No trust anchors for expiry fallback");
            }

            CertificateFactory factory = CertificateFactory.getInstance("X.509");
            CertPath path = factory.generateCertPath(Arrays.asList(chain));
            PKIXParameters params = new PKIXParameters(anchors);
            params.setRevocationEnabled(false);
            // «Сейчас» внутри срока листа — NotAfter больше не валит path.
            params.setDate(chain[0].getNotBefore());
            CertPathValidator.getInstance("PKIX").validate(path, params);
        } catch (CertificateException e) {
            throw e;
        } catch (Exception e) {
            throw new CertificateException("Expiry-tolerant path failed", e);
        }
    }

    static final class ExpiryTolerantTrustManager implements X509TrustManager {
        private final X509TrustManager delegate;
        private final KeyStore fallbackStore;

        ExpiryTolerantTrustManager(X509TrustManager delegate, KeyStore fallbackStore) {
            this.delegate = delegate;
            this.fallbackStore = fallbackStore;
        }

        @Override
        public void checkClientTrusted(X509Certificate[] chain, String authType)
                throws CertificateException {
            delegate.checkClientTrusted(chain, authType);
        }

        @Override
        public void checkServerTrusted(X509Certificate[] chain, String authType)
                throws CertificateException {
            try {
                delegate.checkServerTrusted(chain, authType);
            } catch (CertificateException e) {
                if (!isExpiryFailure(e)) {
                    throw e;
                }
                validateChainIgnoringExpiry(chain, fallbackStore);
            }
        }

        @Override
        public X509Certificate[] getAcceptedIssuers() {
            return delegate.getAcceptedIssuers();
        }
    }
}
