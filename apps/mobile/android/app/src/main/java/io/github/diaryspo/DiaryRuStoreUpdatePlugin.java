package io.github.diaryspo;

import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import ru.rustore.sdk.appupdate.manager.RuStoreAppUpdateManager;
import ru.rustore.sdk.appupdate.manager.factory.RuStoreAppUpdateManagerFactory;
import ru.rustore.sdk.appupdate.listener.InstallStateUpdateListener;
import ru.rustore.sdk.appupdate.model.AppUpdateOptions;
import ru.rustore.sdk.appupdate.model.AppUpdateType;
import ru.rustore.sdk.appupdate.model.InstallStatus;
import ru.rustore.sdk.appupdate.model.UpdateAvailability;

@CapacitorPlugin(name = "DiaryRuStoreUpdate")
public class DiaryRuStoreUpdatePlugin extends Plugin {
    private static final String TAG = "DiaryRuStoreUpdate";
    private RuStoreAppUpdateManager manager;
    private InstallStateUpdateListener installListener;
    private boolean promptStarted;
    private boolean installStarted;

    @PluginMethod
    public void checkAndStart(PluginCall call) {
        // APKs from the website/GitHub must not try to update through RuStore.
        if (!"rustore".equals(BuildConfig.INSTALL_SOURCE)) {
            resolve(call, false);
            return;
        }
        if (promptStarted) {
            resolve(call, true);
            return;
        }

        getActivity().runOnUiThread(() -> {
            try {
                if (manager == null) {
                    manager = RuStoreAppUpdateManagerFactory.INSTANCE.create(getActivity());
                    installListener = state -> {
                        if (state.getInstallStatus() == InstallStatus.DOWNLOADED && !installStarted) {
                            installStarted = true;
                            manager.completeUpdate(new AppUpdateOptions.Builder()
                                .appUpdateType(AppUpdateType.FLEXIBLE).build())
                                .addOnFailureListener(error -> {
                                    installStarted = false;
                                    Log.w(TAG, "Install failed", error);
                                });
                        }
                    };
                    manager.registerListener(installListener);
                }
                manager.getAppUpdateInfo()
                    .addOnSuccessListener(info -> getActivity().runOnUiThread(() -> {
                        if (info.getUpdateAvailability() != UpdateAvailability.UPDATE_AVAILABLE) {
                            resolve(call, false);
                            return;
                        }
                        try {
                            promptStarted = true;
                            manager.startUpdateFlow(info, new AppUpdateOptions.Builder()
                                .appUpdateType(AppUpdateType.FLEXIBLE).build())
                                .addOnSuccessListener(result -> resolve(call, true))
                                .addOnFailureListener(error -> {
                                    promptStarted = false;
                                    Log.w(TAG, "Update flow failed", error);
                                    resolve(call, false);
                                });
                        } catch (Exception error) {
                            promptStarted = false;
                            Log.w(TAG, "Unable to start update flow", error);
                            resolve(call, false);
                        }
                    }))
                    .addOnFailureListener(error -> {
                        Log.w(TAG, "Update check failed", error);
                        resolve(call, false);
                    });
            } catch (Exception error) {
                Log.w(TAG, "Unable to check RuStore updates", error);
                resolve(call, false);
            }
        });
    }

    private void resolve(PluginCall call, boolean handled) {
        JSObject result = new JSObject();
        result.put("handled", handled);
        call.resolve(result);
    }

    @Override
    protected void handleOnDestroy() {
        if (manager != null) {
            if (installListener != null) manager.unregisterListener(installListener);
            installListener = null;
            manager = null;
        }
        super.handleOnDestroy();
    }
}
