import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../domain/format.dart';
import '../../../domain/models.dart';
import '../../core/theme.dart';
import '../../core/tiles.dart';
import '../../core/widgets.dart';

const _statusVerb = {
  'WATCHING': 'started watching',
  'COMPLETED': 'finished',
  'DROPPED': 'dropped',
  'WAITING': 'is waiting for more of',
  'TO_WATCH': 'wants to watch',
};

// One line of a friend's activity: who, what, which title, when.
class ActivityItem extends StatelessWidget {
  const ActivityItem({super.key, required this.item, this.showUser = true});
  final Activity item;
  final bool showUser;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final strong = TextStyle(fontWeight: FontWeight.w700, color: c.bone);
    final user = item.user;
    final status = TitleStatus.from(item.status);
    final fresh = item.kind == 'party' && item.partyId != null && item.createdAt != null && DateTime.now().difference(item.createdAt!) < const Duration(hours: 6);

    final spans = <InlineSpan>[
      if (showUser && user != null) TextSpan(text: '${user.username} ', style: strong),
      ...switch (item.kind) {
        'added' => [const TextSpan(text: 'added '), TextSpan(text: item.title, style: strong), const TextSpan(text: ' to '), TextSpan(text: status.label, style: TextStyle(color: c.bone))],
        'status' => [TextSpan(text: '${_statusVerb[item.status] ?? 'updated'} '), TextSpan(text: item.title, style: strong)],
        'progress' => [
            const TextSpan(text: 'watched '),
            TextSpan(
              text: item.fromAt.isNotEmpty && item.fromAt != item.pauseAt ? '${displayEpisode(item.fromAt)} to ${displayEpisode(item.pauseAt)}' : displayEpisode(item.pauseAt),
              style: TextStyle(color: c.bone, fontFeatures: tnum),
            ),
            const TextSpan(text: ' of '),
            TextSpan(text: item.title, style: strong),
          ],
        'party' => [
            const TextSpan(text: 'started a watch party for '),
            TextSpan(text: item.title, style: strong),
            if (item.pauseAt.isNotEmpty) TextSpan(text: ' · ${displayEpisode(item.pauseAt)}'),
          ],
        _ => [const TextSpan(text: 'updated '), TextSpan(text: item.title, style: strong)],
      },
    ];

    return InkWell(
      onTap: () => context.push(titlePath(item.type, item.tmdbId)),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (showUser && user != null) ...[
            GestureDetector(onTap: () => context.push('/user/${user.id}'), child: Avatar(seed: user.avatarSeed, size: 40)),
            const SizedBox(width: 12),
          ],
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text.rich(TextSpan(children: spans), style: TextStyle(fontSize: 14.5, height: 1.35, color: c.boneMuted)),
            const SizedBox(height: 4),
            Row(children: [
              item.kind == 'party'
                  ? Icon(Icons.groups_rounded, size: 14, color: c.accent)
                  : StatusMark(item.kind == 'progress' ? TitleStatus.watching : status, size: 14),
              const SizedBox(width: 6),
              Text(relativeTime(item.updatedAt ?? item.createdAt), style: TextStyle(fontSize: 12.5, color: c.boneDim)),
            ]),
            if (fresh) ...[
              const SizedBox(height: 8),
              FilledButton.icon(
                style: FilledButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14)),
                onPressed: () => context.push('/party/${item.partyId}'),
                icon: const Icon(Icons.groups_rounded, size: 18),
                label: const Text('Join the party'),
              ),
            ],
          ])),
          const SizedBox(width: 12),
          SizedBox(width: 44, child: Artwork(path: item.poster, title: '', size: 'w92', radius: 6)),
        ]),
      ),
    );
  }
}
