package app.growdouble;

import java.util.Locale;

/**
 * Reads the broadcasts of a VIVOSUN AeroLab THB1S hygrometer. They need no pairing. After the company id the bytes are:
 * the device address reversed (6), battery millivolts (uint16), main temperature and humidity, cable probe temperature
 * and humidity (each int16, divided by 16, -1 when there is no probe), then seconds since power-up (uint32), all little-endian.
 * Layout from github.com/sormy/vivosun-thermo-hass (MIT).
 */
final class Thb1s {
  static final int[] COMPANIES = {0x0019, 0x8019}; /* 0x8019 follows a button press */
  final String mac;
  final double t, h, t2, h2;
  final boolean probe;
  final int mv;
  final long up;

  private Thb1s(String mac, double t, double h, boolean probe, double t2, double h2, int mv, long up) {
    this.mac = mac; this.t = t; this.h = h; this.probe = probe; this.t2 = t2; this.h2 = h2; this.mv = mv; this.up = up;
  }

  private static int u16(byte[] d, int i) { return (d[i] & 0xff) | (d[i + 1] & 0xff) << 8; }
  private static int s16(byte[] d, int i) { return (short) u16(d, i); }
  private static long u32(byte[] d, int i) { return (u16(d, i) | (long) u16(d, i + 2) << 16) & 0xffffffffL; }

  /** Null for anything that isn't a believable reading, since other makers' devices can use the same company id. */
  static Thb1s parse(byte[] d) {
    if (d == null || d.length < 20) return null;
    double t = s16(d, 8) / 16.0, h = s16(d, 10) / 16.0;
    if (t < -40 || t > 85 || h < 0 || h > 100) return null;
    int rt = s16(d, 12), rh = s16(d, 14);
    boolean probe = rt != -1 && rh != -1 && rt / 16.0 >= -40 && rt / 16.0 <= 85 && rh >= 0 && rh / 16.0 <= 100;
    String mac = String.format(Locale.ROOT, "%02X:%02X:%02X:%02X:%02X:%02X", d[5], d[4], d[3], d[2], d[1], d[0]);
    return new Thb1s(mac, t, h, probe, rt / 16.0, rh / 16.0, u16(d, 6), u32(d, 16));
  }

  /** The newer of the two broadcasts the device keeps sending. */
  static Thb1s newest(Thb1s a, Thb1s b) { return a == null ? b : b == null ? a : b.up > a.up ? b : a; }

  String json(String address, int rssi, String name) {
    StringBuilder s = new StringBuilder(160).append("{\"id\":\"").append(address).append("\",\"t\":").append(t).append(",\"h\":").append(h);
    if (probe) s.append(",\"t2\":").append(t2).append(",\"h2\":").append(h2);
    s.append(",\"mv\":").append(mv).append(",\"rssi\":").append(rssi);
    if (name != null) s.append(",\"name\":\"").append(name.replaceAll("[^\\w .-]", "")).append('"');
    return s.append('}').toString();
  }
}
