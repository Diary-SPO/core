package io.github.diaryspo;

import android.content.Context;
import android.util.Log;
import java.io.BufferedInputStream;
import java.io.InputStream;
import java.net.Socket;
import java.security.KeyStore;
import java.security.cert.CertPath;
import java.security.cert.CertPathValidator;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.PKIXParameters;
import java.security.cert.TrustAnchor;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.Set;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLEngine;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509ExtendedTrustManager;
import javax.net.ssl.X509TrustManager;

/**
 * CapacitorHttp → HttpsURLConnection. Сначала platform trust (system + НУЦ из
 * network_security_config). Если не прошло — та же цепочка против system+НУЦ
 * без проверки NotAfter. Trust-all нет: левый сертификат по-прежнему отвалится.
 */
public final class ExpiryTolerantSsl {
    private static final String TAG = "ExpiryTolerantSsl";

    private static final int[] MINCIFRY_RAW = {
        R.raw.russian_trusted_root_ca,
        R.raw.russian_trusted_sub_ca,
        R.raw.russian_trusted_sub_ca_2024
    };

    private static volatile SSLSocketFactory socketFactory;

    private ExpiryTolerantSsl() {}

    public static void install(Context context) {
        try {
            socketFactory = createSocketFactory(context.getApplicationContext());
            HttpsURLConnection.setDefaultSSLSocketFactory(socketFactory);
            Log.i(TAG, "Installed diary SSLSocketFactory");
        } catch (Exception e) {
            Log.e(TAG, "SSL install failed, keeping platform defaults", e);
        }
    }

    /** Для хука Capacitor io.ionic.sslpinning.SSLPinning — иначе factory может не примениться. */
    public static SSLSocketFactory socketFactory() {
        SSLSocketFactory factory = socketFactory;
        if (factory == null) {
            throw new IllegalStateException("ExpiryTolerantSsl.install() was not called");
        }
        return factory;
    }

    private static SSLSocketFactory createSocketFactory(Context context) throws Exception {
        X509TrustManager platform = platformTrustManager();
        KeyStore fallbackStore = buildFallbackStore(context);
        TrustManager[] managers = {new DiaryTrustManager(platform, fallbackStore)};
        SSLContext sslContext = SSLContext.getInstance("TLS");
        sslContext.init(null, managers, null);
        SSLContext.setDefault(sslContext);
        return sslContext.getSocketFactory();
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
                throw new CertificateException("No trust anchors for diary SSL fallback");
            }

            CertificateFactory factory = CertificateFactory.getInstance("X.509");
            CertPath path = factory.generateCertPath(Arrays.asList(chain));
            PKIXParameters params = new PKIXParameters(anchors);
            params.setRevocationEnabled(false);
            params.setDate(chain[0].getNotBefore());
            CertPathValidator.getInstance("PKIX").validate(path, params);
        } catch (CertificateException e) {
            throw e;
        } catch (Exception e) {
            throw new CertificateException("Diary SSL fallback failed", e);
        }
    }

    static final class DiaryTrustManager extends X509ExtendedTrustManager {
        private final X509TrustManager delegate;
        private final KeyStore fallbackStore;

        DiaryTrustManager(X509TrustManager delegate, KeyStore fallbackStore) {
            this.delegate = delegate;
            this.fallbackStore = fallbackStore;
        }

        private void checkServerWithFallback(X509Certificate[] chain, ServerCheck strict)
                throws CertificateException {
            try {
                strict.check();
            } catch (CertificateException original) {
                try {
                    validateChainIgnoringExpiry(chain, fallbackStore);
                } catch (CertificateException ignored) {
                    throw original;
                }
            }
        }

        @Override
        public void checkClientTrusted(X509Certificate[] chain, String authType)
                throws CertificateException {
            delegate.checkClientTrusted(chain, authType);
        }

        @Override
        public void checkServerTrusted(X509Certificate[] chain, String authType)
                throws CertificateException {
            checkServerWithFallback(
                    chain, () -> delegate.checkServerTrusted(chain, authType));
        }

        @Override
        public void checkClientTrusted(X509Certificate[] chain, String authType, Socket socket)
                throws CertificateException {
            if (delegate instanceof X509ExtendedTrustManager) {
                ((X509ExtendedTrustManager) delegate)
                        .checkClientTrusted(chain, authType, socket);
            } else {
                delegate.checkClientTrusted(chain, authType);
            }
        }

        @Override
        public void checkServerTrusted(X509Certificate[] chain, String authType, Socket socket)
                throws CertificateException {
            checkServerWithFallback(chain, () -> {
                if (delegate instanceof X509ExtendedTrustManager) {
                    ((X509ExtendedTrustManager) delegate)
                            .checkServerTrusted(chain, authType, socket);
                } else {
                    delegate.checkServerTrusted(chain, authType);
                }
            });
        }

        @Override
        public void checkClientTrusted(X509Certificate[] chain, String authType, SSLEngine engine)
                throws CertificateException {
            if (delegate instanceof X509ExtendedTrustManager) {
                ((X509ExtendedTrustManager) delegate)
                        .checkClientTrusted(chain, authType, engine);
            } else {
                delegate.checkClientTrusted(chain, authType);
            }
        }

        @Override
        public void checkServerTrusted(X509Certificate[] chain, String authType, SSLEngine engine)
                throws CertificateException {
            checkServerWithFallback(chain, () -> {
                if (delegate instanceof X509ExtendedTrustManager) {
                    ((X509ExtendedTrustManager) delegate)
                            .checkServerTrusted(chain, authType, engine);
                } else {
                    delegate.checkServerTrusted(chain, authType);
                }
            });
        }

        @Override
        public X509Certificate[] getAcceptedIssuers() {
            return delegate.getAcceptedIssuers();
        }
    }

    @FunctionalInterface
    private interface ServerCheck {
        void check() throws CertificateException;
    }
}
