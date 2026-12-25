package fm.punkrose.widget;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

/** A tap on the widget: opens punkrose, and lets the widget look for the song for a while. */
public final class OpenActivity extends Activity {
    private static final long WATCH_MS = 20 * 60_000;
    private static final long FIRST_LOOK_MS = 15_000;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        open(this);
        finish();
    }

    static void open(Context context) {
        SongWidget.kept(context).edit().putBoolean("isSilent", false).putLong("watchUntil", System.currentTimeMillis() + WATCH_MS).apply();
        SongJob.plan(context, FIRST_LOOK_MS);
        Intent app = installedWebApp(context.getPackageManager());
        try {
            context.startActivity((app != null ? app : new Intent(Intent.ACTION_VIEW, Uri.parse(Site.URL + "/"))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(context, R.string.no_browser, Toast.LENGTH_LONG).show();
        }
    }

    /** Chrome makes a small app for an installed website. The music plays there, so a second tab would be wrong. */
    private static Intent installedWebApp(PackageManager packages) {
        Intent launcher = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        for (ResolveInfo found : packages.queryIntentActivities(launcher, PackageManager.GET_META_DATA)) {
            String name = found.activityInfo.packageName;
            if (!name.startsWith("org.chromium.webapk.")) continue;
            try {
                ApplicationInfo info = packages.getApplicationInfo(name, PackageManager.GET_META_DATA);
                String start = info.metaData == null ? null : info.metaData.getString("org.chromium.webapk.shell_apk.startUrl");
                if (start != null && start.startsWith(Site.URL + "/")) return packages.getLaunchIntentForPackage(name);
            } catch (PackageManager.NameNotFoundException e) {
                // Removed a moment ago.
            }
        }
        return null;
    }
}
