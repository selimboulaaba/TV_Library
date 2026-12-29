# Watch party: changes to mirror in the mobile app

The web/desktop app (`front_library/`) now has three new watch-party features.
**The backend has not changed.** There are no new endpoints or fields and no
socket. Everything still runs on the `POST /parties/:id/sync` heartbeat
(1 s), with `POST /parties/:id/control` for syncing. You can reuse the
existing mobile party code as-is and add the following on top.

Reference files in the web app:
- `front_library/src/pages/Watch.jsx`: the auto-start sync logic (search for `reloadAt`, `checkSync`) and the fullscreen layout (`theater`).
- `front_library/src/lib/call.js`: device selection (`capture`, `listDevices`, `switchDevice`).
- `front_library/src/lib/sources.js`: the `autoplay` parameter for each player.
- `front_library/src/components/party/PartyPanel.jsx`: `DeviceSettings`, `SyncBar`.

---

## 1. Choosing the microphone and camera

Users pick which microphone and camera the call uses instead of the system default.

- Add a settings (gear) button next to the call controls. It should show before joining and during the call. It opens two pickers:
  - **Microphone**, filtered to `audioinput`.
  - **Camera**, filtered to `videoinput`.
  - Both come from `navigator.mediaDevices.enumerateDevices()`. In Flutter that's `navigator.mediaDevices.enumerateDevices()` from `flutter_webrtc`.
- The first option of each picker is **"System default"** (empty id). On the web, drop the pseudo-devices with id `default` / `communications` from the mic list.
- Remember the choice on the device (web uses localStorage keys `call.mic` and `call.cam`; use SharedPreferences).
- **When joining**, pass `deviceId: {exact: id}` in the audio/video constraints. If that fails with OverconstrainedError, NotFoundError or NotReadableError (device unplugged, id changed), retry once without a deviceId, so the call never fails because of a stale choice.
- **Changing it mid-call:**
  1. Capture only the new track with `getUserMedia`.
  2. Copy `enabled` from the old track, so mute stays mute.
  3. For every peer connection, find the sender whose `track` is the old track and call `sender.replaceTrack(newTrack)`. No renegotiation is needed and nobody reconnects.
  4. Then stop the old track and update the local preview renderer.
- Device labels can be empty until permission has been granted. Show "Microphone 1", "Camera 1" and so on, with a note: "Device names show once you've joined the call and allowed access."
- Refresh the list on `devicechange` and after joining the call.
- On mobile, the camera list is usually front/back. That's fine; it's the same UI.

## 2. Automatic sync (everyone starts playing by themselves)

Before, a sync reloaded everyone's player at the shared spot and showed a countdown, and everyone had to press play at zero. Now, players that accept an autoplay URL parameter start on their own.

**Per-player autoplay parameter.** Add this to your sources table:

| source id | start param | autoplay param |
|---|---|---|
| vidlink | `startAt` | `autoplay=true` |
| vidfast | `startAt` | `autoPlay=true` |
| vidnest | `startAt` | `autoplay=true` |

Other sources have no autoplay. Keep the old behaviour for them: reload at the spot when the cue arrives, then a manual press at zero. Append both parameters with a proper URL builder (BingeAPI URLs already contain `?theme=dark`).

`autoStarts = source has autoplay && source resumes` (accepts startAt).

**The cue** is unchanged, from the heartbeat: `party.cue = {id, position, by}` plus `party.cueIn` (ms left, measured by the database clock). The local deadline is `firstSeenAt + cueIn`, recorded once per cue id (same as before).

**When a new cue id arrives and `autoStarts`:**
1. Show the countdown. The copy is "Everyone starts playing at zero", then "Starting everyone together" at 0.
2. At the deadline:
   - `sharedSpot() = cue.position + max(0, now - deadline) / 1000`
   - If this player is **already playing** (time advanced in the last 2.5 s) and its estimated current time is within **2.5 s** of `sharedSpot()`, do nothing. This is how the person who synced keeps playing without a jump.
   - Otherwise reload the player with `startAt = sharedSpot() + loadLead` and autoplay on.
     - `loadLead` is learnt per device and stored (web key `watch.loadLead`). It defaults to 3 s and is clamped between 0.5 and 15.
     - Use 0 instead of loadLead when `cue.position == 0`, so "restart together" really starts at 0:00.
