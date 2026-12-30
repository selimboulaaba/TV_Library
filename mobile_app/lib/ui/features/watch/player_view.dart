import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import 'sources.dart';

// Sends commands to the player inside the current PlayerView (BingeAPI takes
// play, pause and seek by postMessage). Nothing is sent while no view is up.
class PlayerRemote {
  Future<void> Function(String js)? _run;

  void post(Map<String, dynamic> message) {
    final run = _run;
    if (run == null) return;
    final json = jsonEncode(message);
    run("(function(){var f=document.querySelector('iframe');if(f&&f.contentWindow)f.contentWindow.postMessage($json,'*');})()").catchError((_) {});
  }
}

// The embed player inside a small local page whose position messages are
// passed back to the app. Ads are kept out by the WebView itself: it opens no
// new windows, and the page refuses to be navigated away. (Unlike the
// website, no iframe sandbox: the main players refuse to run sandboxed.)
class PlayerView extends StatefulWidget {
  const PlayerView({super.key, required this.url, required this.onMessage, this.remote});
  final String url;
  final ValueChanged<PlayerMessage> onMessage;
  final PlayerRemote? remote;

  @override
  State<PlayerView> createState() => _PlayerViewState();
}

class _PlayerViewState extends State<PlayerView> {
  late final WebViewController _controller;
  static const _base = 'https://localhost/';
  Route<void>? _fullscreen;

  void _restoreOrientation() {
    SystemChrome.setPreferredOrientations([]);
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  }

  @override
  void initState() {
    super.initState();
    final params = WebViewPlatform.instance is AndroidWebViewPlatform
        ? AndroidWebViewControllerCreationParams()
        : const PlatformWebViewControllerCreationParams();
    _controller = WebViewController.fromPlatformCreationParams(params)
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Colors.black)
      ..addJavaScriptChannel('Player', onMessageReceived: (m) {
        final msg = readPlayerMessage(m.message);
        if (msg != null) widget.onMessage(msg);
      })
      ..setNavigationDelegate(NavigationDelegate(
        // The wrapper page never leaves; anything trying to take it over is an ad.
        onNavigationRequest: (req) => req.isMainFrame && req.url != _base && !req.url.startsWith('about:')
            ? NavigationDecision.prevent
            : NavigationDecision.navigate,
      ));
    final android = _controller.platform;
    if (android is AndroidWebViewController) {
      android.setMediaPlaybackRequiresUserGesture(false);
      // The player's own fullscreen button: show its video over everything, in landscape.
      android.setCustomWidgetCallbacks(
        onShowCustomWidget: (widget, onHidden) {
          SystemChrome.setPreferredOrientations([DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight]);
          SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
          final route = MaterialPageRoute<void>(
            fullscreenDialog: true,
            builder: (_) => PopScope(
              // Back button: tell the player, which then calls onHideCustomWidget.
              onPopInvokedWithResult: (didPop, _) {
                if (!didPop) return;
                _fullscreen = null;
                _restoreOrientation();
                onHidden();
              },
              child: Scaffold(backgroundColor: Colors.black, body: widget),
            ),
          );
          _fullscreen = route;
          Navigator.of(context, rootNavigator: true).push(route);
        },
        onHideCustomWidget: () {
          final route = _fullscreen;
          _fullscreen = null;
          _restoreOrientation();
          if (route != null && route.isActive) Navigator.of(context, rootNavigator: true).removeRoute(route);
        },
      );
    }
    widget.remote?._run = _controller.runJavaScript;
    _load();
  }

  @override
  void dispose() {
    if (widget.remote?._run == _controller.runJavaScript) widget.remote?._run = null;
    super.dispose();
  }

  @override
  void didUpdateWidget(PlayerView old) {
    super.didUpdateWidget(old);
    if (old.url != widget.url) _load();
  }

  void _load() {
    final src = const HtmlEscape(HtmlEscapeMode.attribute).convert(widget.url);
    _controller.loadHtmlString('''<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe{border:0;width:100%;height:100%;display:block}</style>
</head><body>
<iframe src="$src" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="origin"></iframe>
<script>
window.addEventListener('message', function (e) {
  try { Player.postMessage(typeof e.data === 'string' ? e.data : JSON.stringify(e.data)); } catch (_) {}
});
</script>
</body></html>''', baseUrl: _base);
  }

  @override
  Widget build(BuildContext context) => WebViewWidget(controller: _controller);
}
