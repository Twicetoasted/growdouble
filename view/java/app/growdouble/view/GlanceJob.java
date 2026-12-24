package app.growdouble.view;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** Refreshes the Home Screen widget every 15 minutes. */
public class GlanceJob extends JobService {
  @Override public boolean onStartJob(final JobParameters p) {
    if (!GlanceWidget.any(this)) return false;
    new Thread(new Runnable() { @Override public void run() {
      String note = null; org.json.JSONObject j = null;
      try { j = GlanceWidget.fetch(GlanceJob.this); getSharedPreferences("view", MODE_PRIVATE).edit().putString("glance", j.toString()).apply(); } catch (Exception e) { note = e.getMessage(); }
      GlanceWidget.draw(GlanceJob.this, j, note); jobFinished(p, false);
    } }).start();
    return true;
  }
  @Override public boolean onStopJob(JobParameters p) { return true; }
}
