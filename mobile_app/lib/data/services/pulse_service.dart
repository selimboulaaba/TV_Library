import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../../domain/models.dart';
import '../repositories/social_repository.dart';
import 'session_store.dart';

// Friend requests, party invites and who's watching now, polled while the
// app is in the foreground. Drives the Friends badge and the invite card.
class PulseService extends ChangeNotifier with WidgetsBindingObserver {
  PulseService(this._social, this._session) {
    WidgetsBinding.instance.addObserver(this);
    _session.addListener(_onSession);
    _onSession();
  }

  final SocialRepository _social;
  final SessionStore _session;
  Timer? _timer;
  bool _busy = false;
  bool _foreground = true;
  final Set<String> _dismissed = {};

  Pulse? pulse;
  String? currentPartyId; // the party screen open right now, if any

  List<PartyInvite> get invites =>
      (pulse?.invites ?? []).where((i) => !_dismissed.contains(i.partyId) && i.partyId != currentPartyId).toList();

  void dismiss(String partyId) {
    _dismissed.add(partyId);
    notifyListeners();
  }

  void setCurrentParty(String? id) {
    currentPartyId = id;
    notifyListeners();
  }

  void _onSession() {
    _timer?.cancel();
    pulse = null;
    if (_session.signedIn) {
      refresh();
      _timer = Timer.periodic(const Duration(seconds: 15), (_) {
        if (_foreground) refresh();
      });
    }
    notifyListeners();
  }

  Future<void> refresh() async {
    if (_busy || !_session.signedIn) return;
    _busy = true;
    try {
      pulse = await _social.pulse();
      notifyListeners();
    } catch (_) {/* offline: keep the last one */}
    _busy = false;
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    if (_foreground) refresh();
  }

  @override
  void dispose() {
    _timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    _session.removeListener(_onSession);
    super.dispose();
  }
}
