package app.growdouble.view;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.util.Base64;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.HttpAuthHandler;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * GD View opens GrowDouble running on another phone on the same Wi-Fi, full screen.
 * It finds that phone by itself, remembers it, and looks again if its address changes. It runs nothing on this phone.
 */
public class MainActivity extends Activity {
  private static final int[] PORTS = {8791, 8790}; /* the Android app's own copy, then Termux's */
  private static final int FILES = 7;
  private final Handler ui = new Handler(Looper.getMainLooper());
  private final ExecutorService bg = Executors.newCachedThreadPool();
  private SharedPreferences prefs;
  private FrameLayout root;
  private WebView web;
  static final String VERSION = "1.4";
  private long backAt;
  private ScrollView finderBox;
  private TextView status;
  private LinearLayout found;
  private EditText address;
  private Button keep;
  private String home;
  private int searches = 0;
  private boolean broken = false; /* the page failed to load, so opening the same address must load it again */
  private ValueCallback<Uri[]> picked;

  private int dp(float v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    prefs = getSharedPreferences("view", MODE_PRIVATE);
    root = new FrameLayout(this);
    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false); s.setAllowContentAccess(false);
    /* GrowDouble shows its GD View section in Setup (switch phones, search the Wi-Fi) when it sees this */
    s.setUserAgentString(s.getUserAgentString() + " GDView/" + VERSION);
    web.setWebViewClient(new Client());
    web.setWebChromeClient(new Chrome());
    web.setDownloadListener(new android.webkit.DownloadListener() { @Override public void onDownloadStart(String url, String agent, String disposition, String mime, long length) { download(url, disposition, mime); } });
    root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    root.addView(finder(), new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    setContentView(root);
    String last = prefs.getString("home", null);
    if (last != null) { address.setText(last); check(last, true); } else find();
  }
  /* a gdview://open/ link, from a notification, while GD View is already open: bring GrowDouble back to its first page */
  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i); setIntent(i);
    Uri u = i.getData();
    if (u != null && "gdview".equals(u.getScheme())) { if (home != null) { broken = false; web.loadUrl(home + "/"); show(true); } else find(); }
  }

  /* ───────── the screen shown while finding GrowDouble, or when it can't be reached ───────── */
  private View finder() {
    finderBox = new ScrollView(this);
    finderBox.setBackgroundColor(Color.parseColor("#c9dc74"));
    LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(dp(24), dp(48), dp(24), dp(24));
    TextView t = new TextView(this); t.setText("GD View"); t.setTextSize(30); t.setTypeface(Typeface.DEFAULT_BOLD); t.setTextColor(Color.parseColor("#14170c"));
    TextView sub = text("Opens GrowDouble running on another phone on your Wi-Fi.");
    status = text(""); status.setTypeface(Typeface.DEFAULT_BOLD); status.setPadding(0, dp(18), 0, dp(6));
    found = new LinearLayout(this); found.setOrientation(LinearLayout.VERTICAL);
    keep = button("Back to GrowDouble", new View.OnClickListener() { @Override public void onClick(View v) { if (home != null) show(true); } }); keep.setVisibility(View.GONE);
    Button again = button("Search my Wi-Fi again", new View.OnClickListener() { @Override public void onClick(View v) { find(); } });
    TextView lab = text("Or type its address, as shown in GrowDouble’s Setup:"); lab.setPadding(0, dp(18), 0, dp(4));
    address = new EditText(this); address.setSingleLine(true); address.setHint("192.168.1.20:8791");
    address.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI); address.setTextSize(18);
    Button open = button("Open this address", new View.OnClickListener() { @Override public void onClick(View v) { String u = tidy(address.getText().toString()); if (u == null) say("That doesn’t look like an address. Try something like 192.168.1.20:8791."); else check(u, false); } });
    l.addView(t); l.addView(sub); l.addView(status); l.addView(found); l.addView(keep); l.addView(again); l.addView(lab); l.addView(address); l.addView(open);
    finderBox.addView(l);
    return finderBox;
  }
  private TextView text(String s) { TextView v = new TextView(this); v.setText(s); v.setTextSize(17); v.setTextColor(Color.parseColor("#14170c")); v.setLineSpacing(0, 1.2f); return v; }
  private Button button(String s, View.OnClickListener f) {
    Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setTextSize(17); b.setOnClickListener(f); b.setMinHeight(dp(52));
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT); p.topMargin = dp(8); b.setLayoutParams(p);
    return b;
  }
  private void say(String s) { status.setText(s); }
  private void show(boolean page) { finderBox.setVisibility(page ? View.GONE : View.VISIBLE); web.setVisibility(page ? View.VISIBLE : View.INVISIBLE); }

  /** "192.168.1.20", "192.168.1.20:8791", a tunnel's name ("growdouble.tail1234.ts.net") or a full address, as scheme://host:port.
      A number address is the phone on the Wi-Fi (http, port 8791); a name is a tunnel from away (https, port 443). */
  static String tidy(String s) {
    s = s.trim(); if (s.isEmpty()) return null;
    if (!s.contains("://")) s = (s.matches("^\\d{1,3}(\\.\\d{1,3}){3}(:\\d+)?(/.*)?$") ? "http://" : "https://") + s;
    try {
      URL u = new URL(s); if (!"http".equals(u.getProtocol()) && !"https".equals(u.getProtocol()) || u.getHost().isEmpty()) return null;
      boolean tls = "https".equals(u.getProtocol());
      int port = u.getPort() > 0 ? u.getPort() : tls ? 443 : u.getHost().matches("^[\\d.]+$") ? PORTS[0] : 80;
      return u.getProtocol() + "://" + u.getHost().toLowerCase() + ":" + port;
    } catch (Exception e) { return null; }
  }
  static int portOf(Uri u) { return u.getPort() > 0 ? u.getPort() : "https".equals(u.getScheme()) ? 443 : 80; }

  /* ───────── finding GrowDouble ───────── */
  /** Whether GrowDouble answers at this address. It asks for a passcode when it is reached from another device, and that counts too. */
  private static boolean answers(String base, int wait) {
    HttpURLConnection c = null;
    try {
      c = (HttpURLConnection) new URL(base + "/about.json").openConnection();
      c.setConnectTimeout(wait); c.setReadTimeout(wait * 2); c.setInstanceFollowRedirects(false);
      int code = c.getResponseCode();
      if (code == 401) { String a = c.getHeaderField("WWW-Authenticate"); return a != null && a.contains("GrowDouble"); }
      if (code != 200) return false;
      InputStream in = c.getInputStream(); byte[] b = new byte[600]; int n = in.read(b); in.close();
      return n > 0 && new String(b, 0, n, "UTF-8").contains("\"version\"");
    } catch (Exception e) { return false; } finally { if (c != null) c.disconnect(); }
  }
  private void check(final String base, final boolean thenSearch) {
    say("Opening GrowDouble at " + base.replace("http://", "") + "…"); show(false);
    bg.execute(new Runnable() { @Override public void run() { final boolean ok = answers(base, 2500); ui.post(new Runnable() { @Override public void run() { if (ok) open(base); else if (thenSearch) find(); else say("GrowDouble didn’t answer at " + base.replace("http://", "") + ". Check that phone is on, GrowDouble is running, and Other devices is on in its Setup."); } }); } });
  }
  private void open(String base) {
    if (!base.equals(home) || broken) { broken = false; web.loadUrl(base + "/"); }
    home = base; prefs.edit().putString("home", base).apply(); address.setText(base.replace("http://", ""));
    keep.setVisibility(View.VISIBLE); show(true);
    if (GlanceWidget.any(this)) GlanceWidget.refresh(getApplicationContext(), null); /* the widget follows a new address or passcode at once */
  }
  /** Looks at every address on this phone's Wi-Fi network for GrowDouble. Only addresses on the same network, nothing outside it. */
  private void find() {
    final int me = ++searches;
    show(false); found.removeAllViews(); say("Looking for GrowDouble on your Wi-Fi…");
    bg.execute(new Runnable() { @Override public void run() {
      List<String> hosts = new ArrayList<>();
      try {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        Network n = cm.getActiveNetwork(); LinkProperties lp = n == null ? null : cm.getLinkProperties(n);
        if (lp != null) for (LinkAddress la : lp.getLinkAddresses()) {
          InetAddress a = la.getAddress(); if (!(a instanceof Inet4Address) || a.isLoopbackAddress()) continue;
          byte[] b = a.getAddress(); int bits = Math.max(24, la.getPrefixLength());
          int ip = ((b[0] & 255) << 24) | ((b[1] & 255) << 16) | ((b[2] & 255) << 8) | (b[3] & 255), mask = bits >= 32 ? -1 : ~((1 << (32 - bits)) - 1), net = ip & mask, size = bits >= 32 ? 1 : 1 << (32 - bits);
          for (int i = 1; i < size - 1; i++) { int h = net | i; hosts.add(((h >>> 24) & 255) + "." + ((h >>> 16) & 255) + "." + ((h >>> 8) & 255) + "." + (h & 255)); }
        }
      } catch (Exception e) { /* no network details */ }
      hosts.add("127.0.0.1");
      final List<String> hits = Collections.synchronizedList(new ArrayList<String>());
      ExecutorService pool = Executors.newFixedThreadPool(48);
      for (final String h : hosts) for (final int port : PORTS) pool.execute(new Runnable() { @Override public void run() { String u = "http://" + h + ":" + port; if (answers(u, 700)) hits.add(u); } });
      pool.shutdown();
      try { pool.awaitTermination(40, TimeUnit.SECONDS); } catch (InterruptedException e) { /* stop looking */ }
      final List<String> all = new ArrayList<>(hits); Collections.sort(all);
      ui.post(new Runnable() { @Override public void run() {
        if (me != searches) return;
        if (all.size() == 1) { open(all.get(0)); return; }
        if (all.isEmpty()) { say("GrowDouble wasn’t found on this Wi-Fi. Check this phone is on the same Wi-Fi as the one running GrowDouble, and that Other devices is on in its Setup. Or type its address below."); return; }
        say("GrowDouble is running on more than one phone. Pick one:");
        for (final String u : all) found.addView(button(u.replace("http://", "") + (u.endsWith(":8790") ? "  (Termux)" : ""), new View.OnClickListener() { @Override public void onClick(View v) { open(u); } }));
      } });
    } });
  }

  /* ───────── the page ───────── */
  private boolean ours(Uri u) { return home != null && u.getHost() != null && (u.getScheme() + "://" + u.getHost().toLowerCase() + ":" + portOf(u)).equals(home); }
  private class Client extends WebViewClient {
    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
      Uri u = r.getUrl(); if (ours(u)) return false;
      /* GrowDouble's Setup, GD View section: show this app's own screen to switch phones or search the Wi-Fi again */
      if ("gdview".equals(u.getScheme()) && "finder".equals(u.getHost())) { found.removeAllViews(); say("Showing GrowDouble at " + (home == null ? "" : home.replace("http://", "")) + "."); show(false); return true; }
      try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { /* nothing opens it */ }
      return true;
    }
    @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
      if (!r.isForMainFrame()) return;
      broken = true;
      say("GrowDouble stopped answering at " + (home == null ? "" : home.replace("http://", "")) + ". Looking again…");
      find();
    }
    @Override public void onReceivedHttpAuthRequest(WebView v, final HttpAuthHandler h, final String host, String realm) {
      final String key = "pass:" + host, kept = prefs.getString(key, null);
      if (kept != null && h.useHttpAuthUsernamePassword() && !prefs.getBoolean("failed:" + host, false)) { prefs.edit().putBoolean("failed:" + host, true).apply(); h.proceed("growdouble", kept); return; }
      final EditText p = new EditText(MainActivity.this); p.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD); p.setHint("Passcode");
      FrameLayout f = new FrameLayout(MainActivity.this); f.setPadding(dp(20), dp(8), dp(20), 0); f.addView(p);
      new AlertDialog.Builder(MainActivity.this).setTitle("GrowDouble’s passcode")
          .setMessage(kept == null ? "The one chosen in GrowDouble’s Setup, under Other devices." : "That passcode didn’t work. Type it again.")
          .setView(f).setCancelable(false)
          .setPositiveButton("Open", new android.content.DialogInterface.OnClickListener() { @Override public void onClick(android.content.DialogInterface d, int w) { String s = p.getText().toString(); prefs.edit().putString(key, s).putBoolean("failed:" + host, false).apply(); h.proceed("growdouble", s); } })
          .setNegativeButton("Cancel", new android.content.DialogInterface.OnClickListener() { @Override public void onClick(android.content.DialogInterface d, int w) { h.cancel(); } }).show();
    }
    @Override public void onPageFinished(WebView v, String url) { Uri u = Uri.parse(url); if (u.getHost() != null) prefs.edit().putBoolean("failed:" + u.getHost(), false).apply(); }
  }
  private class Chrome extends WebChromeClient {
    @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
      if (picked != null) picked.onReceiveValue(null); picked = cb;
      try { startActivityForResult(p.createIntent(), FILES); } catch (Exception e) { picked = null; return false; }
      return true;
    }
  }
  @Override protected void onActivityResult(int req, int res, Intent data) {
    if (req == FILES && picked != null) { picked.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data)); picked = null; return; }
    super.onActivityResult(req, res, data);
  }
  /* backups, timelapses and climate files go to this phone's Downloads */
  private void download(String url, String disposition, String mime) {
    try {
      Uri u = Uri.parse(url); String name = URLUtil.guessFileName(url, disposition, mime);
      DownloadManager.Request r = new DownloadManager.Request(u).setTitle(name).setMimeType(mime)
          .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
          .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
      String pass = u.getHost() == null ? null : prefs.getString("pass:" + u.getHost(), null);
      if (pass != null) r.addRequestHeader("Authorization", "Basic " + Base64.encodeToString(("growdouble:" + pass).getBytes("UTF-8"), Base64.NO_WRAP));
      ((DownloadManager) getSystemService(DOWNLOAD_SERVICE)).enqueue(r);
      android.widget.Toast.makeText(this, "Downloading " + name, android.widget.Toast.LENGTH_SHORT).show();
    } catch (Exception e) { android.widget.Toast.makeText(this, "That download didn’t start.", android.widget.Toast.LENGTH_LONG).show(); }
  }

  /* Back walks back through GrowDouble's menus (each page and tab is a step in its history). At its first page, Back twice closes
     GD View. This app's own screen (switch phones, search the Wi-Fi) is in GrowDouble's Setup, so Back from it returns to GrowDouble. */
  @Override public void onBackPressed() {
    if (web.getVisibility() == View.VISIBLE) {
      if (web.canGoBack()) { web.goBack(); return; }
      long now = System.currentTimeMillis();
      if (now - backAt > 2500) { backAt = now; android.widget.Toast.makeText(this, "Press Back again to close GD View", android.widget.Toast.LENGTH_SHORT).show(); return; }
      super.onBackPressed(); return;
    }
    if (home != null && !broken) { show(true); return; }
    super.onBackPressed();
  }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override protected void onPause() { web.onPause(); super.onPause(); }
  @Override protected void onDestroy() { bg.shutdownNow(); web.destroy(); super.onDestroy(); }
}
