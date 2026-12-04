package io.github.diaryspo;

import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.yandex.mobile.ads.appopenad.AppOpenAd;
import com.yandex.mobile.ads.appopenad.AppOpenAdEventListener;
import com.yandex.mobile.ads.appopenad.AppOpenAdLoadListener;
import com.yandex.mobile.ads.appopenad.AppOpenAdLoader;
import com.yandex.mobile.ads.common.AdError;
import com.yandex.mobile.ads.common.AdRequest;
import com.yandex.mobile.ads.common.AdRequestError;
import com.yandex.mobile.ads.common.ImpressionData;

@CapacitorPlugin(name = "DiaryAds")
public class DiaryAdsPlugin extends Plugin {

    private static final String TAG = "DiaryAds";
    private static final String PREFS = "diary_ads";
    private static final String KEY_DISABLED = "disabled";
    private static final String KEY_LAST_APP_OPEN = "lastAppOpenAt";
    private static final long SHOW_INTERVAL_MS = 12L * 60 * 60 * 1000;

    private final Handler handler = new Handler(Looper.getMainLooper());

    private AppOpenAdLoader appOpenLoader;
    private AppOpenAd appOpenAd;
    private boolean appOpenRequested;
    private boolean appOpenBusy;
    private int showAttempts;

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, 0);
    }

    private boolean disabled() {
        return prefs().getBoolean(KEY_DISABLED, false);
    }

    private long lastAppOpenAt() {
        return prefs().getLong(KEY_LAST_APP_OPEN, 0L);
    }

    private JSObject status() {
        JSObject data = new JSObject();
        data.put("supported", true);
        data.put("disabled", disabled());
        data.put("lastAppOpenAt", lastAppOpenAt());
        return data;
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(status());
    }

    @PluginMethod
    public void configure(PluginCall call) {
        if (getActivity() == null) {
            call.resolve(status());
            return;
        }
        boolean disabled = call.getBoolean("disabled", false);
        getActivity().runOnUiThread(() -> {
            prefs().edit().putBoolean(KEY_DISABLED, disabled).apply();
            if (disabled) {
                appOpenRequested = false;
                handler.removeCallbacksAndMessages(null);
            }
            call.resolve(status());
        });
    }

    @PluginMethod
    public void triggerAppOpen(PluginCall call) {
        if (getActivity() == null) {
            call.resolve();
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (disabled()
                || BuildConfig.YANDEX_APP_OPEN_AD_UNIT_ID.isEmpty()
                || System.currentTimeMillis() - lastAppOpenAt() < SHOW_INTERVAL_MS
                || appOpenBusy) {
                call.resolve();
                return;
            }
            appOpenRequested = true;
            showAttempts = 0;
            if (appOpenAd != null) {
                showAppOpen();
            } else {
                loadAppOpen();
            }
            call.resolve();
        });
    }

    private boolean isForeground() {
        return getActivity() != null
            && !getActivity().isFinishing()
            && !getActivity().isDestroyed()
            && getActivity().hasWindowFocus();
    }

    private void loadAppOpen() {
        if (appOpenBusy) return;
        appOpenBusy = true;
        if (appOpenLoader == null) {
            appOpenLoader = new AppOpenAdLoader(getActivity().getApplicationContext());
        }
        appOpenLoader.loadAd(
            new AdRequest.Builder(BuildConfig.YANDEX_APP_OPEN_AD_UNIT_ID).build(),
            new AppOpenAdLoadListener() {
                @Override public void onAdLoaded(@NonNull AppOpenAd ad) {
                    appOpenBusy = false;
                    appOpenAd = ad;
                    ad.setAdEventListener(new AppOpenAdEventListener() {
                        @Override public void onAdShown() {}

                        @Override public void onAdFailedToShow(@NonNull AdError error) {
                            Log.w(TAG, "App open failed to show: " + error.getDescription());
                            appOpenAd = null;
                        }

                        @Override public void onAdDismissed() {
                            appOpenAd = null;
                        }

                        @Override public void onAdClicked() {}

                        @Override public void onAdImpression(@Nullable ImpressionData impressionData) {}
                    });
                    if (appOpenRequested) showAppOpen();
                }

                @Override public void onAdFailedToLoad(@NonNull AdRequestError error) {
                    appOpenBusy = false;
                    appOpenRequested = false;
                    Log.w(TAG, "App open failed: "
                        + error.getCode() + " — " + error.getDescription());
                }
            });
    }

    private void showAppOpen() {
        if (appOpenAd == null || !appOpenRequested) return;
        if (!isForeground()) {
            if (showAttempts++ < 8) {
                handler.postDelayed(this::showAppOpen, 400L);
            }
            return;
        }
        try {
            appOpenAd.show(getActivity());
            appOpenRequested = false;
            prefs().edit().putLong(KEY_LAST_APP_OPEN, System.currentTimeMillis()).apply();
            notifyListeners("statusChanged", status());
        } catch (Exception error) {
            Log.w(TAG, "Unable to show app open ad", error);
            appOpenAd = null;
            appOpenRequested = false;
        }
    }

    @Override
    protected void handleOnDestroy() {
        handler.removeCallbacksAndMessages(null);
        appOpenAd = null;
        super.handleOnDestroy();
    }
}