package app.growdouble.view;

import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.util.Base64;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.DateFormat;
import java.util.Date;

/**
 * The Home Screen widget: temperature, humidity and VPD in each area with a hygrometer, from GrowDouble's /api/glance,
 * with a dot for whether the air is in its target. Tapping it opens GD View; the ↻ refreshes it.
 * The last answer is kept, so away from home it shows the latest it had, with its time.
 */
public class GlanceWidget extends AppWidgetProvider {
  static final String REFRESH = "app.growdouble.view.REFRESH";
  private static final int JOB = 1;

  @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { schedule(c); refresh(c, goAsync()); }
  @Override public void onEnabled(Context c) { schedule(c); }
  @Override public void onDisabled(Context c) { JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE); if (js != null) js.cancel(JOB); }
  @Override public void onReceive(Context c, Intent i) {
    if (REFRESH.equals(i.getAction())) { draw(c, null, "Updating…"); refresh(c, goAsync()); return; }
    super.onReceive(c, i);
  }

  /* every 15 minutes, which is as often as Android allows, and only with a network */
  static void schedule(Context c) {
    JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE); if (js == null) return;
    for (JobInfo j : js.getAllPendingJobs()) if (j.getId() == JOB) return;
    js.schedule(new JobInfo.Builder(JOB, new ComponentName(c, GlanceJob.class)).setPeriodic(15 * 60000L).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(false).build());
  }
  static boolean any(Context c) { int[] ids = AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, GlanceWidget.class)); return ids != null && ids.length > 0; }

  /** Fetches and draws, off the main thread. done is finished afterwards, if given. */
  static void refresh(final Context c, final PendingResult done) {
    new Thread(new Runnable() { @Override public void run() {
      String note = null; JSONObject j = null;
      try { j = fetch(c); c.getSharedPreferences("view", Context.MODE_PRIVATE).edit().putString("glance", j.toString()).apply(); }
      catch (Exception e) { note = e.getMessage(); }
      draw(c, j, note);
      if (done != null) done.finish();
    } }).start();
  }
  static JSONObject fetch(Context c) throws Exception {
    SharedPreferences p = c.getSharedPreferences("view", Context.MODE_PRIVATE);
    String home = p.getString("home", null); if (home == null) throw new Exception("Open GD View once to find GrowDouble.");
    HttpURLConnection h = (HttpURLConnection) new URL(home + "/api/glance").openConnection();
    h.setConnectTimeout(4000); h.setReadTimeout(8000);
    String host = Uri.parse(home).getHost(), pass = host == null ? null : p.getString("pass:" + host, null);
    if (pass != null) h.setRequestProperty("Authorization", "Basic " + Base64.encodeToString(("growdouble:" + pass).getBytes("UTF-8"), Base64.NO_WRAP));
    try {
      int code = h.getResponseCode();
      if (code == 401) throw new Exception("Open GD View and type GrowDouble’s passcode.");
      if (code != 200) throw new Exception("GrowDouble answered " + code + ". Update it to 2.27 or later.");
      InputStream in = h.getInputStream(); ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n; while ((n = in.read(buf)) > 0) b.write(buf, 0, n); in.close();
      return new JSONObject(b.toString("UTF-8"));
    } catch (java.io.IOException e) { throw new Exception("Can’t reach GrowDouble. Be on your home Wi-Fi, or set up access from away."); }
    finally { h.disconnect(); }
  }

  private static int color(String st) {
    if ("good".equals(st)) return Color.parseColor("#2e7d32");
    if ("warn".equals(st)) return Color.parseColor("#b26a00");
    if ("bad".equals(st)) return Color.parseColor("#c62828");
    return Color.parseColor("#8a8f7a");
  }
  /** Draws the newest answer, or the kept one with the problem underneath. */
  static void draw(Context c, JSONObject j, String note) {
    AppWidgetManager m = AppWidgetManager.getInstance(c); int[] ids = m.getAppWidgetIds(new ComponentName(c, GlanceWidget.class)); if (ids == null || ids.length == 0) return;
    if (j == null) { try { String s = c.getSharedPreferences("view", Context.MODE_PRIVATE).getString("glance", null); if (s != null) j = new JSONObject(s); } catch (Exception e) { j = null; } }
    RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
    v.removeAllViews(R.id.w_rows);
    String foot = note;
    if (j != null) {
      JSONArray pl = j.optJSONArray("places"); String u = j.optString("unit", "F"); int shown = 0, n = pl == null ? 0 : pl.length();
      for (int i = 0; i < n && shown < 4; i++, shown++) {
        JSONObject q = pl.optJSONObject(i); if (q == null) continue;
        RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.widget_row);
        r.setTextColor(R.id.r_dot, color(q.optString("st")));
        r.setTextViewText(R.id.r_name, q.optString("name"));
        r.setTextViewText(R.id.r_vals, q.optInt("t") + "°" + u + "  " + q.optInt("h") + "%  " + String.format(java.util.Locale.US, "%.2f", q.optDouble("vpd")) + " kPa");
        v.addView(R.id.w_rows, r);
      }
      if (n == 0) foot = (note == null ? "" : note + " ") + "No hygrometers in GrowDouble yet.";
      else if (n > 4) foot = (note == null ? "" : note + " ") + "And " + (n - 4) + " more in the app.";
      int a = j.optInt("alerts", 0); v.setTextViewText(R.id.w_alerts, a > 0 ? a + " to check" : "");
      String when = DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(j.optLong("at", System.currentTimeMillis())));
      v.setTextViewText(R.id.w_title, "GrowDouble  ·  " + when);
    } else v.setTextViewText(R.id.w_alerts, "");
    v.setTextViewText(R.id.w_note, foot == null ? "" : foot);
    int fl = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
    v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), fl));
    v.setOnClickPendingIntent(R.id.w_refresh, PendingIntent.getBroadcast(c, 1, new Intent(c, GlanceWidget.class).setAction(REFRESH), fl));
    m.updateAppWidget(ids, v);
  }
}
