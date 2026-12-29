import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../data/repositories/library_repository.dart';
import '../../domain/format.dart';
import '../../domain/models.dart';
import 'theme.dart';
import 'widgets.dart';

String titlePath(String type, int tmdbId) => '/title/$type/$tmdbId';
String watchPath(String type, int tmdbId) => '/watch/$type/$tmdbId';

// A horizontally scrolling shelf with a header.
class Shelf extends StatelessWidget {
  const Shelf({super.key, required this.title, required this.children, this.icon, this.count, this.seeAll, this.height});
  final String title;
  final List<Widget> children;
  final Widget? icon;
  final int? count;
  final VoidCallback? seeAll;
  final double? height;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SectionHeader(title, icon: icon, count: count, action: seeAll == null ? null : TextButton(onPressed: seeAll, child: const Text('See all'))),
        const SizedBox(height: 8),
        SizedBox(
          // Poster tiles: a 136-wide 2:3 poster plus two title lines and a detail line.
          height: height ?? (136 * 1.5 + 82) * MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.3),
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: pagePad,
            itemCount: children.length,
            separatorBuilder: (_, _) => const SizedBox(width: 12),
            itemBuilder: (_, i) => children[i],
          ),
        ),
      ]);
}

class _Caption extends StatelessWidget {
  const _Caption({required this.title, required this.detail});
  final String title;
  final Widget detail;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 8, right: 2),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, height: 1.25)),
          const SizedBox(height: 2),
          DefaultTextStyle.merge(style: TextStyle(fontSize: 12.5, color: context.colors.boneDim), child: detail),
        ]),
      );
}

Widget _statusBadge(BuildContext context, TitleStatus s) => Container(
      width: 28, height: 28,
      decoration: BoxDecoration(color: context.colors.scrim.withValues(alpha: 0.72), shape: BoxShape.circle),
      child: Icon(statusIcon(s), size: 15, color: context.colors.status(s)),
    );

// A saved title: poster, status, where you paused. Tap opens it, long-press
// (or the ⋯ button) opens its quick actions.
class LibraryTile extends StatelessWidget {
  const LibraryTile({super.key, required this.doc, this.width});
  final TitleDoc doc;
  final double? width;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return SizedBox(
      width: width,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
        Stack(children: [
          Material(
            color: Colors.transparent,
            borderRadius: BorderRadius.circular(12),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: () => context.push(titlePath(doc.type, doc.tmdbId)),
              onLongPress: () => showQuickActions(context, doc),
              child: Artwork(path: doc.poster, title: doc.title),
            ),
          ),
          Positioned(left: 8, top: 8, child: _statusBadge(context, doc.status)),
          Positioned(right: 4, top: 4, child: _MoreButton(onTap: () => showQuickActions(context, doc), label: 'Actions for ${doc.title}')),
          if (doc.newEpisodes)
            Positioned(left: 8, bottom: 8, child: Pill(color: c.marquee, textColor: c.marqueeInk, child: const Text('New episodes'))),
        ]),
        _Caption(title: doc.title, detail: Text(tileCaption(doc), maxLines: 1, overflow: TextOverflow.ellipsis)),
      ]),
    );
  }
}

class _MoreButton extends StatelessWidget {
  const _MoreButton({required this.onTap, required this.label});
  final VoidCallback onTap;
  final String label;
  @override
  Widget build(BuildContext context) => SizedBox(
        width: 40, height: 40,
        child: IconButton(
          onPressed: onTap, tooltip: label, padding: EdgeInsets.zero,
          icon: Container(
            width: 30, height: 30,
            decoration: BoxDecoration(color: context.colors.scrim.withValues(alpha: 0.72), shape: BoxShape.circle),
            child: Icon(Icons.more_horiz_rounded, size: 18, color: context.colors.onScrim),
          ),
        ),
      );
}

