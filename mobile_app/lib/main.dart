import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import 'data/repositories/auth_repository.dart';
import 'data/repositories/library_repository.dart';
import 'data/repositories/social_repository.dart';
import 'data/services/api_client.dart';
import 'data/services/pulse_service.dart';
import 'data/services/session_store.dart';
import 'data/services/tmdb_service.dart';
import 'router.dart';
import 'ui/core/theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  final session = await SessionStore.load();
  final api = ApiClient(session);
  final social = SocialRepository(api, session);

  runApp(MultiProvider(
    providers: [
      ChangeNotifierProvider.value(value: session),
      Provider.value(value: api),
      Provider(create: (_) => TmdbService()),
      Provider(create: (_) => AuthRepository(api, session)),
      ChangeNotifierProvider(create: (_) => LibraryRepository(api, session)..refreshStats()),
      Provider.value(value: social),
      ChangeNotifierProvider(create: (_) => PulseService(social, session), lazy: false),
    ],
    child: TvLibraryApp(session: session),
  ));
}

class TvLibraryApp extends StatefulWidget {
  const TvLibraryApp({super.key, required this.session});
  final SessionStore session;

  @override
  State<TvLibraryApp> createState() => _TvLibraryAppState();
}

class _TvLibraryAppState extends State<TvLibraryApp> {
  late final router = buildRouter(widget.session);

  @override
  Widget build(BuildContext context) {
    final mode = context.select<SessionStore, ThemeMode>((s) => s.themeMode);
    return MaterialApp.router(
      title: 'TV Library',
      debugShowCheckedModeBanner: false,
      themeMode: mode,
      theme: buildTheme(Brightness.light),
      darkTheme: buildTheme(Brightness.dark),
      routerConfig: router,
      builder: (context, child) {
        final dark = Theme.of(context).brightness == Brightness.dark;
        return AnnotatedRegion<SystemUiOverlayStyle>(
          value: (dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark).copyWith(
            statusBarColor: Colors.transparent,
            systemNavigationBarColor: Colors.transparent,
            systemNavigationBarContrastEnforced: false,
          ),
          child: child!,
        );
      },
    );
  }
}
