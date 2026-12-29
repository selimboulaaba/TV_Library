import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../data/repositories/auth_repository.dart';
import '../../../data/services/session_store.dart';
import '../../core/theme.dart';
import '../account/server_sheet.dart';

class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key, required this.register});
  final bool register;

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  final _username = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  bool _busy = false;
  bool _reveal = false;
  String? _error;

  @override
  void dispose() {
    _username.dispose();
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    final name = _username.text.trim();
    if (name.length < 3) return setState(() => _error = 'Username needs at least 3 characters');
    if (widget.register && _password.text.length < 6) return setState(() => _error = 'Password needs at least 6 characters');
    if (widget.register && _password.text != _confirm.text) return setState(() => _error = "The two passwords don't match");
    setState(() { _busy = true; _error = null; });
    final auth = context.read<AuthRepository>();
    final res = widget.register ? await auth.register(name, _password.text) : await auth.login(name, _password.text);
    if (!mounted) return;
    setState(() { _busy = false; _error = res.success ? null : res.message; });
    // Success: the session changes and the router moves to Home by itself.
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final server = context.select<SessionStore, String>((s) => s.apiUrl);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(24, 24, 24, 16),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: AutofillGroup(
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Row(children: [
                    Icon(Icons.live_tv_rounded, color: c.marquee, size: 30),
                    const SizedBox(width: 10),
                    Text('TV Library', style: display(context, 34)),
                  ]),
                  const SizedBox(height: 36),
                  Text(widget.register ? 'Create your shelf' : 'Welcome back', style: display(context, 52)),
                  const SizedBox(height: 6),
                  Text(
                    widget.register ? 'Track what you watch, follow friends, and watch together.' : 'Sign in to pick up where you stopped.',
                    style: TextStyle(color: c.boneMuted, fontSize: 15, height: 1.4),
                  ),
                  const SizedBox(height: 28),
                  TextField(
                    controller: _username,
                    decoration: const InputDecoration(labelText: 'Username'),
                    autofillHints: const [AutofillHints.username],
                    textInputAction: TextInputAction.next,
                    autocorrect: false,
                    enableSuggestions: false,
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: _password,
                    obscureText: !_reveal,
                    decoration: InputDecoration(
                      labelText: 'Password',
                      suffixIcon: IconButton(
                        onPressed: () => setState(() => _reveal = !_reveal),
                        icon: Icon(_reveal ? Icons.visibility_off_outlined : Icons.visibility_outlined),
                        tooltip: _reveal ? 'Hide password' : 'Show password',
                      ),
                    ),
                    autofillHints: [widget.register ? AutofillHints.newPassword : AutofillHints.password],
                    textInputAction: widget.register ? TextInputAction.next : TextInputAction.done,
                    onSubmitted: widget.register ? null : (_) => _submit(),
                  ),
                  if (widget.register) ...[
                    const SizedBox(height: 14),
                    TextField(
                      controller: _confirm,
                      obscureText: !_reveal,
                      decoration: const InputDecoration(labelText: 'Repeat password'),
                      textInputAction: TextInputAction.done,
                      onSubmitted: (_) => _submit(),
                    ),
                  ],
                  if (_error != null) ...[
                    const SizedBox(height: 14),
                    Text(_error!, style: TextStyle(color: c.danger, fontSize: 14), semanticsLabel: 'Error: $_error'),
                  ],
                  const SizedBox(height: 22),
                  FilledButton(
                    onPressed: _busy ? null : _submit,
                    child: _busy
                        ? SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: c.marqueeInk))
                        : Text(widget.register ? 'Create account' : 'Sign in'),
                  ),
                  const SizedBox(height: 10),
                  TextButton(
                    onPressed: () => context.go(widget.register ? '/login' : '/register'),
                    child: Text(widget.register ? 'I already have an account' : 'New here? Create an account'),
                  ),
                  const SizedBox(height: 28),
                  Center(
                    child: TextButton.icon(
                      onPressed: () => showServerSheet(context),
                      icon: Icon(Icons.dns_outlined, size: 18, color: c.boneDim),
                      label: Text('Server: ${Uri.tryParse(server)?.host ?? server}', overflow: TextOverflow.ellipsis,
                          style: TextStyle(color: c.boneDim, fontSize: 13, fontWeight: FontWeight.w500)),
                    ),
                  ),
                ]),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