// Landscape card for what's in progress: where you stopped and Play.
class ContinueTile extends StatelessWidget {
  const ContinueTile({super.key, required this.doc, this.width = 300});
  final TitleDoc doc;
  final double width;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final p = playbackInfo(doc);
    final line = p != null
        ? (doc.isSeries ? '${displayEpisode(p.at)} · ${timeLeft(p.position, p.duration)}' : 'Stopped at ${clock(p.position)} · ${timeLeft(p.position, p.duration)}')
        : doc.isSeries
            ? (doc.pauseAt.isNotEmpty ? 'Watched up to ${displayEpisode(doc.pauseAt)}' : 'Not started')
            : (doc.pauseAt.isNotEmpty ? 'Stopped at ${doc.pauseAt}' : 'Not started');
    final next = p == null && doc.isSeries ? upNextLine(doc) : '';
    return SizedBox(
      width: width,
      child: Material(
        color: c.ink700,
        borderRadius: BorderRadius.circular(14),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => context.push(titlePath(doc.type, doc.tmdbId)),
          onLongPress: () => showQuickActions(context, doc),
          child: Stack(children: [
            Artwork(path: doc.backdrop.isNotEmpty ? doc.backdrop : doc.poster, title: doc.title, backdrop: true, radius: 0),
            Positioned.fill(child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(
              begin: Alignment.bottomCenter, end: Alignment.center,
              colors: [c.scrim.withValues(alpha: 0.95), c.scrim.withValues(alpha: 0)],
            )))),
            Positioned(right: 4, top: 4, child: _MoreButton(onTap: () => showQuickActions(context, doc), label: 'Actions for ${doc.title}')),
            Positioned(
              left: 12, right: 64, bottom: 12,
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                Text(doc.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: display(context, 26, color: c.onScrim)),
                Text(line, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 13, color: c.onScrim.withValues(alpha: 0.78), fontFeatures: tnum)),
                if (next.isNotEmpty) Text(next, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12.5, color: c.onScrim, fontFeatures: tnum)),
                if (p != null) ...[const SizedBox(height: 8), WatchProgress(p.position / p.duration)],
              ]),
            ),
            Positioned(
              right: 10, bottom: 10,
              child: IconButton.filled(
                onPressed: () => context.push(watchPath(doc.type, doc.tmdbId)),
                tooltip: '${playLabel(doc)}: ${doc.title}',
                icon: const Icon(Icons.play_arrow_rounded),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

// A TMDB result: whether it's saved, and one tap to save it.
class DiscoverTile extends StatelessWidget {
  const DiscoverTile({super.key, required this.item, required this.type, this.owned, required this.onAdd, this.width});
  final Map<String, dynamic> item;
  final String type;
  final TitleStatus? owned;
  final Future<void> Function(TitleStatus status) onAdd;
  final double? width;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final title = (item['title'] ?? item['name'] ?? '').toString();
    final date = (item['release_date'] ?? item['first_air_date'] ?? '').toString();
    final rating = (item['vote_average'] as num?)?.toDouble() ?? 0;
    return SizedBox(
      width: width,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
        Stack(children: [
          Material(
            color: Colors.transparent, borderRadius: BorderRadius.circular(12), clipBehavior: Clip.antiAlias,
            child: InkWell(onTap: () => context.push(titlePath(type, item['id'] as int)), child: Artwork(path: item['poster_path'], title: title)),
          ),
          if (owned != null)
            Positioned(left: 8, top: 8, child: Pill(child: Row(mainAxisSize: MainAxisSize.min, children: [
              Icon(statusIcon(owned!), size: 13, color: c.status(owned!)), const SizedBox(width: 5), Text(owned!.label),
            ]))),
          Positioned(
            right: 4, top: 4,
            child: owned != null
                ? Container(
                    margin: const EdgeInsets.all(4), width: 32, height: 32,
                    decoration: BoxDecoration(color: c.scrim.withValues(alpha: 0.72), shape: BoxShape.circle),
                    child: Icon(Icons.check_rounded, size: 18, color: c.completed, semanticLabel: 'In your library'),
                  )
                : SizedBox(
                    width: 40, height: 40,
                    child: IconButton(
                      padding: EdgeInsets.zero, tooltip: 'Add $title to your library',
                      onPressed: () => pickStatus(context, title: 'Add to…', onPick: onAdd),
                      icon: Container(width: 32, height: 32, decoration: BoxDecoration(color: c.marquee, shape: BoxShape.circle),
                          child: Icon(Icons.add_rounded, size: 20, color: c.marqueeInk)),
                    ),
                  ),
          ),
        ]),
        _Caption(
          title: title,
          detail: Row(children: [
            Flexible(child: Text([year(date), type == 'MOVIE' ? 'Movie' : 'Series'].where((s) => s.isNotEmpty).join(' · '), maxLines: 1, overflow: TextOverflow.ellipsis)),
            if (rating > 0) ...[const SizedBox(width: 6), Rating(rating)],
          ]),
        ),
      ]),
    );
  }
}

