package fm.punkrose.widget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.TextView;
import android.widget.Toast;

/** The one screen of the app itself: it takes the key from punkrose, and puts a widget on the Home Screen. */
public final class WidgetActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.main);
        findViewById(R.id.open).setOnClickListener(view -> {
            startActivity(new Intent(this, OpenActivity.class));
            finish();
        });
        offer(R.id.add_memory, MemoryWidget.class);
        offer(R.id.add_player, SongWidget.class);
        offer(R.id.add_record, RecordWidget.class);
        if (state == null) takeKey(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        takeKey(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        show();
    }

    private void offer(int look, Class<? extends SongWidget> kind) {
        findViewById(look).setOnClickListener(view ->
            getSystemService(AppWidgetManager.class).requestPinAppWidget(new ComponentName(this, kind), null, null));
    }

    private void takeKey(Intent intent) {
        if (!Intent.ACTION_VIEW.equals(intent.getAction())) return;
        String key = intent.getStringExtra("key");
        if (key == null || !key.matches("[\\w-]{43}")) return;
        boolean hadKey = SongWidget.kept(this).contains("key");
        SongWidget.kept(this).edit().putString("key", key).apply();
        if (!SongWidget.isPlaced(this)) return;
        SongJob.lookNow(this);
        // With a key and a widget already, the person wants one more: the looks stay open.
        if (hadKey) return;
        // The widget is there already and only needed its key: back to punkrose.
        Toast.makeText(this, R.string.connected, Toast.LENGTH_LONG).show();
        finish();
    }

    private void show() {
        boolean isConnected = SongWidget.kept(this).contains("key");
        boolean isPlaced = SongWidget.isPlaced(this);
        boolean canAdd = getSystemService(AppWidgetManager.class).isRequestPinAppWidgetSupported();
        ((TextView) findViewById(R.id.heading)).setText(!isConnected ? R.string.step_connect : isPlaced ? R.string.step_done : R.string.step_add);
        ((TextView) findViewById(R.id.words)).setText(!isConnected ? R.string.step_connect_words : isPlaced ? R.string.step_done_words
            : canAdd ? R.string.step_add_words : R.string.step_add_by_hand);
        findViewById(R.id.friend).setVisibility(isConnected && canAdd ? View.GONE : View.VISIBLE);
        findViewById(R.id.looks).setVisibility(isConnected && canAdd ? View.VISIBLE : View.GONE);
        findViewById(R.id.open).setVisibility(isConnected && !isPlaced ? View.GONE : View.VISIBLE);
    }
}
