import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../data/repositories/auth_repository.dart';
import '../../../data/repositories/library_repository.dart';
import '../../../data/services/pulse_service.dart';
import '../../../domain/format.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';

// Bottom tabs, the party invitation card, and the once-per-launch syncs.
class AppShell extends StatefulWidget {
  const AppShell({super.key, required this.shell});
  final StatefulNavigationShell shell;

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      context.read<AuthRepository>().refreshMe();
      final moved = await context.read<LibraryRepository>().syncAiring();
      if (moved > 0 && mounted) {
        toast(context, moved == 1 ? 'A show you were waiting for has new episodes' : '$moved shows you were waiting for have new episodes');
      }
    });
  }

  void _go(int index) => widget.shell.goBranch(index, initialLocation: index == widget.shell.currentIndex);

  @override
  Widget build(BuildContext context) {
    final requests = context.select<PulseService, int>((p) => p.pulse?.incoming ?? 0);
    return Scaffold(
      body: Stack(children: [
        widget.shell,
        const Positioned(left: 12, right: 12, bottom: 12, child: _InviteCard()),
      ]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: widget.shell.currentIndex,
        onDestinationSelected: _go,
        destinations: [
          const NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home_rounded), label: 'Home'),
          const NavigationDestination(icon: Icon(Icons.grid_view_outlined), selectedIcon: Icon(Icons.grid_view_rounded), label: 'Library'),
          const NavigationDestination(icon: Icon(Icons.search_rounded), label: 'Discover'),
          NavigationDestination(
            icon: Badge(isLabelVisible: requests > 0, label: Text('$requests'), child: const Icon(Icons.people_outline_rounded)),
            selectedIcon: Badge(isLabelVisible: requests > 0, label: Text('$requests'), child: const Icon(Icons.people_rounded)),
            label: 'Friends',
          ),
        ],
      ),
    );
  }
}

// "Sam invited you to watch …", over any tab.
class _InviteCard extends StatelessWidget {
  const _InviteCard();

  @override
  Widget build(BuildContext context) {
    final pulse = context.watch<PulseService>();
    final invite = pulse.invites.firstOrNull;
    final c = context.colors;
    return AnimatedSwitcher(
      duration: const Duration(milliseconds: 260),
      transitionBuilder: (child, a) => SlideTransition(position: Tween(begin: const Offset(0, 0.4), end: Offset.zero).animate(a), child: FadeTransition(opacity: a, child: child)),
      child: invite == null
          ? const SizedBox.shrink()
          : Material(
              key: ValueKey(invite.partyId),
              color: c.ink700,
              elevation: 10,
              shadowColor: Colors.black54,
              borderRadius: BorderRadius.circular(18),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 12, 4, 12),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  SizedBox(width: 48, child: Artwork(path: invite.poster, title: invite.title, radius: 8, size: 'w154')),
                  const SizedBox(width: 12),
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Avatar(seed: invite.host.avatarSeed, size: 22),
                      const SizedBox(width: 8),
                      Expanded(child: Text.rich(
                        TextSpan(children: [
                          TextSpan(text: invite.host.username, style: TextStyle(fontWeight: FontWeight.w700, color: c.bone)),
                          const TextSpan(text: ' invited you'),
                        ]),
                        maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 13, color: c.boneMuted),
                      )),
                    ]),
                    const SizedBox(height: 6),
                    Text(invite.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                    if (invite.season > 0)
                      Text(displayEpisode('S${invite.season}E${invite.episode}'), style: TextStyle(fontSize: 13, color: c.boneDim, fontFeatures: tnum)),
                    const SizedBox(height: 8),
                    Row(children: [
                      FilledButton.icon(
                        style: FilledButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14)),
                        onPressed: () {
                          pulse.dismiss(invite.partyId);
                          context.push('/party/${invite.partyId}');
                        },
                        icon: const Icon(Icons.groups_rounded, size: 18),
                        label: const Text('Join'),
                      ),
                      const SizedBox(width: 8),
                      TextButton(onPressed: () => pulse.dismiss(invite.partyId), child: const Text('Not now')),
                    ]),
                  ])),
                  IconButton(onPressed: () => pulse.dismiss(invite.partyId), icon: const Icon(Icons.close_rounded, size: 20), tooltip: 'Dismiss'),
                ]),
              ),
            ),
    );
  }
}
