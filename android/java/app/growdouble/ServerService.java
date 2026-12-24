package app.growdouble;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.util.TimeZone;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Keeps the app awake in the background and listens for hygrometers. It starts this app's own copy of GrowDouble
 * (NodeService, in a process of its own) only when no copy is running on the phone, for example in Termux,
 * and starts it again if it stops, waiting longer each time it fails.
 */
public class ServerService extends Service {
  static final int PORT = 8791; /* one above the Termux version, so both can run on one phone */
  private static final String STOP = "app.growdouble.STOP", CHANNEL = "running";
  static final String BT = "app.growdouble.BT";
  /* starts this app's own copy even while Termux's runs, for moving from Termux */
  static final String OWN = "app.growdouble.OWN";
  private boolean started;
  private PowerManager.WakeLock awake;
  private WifiManager.WifiLock wifi;

  /* Node's entry point. Its native name is tied to this class, but NodeService is the one that calls it. */
  static native int run(String[] args, String[] env, String log);

  static void start(Context c) { start(c, null); }
  static void start(Context c, String action) {
    Intent i = new Intent(c, ServerService.class).setAction(action);
    if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
  }
  static File log(Context c) { return new File(c.getFilesDir(), "growdouble.log"); }

  @Override public IBinder onBind(Intent i) { return null; }

  @Override public int onStartCommand(Intent i, int flags, int id) {
    show();
    if (i != null && STOP.equals(i.getAction())) {
      stopService(new Intent(this, NodeService.class));
      stopForeground(true); stopSelf(); android.os.Process.killProcess(android.os.Process.myPid());
      return START_NOT_STICKY;
    }
    Hygro.kick(this); /* also when the screen asks again after Bluetooth was allowed */
    if (!started) { started = true; hold(); exits(); watch.run(); }
    if (i != null && OWN.equals(i.getAction())) check.execute(new Runnable() { @Override public void run() { if (!answers(PORT)) startNode(); } });
    return START_STICKY;
  }

