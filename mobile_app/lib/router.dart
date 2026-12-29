import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import 'data/services/session_store.dart';
import 'ui/features/account/account_screen.dart';
import 'ui/features/auth/auth_screen.dart';
import 'ui/features/discover/discover_screen.dart';
import 'ui/features/friends/friend_screen.dart';
import 'ui/features/friends/friends_screen.dart';
import 'ui/features/home/home_screen.dart';
import 'ui/features/library/library_screen.dart';
import 'ui/features/party/party_screen.dart';
import 'ui/features/shell/app_shell.dart';
import 'ui/features/title/title_screen.dart';
import 'ui/features/watch/watch_screen.dart';

final rootNavigatorKey = GlobalKey<NavigatorState>();

GoRouter buildRouter(SessionStore session) => GoRouter(
      navigatorKey: rootNavigatorKey,
      initialLocation: '/home',
      refreshListenable: session,
      redirect: (context, state) {
        final onAuth = state.matchedLocation == '/login' || state.matchedLocation == '/register';
        if (!session.signedIn) return onAuth ? null : '/login';
        if (onAuth) return '/home';
        return null;
      },
      routes: [
        GoRoute(path: '/login', builder: (_, _) => const AuthScreen(register: false)),
        GoRoute(path: '/register', builder: (_, _) => const AuthScreen(register: true)),
        StatefulShellRoute.indexedStack(
          builder: (context, state, shell) => AppShell(shell: shell),
          branches: [
            StatefulShellBranch(routes: [GoRoute(path: '/home', builder: (_, _) => const HomeScreen())]),
            StatefulShellBranch(routes: [
              GoRoute(path: '/library', builder: (_, state) => LibraryScreen(initialStatus: state.uri.queryParameters['status'])),
            ]),
            StatefulShellBranch(routes: [GoRoute(path: '/discover', builder: (_, _) => const DiscoverScreen())]),
            StatefulShellBranch(routes: [GoRoute(path: '/friends', builder: (_, _) => const FriendsScreen())]),
          ],
        ),
        // Full-screen pages, above the tab bar.
        GoRoute(
          path: '/title/:type/:id',
          parentNavigatorKey: rootNavigatorKey,
          builder: (_, s) => TitleScreen(type: s.pathParameters['type']!, tmdbId: int.parse(s.pathParameters['id']!)),
        ),
        GoRoute(
          path: '/watch/:type/:id',
          parentNavigatorKey: rootNavigatorKey,
          builder: (_, s) => WatchScreen(
            type: s.pathParameters['type']!,
            tmdbId: int.parse(s.pathParameters['id']!),
            season: int.tryParse(s.uri.queryParameters['s'] ?? ''),
            episode: int.tryParse(s.uri.queryParameters['e'] ?? ''),
            together: s.uri.queryParameters['together'] == '1',
          ),
        ),
        GoRoute(
          path: '/party/:id',
          parentNavigatorKey: rootNavigatorKey,
          builder: (_, s) => PartyScreen(partyId: s.pathParameters['id']!, inviteOnOpen: s.uri.queryParameters['invite'] == '1'),
        ),
        GoRoute(path: '/user/:id', parentNavigatorKey: rootNavigatorKey, builder: (_, s) => FriendScreen(friendId: s.pathParameters['id']!)),
        GoRoute(path: '/account', parentNavigatorKey: rootNavigatorKey, builder: (_, _) => const AccountScreen()),
      ],
    );
