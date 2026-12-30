import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:cached_network_image/cached_network_image.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../../../domain/models.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'party_controller.dart';

// Messages from the same person this close together share one name and time.
const _groupGap = Duration(minutes: 5);

const _emojis = [
  '😂', '🤣', '😭', '😍', '🥰', '😊', '😁', '😅',
  '😮', '😱', '😳', '🤯', '🥺', '😢', '😡', '🤔',
  '🙄', '😴', '🤢', '😬', '🫣', '🤫', '😏', '😎',
  '👍', '👎', '👏', '🙌', '🙏', '💪', '👀', '🫶',
  '❤️', '💔', '🔥', '💯', '✨', '🎉', '🍿', '🎬',
  '📺', '⭐', '💀', '👻', '🤡', '😈', '☕', '🍕',
];

String _two(int n) => n.toString().padLeft(2, '0');
String _time(DateTime t) => '${_two(t.hour)}:${_two(t.minute)}';
bool _sameDay(DateTime a, DateTime b) => a.year == b.year && a.month == b.month && a.day == b.day;

const _weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const _months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// "Today", "Yesterday", "Monday 28 December".
String _day(DateTime t) {
  final now = DateTime.now();
  if (_sameDay(t, now)) return 'Today';
  if (_sameDay(t, now.subtract(const Duration(days: 1)))) return 'Yesterday';
  return '${_weekdays[t.weekday - 1]} ${t.day} ${_months[t.month - 1]}${t.year != now.year ? ' ${t.year}' : ''}';
}

// One line of the chat: a day divider, or a message that may start or end a
// run of messages from the same person.
class _Row {
  _Row.divider(this.divider) : message = null;
  _Row.message(this.message, {required this.first}) : divider = null;
  final String? divider;
  final PartyMessage? message;
  bool first = true;
  bool last = true;
}

List<_Row> _layout(List<PartyMessage> messages) {
  final rows = <_Row>[];
  PartyMessage? prev;
  for (final m in messages) {
    if (prev == null || !_sameDay(prev.createdAt, m.createdAt)) rows.add(_Row.divider(_day(m.createdAt)));
    final joins = prev != null && m.kind == 'chat' && prev.kind == 'chat' && prev.userId == m.userId &&
        m.createdAt.difference(prev.createdAt) < _groupGap && _sameDay(prev.createdAt, m.createdAt);
    if (joins) rows.last.last = false;
    rows.add(_Row.message(m, first: !joins));
    prev = m;
  }
  return rows;
}

// A photo picked or pasted, ready to send: shrunk if it's big, as a data URL.
// The hosted API takes requests up to about 4.5 MB, base64 included.
Future<Map<String, dynamic>> _preparePhoto(Uint8List bytes, String mime) async {
  const maxSide = 1280;
  const keepBytes = 2000 * 1024;
  final codec = await ui.instantiateImageCodec(bytes);
  final frame = await codec.getNextFrame();
  final w = frame.image.width, h = frame.image.height;
  frame.image.dispose();
  const sendable = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (bytes.length <= keepBytes && sendable.contains(mime)) {
    return {'data': 'data:$mime;base64,${base64Encode(bytes)}', 'w': w, 'h': h};
  }
  final scale = min(1.0, maxSide / max(w, h));
  final small = await ui.instantiateImageCodec(bytes, targetWidth: max(1, (w * scale).round()), targetHeight: max(1, (h * scale).round()));
  final image = (await small.getNextFrame()).image;
  final png = await image.toByteData(format: ui.ImageByteFormat.png);
  final out = {'data': 'data:image/png;base64,${base64Encode(png!.buffer.asUint8List())}', 'w': image.width, 'h': image.height};
  image.dispose();
  return out;
}

String _mimeOf(String path, String? given) {
  if (given != null && given.startsWith('image/')) return given;
  final ext = path.split('.').last.toLowerCase();
  return switch (ext) { 'png' => 'image/png', 'gif' => 'image/gif', 'webp' => 'image/webp', _ => 'image/jpeg' };
}

