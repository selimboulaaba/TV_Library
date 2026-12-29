import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../data/repositories/auth_repository.dart';
import '../../../data/services/session_store.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';

// Change username and/or password. Leave the new password empty to keep the
// current one; any change asks for the current password.
class AccountScreen extends StatefulWidget {
  const AccountScreen({super.key});
  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  late final _username = TextEditingController(text: context.read<SessionStore>().username);
  final _newPassword = TextEditingController();
  final _confirm = TextEditingController();
  final _current = TextEditingController();
  final _errors = <String, String?>{};
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    for (final c in [_username, _newPassword, _confirm, _current]) {
      c.addListener(() => setState(() {}));
    }
  }

  @override
  void dispose() {
    for (final c in [_username, _newPassword, _confirm, _current]) {
      c.dispose();
    }
    super.dispose();
  }

  bool get _changesName => _username.text.trim() != context.read<SessionStore>().username;
  bool get _changesPassword => _newPassword.text.isNotEmpty;

  Future<void> _save() async {
    FocusScope.of(context).unfocus();
    _errors.clear();
    final name = _username.text.trim();
    if (_changesName && name.length < 3) _errors['username'] = 'Username needs at least 3 characters';
    if (_changesPassword && _newPassword.text.length < 6) _errors['newPassword'] = 'Password needs at least 6 characters';
    if (_changesPassword && _confirm.text != _newPassword.text) _errors['confirm'] = "The two passwords don't match";
    if (_errors.isNotEmpty) return setState(() {});

    setState(() => _saving = true);
    final changesName = _changesName, changesPassword = _changesPassword;
    final res = await context.read<AuthRepository>().updateAccount(
          currentPassword: _current.text,
          username: changesName ? name : null,
          newPassword: changesPassword ? _newPassword.text : null,
        );
    if (!mounted) return;
    setState(() => _saving = false);
    if (!res.success) {
      setState(() => _errors[res.field ?? 'form'] = res.message);
      return;
    }
    toast(context, changesName && changesPassword ? 'Username and password updated' : changesName ? "You're now $name" : 'Password updated');
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final canSave = (_changesName || _changesPassword) && _current.text.isNotEmpty && !_saving;
    return Scaffold(
      appBar: AppBar(title: const Text('Account')),
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 24), children: [
          TextField(
            controller: _username,
            decoration: InputDecoration(labelText: 'Username', errorText: _errors['username']),
            autocorrect: false,
            maxLength: 40,
          ),
          const SizedBox(height: 6),
          TextField(
            controller: _newPassword,
            obscureText: true,
            decoration: InputDecoration(labelText: 'New password', helperText: 'Leave empty to keep your current password', errorText: _errors['newPassword']),
          ),
          if (_changesPassword) ...[
            const SizedBox(height: 14),
            TextField(controller: _confirm, obscureText: true, decoration: InputDecoration(labelText: 'Repeat new password', errorText: _errors['confirm'])),
          ],
          const Padding(padding: EdgeInsets.symmetric(vertical: 18), child: Divider()),
          TextField(
            controller: _current,
            obscureText: true,
            decoration: InputDecoration(labelText: 'Current password', helperText: 'Needed to save any change', errorText: _errors['currentPassword']),
            onSubmitted: (_) => canSave ? _save() : null,
          ),
          if (_errors['form'] != null) ...[const SizedBox(height: 14), Text(_errors['form']!, style: TextStyle(color: c.danger))],
          const SizedBox(height: 24),
          FilledButton(
            onPressed: canSave ? _save : null,
            child: _saving ? SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: c.marqueeInk)) : const Text('Save'),
          ),
        ]),
      ),
    );
  }
}
