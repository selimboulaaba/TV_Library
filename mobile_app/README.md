# TV Library for Android (Flutter)

The phone version of TV Library: Home, Library, Discover, title pages, the
player, friends and their activity, watch parties (chat, synced playback,
voice and camera), and account settings. It talks to the same backend as the
website, so libraries, friends and parties are shared between phone and web.

## Build the app

You need Flutter (`flutter doctor` should show the Android toolchain) and
`front_library/.env` with `VITE_TOKEN_TMDB` (the TMDB token is read from there).

```powershell
cd mobile_app
.\build_apk.ps1 -ApiUrl https://your-backend.example.com
```

This writes `mobile_app/TV-Library.apk`. Copy it to the phone and open it to
install (allow installing from that source when Android asks).

`-ApiUrl` is the backend the app uses by default. It can be changed in the app
at any time: on the sign-in screen tap **Server**, or later **avatar → Server**.
The app checks that a TV Library backend answers at the address before saving
it. Plain `http://` addresses work too (a computer on the same Wi-Fi, for
example `http://192.168.1.20:3050` with the desktop app running).

For a quick debug build: `.\build_apk.ps1 -ApiUrl ... -DebugBuild`.

## Calls on strict networks

Voice and video connect phone-to-phone (and phone-to-browser) directly. If
calls never connect for someone on a strict network (some mobile carriers,
offices), add a TURN relay to `front_library/.env` and rebuild; both the
website and the app read the same keys:

```
VITE_TURN_URLS=turn:your.turn.host:3478
VITE_TURN_USERNAME=...
VITE_TURN_CREDENTIAL=...
```

## Notes

- Code layout: `lib/data` (API, TMDB, storage), `lib/domain` (models and text
  rules shared with the website), `lib/ui/features/*` (one folder per screen).
- The embedded players run in a WebView. Pop-up ads and redirects are blocked
  by the WebView (it opens no new windows and the page can't be navigated
  away); unlike the website there is no iframe sandbox, because the main
  players refuse to run sandboxed.
- Watch-party automatic sync (VidLink, VidFast, VidNest) needs the player to
  honour its autoplay parameter. If a player doesn't start by itself on a
  phone, that phone uses the manual flow for that server for a few days
  (jump to the spot, press play at zero) instead of reloading it repeatedly.