// A title in a friend's library: their status and place, plus "You too".
class FriendTile extends StatelessWidget {
  const FriendTile({super.key, required this.doc, this.mine});
  final TitleDoc doc;
  final TitleStatus? mine;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
        Stack(children: [
          Material(
            color: Colors.transparent, borderRadius: BorderRadius.circular(12), clipBehavior: Clip.antiAlias,
            child: InkWell(onTap: () => context.push(titlePath(doc.type, doc.tmdbId)), child: Artwork(path: doc.poster, title: doc.title)),
          ),
          Positioned(left: 8, top: 8, child: _statusBadge(context, doc.status)),
          if (mine != null)
            Positioned(right: 8, top: 8, child: Pill(child: const Row(mainAxisSize: MainAxisSize.min, children: [
              Icon(Icons.check_rounded, size: 12), SizedBox(width: 4), Text('You too'),
            ]))),
        ]),
        _Caption(title: doc.title, detail: Text(tileCaption(doc), maxLines: 1, overflow: TextOverflow.ellipsis)),
      ]);
}

// Bottom sheet listing statuses.
Future<void> pickStatus(BuildContext context, {required String title, TitleStatus? current, required Future<void> Function(TitleStatus) onPick, List<TitleStatus>? options}) {
  return showModalBottomSheet(
    context: context,
    builder: (sheet) => SafeArea(
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Label(title, padding: const EdgeInsets.fromLTRB(24, 0, 24, 8)),
        for (final s in options ?? TitleStatus.values.take(4))
          ListTile(
            leading: StatusMark(s, size: 22),
            title: Text(s.label),
            trailing: current == s ? Icon(Icons.check_rounded, color: context.colors.accent) : null,
            onTap: () {
              Navigator.pop(sheet);
              onPick(s);
            },
          ),
        const SizedBox(height: 8),
      ]),
    ),
  );
}

// Play, next episode, details, status and remove for a saved title.
Future<void> showQuickActions(BuildContext context, TitleDoc doc, {void Function(TitleDoc?)? onChanged}) {
  final library = context.read<LibraryRepository>();
  final messenger = ScaffoldMessenger.of(context);
  final router = GoRouter.of(context);
  final colors = context.colors;

  void say(String text, {VoidCallback? undo}) {
    messenger.hideCurrentSnackBar();
    messenger.showSnackBar(SnackBar(content: Text(text), action: undo == null ? null : SnackBarAction(label: 'Undo', onPressed: undo)));
  }

  Future<void> run(Future<void> Function() fn) async {
    try {
      await fn();
    } catch (e) {
      say('$e');
    }
  }

  return showModalBottomSheet(
    context: context,
    isScrollControlled: true,
    builder: (sheet) => SafeArea(
      child: SingleChildScrollView(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
            child: Row(children: [
              SizedBox(width: 44, child: Artwork(path: doc.poster, title: doc.title, radius: 8, size: 'w154')),
              const SizedBox(width: 14),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(doc.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                const SizedBox(height: 2),
                Text(tileCaption(doc), style: TextStyle(color: colors.boneDim, fontSize: 13)),
              ])),
            ]),
          ),
          ListTile(leading: const Icon(Icons.play_arrow_rounded), title: Text(playLabel(doc)), onTap: () {
            Navigator.pop(sheet);
            router.push(watchPath(doc.type, doc.tmdbId));
          }),
          if (doc.isSeries)
            ListTile(leading: const Icon(Icons.skip_next_rounded), title: const Text('Next episode'), onTap: () {
              Navigator.pop(sheet);
              run(() async {
                final (show, text) = await library.bumpEpisode(doc, null);
                onChanged?.call(show);
                say(text);
              });
            }),
          ListTile(leading: const Icon(Icons.info_outline_rounded), title: const Text('Open details'), onTap: () {
            Navigator.pop(sheet);
            router.push(titlePath(doc.type, doc.tmdbId));
          }),
          const Divider(),
          for (final s in TitleStatus.values)
            ListTile(
              leading: StatusMark(s, size: 22),
              title: Text(s.label),
              trailing: doc.status == s ? Icon(Icons.check_rounded, color: colors.accent) : null,
              onTap: () {
                Navigator.pop(sheet);
                if (s == doc.status) return;
                run(() async {
                  final show = await library.update(doc, {'status': s.key});
                  onChanged?.call(show);
                  say('${doc.title} moved to ${s.label}', undo: () => run(() async => onChanged?.call(await library.update(show, {'status': doc.status.key}))));
                });
              },
            ),
          const Divider(),
          ListTile(
            leading: Icon(Icons.delete_outline_rounded, color: colors.danger),
            title: Text('Remove from library', style: TextStyle(color: colors.danger)),
            onTap: () {
              Navigator.pop(sheet);
              run(() async {
                await library.remove(doc);
                onChanged?.call(null);
                say('Removed ${doc.title}', undo: () => run(() => library.restore(doc)));
              });
            },
          ),
          const SizedBox(height: 8),
        ]),
      ),
    ),
  );
}
