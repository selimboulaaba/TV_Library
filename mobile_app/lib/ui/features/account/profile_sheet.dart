import 'dart:math';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../data/repositories/auth_repository.dart';
import '../../../data/services/session_store.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'server_sheet.dart';

// The avatar in each tab's header: opens the profile sheet.
class ProfileButton extends StatelessWidget {
  const ProfileButton({super.key});
  @override
  Widget build(BuildContext context) {
    final seed = context.select<SessionStore, String>((s) => s.avatarSeed);
    return IconButton(
      tooltip: 'Profile',
      onPressed: () => showModalBottomSheet(context: context, isScrollControlled: true, builder: (_) => const _ProfileSheet()),
      icon: Avatar(seed: seed, size: 34),
    );
  }
}

class _ProfileSheet extends StatefulWidget {
  const _ProfileSheet();
  @override
  State<_ProfileSheet> createState() => _ProfileSheetState();
}

class _ProfileSheetState extends State<_ProfileSheet> {
  final _rand = Random();
  late List<String> _options = _fresh();
  List<String> _fresh() => List.generate(7, (_) => _rand.nextInt(1 << 31).toRadixString(36));

  Future<void> _choose(String seed) async {
    final session = context.read<SessionStore>();
    if (seed == session.avatarSeed) return;
    final ok = await context.read<AuthRepository>().saveAvatar(seed);
    if (mounted) toast(context, ok ? 'New avatar saved' : "Your avatar couldn't be saved. Try again.", error: !ok);
  }

  @override
  Widget build(BuildContext context) {
    final session = context.watch<SessionStore>();
    final c = context.colors;
    final seeds = [session.avatarSeed, ..._options];
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            Avatar(seed: session.avatarSeed, size: 56),
            const SizedBox(width: 14),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(session.username, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 17)),
              Text('Pick a new avatar', style: TextStyle(color: c.boneDim, fontSize: 13)),
            ])),
          ]),
          const SizedBox(height: 16),
          LayoutBuilder(builder: (context, box) {
            final size = (box.maxWidth - 3 * 12) / 4;
            return Wrap(spacing: 12, runSpacing: 12, children: [
              for (final seed in seeds)
                Semantics(
                  button: true,
                  selected: seed == session.avatarSeed,
                  label: seed == session.avatarSeed ? 'Current avatar' : 'Avatar option',
                  child: InkWell(
                    customBorder: const CircleBorder(),
                    onTap: () => _choose(seed),
                    child: Container(
                      padding: const EdgeInsets.all(3),
                      decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: seed == session.avatarSeed ? c.marquee : Colors.transparent, width: 2.5)),
                      child: Avatar(seed: seed, size: size - 11),
                    ),
                  ),
                ),
            ]);
          }),
          Align(
            alignment: Alignment.centerRight,
            child: TextButton.icon(onPressed: () => setState(() => _options = _fresh()), icon: const Icon(Icons.refresh_rounded, size: 18), label: const Text('Shuffle')),
          ),
          const Divider(),
          const SizedBox(height: 8),
          Label('Theme', padding: const EdgeInsets.only(bottom: 8, left: 4)),
          SegmentedButton<ThemeMode>(
            segments: const [
              ButtonSegment(value: ThemeMode.system, label: Text('System'), icon: Icon(Icons.brightness_auto_outlined)),
              ButtonSegment(value: ThemeMode.light, label: Text('Light'), icon: Icon(Icons.light_mode_outlined)),
              ButtonSegment(value: ThemeMode.dark, label: Text('Dark'), icon: Icon(Icons.dark_mode_outlined)),
            ],
            selected: {session.themeMode},
            onSelectionChanged: (s) => session.setThemeMode(s.first),
            showSelectedIcon: false,
          ),
          const SizedBox(height: 12),
          ListTile(
            contentPadding: const EdgeInsets.symmetric(horizontal: 4),
            leading: const Icon(Icons.manage_accounts_outlined),
            title: const Text('Username and password'),
            onTap: () {
              Navigator.pop(context);
              context.push('/account');
            },
          ),
          ListTile(
            contentPadding: const EdgeInsets.symmetric(horizontal: 4),
            leading: const Icon(Icons.dns_outlined),
            title: const Text('Server'),
            subtitle: Text(Uri.tryParse(session.apiUrl)?.host ?? session.apiUrl, maxLines: 1, overflow: TextOverflow.ellipsis),
            onTap: () => showServerSheet(context),
          ),
          ListTile(
            contentPadding: const EdgeInsets.symmetric(horizontal: 4),
            leading: Icon(Icons.logout_rounded, color: c.danger),
            title: Text('Sign out', style: TextStyle(color: c.danger)),
            onTap: () {
              Navigator.pop(context);
              session.signOut();
            },
          ),
        ]),
      ),
    );
  }
}
