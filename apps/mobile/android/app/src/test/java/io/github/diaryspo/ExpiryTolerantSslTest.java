package io.github.diaryspo;

import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import java.security.cert.CertificateException;
import java.security.cert.CertificateExpiredException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.Enumeration;
import org.junit.Test;

public class ExpiryTolerantSslTest {

    private static final Path CERTS = Path.of("src/test/resources/certs");

    private static X509Certificate loadPem(Path path) throws Exception {
        byte[] pem = Files.readAllBytes(path);
        CertificateFactory factory = CertificateFactory.getInstance("X.509");
        try (InputStream in = new ByteArrayInputStream(pem)) {
            return (X509Certificate) factory.generateCertificate(in);
        }
    }

    private static KeyStore jvmTrustStore() throws Exception {
        KeyStore store = KeyStore.getInstance(KeyStore.getDefaultType());
        store.load(null, null);
        Path cacerts =
                Path.of(System.getProperty("java.home"), "lib", "security", "cacerts");
        KeyStore system = KeyStore.getInstance(KeyStore.getDefaultType());
        try (InputStream in = Files.newInputStream(cacerts)) {
            system.load(in, "changeit".toCharArray());
        }
        Enumeration<String> aliases = system.aliases();
        int index = 0;
        while (aliases.hasMoreElements()) {
            String alias = aliases.nextElement();
            if (system.isCertificateEntry(alias)) {
                store.setCertificateEntry("system-" + index++, system.getCertificate(alias));
            }
        }
        return store;
    }

    @Test
    public void expiredRso23ChainValidatesWhenIgnoringNotAfter() throws Exception {
        X509Certificate leaf = loadPem(CERTS.resolve("spo_rso23_leaf.pem"));
        X509Certificate intermediate = loadPem(CERTS.resolve("spo_rso23_intermediate.pem"));
        try {
            leaf.checkValidity();
            fail("fixture must be expired");
        } catch (CertificateExpiredException expected) {
            // expected
        }

        ExpiryTolerantSsl.validateChainIgnoringExpiry(
                new X509Certificate[] {leaf, intermediate}, jvmTrustStore());
    }

    @Test
    public void untrustedExpiredChainStillRejected() throws Exception {
        X509Certificate leaf = loadPem(CERTS.resolve("spo_rso23_leaf.pem"));
        KeyStore empty = KeyStore.getInstance(KeyStore.getDefaultType());
        empty.load(null, null);
        try {
            ExpiryTolerantSsl.validateChainIgnoringExpiry(new X509Certificate[] {leaf}, empty);
            fail("empty trust store must reject");
        } catch (CertificateException expected) {
            assertTrue(expected.getMessage() != null || expected.getCause() != null);
        }
    }

    @Test
    public void diaryTrustManagerFallsBackOnExpiry() throws Exception {
        X509Certificate leaf = loadPem(CERTS.resolve("spo_rso23_leaf.pem"));
        X509Certificate intermediate = loadPem(CERTS.resolve("spo_rso23_intermediate.pem"));
        KeyStore store = jvmTrustStore();

        TrustManagerFactoryRejectingExpiry rejecting = new TrustManagerFactoryRejectingExpiry();
        ExpiryTolerantSsl.DiaryTrustManager manager =
                new ExpiryTolerantSsl.DiaryTrustManager(rejecting, store);
        manager.checkServerTrusted(new X509Certificate[] {leaf, intermediate}, "RSA");
    }

    /** Имитация platform trust, который валит только из‑за NotAfter. */
    private static final class TrustManagerFactoryRejectingExpiry
            implements javax.net.ssl.X509TrustManager {
        @Override
        public void checkClientTrusted(X509Certificate[] chain, String authType) {}

        @Override
        public void checkServerTrusted(X509Certificate[] chain, String authType)
                throws CertificateException {
            throw new CertificateExpiredException("NotAfter: fixture");
        }

        @Override
        public X509Certificate[] getAcceptedIssuers() {
            return new X509Certificate[0];
        }
    }
}
