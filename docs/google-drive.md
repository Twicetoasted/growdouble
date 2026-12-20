# Copying photos to Google Drive

GrowDouble uses [rclone](https://rclone.org), a free tool. You sign in to Google in your browser. GrowDouble never sees your Google password. This works in Termux and on a computer, not in the Android app yet.

## 1. Make your own Google client ID (once, about 10 minutes)

1. Open https://console.cloud.google.com and make a new project.
2. Search for **Google Drive API** and press Enable.
3. Set up the OAuth consent screen: choose External, give it a name, and add your own email.
4. Publish the app to production. Otherwise the sign-in stops working after 7 days.
5. Under Credentials, create an **OAuth client ID** of the type **Desktop app**. Copy the ID and the secret.

Treat the secret like a password. Don't put it in GitHub or in a chat.

## 2. Connect rclone

```
pkg install -y rclone
rclone config create gdrive drive scope=drive.file client_id=YOUR_ID client_secret=YOUR_SECRET
```

Your browser opens so you can sign in. With `drive.file`, rclone can only see files it made itself.

## 3. Turn it on

In GrowDouble's setup guide, step 8, press Check, then Upload photos. The camera page shows whether each photo has reached Drive.

Deleting a photo in GrowDouble does not delete its copy in Drive.
