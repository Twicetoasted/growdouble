package app.growdouble;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanRecord;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Listens for hygrometer broadcasts and passes a reading per device about once a minute to every copy of GrowDouble on
 * this phone: the one inside this app, and the one in Termux if it is running. It only listens, it never connects.
 */
final class Hygro {
  /** Where readings go: this app's own server, and the Termux version's usual number. */
  static final int[] PORTS = {ServerService.PORT, 8790};
  /* a reading per device about once a minute; a check every 30 seconds; listening starts over after 3 quiet minutes,
     and every 15 minutes anyway, because some phones stop a long scan without saying so */
  private static final long EVERY = 60000, TICK = 30000, QUIET = 3 * 60000, RESTART = 15 * 60000;
  private static Hygro one;
  private final Context app;
  private final Handler loop = new Handler(Looper.getMainLooper());
  private final ExecutorService post = Executors.newSingleThreadExecutor();
  private final Map<String, Long> sent = new HashMap<>();
  private BluetoothLeScanner scanner;
  private long since, heard;
  private int restarts, error;
  private boolean fast;

  private Hygro(Context c) { app = c.getApplicationContext(); }

  /** Starts listening if it can, and keeps checking every minute in case Bluetooth or the permission changes. */
  static synchronized void kick(Context c) {
    if (one == null) { one = new Hygro(c); one.tick(); }
    else if (one.scanner == null) try { one.start(); } catch (RuntimeException e) { Log.w("GrowDouble", "Bluetooth listening failed", e); }
  }

  /** What the screens show: ok, ask (needs permission), off (Bluetooth off), loc (Location off on Android 11 and older) or none. */
  static String state(Context c) {
    BluetoothManager m = (BluetoothManager) c.getSystemService(Context.BLUETOOTH_SERVICE);
    BluetoothAdapter a = m == null ? null : m.getAdapter();
    if (a == null || !c.getPackageManager().hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE)) return "none";
    if (!allowed(c)) return "ask";
    if (!a.isEnabled()) return "off";
    if (Build.VERSION.SDK_INT < 31 && Build.VERSION.SDK_INT >= 28) {
      LocationManager l = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
      if (l != null && !l.isLocationEnabled()) return "loc";
    }
    return "ok";
  }
  static boolean allowed(Context c) {
    String p = Build.VERSION.SDK_INT >= 31 ? "android.permission.BLUETOOTH_SCAN" : Manifest.permission.ACCESS_FINE_LOCATION;
    return c.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED;
  }

  private void tick() {
    long now = System.currentTimeMillis();
    try {
      if (scanner == null) start();
      else if (charging() != fast) restart(); /* plugged in or out: listen faster or slower */
      else if (now - Math.max(heard, since) > QUIET) { restarts++; restart(); }
      else if (now - since > RESTART) restart();
    } catch (RuntimeException e) { Log.w("GrowDouble", "Bluetooth listening failed", e); scanner = null; }
    report();
    loop.postDelayed(new Runnable() { @Override public void run() { tick(); } }, TICK);
  }

  private void restart() { stop(); try { start(); } catch (RuntimeException e) { Log.w("GrowDouble", "Bluetooth listening failed", e); } }

  private boolean charging() {
    BatteryManager b = (BatteryManager) app.getSystemService(Context.BATTERY_SERVICE);
    return b != null && b.isCharging();
  }

  /** Tells the screens whether it is listening and when it last heard anything, so a gap can be explained. */
  private void report() {
    final String body = "{\"state\":\"" + state(app) + "\",\"scanning\":" + (scanner != null) + ",\"fast\":" + fast + ",\"since\":" + since
      + ",\"heard\":" + heard + ",\"restarts\":" + restarts + ",\"error\":" + error + "}";
    post.execute(new Runnable() { @Override public void run() { for (int p : PORTS) send(p, "/api/listen", body); } });
  }

  private void start() {
    if (!"ok".equals(state(app))) return;
    BluetoothLeScanner s = ((BluetoothManager) app.getSystemService(Context.BLUETOOTH_SERVICE)).getAdapter().getBluetoothLeScanner();
    if (s == null) return;
    List<ScanFilter> f = new ArrayList<>();
    for (int id : Thb1s.COMPANIES) f.add(new ScanFilter.Builder().setManufacturerData(id, new byte[0]).build());
    fast = charging(); /* on the charger it can afford to listen almost all the time */
    s.startScan(f, new ScanSettings.Builder().setScanMode(fast ? ScanSettings.SCAN_MODE_LOW_LATENCY : ScanSettings.SCAN_MODE_BALANCED).build(), listener);
    scanner = s; since = System.currentTimeMillis(); error = 0;
  }

  private void stop() {
    if (scanner == null) return;
    try { scanner.stopScan(listener); } catch (RuntimeException e) { /* Bluetooth was turned off */ }
    scanner = null;
  }

  private final ScanCallback listener = new ScanCallback() {
    @Override public void onScanResult(int type, ScanResult r) { take(r); }
    @Override public void onBatchScanResults(List<ScanResult> l) { for (ScanResult r : l) take(r); }
    @Override public void onScanFailed(int code) { Log.w("GrowDouble", "Bluetooth scan failed: " + code); scanner = null; error = code; }
  };

  private void take(ScanResult r) {
    ScanRecord rec = r.getScanRecord(); if (rec == null) return;
    Thb1s best = null;
    for (int id : Thb1s.COMPANIES) best = Thb1s.newest(best, Thb1s.parse(rec.getManufacturerSpecificData(id)));
    if (best == null) return;
    String addr = r.getDevice().getAddress();
    long now = System.currentTimeMillis(); Long last = sent.get(addr); heard = now;
    if (last != null && now - last < EVERY - 5000) return;
    sent.put(addr, now);
    final String body = best.json(addr, r.getRssi(), rec.getDeviceName());
    post.execute(new Runnable() { @Override public void run() { for (int p : PORTS) send(p, "/api/sensor", body); } });
  }

  private static void send(int port, String path, String body) {
    HttpURLConnection c = null;
    try {
      c = (HttpURLConnection) new URL("http://127.0.0.1:" + port + path).openConnection();
      c.setConnectTimeout(1500); c.setReadTimeout(4000); c.setDoOutput(true); c.setRequestMethod("POST");
      c.setRequestProperty("content-type", "application/json"); c.setRequestProperty("x-growdouble", "1");
      byte[] b = body.getBytes(StandardCharsets.UTF_8);
      try (OutputStream o = c.getOutputStream()) { o.write(b); }
      c.getResponseCode();
    } catch (java.io.IOException e) { /* that copy isn't running, or is an older version */ }
    finally { if (c != null) c.disconnect(); }
  }
}