// The Chat tab: messages, newest at the bottom, and the box to write one.
class ChatPanel extends StatefulWidget {
  const ChatPanel({super.key, required this.party});
  final PartyController party;
  @override
  State<ChatPanel> createState() => _ChatPanelState();
}

class _ChatPanelState extends State<ChatPanel> {
  final _text = TextEditingController();
  final _focus = FocusNode();
  final _scroll = ScrollController();
  bool _sending = false;
  bool _preparing = false;
  bool _emoji = false;
  Map<String, dynamic>? _photo; // waiting to be sent
  Uint8List? _preview;
  int _seen = -1;

  @override
  void initState() {
    super.initState();
    _text.addListener(() => setState(() {}));
    _focus.addListener(() {
      if (_focus.hasFocus && _emoji) setState(() => _emoji = false);
    });
  }

  @override
  void dispose() {
    _text.dispose();
    _focus.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _attach(Uint8List bytes, String mime) async {
    setState(() => _preparing = true);
    try {
      final photo = await _preparePhoto(bytes, mime);
      if (!mounted) return;
      setState(() {
        _photo = photo;
        _preview = bytes;
      });
    } catch (_) {
      if (mounted) toast(context, "Couldn't read that photo.", error: true);
    }
    if (mounted) setState(() => _preparing = false);
  }

  Future<void> _pick(ImageSource source) async {
    try {
      final file = await ImagePicker().pickImage(source: source, maxWidth: 1600, maxHeight: 1600, imageQuality: 85);
      if (file == null) return;
      await _attach(await file.readAsBytes(), _mimeOf(file.path, file.mimeType));
    } catch (_) {
      if (mounted) toast(context, source == ImageSource.camera ? "Couldn't open the camera." : "Couldn't open your photos.", error: true);
    }
  }

  void _choosePhoto() {
    showModalBottomSheet(
      context: context,
      builder: (sheet) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ListTile(leading: const Icon(Icons.photo_library_outlined), title: const Text('Choose a photo'), onTap: () { Navigator.pop(sheet); _pick(ImageSource.gallery); }),
          ListTile(leading: const Icon(Icons.photo_camera_outlined), title: const Text('Take a photo'), onTap: () { Navigator.pop(sheet); _pick(ImageSource.camera); }),
        ]),
      ),
    );
  }

  void _insert(String emoji) {
    final value = _text.value;
    final sel = value.selection.isValid ? value.selection : TextSelection.collapsed(offset: value.text.length);
    final next = value.text.replaceRange(sel.start, sel.end, emoji);
    if (next.length > 500) return;
    _text.value = TextEditingValue(text: next, selection: TextSelection.collapsed(offset: sel.start + emoji.length));
  }

  Future<void> _send() async {
    final value = _text.text.trim();
    if ((value.isEmpty && _photo == null) || _sending || _preparing) return;
    setState(() => _sending = true);
    final failure = await widget.party.say(value, image: _photo);
    if (!mounted) return;
    setState(() => _sending = false);
    if (failure == null) {
      _text.clear();
      setState(() {
        _photo = null;
        _preview = null;
      });
    } else {
      toast(context, failure, error: true);
    }
  }

  void _openPhoto(PartyImage image) {
    showDialog(
      context: context,
      barrierColor: Colors.black,
      builder: (dialog) => Stack(children: [
        Positioned.fill(
          child: InteractiveViewer(
            maxScale: 5,
            child: Center(child: CachedNetworkImage(imageUrl: widget.party.imageUrl(image.id), fit: BoxFit.contain)),
          ),
        ),
        Positioned(
          top: 8, right: 8,
          child: SafeArea(
            child: IconButton.filledTonal(
              onPressed: () => Navigator.pop(dialog),
              icon: const Icon(Icons.close_rounded),
              tooltip: 'Close photo',
              style: IconButton.styleFrom(backgroundColor: Colors.black54, foregroundColor: Colors.white),
            ),
          ),
        ),
      ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final party = widget.party;
    final chats = party.messages;
    final rows = _layout(chats);
    final names = <String, String>{
      for (final m in chats) if (m.userId.isNotEmpty) m.userId: m.username,
      for (final m in party.members) m.userId: m.username,
    };
    // Follow new messages unless you've scrolled up to read.
    if (chats.length != _seen) {
      final first = _seen < 0;
      _seen = chats.length;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!_scroll.hasClients) return;
        final pos = _scroll.position;
        if (first || pos.maxScrollExtent - pos.pixels < 160) {
          _scroll.animateTo(pos.maxScrollExtent, duration: Duration(milliseconds: first ? 1 : 250), curve: Curves.easeOut);
        }
      });
    }
    final canSend = (_text.text.trim().isNotEmpty || _photo != null) && !_sending && !_preparing;

    return Column(children: [
      Expanded(
        child: chats.isEmpty
            ? Center(child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text('Say hi. Send a photo with the picture button, and double tap a message to like it.', textAlign: TextAlign.center, style: TextStyle(color: c.boneDim)),
              ))
            : ListView.builder(
                controller: _scroll,
                padding: const EdgeInsets.fromLTRB(14, 8, 14, 8),
                itemCount: rows.length,
                itemBuilder: (_, i) {
                  final row = rows[i];
                  if (row.divider != null) return _Divider(row.divider!);
                  final m = row.message!;
                  if (m.kind == 'system') {
                    return Padding(
                      padding: const EdgeInsets.symmetric(vertical: 4),
                      child: Text('${m.text} · ${_time(m.createdAt)}', textAlign: TextAlign.center, style: TextStyle(fontSize: 12.5, color: c.boneDim)),
                    );
                  }
                  return _Message(
                    key: ValueKey(m.seq),
                    message: m, first: row.first, last: row.last, mine: m.userId == party.myId,
                    myId: party.myId, names: names, imageUrl: party.imageUrl,
                    onLike: (on) => party.like(m.seq, on),
                    onOpenPhoto: _openPhoto,
                  );
                },
              ),
      ),
      if (_preview != null || _preparing)
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 6, 6, 0),
          child: Row(children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: SizedBox(
                width: 64, height: 64,
                child: _preview != null
                    ? Image.memory(_preview!, fit: BoxFit.cover)
                    : ColoredBox(color: c.ink700, child: const Center(child: SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)))),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(child: Text(_preview != null ? 'Add a message or send it as is.' : 'Getting the photo ready…', style: TextStyle(fontSize: 13, color: c.boneMuted))),
            if (_preview != null)
              IconButton(onPressed: () => setState(() { _photo = null; _preview = null; }), icon: const Icon(Icons.close_rounded), tooltip: 'Remove photo'),
          ]),
        ),
      SafeArea(
        top: false,
        bottom: !_emoji,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(4, 6, 10, 8),
          child: Row(children: [
            IconButton(
              onPressed: () {
                setState(() => _emoji = !_emoji);
                if (_emoji) {
                  _focus.unfocus();
                } else {
                  _focus.requestFocus();
                }
              },
              icon: Icon(_emoji ? Icons.keyboard_rounded : Icons.emoji_emotions_outlined),
              tooltip: _emoji ? 'Keyboard' : 'Emoji',
            ),
            IconButton(onPressed: _preparing ? null : _choosePhoto, icon: const Icon(Icons.image_outlined), tooltip: 'Send a photo'),
            Expanded(
              child: TextField(
                controller: _text,
                focusNode: _focus,
                maxLength: 500,
                minLines: 1,
                maxLines: 4,
                textInputAction: TextInputAction.send,
                textCapitalization: TextCapitalization.sentences,
                onSubmitted: (_) => _send(),
                // Images from the keyboard (Gboard's clipboard, stickers, GIFs).
                contentInsertionConfiguration: ContentInsertionConfiguration(
                  onContentInserted: (content) {
                    final data = content.data;
                    if (data != null && data.isNotEmpty) _attach(data, content.mimeType);
                  },
                ),
                decoration: InputDecoration(hintText: _photo != null ? 'Add a caption' : 'Message', counterText: '', contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12)),
              ),
            ),
            const SizedBox(width: 6),
            IconButton.filled(
              onPressed: canSend ? _send : null,
              icon: _sending ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.send_rounded),
              tooltip: 'Send',
            ),
          ]),
        ),
      ),
      if (_emoji)
        SafeArea(
          top: false,
          child: SizedBox(
            height: 216,
            child: GridView.count(
              crossAxisCount: 8,
              padding: const EdgeInsets.fromLTRB(8, 0, 8, 8),
              children: [
                for (final e in _emojis)
                  InkWell(
                    borderRadius: BorderRadius.circular(10),
                    onTap: () => _insert(e),
                    child: Center(child: Text(e, style: const TextStyle(fontSize: 24))),
                  ),
              ],
            ),
          ),
        ),
    ]);
  }
}

