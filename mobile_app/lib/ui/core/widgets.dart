import 'package:cached_network_image/cached_network_image.dart';
import 'package:material_ui/material_ui.dart';

import '../../config.dart';
import '../../domain/models.dart';
import 'theme.dart';

// Shared building blocks for every screen.

const pagePad = EdgeInsets.symmetric(horizontal: 16);

IconData statusIcon(TitleStatus s) => switch (s) {
      TitleStatus.watching => Icons.play_circle_outline_rounded,
      TitleStatus.toWatch => Icons.bookmark_border_rounded,
      TitleStatus.waiting => Icons.schedule_rounded,
      TitleStatus.completed => Icons.check_circle_outline_rounded,
      TitleStatus.dropped => Icons.cancel_outlined,
    };

class StatusMark extends StatelessWidget {
  const StatusMark(this.status, {super.key, this.size = 16});
  final TitleStatus status;
  final double size;
  @override
  Widget build(BuildContext context) => Icon(statusIcon(status), size: size, color: context.colors.status(status), semanticLabel: status.label);
}

// Poster (2:3) or backdrop (16:9) with a titled placeholder when missing.
class Artwork extends StatelessWidget {
  const Artwork({super.key, required this.path, required this.title, this.backdrop = false, this.size, this.radius = 12});
  final String? path;
  final String title;
  final bool backdrop;
  final String? size;
  final double radius;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final url = tmdbImage(path, size ?? (backdrop ? 'w780' : 'w342'));
    final placeholder = Container(
      color: c.ink700,
      alignment: Alignment.center,
      padding: const EdgeInsets.all(10),
      child: Text(title, textAlign: TextAlign.center, maxLines: 4, overflow: TextOverflow.ellipsis, style: display(context, 22, color: c.boneMuted)),
    );
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: AspectRatio(
        aspectRatio: backdrop ? 16 / 9 : 2 / 3,
        child: url == null
            ? placeholder
            : CachedNetworkImage(
                imageUrl: url, fit: BoxFit.cover, fadeInDuration: const Duration(milliseconds: 220),
                placeholder: (_, _) => Container(color: c.ink700),
                errorWidget: (_, _, _) => placeholder,
              ),
      ),
    );
  }
}

// DiceBear "Lorelei" faces from the same seed the website uses.
class Avatar extends StatelessWidget {
  const Avatar({super.key, required this.seed, this.size = 40, this.online = false});
  final String seed;
  final double size;
  final bool online;

  static String url(String seed) =>
      'https://api.dicebear.com/9.x/lorelei/png?size=128&backgroundType=solid&backgroundColor=F4B740,FF9B85,9DB9FF,8FD9B6,F0A6D4,ECEAE4&seed=${Uri.encodeComponent(seed.isEmpty ? 'guest' : seed)}';

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final face = ClipOval(
      child: CachedNetworkImage(
        imageUrl: url(seed), width: size, height: size, fit: BoxFit.cover,
        placeholder: (_, _) => Container(width: size, height: size, color: c.ink700),
        errorWidget: (_, _, _) => Container(
          width: size, height: size, color: c.ink600, alignment: Alignment.center,
          child: Text(seed.isEmpty ? '?' : seed[0].toUpperCase(), style: TextStyle(fontWeight: FontWeight.w700, color: c.bone, fontSize: size * 0.4)),
        ),
      ),
    );
    if (!online) return face;
    return SizedBox(
      width: size, height: size,
      child: Stack(children: [
        face,
        Positioned(right: 0, bottom: 0, child: Container(
          width: size * 0.3, height: size * 0.3,
          decoration: BoxDecoration(color: c.completed, shape: BoxShape.circle, border: Border.all(color: c.ink800, width: 2)),
        )),
      ]),
    );
  }
}

// Section title in League Gothic, with an optional count and trailing action.
class SectionHeader extends StatelessWidget {
  const SectionHeader(this.title, {super.key, this.icon, this.count, this.action, this.padding = pagePad});
  final String title;
  final Widget? icon;
  final int? count;
  final Widget? action;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => Padding(
        padding: padding,
        child: Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
          if (icon != null) ...[icon!, const SizedBox(width: 10)],
          // The title takes all the room the action leaves, and only then shortens.
          Expanded(
            child: Row(children: [
              Flexible(child: Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: display(context, 30))),
              if (count != null && count! > 0) ...[
                const SizedBox(width: 8),
                Text('$count', style: TextStyle(color: context.colors.boneDim, fontSize: 14, fontFeatures: const [FontFeature.tabularFigures()])),
              ],
            ]),
          ),
          ?action,
        ]),
      );
}

