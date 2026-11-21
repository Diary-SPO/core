package io.github.diaryspo;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ValueAnimator;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.DecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.TextView;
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
import com.yandex.mobile.ads.banner.BannerAdEventListener;
import com.yandex.mobile.ads.banner.BannerAdSize;
import com.yandex.mobile.ads.banner.BannerAdView;
import com.yandex.mobile.ads.common.AdError;
import com.yandex.mobile.ads.common.AdRequest;
import com.yandex.mobile.ads.common.AdRequestError;
import com.yandex.mobile.ads.common.ImpressionData;

@CapacitorPlugin(name = "DiaryAds")
public class DiaryAdsPlugin extends Plugin {

    private static final String TAG = "DiaryAds";
    private static final String PREFS = "diary_ads";
    private static final String KEY_MODE = "mode";
    private static final String KEY_DISABLED = "disabled";
    private static final String KEY_LAST_APP_OPEN = "lastAppOpenAt";
    private static final String MODE_APP_OPEN = "appOpen";
    private static final String MODE_BANNER = "banner";
    private static final long DAY_MS = 24L * 60 * 60 * 1000;
    private static final long COLLAPSE_DELAY = 15_000L;
    private static final long RETRY_DELAY = 60_000L;
    private static final long HEIGHT_ANIMATION = 600L;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Handler retryHandler = new Handler(Looper.getMainLooper());
    private final Handler collapseHandler = new Handler(Looper.getMainLooper());

    private FrameLayout bannerHost;
    private TextView placeholder;
    private BannerAdView banner;
    private boolean bannerLoadStarted;
    private boolean bannerShown;
    private int bannerFullHeight;
    private int backgroundColor;
    private int foregroundColor;

    private AppOpenAdLoader appOpenLoader;
    private AppOpenAd appOpenAd;
    private boolean appOpenRequested;
    private boolean appOpenBusy;
    private int showAttempts;

