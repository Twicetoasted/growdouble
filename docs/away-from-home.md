# Open GrowDouble away from home

GrowDouble normally only answers on your home Wi-Fi. To open it from anywhere, run a **tunnel app** on the phone that runs GrowDouble. The tunnel gives that phone a public `https://` address, so the phone you view it on (with GD View or a browser) needs nothing extra.

This guide uses **Tailscale Funnel** through **TailSocks**, an unofficial, open-source Tailscale app for Android that can run Funnel. Any tunnel that forwards to a local address works the same way.

## How it stays safe

- The tunnel connects to its own port, **8792** in the app (**8793** for the Termux version), which opens only inside the phone that runs GrowDouble.
- Everything that arrives through it needs your **passcode**, every time. GrowDouble never treats it as the phone itself.
- From away, you can't bring in a backup, change Wi-Fi access or access from away, or move GrowDouble. Do those on the phone itself.
- The address is public, so anyone who finds it reaches the passcode prompt. Use a long passcode you don't use anywhere else. After 20 wrong tries in 10 minutes, GrowDouble stops checking new passcodes for a while. Devices already signed in keep working.
- Funnel addresses are `https://`, so the passcode and your garden travel encrypted.

## 1. Turn it on in GrowDouble

On the phone that runs GrowDouble:

1. Open **Cameras → Settings**.
2. Set a **passcode** of 8 characters or more, if you haven't already.
3. Tick **Open GrowDouble from away, through a tunnel app on this phone**.
4. Leave the web address empty for now. You'll fill it in at step 4.
5. Tap **Save settings**. The note under the box shows the address the tunnel must send to: `http://127.0.0.1:8792`.

## 2. Set up your tailnet (once, on a computer or in a browser)

1. Make a free Tailscale account at tailscale.com, if you don't have one.
2. In the Tailscale admin console, open **DNS**. Turn on **MagicDNS**, then turn on **HTTPS Certificates**. Funnel needs both.
3. Open **Access controls**. Make sure the policy lets your devices use Funnel. If it has no `nodeAttrs` section with `funnel`, add one:

   ```json
   "nodeAttrs": [
     {"target": ["autogroup:member"], "attr": ["funnel"]}
   ]
   ```

## 3. Install TailSocks on the phone that runs GrowDouble

1. Install **TailSocks** from F-Droid (package `io.github.bropines.tailscaled`) or from its GitHub releases (`github.com/bropines/tailsocks`).
2. Open it and sign in with your Tailscale account. TailSocks doesn't need Android's VPN slot, so leave it in its default mode.
3. Keep it running:
   - In Android's **Settings → Apps → TailSocks → Battery**, choose **Unrestricted**.
   - If TailSocks offers to start when the phone starts, turn that on.
4. Optional but tidy: in the admin console, open **Machines**, find this phone, and rename it **growdouble**. Its public address becomes `growdouble.<your-tailnet>.ts.net`.

## 4. Point Funnel at GrowDouble

In TailSocks:

1. Open the **Serve** screen and tap **+**.
2. Choose **a local service**.
3. Target: `127.0.0.1:8792`. Port on this node: **443**.
4. Turn on **Public internet (Funnel)**. If it won't turn on, TailSocks says why. It's usually step 2 above.
5. Leave the scope as **this device** and tap **Add**.
6. The card shows the public address. Use its menu to copy the link.

Back in GrowDouble's **Cameras → Settings**, paste the name only (like `growdouble.tail1234.ts.net`, without `https://`) into the web address box, and tap **Save settings**. GrowDouble then answers only to that name through the tunnel, and ntfy notifications open it there.

## 5. Open it from anywhere

- **GD View 1.4:** open **Setup**, then **Switch phones or search my Wi-Fi**. Type the name, like `growdouble.tail1234.ts.net`, and enter your passcode. Any user name works. That one address works at home and away.
- **A browser:** open `https://growdouble.tail1234.ts.net`.

## If it doesn't open

- **"Not allowed":** the name in GrowDouble's settings doesn't match the tunnel's address. Fix it or clear it.
- **Nothing answers:** check that TailSocks is running and its Serve card shows something answering at `127.0.0.1:8792`. Also check that the box in GrowDouble's settings is ticked.
- **Funnel won't turn on:** check MagicDNS, HTTPS Certificates and the `funnel` policy (step 2).
- **To turn it off:** untick the box in GrowDouble's settings. Port 8792 closes right away. You can also remove the card in TailSocks.

## The other way: Tailscale on both phones

If you'd rather nothing be public, install the official Tailscale app on both phones instead, and open `http://100.x.y.z:8791` (the GrowDouble phone's Tailscale number) in GD View. That needs **Open GrowDouble from other devices on my Wi-Fi** turned on, and no tunnel.
