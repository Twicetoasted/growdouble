package app.growdouble;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/** Starts GrowDouble again after the phone restarts or the app is updated. */
public class BootReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    String a = i == null ? null : i.getAction();
    if (!Intent.ACTION_BOOT_COMPLETED.equals(a) && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) return;
    try { ServerService.start(c); } catch (RuntimeException e) { Log.w("GrowDouble", "Could not start by itself", e); }
  }
}