    @Override
    public void load() {
        SharedPreferences prefs = prefs();
        if (prefs.getString(KEY_MODE, null) == null) {
            prefs.edit().putString(KEY_MODE, MODE_APP_OPEN).apply();
        }
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, 0);
    }

    private String mode() {
        String value = prefs().getString(KEY_MODE, MODE_APP_OPEN);
        return MODE_BANNER.equals(value) ? MODE_BANNER : MODE_APP_OPEN;
    }

    private boolean disabled() {
        return prefs().getBoolean(KEY_DISABLED, false);
    }

    private long lastAppOpenAt() {
        return prefs().getLong(KEY_LAST_APP_OPEN, 0L);
    }

    private boolean bannerEnabled() {
        return MODE_BANNER.equals(mode())
            && !disabled()
            && !BuildConfig.YANDEX_BANNER_AD_UNIT_ID.isEmpty();
    }

    private JSObject status() {
        JSObject data = new JSObject();
        data.put("supported", true);
        data.put("mode", mode());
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
        String mode = MODE_BANNER.equals(call.getString("mode")) ? MODE_BANNER : MODE_APP_OPEN;
        boolean disabled = call.getBoolean("disabled", false);
        getActivity().runOnUiThread(() -> {
            prefs().edit()
                .putString(KEY_MODE, mode)
                .putBoolean(KEY_DISABLED, disabled)
                .apply();
            if (!MODE_APP_OPEN.equals(mode) || disabled) {
                appOpenRequested = false;
                handler.removeCallbacksAndMessages(null);
            }
            applyMode();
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
            if (!MODE_APP_OPEN.equals(mode()) || disabled()
                || BuildConfig.YANDEX_APP_OPEN_AD_UNIT_ID.isEmpty()
                || System.currentTimeMillis() - lastAppOpenAt() < DAY_MS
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

    @PluginMethod
    public void setAppearance(PluginCall call) {
        if (getActivity() == null) {
            call.resolve();
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                backgroundColor = Color.parseColor(call.getString("background", "#ffffff"));
                foregroundColor = Color.parseColor(call.getString("foreground", "#818c99"));
                applyAppearance();
                call.resolve();
            } catch (IllegalArgumentException error) {
                call.reject("Invalid banner colors", error);
            }
        });
    }

    void attachBanner(FrameLayout host) {
        bannerHost = host;
        boolean dark = (getContext().getResources().getConfiguration().uiMode
            & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        backgroundColor = dark ? Color.rgb(25, 25, 26) : Color.WHITE;
        foregroundColor = dark ? Color.LTGRAY : Color.GRAY;
        placeholder = new TextView(getActivity());
        placeholder.setText("Здесь должна была быть реклама ♡");
        placeholder.setGravity(Gravity.CENTER);
        placeholder.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        placeholder.setTextColor(foregroundColor);
        placeholder.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        bannerHost.addView(placeholder, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        applyAppearance();
        applyMode();
    }

    private void applyAppearance() {
        if (bannerHost == null) return;
        bannerHost.setBackgroundColor(backgroundColor);
        if (bannerHost.getParent() != null && bannerHost.getParent().getParent() instanceof View) {
            ((View) bannerHost.getParent().getParent()).setBackgroundColor(backgroundColor);
        }
        if (placeholder != null) placeholder.setTextColor(foregroundColor);
    }

    private void applyMode() {
        if (bannerHost == null || bannerHost.getLayoutParams() == null) return;
        if (!bannerEnabled()) {
            retryHandler.removeCallbacksAndMessages(null);
            collapseHandler.removeCallbacksAndMessages(null);
            bannerLoadStarted = false;
            bannerShown = false;
            bannerFullHeight = 0;
            bannerHost.getLayoutParams().height = 0;
            bannerHost.setVisibility(View.GONE);
            bannerHost.requestLayout();
            destroyBanner();
            return;
        }
        bannerHost.setVisibility(View.VISIBLE);
        startBanner();
    }

    private void animateHostHeight(int target) {
        if (bannerHost == null || bannerHost.getLayoutParams() == null) return;
        int from = bannerHost.getLayoutParams().height;
        if (from == target) {
            bannerHost.setVisibility(target > 0 ? View.VISIBLE : View.GONE);
            return;
        }
        ValueAnimator animator = ValueAnimator.ofInt(from, target);
        animator.setDuration(HEIGHT_ANIMATION);
        animator.setInterpolator(new DecelerateInterpolator());
        animator.addUpdateListener(animation -> {
            if (bannerHost == null || bannerHost.getLayoutParams() == null) {
                animator.cancel();
                return;
            }
            bannerHost.getLayoutParams().height = (int) animation.getAnimatedValue();
            bannerHost.requestLayout();
        });
        animator.addListener(new AnimatorListenerAdapter() {
            @Override public void onAnimationEnd(Animator animation) {
                if (bannerHost != null) {
                    bannerHost.setVisibility(target > 0 ? View.VISIBLE : View.GONE);
                }
            }
        });
        if (target > 0) bannerHost.setVisibility(View.VISIBLE);
        animator.start();
    }

    private void scheduleCollapse() {
        collapseHandler.removeCallbacksAndMessages(null);
        collapseHandler.postDelayed(() -> {
            if (bannerEnabled() && !bannerShown) animateHostHeight(0);
        }, COLLAPSE_DELAY);
    }

    private void startBanner() {
        if (banner != null || bannerLoadStarted || bannerHost == null) return;
        bannerLoadStarted = true;
        bannerShown = false;
        int width = Math.round(
            getContext().getResources().getDisplayMetrics().widthPixels
                / getContext().getResources().getDisplayMetrics().density);
        BannerAdSize size = BannerAdSize.sticky(getActivity(), width);
        bannerFullHeight = size.getHeightInPixels(getActivity());
        bannerHost.getLayoutParams().height = bannerFullHeight;
        bannerHost.setVisibility(View.VISIBLE);
        bannerHost.requestLayout();
        if (placeholder != null) {
            placeholder.setVisibility(View.VISIBLE);
            placeholder.bringToFront();
        }
        banner = new BannerAdView(getActivity());
        banner.setAdSize(size);
        banner.setBannerAdEventListener(new BannerAdEventListener() {
            @Override public void onAdLoaded() {
                if (!bannerEnabled()) {
                    destroyBanner();
                    return;
                }
                retryHandler.removeCallbacksAndMessages(null);
                collapseHandler.removeCallbacksAndMessages(null);
                bannerShown = true;
                if (placeholder != null) placeholder.setVisibility(View.GONE);
                animateHostHeight(bannerFullHeight);
            }

            @Override public void onAdFailedToLoad(@NonNull AdRequestError error) {
                Log.w(TAG, "Banner failed: " + error.getCode() + " — " + error.getDescription());
                bannerShown = false;
                if (placeholder != null) {
                    placeholder.setVisibility(View.VISIBLE);
                    placeholder.bringToFront();
                }
                if (!bannerEnabled()) return;
                int code = error.getCode();
                if (code == AdRequestError.Code.NO_FILL || code == AdRequestError.Code.NETWORK_ERROR) {
                    retryHandler.removeCallbacksAndMessages(null);
                    retryHandler.postDelayed(() -> {
                        if (!bannerEnabled()) return;
                        destroyBanner();
                        bannerLoadStarted = false;
                        startBanner();
                    }, RETRY_DELAY);
                }
            }

            @Override public void onAdClicked() {}

            @Override public void onImpression(@Nullable ImpressionData impressionData) {}
        });
        bannerHost.addView(banner, 0, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        placeholder.bringToFront();
        scheduleCollapse();
        banner.loadAd(new AdRequest.Builder(BuildConfig.YANDEX_BANNER_AD_UNIT_ID).build());
    }

    private void destroyBanner() {
        if (banner == null) return;
        banner.destroy();
        if (banner.getParent() != null) ((ViewGroup) banner.getParent()).removeView(banner);
        banner = null;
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
        retryHandler.removeCallbacksAndMessages(null);
        collapseHandler.removeCallbacksAndMessages(null);
        destroyBanner();
        appOpenAd = null;
        super.handleOnDestroy();
    }
}