  private void show() {
    /* 1 << 30 is FOREGROUND_SERVICE_TYPE_SPECIAL_USE, which exists from Android 14 */
    if (Build.VERSION.SDK_INT >= 34) startForeground(1, card(this), 1 << 30); else startForeground(1, card(this));
  }
  /** The "GrowDouble is running" notification. */
  static Notification card(Context c) {
    NotificationManager m = (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE);
    Notification.Builder b;
    if (Build.VERSION.SDK_INT >= 26) {
      m.createNotificationChannel(new NotificationChannel(CHANNEL, "GrowDouble is running", NotificationManager.IMPORTANCE_LOW));
      b = new Notification.Builder(c, CHANNEL);
    } else b = new Notification.Builder(c);
    PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
    PendingIntent stop = PendingIntent.getService(c, 1, new Intent(c, ServerService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
    return b.setSmallIcon(R.drawable.ic_note).setContentTitle("GrowDouble is running").setContentText("Photos are taken on schedule. Tap to open.")
        .setContentIntent(open).setOngoing(true).addAction(new Notification.Action.Builder(null, "Stop", stop).build()).build();
  }

  /* every minute: if neither copy of GrowDouble answers, start this app's own, with a growing wait after each failure */
  private final android.os.Handler loop = new android.os.Handler(android.os.Looper.getMainLooper());
  private final java.util.concurrent.ExecutorService check = java.util.concurrent.Executors.newSingleThreadExecutor();
  private long next; private int fails;
  private final Runnable watch = new Runnable() { @Override public void run() {
    check.execute(new Runnable() { @Override public void run() {
      boolean termux = answers(8790), own = answers(PORT), now = System.currentTimeMillis() >= next;
      if (own) fails = 0;
      copyBackup();
      if (!termux && !own && now) {
        exits(); /* why the last copy ended, if Android says */
        if (fails > 0) note(log(ServerService.this), "GrowDouble isn't answering, so it is being started again (try " + (fails + 1) + ")");
        startNode();
        next = System.currentTimeMillis() + Math.min(30, 1L << Math.min(fails, 5)) * 60000; fails++;
      }
    } });
    loop.postDelayed(this, 60000);
  } };
  /* GrowDouble writes a backup of the records every day. When "Also keep a copy in Downloads" is on, it leaves a .to-downloads file,
     and this copies each new backup to Downloads/GrowDouble, where it survives the app being removed. The 14 newest are kept there. */
  private void copyBackup() {
    if (Build.VERSION.SDK_INT < 29) return;
    try {
      File dir = new File(getFilesDir(), "growdouble-data/backups"); if (!new File(dir, ".to-downloads").exists()) return;
      String[] names = dir.list(); if (names == null) return; String last = null;
      for (String n : names) if (n.matches("records-\\d{4}-\\d\\d-\\d\\d\\.json") && (last == null || n.compareTo(last) > 0)) last = n;
      if (last == null) return;
      android.content.SharedPreferences pr = getSharedPreferences("backup", MODE_PRIVATE); if (last.equals(pr.getString("copied", ""))) return;
      android.content.ContentResolver cr = getContentResolver();
      android.content.ContentValues v = new android.content.ContentValues();
      v.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, "growdouble-" + last); v.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "application/json");
      v.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS + "/GrowDouble");
      android.net.Uri u = cr.insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, v); if (u == null) return;
      InputStream in = new FileInputStream(new File(dir, last)); OutputStream out = cr.openOutputStream(u);
      try { byte[] b = new byte[65536]; int k; while ((k = in.read(b)) > 0) out.write(b, 0, k); } finally { in.close(); if (out != null) out.close(); }
      pr.edit().putString("copied", last).apply();
      android.database.Cursor c = cr.query(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, new String[] {android.provider.MediaStore.MediaColumns._ID},
          android.provider.MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + android.provider.MediaStore.MediaColumns.DISPLAY_NAME + " LIKE 'growdouble-records-%'",
          new String[] {android.os.Environment.DIRECTORY_DOWNLOADS + "/GrowDouble/"}, android.provider.MediaStore.MediaColumns.DISPLAY_NAME + " DESC");
      if (c != null) { try { int i = 0; while (c.moveToNext()) if (++i > 14) { try { cr.delete(android.content.ContentUris.withAppendedId(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, c.getLong(0)), null, null); } catch (RuntimeException e) { /* not ours any more */ } } } finally { c.close(); } }
    } catch (Exception e) { note(log(this), "Couldn't copy the daily backup to Downloads: " + e); }
  }
  /* As a foreground service, so Android doesn't pause or end Node's process while the phone sleeps. If Android refuses that, as a plain one. */
  private void startNode() {
    Intent i = new Intent(this, NodeService.class);
    try { if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i); return; }
    catch (RuntimeException e) { note(log(this), "GrowDouble couldn't start in the foreground, so it starts normally: " + e); }
    try { startService(i); } catch (RuntimeException e) { note(log(this), "Could not start GrowDouble: " + e); }
  }
  static boolean answers(int port) {
    java.net.HttpURLConnection c = null;
    try { c = (java.net.HttpURLConnection) new java.net.URL("http://127.0.0.1:" + port + "/about.json").openConnection(); c.setConnectTimeout(1500); c.setReadTimeout(4000); return c.getResponseCode() == 200; }
    catch (IOException e) { return false; } finally { if (c != null) c.disconnect(); }
  }

  /** Writes why Android ended the app's processes since last time, so a crash or a kill shows up in the log. */
  private synchronized void exits() {
    if (Build.VERSION.SDK_INT < 30) return;
    File seen = new File(getFilesDir(), "exits-seen"); long last = 0; try { last = Long.parseLong(read(seen).trim()); } catch (NumberFormatException e) { /* first time */ }
    long top = last;
    try {
      java.util.List<android.app.ApplicationExitInfo> l = ((android.app.ActivityManager) getSystemService(ACTIVITY_SERVICE)).getHistoricalProcessExitReasons(getPackageName(), 0, 12);
      for (int k = l.size() - 1; k >= 0; k--) {
        android.app.ApplicationExitInfo x = l.get(k); if (x.getTimestamp() <= last) continue; top = Math.max(top, x.getTimestamp());
        String when = new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss", java.util.Locale.ROOT).format(new java.util.Date(x.getTimestamp()));
        StringBuilder b = new StringBuilder("Android ended " + x.getProcessName() + " at " + when + ": " + why(x.getReason()) + ", status " + x.getStatus() + (x.getDescription() != null ? ", " + x.getDescription() : ""));
        if (x.getReason() == android.app.ApplicationExitInfo.REASON_CRASH_NATIVE) b.append("\n  where: ").append(trace(x));
        note(log(this), b.toString());
      }
      write(seen, "" + top);
    } catch (RuntimeException | IOException e) { note(log(this), "Could not read why the app stopped: " + e); }
  }
  private static String why(int r) {
    switch (r) {
      case 1: return "it exited by itself"; case 2: return "a signal ended it"; case 3: return "low memory"; case 4: return "a Java crash";
      case 5: return "a native crash"; case 6: return "it stopped responding"; case 7: return "it failed to start"; case 8: return "a permission changed";
      case 9: return "it used too many resources"; case 10: return "the user asked"; case 11: return "the user stopped it"; case 12: return "a dependency died";
      case 13: return "other"; case 14: return "it was frozen"; case 15: return "the package was updated"; case 16: return "the package state changed";
      default: return "reason " + r;
    }
  }
  /* the readable words in a native crash report: library and function names */
  private static String trace(android.app.ApplicationExitInfo x) {
    StringBuilder out = new StringBuilder(); StringBuilder w = new StringBuilder();
    try (InputStream in = x.getTraceInputStream()) {
      if (in == null) return "no details";
      byte[] buf = new byte[8192]; int total = 0;
      for (int n; (n = in.read(buf)) > 0 && total < 400000 && out.length() < 2500; total += n)
        for (int k = 0; k < n; k++) { int ch = buf[k] & 0xff;
          if (ch >= 32 && ch < 127) w.append((char) ch);
          else { if (w.length() >= 6 && (w.indexOf(".so") >= 0 || w.indexOf("_Z") >= 0 || w.indexOf("abort") >= 0 || w.indexOf("signal") >= 0 || w.indexOf("Abort") >= 0 || w.indexOf("FORTIFY") >= 0)) out.append(w).append(" | "); w.setLength(0); } }
    } catch (IOException | RuntimeException e) { return "could not read: " + e; }
    return out.length() == 0 ? "no details" : out.toString();
  }

  private void hold() {
    awake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "growdouble:photos");
    awake.acquire();
    wifi = ((WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE)).createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "growdouble:photos");
    wifi.acquire();
  }

  static void unzip(Context c, String asset, File to) throws IOException {
    String root = to.getCanonicalPath() + File.separator; byte[] buf = new byte[1 << 16];
    try (ZipInputStream z = new ZipInputStream(c.getAssets().open(asset))) {
      for (ZipEntry e; (e = z.getNextEntry()) != null; ) {
        File f = new File(to, e.getName());
        if (!f.getCanonicalPath().startsWith(root)) throw new IOException("Unexpected file name " + e.getName());
        if (e.isDirectory()) { f.mkdirs(); continue; }
        f.getParentFile().mkdirs();
        try (OutputStream o = new FileOutputStream(f)) { for (int n; (n = z.read(buf)) > 0; ) o.write(buf, 0, n); }
      }
    }
  }
  /** A quiet notification for the server's own process. Android needs one to keep that process running; it sits folded under the one above. */
  static Notification serverCard(Context c) {
    if (Build.VERSION.SDK_INT < 26) return card(c);
    NotificationManager m = (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE);
    m.createNotificationChannel(new NotificationChannel("server", "GrowDouble's server", NotificationManager.IMPORTANCE_MIN));
    PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
    return new Notification.Builder(c, "server").setSmallIcon(R.drawable.ic_note).setContentTitle("GrowDouble's server").setContentText("Serves the app's screens and photos.")
        .setContentIntent(open).setOngoing(true).build();
  }
  static void wipe(File f) { File[] l = f.listFiles(); if (l != null) for (File c : l) wipe(c); f.delete(); }
  /** Adds a line to the log, with the date and time. Both processes write to it. */
  static synchronized void note(File log, String s) {
    String t = new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss", java.util.Locale.ROOT).format(new java.util.Date());
    try (OutputStream o = new FileOutputStream(log, true)) { o.write((t + "  " + s + "\n").getBytes(StandardCharsets.UTF_8)); } catch (IOException e) { /* nothing more to do */ }
  }
  static void write(File f, String s) throws IOException { try (OutputStream o = new FileOutputStream(f)) { o.write(s.getBytes(StandardCharsets.UTF_8)); } }
  static String read(File f) {
    if (!f.exists()) return "";
    try (InputStream i = new FileInputStream(f)) {
      long skip = Math.max(0, f.length() - 12000); while (skip > 0) { long n = i.skip(skip); if (n <= 0) break; skip -= n; }
      byte[] b = new byte[12000]; int n = 0; for (int k; n < b.length && (k = i.read(b, n, b.length - n)) > 0; ) n += k;
      return new String(b, 0, n, StandardCharsets.UTF_8);
    } catch (IOException e) { return ""; }
  }
}