3. After the reload, wait for the player's time to start advancing: two consecutive PLAYER_EVENT reports where the time grew by more than 0.1 s and less than 3 s. Then measure once:
   - `off = sharedSpot() - playerTime` (positive means behind).
   - `loadLead += off` (clamped). Skip this when position is 0.
   - If `|off| > 2.5`, reload again at `sharedSpot() + loadLead`. Do this at most **2 times** per cue, and only within **45 s** of the deadline.
4. If the player hasn't started within 12 s of the reload, show "Your browser didn't let the player start by itself. Press play and it catches up." Step 3 then corrects the position after they press play.

**"Sync everyone to me".** If you're currently playing, send `cue.position = myTime + 6` (6 s = the server's `CUE_LEAD_MS`). Everyone else lands where you'll be at the deadline, and your own player isn't reloaded. If paused, send `myTime`. "Restart together" sends `0`.

"Catch up" (jumping to a friend who's ahead) also reloads with autoplay, at `friendTime + loadLead`.

**Tell the user which servers sync automatically.** The web app does this in three places:
- **Server picker:** in a party, servers that auto-sync get a ⚡ (zap) icon. The legend reads "⚡ syncs automatically". A line under the picker explains the current server:
  - Auto: "In a party, {server} syncs automatically: when someone syncs, everyone's player jumps to the same spot and starts by itself."
  - Manual: "{server} has to be synced by hand: after a sync, everyone presses play when the countdown ends (and it can only restart from the beginning, if the server can't seek). Only VidLink, VidFast or VidNest sync automatically."
- **Sync bar (under the player):** a badge, green "⚡ Automatic sync" or amber "▶ Manual sync", with a sentence:
  - Auto: "Everyone's player jumps to the same spot and starts playing by itself after a short countdown. Nobody has to do anything."
  - Manual, server can seek: "{server} can't be started from here: everyone's player jumps to the same spot, then each person presses play when the countdown ends. Switch to VidLink, VidFast or VidNest for automatic sync."
  - Manual, server can't seek: "{server} can't jump to a time or start by itself, so syncing restarts everyone from the beginning and each person presses play at zero. Switch to … for automatic sync."
- **Fullscreen side panel:** the same badge with a short line ("Everyone starts by themselves." / "Everyone presses play at zero. VidLink, VidFast or VidNest sync automatically.").

**Flutter WebView specifics:**
- Android: `AndroidWebViewController.setMediaPlaybackRequiresUserGesture(false)`, or autoplay with sound will be refused.
- iOS (if ever): `WKWebViewConfiguration.mediaTypesRequiringUserActionForPlayback = []` and `allowsInlineMediaPlayback = true`.
- If the player HTML is wrapped in an iframe (`player_view.dart` loads HTML with a baseUrl), the iframe needs `allow="autoplay; fullscreen; encrypted-media"`.

## 3. Fullscreen with the call and chat on the side

- Add a "Fullscreen" button for watch parties. It opens a layout that fills the screen:
  - **The player on the left**, filling the remaining space (no 16:9 box; the player letterboxes itself).
  - **A side panel on the right**, about 340–380 px wide, at most 45 % of the width. It holds, top to bottom:
    1. A header with the title · episode, a "hide panel" button and an "exit fullscreen" button.
    2. Compact sync buttons ("Sync everyone to me", "Restart together").
    3. Call tiles in a 2-column grid, scrolling, at most 40 % of the panel height.
    4. Call controls (mute, camera, device settings gear, leave).
    5. The chat, filling the rest.
- **The panel can be hidden.** Then the player takes the full width, and two small floating round buttons sit at the right edge, vertically centred: "show call and chat" and "exit fullscreen". Remember shown/hidden on the device (web key `party.side`).
- The countdown and the "press play" hint stay over the player in this mode.
- **Important:** don't recreate the player WebView when entering or leaving fullscreen, or the video restarts. Keep the same widget in the tree (e.g. a GlobalKey, or one layout whose constraints change) and only re-parent or resize it.
- On a phone, lock to landscape and hide the system UI (`SystemChrome.setPreferredOrientations([landscapeLeft, landscapeRight])`, `SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky)`). Restore both on exit and on the back button.
- Voices must keep playing exactly once whether the tiles are shown or not. On the web, the audio was moved out of the tiles into a single always-mounted component. With flutter_webrtc, remote audio plays from the peer connection regardless of renderers, so just make sure you don't create a second renderer or connection for the same stream.

## Backend

Nothing to change. If the mobile app points at a Vercel-hosted backend, it talks to the same MongoDB Atlas database as the desktop app's local backend. Parties work across both, because the cue timing uses the database clock (`$$NOW`) and not the server's.
