package fm.punkrose.widget;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.RemoteException;
import android.util.Log;
import android.widget.Toast;

/** punkrose itself: the icon on the Home Screen starts this, and Chrome shows the site on top of it. */
public final class MainActivity extends Activity implements ServiceConnection {
    /** Chrome answers in a moment. If it does not, an ordinary tab is better than nothing. */
    private static final long WAIT_MS = 4_000;
    private static final String WAS_OPENED = "wasOpened";

    private final Handler handler = new Handler(Looper.getMainLooper());
    private Chrome chrome;
    private String browser;
    private boolean isBound, wasOpened;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // punkrose is open already, below this new page, or it was open before Android cleaned up.
        if (!isTaskRoot() || (state != null && state.getBoolean(WAS_OPENED))) {
            finish();
            return;
        }
        SongJob.watch(this);
        Context app = getApplicationContext();
        chrome = new Chrome(() -> SongJob.lookNow(app));
        browser = Chrome.find(getPackageManager());
        isBound = browser != null && bindService(Chrome.service(browser), this, BIND_AUTO_CREATE);
        if (isBound) handler.postDelayed(this::openTab, WAIT_MS);
        else openTab();
    }

    @Override
    public void onServiceConnected(ComponentName name, IBinder service) {
        if (wasOpened) return;
        try {
            if (chrome.greet(service)) open(chrome.open(browser, address(), getColor(R.color.page_top)));
            else openTab();
        } catch (RemoteException | SecurityException e) {
            Log.w("punkrose", "Chrome did not start a session", e);
            openTab();
        }
    }

    @Override
    public void onServiceDisconnected(ComponentName name) {
        // Chrome was closed. The next start connects again.
    }

    private static Uri address() {
        return Uri.parse(Site.URL + "/");
    }

    private void openTab() {
        if (!wasOpened) open(new Intent(Intent.ACTION_VIEW, address()));
    }

    private void open(Intent intent) {
        handler.removeCallbacksAndMessages(null);
        wasOpened = true;
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, R.string.no_browser, Toast.LENGTH_LONG).show();
            finish();
        }
    }

    /** The person closed punkrose, and only this empty page is left. */
    @Override
    protected void onRestart() {
        super.onRestart();
        if (wasOpened) finish();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putBoolean(WAS_OPENED, wasOpened);
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        if (isBound) unbindService(this);
        super.onDestroy();
    }
}
