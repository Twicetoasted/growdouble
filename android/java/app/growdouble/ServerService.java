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
 * Keeps GrowDouble's server running. It has its own process, so if Node stops, Android starts a fresh one
 * and the screens stay open.
 */
public class ServerService extends Service {
  static final int PORT = 8791; /* one above the Termux version, so both can run on one phone */
  private static final String STOP = "app.growdouble.STOP", CHANNEL = "running";
  static final String BT = "app.growdouble.BT";
  private boolean started;
  private PowerManager.WakeLock awake;
  private WifiManager.WifiLock wifi;

  private static native int run(String[] args, String[] env, String log);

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
      stopForeground(true); stopSelf(); android.os.Process.killProcess(android.os.Process.myPid());
      return START_NOT_STICKY;
    }
    Hygro.kick(this); /* also when the screen asks again after Bluetooth was allowed */
    if (!started) { started = true; hold(); new Thread(null, new Runnable() { @Override public void run() { serve(); } }, "node", 4 << 20).start(); }
    return START_STICKY;
  }

  private void show() {
    NotificationManager m = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
    Notification.Builder b;
    if (Build.VERSION.SDK_INT >= 26) {
      m.createNotificationChannel(new NotificationChannel(CHANNEL, "GrowDouble is running", NotificationManager.IMPORTANCE_LOW));
      b = new Notification.Builder(this, CHANNEL);
    } else b = new Notification.Builder(this);
    PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
    PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, ServerService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
    Notification n = b.setSmallIcon(R.drawable.ic_note).setContentTitle("GrowDouble is running").setContentText("Photos are taken on schedule. Tap to open.")
        .setContentIntent(open).setOngoing(true).addAction(new Notification.Action.Builder(null, "Stop", stop).build()).build();
    /* 1 << 30 is FOREGROUND_SERVICE_TYPE_SPECIAL_USE, which exists from Android 14 */
    if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, 1 << 30); else startForeground(1, n);
  }

  private void hold() {
    awake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "growdouble:photos");
    awake.acquire();
    wifi = ((WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE)).createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "growdouble:photos");
    wifi.acquire();
  }

  private void serve() {
    File files = getFilesDir(), app = new File(files, "app"), libs = new File(files, "fflib"), log = log(this);
    try {
      if (log.length() > 1000000) log.delete();
      note(log, "Starting GrowDouble on Android " + Build.VERSION.RELEASE + ", " + Build.MANUFACTURER + " " + Build.MODEL + ", " + Build.SUPPORTED_ABIS[0]);
      String mark = getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime + "";
      File done = new File(files, "unpacked");
      if (!mark.equals(read(done))) {
        done.delete(); wipe(app); wipe(libs);
        unzip("app.zip", app); unzip("fflib.zip", libs);
        write(done, mark);
      }
      String nat = getApplicationInfo().nativeLibraryDir;
      System.loadLibrary("c++_shared"); System.loadLibrary("node"); System.loadLibrary("growdouble");
      int code = run(new String[] {"node", new File(app, "server.js").getPath()}, new String[] {
          "HOME", files.getPath(), "TMPDIR", getCacheDir().getPath(), "GROWDOUBLE_DATA", new File(files, "growdouble-data").getPath(),
          "GROWDOUBLE_HOST", "apk", "PORT", "" + PORT, "TZ", TimeZone.getDefault().getID(),
          "FFMPEG", nat + "/libffmpeg.so", "LD_LIBRARY_PATH", libs.getPath()}, log.getPath());
      note(log, "The server stopped with code " + code);
    } catch (Throwable e) {
      Log.e("GrowDouble", "The server could not start", e);
      try (PrintWriter w = new PrintWriter(new FileOutputStream(log, true))) { w.println("The server could not start:"); e.printStackTrace(w); } catch (IOException ignored) { /* nothing more to do */ }
    }
    /* wait a little, then let Android start a fresh process */
    try { Thread.sleep(10000); } catch (InterruptedException ignored) { /* carry on */ }
    android.os.Process.killProcess(android.os.Process.myPid());
  }

  private void unzip(String asset, File to) throws IOException {
    String root = to.getCanonicalPath() + File.separator; byte[] buf = new byte[1 << 16];
    try (ZipInputStream z = new ZipInputStream(getAssets().open(asset))) {
      for (ZipEntry e; (e = z.getNextEntry()) != null; ) {
        File f = new File(to, e.getName());
        if (!f.getCanonicalPath().startsWith(root)) throw new IOException("Unexpected file name " + e.getName());
        if (e.isDirectory()) { f.mkdirs(); continue; }
        f.getParentFile().mkdirs();
        try (OutputStream o = new FileOutputStream(f)) { for (int n; (n = z.read(buf)) > 0; ) o.write(buf, 0, n); }
      }
    }
  }
  private static void wipe(File f) { File[] l = f.listFiles(); if (l != null) for (File c : l) wipe(c); f.delete(); }
  private static void note(File log, String s) throws IOException { try (OutputStream o = new FileOutputStream(log, true)) { o.write((s + "\n").getBytes(StandardCharsets.UTF_8)); } }
  private static void write(File f, String s) throws IOException { try (OutputStream o = new FileOutputStream(f)) { o.write(s.getBytes(StandardCharsets.UTF_8)); } }
  static String read(File f) {
    if (!f.exists()) return "";
    try (InputStream i = new FileInputStream(f)) {
      long skip = Math.max(0, f.length() - 12000); while (skip > 0) { long n = i.skip(skip); if (n <= 0) break; skip -= n; }
      byte[] b = new byte[12000]; int n = 0; for (int k; n < b.length && (k = i.read(b, n, b.length - n)) > 0; ) n += k;
      return new String(b, 0, n, StandardCharsets.UTF_8);
    } catch (IOException e) { return ""; }
  }
}
