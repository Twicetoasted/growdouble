package app.growdouble;

import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;
import java.io.File;
import java.util.TimeZone;

/** Runs this app's own copy of GrowDouble in Node, in a process of its own. ServerService starts it when no copy is running. */
public class NodeService extends Service {
  private boolean started;
  @Override public IBinder onBind(Intent i) { return null; }
  @Override public int onStartCommand(Intent i, int flags, int id) {
    /* Android asks for this on every start. A quiet notification of its own, so it doesn't take the listening service's away when this process ends. */
    try { if (Build.VERSION.SDK_INT >= 34) startForeground(2, ServerService.serverCard(this), 1 << 30); else startForeground(2, ServerService.serverCard(this)); }
    catch (RuntimeException e) { ServerService.note(ServerService.log(this), "GrowDouble's server runs without its own notification: " + e); }
    if (!started) { started = true; new Thread(null, new Runnable() { @Override public void run() { serve(); } }, "node", 4 << 20).start(); }
    return START_NOT_STICKY;
  }
  @Override public void onDestroy() { android.os.Process.killProcess(android.os.Process.myPid()); }

  private void serve() {
    File files = getFilesDir(), app = new File(files, "app"), libs = new File(files, "fflib"), log = ServerService.log(this);
    try {
      if (log.length() > 1000000) log.delete();
      ServerService.note(log, "Starting GrowDouble on Android " + Build.VERSION.RELEASE + ", " + Build.MANUFACTURER + " " + Build.MODEL + ", " + Build.SUPPORTED_ABIS[0] + ", " + (android.system.Os.sysconf(android.system.OsConstants._SC_PAGESIZE) / 1024) + " KB memory pages");
      String mark = getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime + "";
      File done = new File(files, "unpacked");
      if (!mark.equals(ServerService.read(done))) {
        done.delete(); ServerService.wipe(app); ServerService.wipe(libs);
        ServerService.unzip(this, "app.zip", app); ServerService.unzip(this, "fflib.zip", libs);
        ServerService.write(done, mark);
        ServerService.note(log, "Unpacked the app's files");
      }
      String nat = getApplicationInfo().nativeLibraryDir;
      System.loadLibrary("c++_shared"); System.loadLibrary("node"); System.loadLibrary("growdouble");
      ServerService.note(log, "Node is loaded, starting the server");
      int code = ServerService.run(new String[] {"node", new File(app, "lib/apk-boot.js").getPath()}, new String[] {
          "HOME", files.getPath(), "TMPDIR", getCacheDir().getPath(), "GROWDOUBLE_DATA", new File(files, "growdouble-data").getPath(),
          "GROWDOUBLE_HOST", "apk", "PORT", "" + ServerService.PORT, "TZ", TimeZone.getDefault().getID(),
          "FFMPEG", nat + "/libffmpeg.so", "RCLONE", nat + "/librclone.so", "LD_LIBRARY_PATH", libs.getPath()}, log.getPath());
      ServerService.note(log, "The server stopped with code " + code);
    } catch (Throwable e) {
      Log.e("GrowDouble", "The server could not start", e);
      java.io.StringWriter sw = new java.io.StringWriter(); e.printStackTrace(new java.io.PrintWriter(sw)); ServerService.note(log, "The server could not start: " + sw);
    }
    /* Node can only start once in a process, so end this one. The listening service starts a fresh one when needed. */
    android.os.Process.killProcess(android.os.Process.myPid());
  }

}
