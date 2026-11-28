package io.github.diaryspo;

import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import androidx.activity.OnBackPressedCallback;
import androidx.coordinatorlayout.widget.CoordinatorLayout;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(DiaryCookiesPlugin.class);
        registerPlugin(DiaryNetworkPlugin.class);
        registerPlugin(DiaryCredentialsPlugin.class);
        registerPlugin(DiaryAppIconPlugin.class);
        registerPlugin(DiaryAppearancePlugin.class);
        registerPlugin(DiaryRuStoreUpdatePlugin.class);
        registerPlugin(DiaryAdsPlugin.class);
        super.onCreate(savedInstanceState);
        attachAdsAboveWebView();

        getOnBackPressedDispatcher().addCallback(
            this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    if (getBridge() != null && getBridge().getWebView().canGoBack()) {
                        getBridge().getWebView().goBack();
                        return;
                    }

                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        );
    }

    private void attachAdsAboveWebView() {
        if (getBridge() == null || getBridge().getPlugin("DiaryAds") == null) return;
        View webView = getBridge().getWebView();
        ViewGroup parent = (ViewGroup) webView.getParent();
        if (parent == null) return;
        parent.removeView(webView);

        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        FrameLayout adsHost = new FrameLayout(this);
        column.addView(adsHost, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        ));
        column.addView(webView, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f
        ));
        parent.addView(column, new CoordinatorLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ));
        ViewCompat.setOnApplyWindowInsetsListener(parent, (view, insets) -> {
            int topTypes = WindowInsetsCompat.Type.statusBars()
                | WindowInsetsCompat.Type.displayCutout();
            int top = insets.getInsets(topTypes).top;
            view.setPadding(view.getPaddingLeft(), top, view.getPaddingRight(), view.getPaddingBottom());
            return new WindowInsetsCompat.Builder(insets)
                .setInsets(topTypes, Insets.NONE)
                .build();
        });
        ViewCompat.requestApplyInsets(parent);
        ((DiaryAdsPlugin) getBridge().getPlugin("DiaryAds").getInstance()).attachBanner(adsHost);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        // singleTask: без setIntent extras тапа по уведомлению теряются.
        setIntent(intent);
    }
}
