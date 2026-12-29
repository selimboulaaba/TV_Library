import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../config.dart';
import '../../../data/services/api_client.dart';
import '../../../data/services/session_store.dart';
import '../../core/theme.dart';

// Which backend the app talks to: the deployed one, or a computer on the
// same Wi-Fi. Checks the address answers like a TV Library server first.
Future<void> showServerSheet(BuildContext context) => showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (_) => const _ServerSheet(),
    );

class _ServerSheet extends StatefulWidget {
  const _ServerSheet();
  @override
  State<_ServerSheet> createState() => _ServerSheetState();
}

class _ServerSheetState extends State<_ServerSheet> {
  late final _url = TextEditingController(text: context.read<SessionStore>().apiUrl);
  bool _checking = false;
  String? _error;

  @override
  void dispose() {
    _url.dispose();
    super.dispose();
  }

  Future<void> _save([String? value]) async {
    var url = (value ?? _url.text).trim();
    if (url.isNotEmpty && !url.startsWith('http')) url = 'https://$url';
    setState(() { _checking = true; _error = null; });
    final ok = await ApiClient.probe(url);
    if (!mounted) return;
    if (!ok) {
      setState(() { _checking = false; _error = "No TV Library server answered at that address. Check it, and that the server is running."; });
      return;
    }
    await context.read<SessionStore>().setApiUrl(url);
    if (mounted) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Padding(
      padding: EdgeInsets.fromLTRB(24, 0, 24, MediaQuery.viewInsetsOf(context).bottom + 24),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('Server', style: display(context, 32)),
        const SizedBox(height: 6),
        Text('The address of your TV Library backend, e.g. https://tv-library-api.example.com', style: TextStyle(color: c.boneMuted, height: 1.4)),
        const SizedBox(height: 18),
        TextField(
          controller: _url,
          keyboardType: TextInputType.url,
          autocorrect: false,
          decoration: InputDecoration(labelText: 'Server address', errorText: _error, errorMaxLines: 3),
          onSubmitted: (_) => _save(),
        ),
        const SizedBox(height: 16),
        FilledButton(
          onPressed: _checking ? null : _save,
          child: _checking ? SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: c.marqueeInk)) : const Text('Check and save'),
        ),
        if (_url.text.trim() != AppConfig.defaultApiUrl)
          TextButton(onPressed: _checking ? null : () => _save(AppConfig.defaultApiUrl), child: const Text('Use the default')),
      ]),
    );
  }
}