class Label extends StatelessWidget {
  const Label(this.text, {super.key, this.padding = EdgeInsets.zero});
  final String text;
  final EdgeInsets padding;
  @override
  Widget build(BuildContext context) => Padding(
        padding: padding,
        child: Text(text, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: context.colors.boneDim)),
      );
}

class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.title, this.message, this.icon, this.action});
  final String title;
  final String? message;
  final IconData? icon;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 40),
      decoration: BoxDecoration(color: c.ink800, borderRadius: BorderRadius.circular(20)),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        if (icon != null) ...[
          Container(width: 56, height: 56, decoration: BoxDecoration(color: c.ink700, shape: BoxShape.circle), child: Icon(icon, color: c.boneMuted)),
          const SizedBox(height: 18),
        ],
        Text(title, textAlign: TextAlign.center, style: display(context, 32)),
        if (message != null) ...[
          const SizedBox(height: 8),
          Text(message!, textAlign: TextAlign.center, style: TextStyle(color: c.boneMuted, fontSize: 15, height: 1.45)),
        ],
        if (action != null) ...[const SizedBox(height: 22), action!],
      ]),
    );
  }
}

class ErrorRetry extends StatelessWidget {
  const ErrorRetry({super.key, required this.message, required this.onRetry});
  final String message;
  final VoidCallback onRetry;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.all(16),
        child: EmptyState(
          icon: Icons.wifi_off_rounded,
          title: "Couldn't load this",
          message: message,
          action: OutlinedButton.icon(onPressed: onRetry, icon: const Icon(Icons.refresh_rounded), label: const Text('Try again')),
        ),
      );
}

// Shimmer-free placeholder block.
class Skeleton extends StatelessWidget {
  const Skeleton({super.key, this.width, this.height, this.radius = 12, this.aspectRatio});
  final double? width, height, aspectRatio;
  final double radius;
  @override
  Widget build(BuildContext context) {
    final box = Container(width: width, height: height, decoration: BoxDecoration(color: context.colors.ink700, borderRadius: BorderRadius.circular(radius)));
    return aspectRatio == null ? box : AspectRatio(aspectRatio: aspectRatio!, child: box);
  }
}

class Pill extends StatelessWidget {
  const Pill({super.key, required this.child, this.color, this.textColor});
  final Widget child;
  final Color? color;
  final Color? textColor;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
        decoration: BoxDecoration(color: color ?? context.colors.scrim.withValues(alpha: 0.72), borderRadius: BorderRadius.circular(99)),
        child: DefaultTextStyle.merge(style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textColor ?? context.colors.onScrim), child: child),
      );
}

// Toasts, with an optional Undo.
void toast(BuildContext context, String message, {VoidCallback? undo, bool error = false}) {
  final messenger = ScaffoldMessenger.maybeOf(context);
  if (messenger == null) return;
  messenger.hideCurrentSnackBar();
  messenger.showSnackBar(SnackBar(
    content: Text(message, style: error ? TextStyle(color: context.colors.danger, fontWeight: FontWeight.w600) : null),
    duration: Duration(milliseconds: undo != null ? 6000 : 3200),
    action: undo == null ? null : SnackBarAction(label: 'Undo', onPressed: undo),
  ));
}

const tnum = [FontFeature.tabularFigures()];

class Rating extends StatelessWidget {
  const Rating(this.value, {super.key, this.color});
  final double value;
  final Color? color;
  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(Icons.star_rounded, size: 15, color: context.colors.accent),
        const SizedBox(width: 3),
        Text(value.toStringAsFixed(1), style: TextStyle(fontFeatures: tnum, color: color)),
      ]);
}

// Thin marquee progress bar.
class WatchProgress extends StatelessWidget {
  const WatchProgress(this.value, {super.key, this.track});
  final double value;
  final Color? track;
  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(4),
        child: LinearProgressIndicator(
          value: value.clamp(0.02, 1.0), minHeight: 4,
          backgroundColor: track ?? context.colors.onScrim.withValues(alpha: 0.25), color: context.colors.marquee,
        ),
      );
}
