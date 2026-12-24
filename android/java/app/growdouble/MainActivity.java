package app.growdouble;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/** Shows GrowDouble's screens, which come from the server on this same phone. */
public class MainActivity extends Activity {
  private static final String OWN = "http://127.0.0.1:" + ServerService.PORT, TERMUX = "http://127.0.0.1:8790";
  /** The copy of GrowDouble shown: the one in Termux when it runs, since it has the records and cameras, or this app's own. */
  private String home = OWN;
  private static final int PICK = 7, BT_ASK = 8;
  private final Handler ui = new Handler(Looper.getMainLooper());
  private WebView web;
  private LinearLayout wait;
  private TextView words;
  private Button copy;
  private ValueCallback<Uri[]> picked;
  private boolean gone, ready;

  @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    FrameLayout all = new FrameLayout(this); all.setBackgroundColor(Color.rgb(201, 220, 116));
    web = new WebView(this); web.setVisibility(View.INVISIBLE); all.addView(web);
    int p = Math.round(24 * getResources().getDisplayMetrics().density);
    wait = new LinearLayout(this); wait.setOrientation(LinearLayout.VERTICAL); wait.setGravity(Gravity.CENTER); wait.setPadding(p, p, p, p);
    words = new TextView(this); words.setTextSize(17); words.setTextColor(Color.rgb(21, 26, 13)); words.setText("Starting GrowDouble…\nThe first start takes up to a minute.");
    ScrollView s = new ScrollView(this); s.addView(words); wait.addView(s, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, 0));
    copy = new Button(this); copy.setText("Copy these details"); copy.setVisibility(View.GONE); wait.addView(copy);
    copy.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) {
      ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("GrowDouble log", words.getText())); say("Copied");
    } });
    all.addView(wait); setContentView(all);

    WebSettings o = web.getSettings(); o.setJavaScriptEnabled(true); o.setDomStorageEnabled(true); o.setMediaPlaybackRequiresUserGesture(false); o.setAllowFileAccess(false); o.setAllowContentAccess(false); o.setTextZoom(100);
    web.addJavascriptInterface(new Bridge(), "GrowDoubleApp");
    web.setWebViewClient(new WebViewClient() {
      /* only GrowDouble's own pages open in here. Anything else goes to the browser. */
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return other(r.getUrl()); }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams f) {
        if (picked != null) picked.onReceiveValue(null);
        picked = cb; Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        try { startActivityForResult(i, PICK); return true; } catch (RuntimeException e) { picked = null; return false; }
      }
    });
    web.setDownloadListener(new DownloadListener() {
      @Override public void onDownloadStart(final String url, String agent, final String how, final String type, long size) {
        if (!ours(url)) return;
        say("Saving…");
        new Thread(new Runnable() { @Override public void run() {
          try { HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection(); try (InputStream in = c.getInputStream()) { save(in, URLUtil.guessFileName(url, how, type), type); } finally { c.disconnect(); } }
          catch (IOException e) { say("That could not be saved. " + e.getMessage()); }
        } }).start();
      }
    });
    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 1);
  }

  @Override protected void onStart() { super.onStart(); ServerService.start(this, ServerService.BT); if (!ready) look(); }
  @Override protected void onDestroy() { gone = true; web.destroy(); super.onDestroy(); }
  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); }
  @Override protected void onActivityResult(int code, int result, Intent d) {
    if (code != PICK || picked == null) return;
    picked.onReceiveValue(result == RESULT_OK && d != null && d.getData() != null ? new Uri[] {d.getData()} : null); picked = null;
  }

  private static boolean ours(String u) { return u.startsWith(OWN + "/") || u.startsWith(TERMUX + "/") || u.equals(OWN) || u.equals(TERMUX); }

  private boolean other(Uri u) {
    if (ours(u.toString())) return false;
    if ("http".equals(u.getScheme()) || "https".equals(u.getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (RuntimeException e) { say("No browser found"); }
    return true;
  }

  /** Waits for the server to answer. After 45 seconds it also shows what the server has said, so a problem can be reported. */
  private boolean looking;
  private void look() {
    if (looking) return;
    looking = true;
    new Thread(new Runnable() { @Override public void run() {
      long t = System.currentTimeMillis();
      while (!gone) {
        for (final String at : new String[] {TERMUX, OWN}) {
          if (!answers(at)) continue;
          ui.post(new Runnable() { @Override public void run() {
            ready = true; home = at; if (gone) return;
            web.loadUrl(home + "/"); web.setVisibility(View.VISIBLE); wait.setVisibility(View.GONE);
            if (at.equals(TERMUX)) say("Showing GrowDouble from Termux, with your records");
          } });
          return;
        }
        if (System.currentTimeMillis() - t > 45000) { final String log = ServerService.read(ServerService.log(MainActivity.this)); ui.post(new Runnable() { @Override public void run() { words.setTextSize(13); words.setText("GrowDouble is taking longer than it should. It keeps trying. This is its log:\n\n" + log); copy.setVisibility(View.VISIBLE); } }); }
        try { Thread.sleep(700); } catch (InterruptedException e) { return; }
      }
    } }).start();
  }

  /** True if a GrowDouble answers there. Another app could use the same number, so it checks the name too. */
  private static boolean answers(String at) {
    HttpURLConnection c = null;
    try {
      c = (HttpURLConnection) new URL(at + "/about.json").openConnection(); c.setConnectTimeout(1500); c.setReadTimeout(4000);
      if (c.getResponseCode() != 200) return false;
      try (InputStream in = c.getInputStream()) { byte[] b = new byte[400]; int n = in.read(b); return n > 0 && new String(b, 0, n, StandardCharsets.UTF_8).contains("\"GrowDouble\""); }
    } catch (IOException e) { return false; }
    finally { if (c != null) c.disconnect(); }
  }

  @Override public void onRequestPermissionsResult(int code, String[] what, int[] got) {
    if (code != BT_ASK) return;
    if (Hygro.allowed(this)) { if ("off".equals(Hygro.state(this))) btSettings(); ServerService.start(this, ServerService.BT); }
    else say("Without that permission, GrowDouble can't hear hygrometers. You can allow it later in Setup.");
  }
  private void btSettings() { try { startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS)); } catch (RuntimeException e) { say("Turn on Bluetooth in Android's settings."); } }

  private void say(final String s) { ui.post(new Runnable() { @Override public void run() { if (!gone) Toast.makeText(MainActivity.this, s, Toast.LENGTH_LONG).show(); } }); }

  /** Puts a file in the phone's Downloads. Before Android 10 it goes in the app's own folder, which needs no permission. */
  private void save(InputStream in, String name, String type) throws IOException {
    OutputStream out; Uri u = null; File f = null; byte[] buf = new byte[1 << 16];
    if (Build.VERSION.SDK_INT >= 29) {
      ContentValues v = new ContentValues(); v.put(MediaStore.MediaColumns.DISPLAY_NAME, name); v.put(MediaStore.MediaColumns.MIME_TYPE, type == null || type.isEmpty() ? "application/octet-stream" : type.split(";")[0]); v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
      u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v); if (u == null) throw new IOException("No room in Downloads"); out = getContentResolver().openOutputStream(u);
    } else { f = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), name); out = new FileOutputStream(f); }
    try { for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n); } finally { out.close(); }
    say(f == null ? "Saved in Downloads: " + name : "Saved: " + f.getPath());
  }

  /** The few things the screens can ask the phone to do. */
  private class Bridge {
    @JavascriptInterface public boolean batteryOk() { return ((PowerManager) getSystemService(POWER_SERVICE)).isIgnoringBatteryOptimizations(getPackageName()); }
    @SuppressLint("BatteryLife") @JavascriptInterface public void battery() {
      ui.post(new Runnable() { @Override public void run() {
        try { startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))); }
        catch (RuntimeException e) { try { startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); } catch (RuntimeException e2) { say("Open Android’s battery settings for GrowDouble and choose Unrestricted."); } }
      } });
    }
    @JavascriptInterface public String bt() { return Hygro.state(MainActivity.this); }
    @JavascriptInterface public void btAsk() {
      ui.post(new Runnable() { @Override public void run() {
        String s = Hygro.state(MainActivity.this);
        if ("ask".equals(s)) requestPermissions(new String[] {Build.VERSION.SDK_INT >= 31 ? "android.permission.BLUETOOTH_SCAN" : Manifest.permission.ACCESS_FINE_LOCATION}, BT_ASK);
        else if ("off".equals(s)) btSettings();
        else if ("loc".equals(s)) try { startActivity(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)); } catch (RuntimeException e) { say("Turn on Location in Android's settings."); }
        ServerService.start(MainActivity.this, ServerService.BT);
      } });
    }
    /** Starts the app's own copy next to Termux's, which hands everything over to it (Setup, Move to the Android app). */
    @JavascriptInterface public void startOwn() { ServerService.start(MainActivity.this, ServerService.OWN); }
    @JavascriptInterface public String log() { return ServerService.read(ServerService.log(MainActivity.this)); }
    /** This phone's addresses on the local network, for the Other devices step. */
    @JavascriptInterface public String addresses() {
      StringBuilder s = new StringBuilder();
      try { for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) for (InetAddress a : Collections.list(n.getInetAddresses())) if (a instanceof Inet4Address && a.isSiteLocalAddress()) s.append(s.length() > 0 ? " " : "").append(a.getHostAddress()); } catch (Exception e) { /* shown as unknown */ }
      return s.toString();
    }
    @JavascriptInterface public void saveText(final String name, final String text) {
      new Thread(new Runnable() { @Override public void run() { try { save(new ByteArrayInputStream(text.getBytes(StandardCharsets.UTF_8)), name.replaceAll("[^\\w. -]", "-"), "text/csv"); } catch (IOException e) { say("That could not be saved. " + e.getMessage()); } } }).start();
    }
  }
}