class _Divider extends StatelessWidget {
  const _Divider(this.label);
  final String label;
  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final line = Expanded(child: Divider(color: c.veil.withValues(alpha: 0.08), height: 1));
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 10),
      child: Row(children: [
        line,
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10),
          child: Text(label.toUpperCase(), style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.6, color: c.boneDim)),
        ),
        line,
      ]),
    );
  }
}

class _Message extends StatefulWidget {
  const _Message({
    super.key, required this.message, required this.first, required this.last, required this.mine, required this.myId,
    required this.names, required this.imageUrl, required this.onLike, required this.onOpenPhoto,
  });
  final PartyMessage message;
  final bool first, last, mine;
  final String myId;
  final Map<String, String> names;
  final String Function(String id) imageUrl;
  final ValueChanged<bool> onLike;
  final ValueChanged<PartyImage> onOpenPhoto;
  @override
  State<_Message> createState() => _MessageState();
}

class _MessageState extends State<_Message> with SingleTickerProviderStateMixin {
  late final _heart = AnimationController(vsync: this, duration: const Duration(milliseconds: 800));

  @override
  void dispose() {
    _heart.dispose();
    super.dispose();
  }

  void _toggle(bool on) {
    if (on) _heart.forward(from: 0);
    widget.onLike(on);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final m = widget.message;
    final mine = widget.mine;
    final liked = m.likes.contains(widget.myId);
    final who = m.likes.map((id) => id == widget.myId ? 'You' : widget.names[id] ?? 'Someone').join(', ');
    final onlyPhoto = m.image != null && m.text.isEmpty;
    final maxWidth = MediaQuery.sizeOf(context).width * 0.74;
    const r = Radius.circular(18), tight = Radius.circular(6);

    Widget? photo;
    final img = m.image;
    if (img != null) {
      final scale = min(1.0, min(min(240, maxWidth) / img.width, 280 / img.height));
      photo = GestureDetector(
        onTap: () => widget.onOpenPhoto(img),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(16),
          child: SizedBox(
            width: max(80, img.width * scale),
            child: AspectRatio(
              aspectRatio: img.width / img.height,
              child: CachedNetworkImage(
                imageUrl: widget.imageUrl(img.id),
                fit: BoxFit.cover,
                placeholder: (_, _) => ColoredBox(color: c.ink700),
                errorWidget: (_, _, _) => ColoredBox(color: c.ink700, child: Icon(Icons.broken_image_outlined, color: c.boneDim)),
              ),
            ),
          ),
        ),
      );
    }

