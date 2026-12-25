package fm.punkrose.widget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;

/** The only screen: is the app connected, and is the widget there? */
public final class MainActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.main);
        findViewById(R.id.open).setOnClickListener(view -> OpenActivity.open(this));
        findViewById(R.id.add).setOnClickListener(view ->
            getSystemService(AppWidgetManager.class).requestPinAppWidget(new ComponentName(this, SongWidget.class), null, null));
        takeKey(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        takeKey(intent);
        show();
    }

    @Override
    protected void onResume() {
        super.onResume();
        show();
    }

    private void takeKey(Intent intent) {
        if (!Intent.ACTION_VIEW.equals(intent.getAction())) return;
        String key = intent.getStringExtra("key");
        if (key == null || !key.matches("[\\w-]{43}")) return;
        SongWidget.kept(this).edit().putString("key", key).apply();
        SongWidget.draw(this);
        SongJob.plan(this, 0);
    }

    private void show() {
        boolean isConnected = SongWidget.kept(this).contains("key");
        boolean isPlaced = SongWidget.isPlaced(this);
        boolean canAdd = isConnected && !isPlaced;
        ((TextView) findViewById(R.id.heading)).setText(!isConnected ? R.string.step_connect : isPlaced ? R.string.step_done : R.string.step_add);
        ((TextView) findViewById(R.id.words)).setText(!isConnected ? R.string.step_connect_words : isPlaced ? R.string.step_done_words : R.string.step_add_words);
        Button add = findViewById(R.id.add);
        add.setVisibility(canAdd && getSystemService(AppWidgetManager.class).isRequestPinAppWidgetSupported() ? View.VISIBLE : View.GONE);
    }
}
