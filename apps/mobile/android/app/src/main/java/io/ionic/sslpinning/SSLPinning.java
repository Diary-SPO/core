package io.ionic.sslpinning;

import com.getcapacitor.Bridge;
import io.github.diaryspo.ExpiryTolerantSsl;
import java.net.URL;
import javax.net.ssl.SSLSocketFactory;

/**
 * Capacitor ищет этот класс рефлексией и вешает SSLSocketFactory на каждый
 * CapacitorHttp-запрос. Без него setDefaultSSLSocketFactory часто не доходит
 * до соединения.
 */
public final class SSLPinning {
    public SSLSocketFactory getSSLSocketFactory(Bridge bridge) {
        return ExpiryTolerantSsl.socketFactory();
    }

    public Boolean isDomainExcluded(Bridge bridge, URL url) {
        return Boolean.FALSE;
    }
}