    final bubble = GestureDetector(
      onDoubleTap: () => _toggle(!liked),
      child: Container(
        padding: onlyPhoto ? EdgeInsets.zero : EdgeInsets.fromLTRB(photo != null ? 4 : 13, photo != null ? 4 : 9, photo != null ? 4 : 13, 9),
        decoration: onlyPhoto
            ? null
            : BoxDecoration(
                color: mine ? c.marquee : c.veil.withValues(alpha: 0.08),
                borderRadius: BorderRadius.only(
                  topLeft: r, topRight: r,
                  bottomLeft: !mine && !widget.last ? tight : r,
                  bottomRight: mine && !widget.last ? tight : r,
                ),
              ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          ?photo,
          if (m.text.isNotEmpty)
            Padding(
              padding: EdgeInsets.fromLTRB(photo != null ? 9 : 0, photo != null ? 7 : 0, photo != null ? 9 : 0, 0),
              child: Text(m.text, style: TextStyle(color: mine ? c.marqueeInk : c.bone, fontSize: 14.5, height: 1.3)),
            ),
        ]),
      ),
    );

    return Align(
      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: maxWidth),
        child: Padding(
          padding: EdgeInsets.only(top: widget.first ? 8 : 2, bottom: m.likes.isNotEmpty ? 12 : 0),
          child: Column(crossAxisAlignment: mine ? CrossAxisAlignment.end : CrossAxisAlignment.start, children: [
            if (widget.first)
              Padding(
                padding: const EdgeInsets.only(left: 4, right: 4, bottom: 3),
                child: Text.rich(TextSpan(children: [
                  if (!mine) TextSpan(text: '${m.username}  ', style: TextStyle(fontWeight: FontWeight.w600, color: c.boneMuted)),
                  TextSpan(text: _time(m.createdAt), style: TextStyle(color: c.boneDim, fontFeatures: tnum)),
                ]), style: const TextStyle(fontSize: 12)),
              ),
            Stack(clipBehavior: Clip.none, children: [
              bubble,
              Positioned.fill(
                child: IgnorePointer(
                  child: AnimatedBuilder(
                    animation: _heart,
                    builder: (_, _) {
                      final t = _heart.value;
                      if (t == 0 || t == 1) return const SizedBox.shrink();
                      final scale = t < 0.25 ? 0.3 + t / 0.25 * 0.95 : t < 0.45 ? 1.25 - (t - 0.25) / 0.2 * 0.3 : 0.95 + (t - 0.45) * 0.27;
                      final opacity = t < 0.7 ? min(1.0, t / 0.2) : 1 - (t - 0.7) / 0.3;
                      return Center(child: Opacity(opacity: opacity.clamp(0, 1), child: Transform.scale(scale: scale, child: const Text('❤️', style: TextStyle(fontSize: 34)))));
                    },
                  ),
                ),
              ),
              if (m.likes.isNotEmpty)
                Positioned(
                  bottom: -12,
                  left: mine ? 8 : null,
                  right: mine ? null : 8,
                  child: Tooltip(
                    message: 'Liked by $who',
                    child: Material(
                      color: c.ink700,
                      shape: StadiumBorder(side: BorderSide(color: liked ? c.marquee.withValues(alpha: 0.7) : c.veil.withValues(alpha: 0.1))),
                      child: InkWell(
                        customBorder: const StadiumBorder(),
                        onTap: () => _toggle(!liked),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                          child: Text(m.likes.length > 1 ? '❤️ ${m.likes.length}' : '❤️', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: c.bone, fontFeatures: tnum)),
                        ),
                      ),
                    ),
                  ),
                ),
            ]),
          ]),
        ),
      ),
    );
  }
}

// "Chat" with the number of messages you haven't seen yet.
class ChatTabLabel extends StatefulWidget {
  const ChatTabLabel({super.key, required this.party, required this.index});
  final PartyController party;
  final int index;
  @override
  State<ChatTabLabel> createState() => _ChatTabLabelState();
}

class _ChatTabLabelState extends State<ChatTabLabel> {
  int _read = 0;
  TabController? _tabs;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _tabs?.removeListener(_onTab);
    _tabs = DefaultTabController.maybeOf(context)?..addListener(_onTab);
  }

  @override
  void dispose() {
    _tabs?.removeListener(_onTab);
    super.dispose();
  }

  void _onTab() => setState(() {});

  @override
  Widget build(BuildContext context) {
    final chats = widget.party.messages.where((m) => m.kind == 'chat').length;
    if (_tabs?.index == widget.index) _read = chats;
    final unread = chats - _read;
    return Tab(child: Row(mainAxisSize: MainAxisSize.min, children: [
      const Text('Chat'),
      if (unread > 0) ...[const SizedBox(width: 6), Badge(label: Text('$unread'))],
    ]));
  }
}
