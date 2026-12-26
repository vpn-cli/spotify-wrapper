package fm.punkrose.widget;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Binder;
import android.os.Bundle;
import android.os.IBinder;
import android.os.Parcel;
import android.os.RemoteException;
import java.util.List;

/**
 * Opens punkrose in Chrome without its bars, as an app of its own (a "trusted web activity"). The login and the
 * music are Chrome's own, so they work as on the website. Chrome checks /.well-known/assetlinks.json of the site
 * before it hides its address bar.
 *
 * Google's library for this brings many others along. This app needs two calls and one event of it. Their numbers
 * and names are in the library's own files: ICustomTabsService.aidl, ICustomTabsCallback.aidl, CustomTabsIntent.java.
 */
final class Chrome extends Binder {
    private static final String SERVICE_ACTION = "android.support.customtabs.action.CustomTabsService";
    private static final String FULL_SCREEN = "androidx.browser.trusted.category.TrustedWebActivities";
    private static final String FIRST_CHOICE = "com.android.chrome";
    private static final String SERVICE = "android.support.customtabs.ICustomTabsService";
    private static final String CALLBACK = "android.support.customtabs.ICustomTabsCallback";
    private static final int WARM_UP = FIRST_CALL_TRANSACTION + 1, NEW_SESSION = FIRST_CALL_TRANSACTION + 2;
    private static final int ON_NAVIGATION = FIRST_CALL_TRANSACTION + 1, ASKS_FOR_A_BUNDLE = FIRST_CALL_TRANSACTION + 6;
    private static final int TAB_HIDDEN = 6;

    private final Runnable onHidden;

    /** `onHidden` runs when the person leaves punkrose, for example to the Home Screen. */
    Chrome(Runnable onHidden) {
        this.onHidden = onHidden;
        attachInterface(() -> this, CALLBACK);
    }

    /** Chrome, or another browser that can show a site as an app. Null without one. */
    static String find(PackageManager packages) {
        String found = null;
        List<ResolveInfo> all = packages.queryIntentServices(new Intent(SERVICE_ACTION).addCategory(FULL_SCREEN), 0);
        for (ResolveInfo one : all) {
            if (one.serviceInfo.packageName.equals(FIRST_CHOICE)) return FIRST_CHOICE;
            if (found == null) found = one.serviceInfo.packageName;
        }
        return found;
    }

    static Intent service(String browser) {
        return new Intent(SERVICE_ACTION).setPackage(browser);
    }

    /** False when Chrome does not want to work with this app now. */
    boolean greet(IBinder service) throws RemoteException {
        return ask(service, WARM_UP, null) && ask(service, NEW_SESSION, this);
    }

    private static boolean ask(IBinder service, int what, IBinder callback) throws RemoteException {
        Parcel question = Parcel.obtain(), answer = Parcel.obtain();
        try {
            question.writeInterfaceToken(SERVICE);
            if (callback == null) question.writeLong(0);
            else question.writeStrongBinder(callback);
            if (!service.transact(what, question, answer, 0)) return false;
            answer.readException();
            return answer.readInt() != 0;
        } finally {
            question.recycle();
            answer.recycle();
        }
    }

    Intent open(String browser, Uri address, int bars) {
        Bundle extras = new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION", this);
        extras.putBoolean("android.support.customtabs.extra.LAUNCH_AS_TRUSTED_WEB_ACTIVITY", true);
        extras.putInt("android.support.customtabs.extra.TOOLBAR_COLOR", bars);
        extras.putInt("androidx.browser.customtabs.extra.NAVIGATION_BAR_COLOR", bars);
        return new Intent(Intent.ACTION_VIEW, address).setPackage(browser).putExtras(extras);
    }

    @Override
    protected boolean onTransact(int what, Parcel data, Parcel reply, int flags) throws RemoteException {
        if (what < FIRST_CALL_TRANSACTION || what > LAST_CALL_TRANSACTION) return super.onTransact(what, data, reply, flags);
        if (what == ON_NAVIGATION) {
            data.enforceInterface(CALLBACK);
            if (data.readInt() == TAB_HIDDEN) onHidden.run();
        } else if (reply != null) {
            reply.writeNoException();
            if (what == ASKS_FOR_A_BUNDLE) reply.writeInt(0); // none
        }
        return true;
    }
}
