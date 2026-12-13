import 'package:flutter/material.dart';
import 'dart:async';

// Milestone 1: the Event model and the list of events
class Event {
  final String id;
  final String title;
  final String place;
  final String day;

  const Event({
    required this.id,
    required this.title,
    required this.place,
    required this.day,
  });
}

const List<Event> events = [
  Event(id: 'jazz', title: 'Jazz Night', place: 'Old City', day: 'Friday'),
  Event(id: 'film', title: 'Open Air Cinema', place: 'Seaside Park', day: 'Saturday'),
  Event(id: 'book', title: 'Book Fair', place: 'Fountain Square', day: 'Sunday'),
];

// Milestone 2: findEvent and the theme notifier
Event? findEvent(String id) {
  for (final event in events) {
    if (event.id == id) return event;
  }
  return null;
}

final ValueNotifier<ThemeMode> themeMode = ValueNotifier(ThemeMode.light);

// Milestone 3: the EventCard widget
class EventCard extends StatelessWidget {
  final Event event;
  final VoidCallback onTap;

  const EventCard({super.key, required this.event, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        leading: Hero(
          tag: 'event-${event.id}',
          child: CircleAvatar(child: Text(event.title[0])),
        ),
        title: Text(event.title),
        subtitle: Text('${event.place} - ${event.day}'),
        trailing: const ExcludeSemantics(child: Icon(Icons.chevron_right)),
        onTap: onTap,
      ),
    );
  }
}

// Milestone 4: the HomePage
class HomePage extends StatelessWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Baku Events'),
        actions: [
          IconButton(
            tooltip: 'Switch theme',
            icon: const Icon(Icons.dark_mode),
            onPressed: () {
              themeMode.value = themeMode.value == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark;
            },
          ),
        ],
      ),
      body: LayoutBuilder(
        builder: (context, constraints) {
          final columns = constraints.maxWidth >= 600 ? 2 : 1;
          return GridView.count(
            crossAxisCount: columns,
            childAspectRatio: columns == 2 ? 3 : 4,
            padding: const EdgeInsets.all(8),
            children: [
              for (final event in events)
                EventCard(
                  event: event,
                  onTap: () => context.push('/event/${event.id}'),
                ),
            ],
          );
        },
      ),
    );
  }
}

// Milestone 5: the DetailPage
class DetailPage extends StatelessWidget {
  final String id;

  const DetailPage({super.key, required this.id});

  Future<void> _buyTicket(BuildContext context, Event event) async {
    final bought = await context.push<bool>('/ticket', extra: event);
    if (!context.mounted) return;
    if (bought == true) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Tickets saved for ${event.title}')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final event = findEvent(id);
    if (event == null) {
      return Scaffold(
        appBar: AppBar(),
        body: const Center(child: Text('Event not found')),
      );
    }

    return Scaffold(
      appBar: AppBar(title: Text(event.title)),
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Hero(
              tag: 'event-${event.id}',
              child: CircleAvatar(
                radius: 60,
                child: Text(event.title[0], style: const TextStyle(fontSize: 40)),
              ),
            ),
            const SizedBox(height: 16),
            Semantics(
              header: true,
              child: Text(event.title, style: Theme.of(context).textTheme.headlineSmall),
            ),
            Text('${event.place} - ${event.day}'),
            const SizedBox(height: 24),
            FilledButton(
              onPressed: () => _buyTicket(context, event),
              child: const Text('Get tickets'),
            ),
          ],
        ),
      ),
    );
  }
}

// Milestone 6: the TicketPage
class TicketPage extends StatefulWidget {
  final Event event;

  const TicketPage({super.key, required this.event});

  @override
  State<TicketPage> createState() => _TicketPageState();
}

class _TicketPageState extends State<TicketPage> {
  int _count = 1;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('Tickets: ${widget.event.title}')),
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                IconButton(
                  tooltip: 'Fewer tickets',
                  icon: const Icon(Icons.remove),
                  onPressed: _count > 1 ? () => setState(() => _count--) : null,
                ),
                AnimatedSwitcher(
                  duration: const Duration(milliseconds: 200),
                  child: Text(
                    '$_count',
                    key: ValueKey(_count),
                    style: Theme.of(context).textTheme.headlineMedium,
                  ),
                ),
                IconButton(
                  tooltip: 'More tickets',
                  icon: const Icon(Icons.add),
                  onPressed: _count < 6 ? () => setState(() => _count++) : null,
                ),
              ],
            ),
            const SizedBox(height: 24),
            FilledButton(
              onPressed: () => context.pop(true),
              child: const Text('Confirm'),
            ),
          ],
        ),
      ),
    );
  }
}

// Milestone 7: the router
final GoRouter router = GoRouter(
  routes: [
    GoRoute(
      path: '/',
      builder: (context, state) => const HomePage(),
      routes: [
        GoRoute(
          path: 'event/:id',
          builder: (context, state) => DetailPage(id: state.pathParameters['id']!),
        ),
      ],
    ),
    GoRoute(
      path: '/ticket',
      builder: (context, state) => TicketPage(event: state.extra! as Event),
    ),
  ],
  errorBuilder: (context, state) => const Scaffold(
    body: Center(child: Text('Page not found')),
  ),
);

// Milestone 8: the app and main
class EventsApp extends StatelessWidget {
  const EventsApp({super.key});

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<ThemeMode>(
      valueListenable: themeMode,
      builder: (context, mode, child) {
        return MaterialApp.router(
          debugShowCheckedModeBanner: false,
          title: 'Baku Events',
          theme: ThemeData(colorSchemeSeed: Colors.deepPurple),
          darkTheme: ThemeData(colorSchemeSeed: Colors.deepPurple, brightness: Brightness.dark),
          themeMode: mode,
          routerConfig: router,
        );
      },
    );
  }
}

void main() {
  runApp(const EventsApp());
}

// ---- DevUp preview: a small stand-in for go_router ----
typedef GoRouterWidgetBuilder = Widget Function(BuildContext context, GoRouterState state);
typedef GoRouterRedirect = FutureOr<String?> Function(BuildContext context, GoRouterState state);

class GoRouterState {
  final Uri uri;
  final String matchedLocation;
  final Map<String, String> pathParameters;
  final Object? extra;
  final String? name;
  final String? fullPath;
  final Exception? error;
  GoRouterState({required this.uri, required this.matchedLocation, this.pathParameters = const {}, this.extra, this.name, this.fullPath, this.error});
  static GoRouterState of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<_GoPageScope>()!.state;
}

class GoRoute {
  final String path;
  final String? name;
  final GoRouterWidgetBuilder? builder;
  final GoRouterRedirect? redirect;
  final List<GoRoute> routes;
  GoRoute({required this.path, this.name, this.builder, this.redirect, this.routes = const []});
}

class _GoMatch {
  final GoRoute route;
  final String location;
  final String fullPath;
  final Map<String, String> params;
  _GoMatch(this.route, this.location, this.fullPath, this.params);
}

class _GoEntry {
  final String key;
  final String uri;
  final Object? extra;
  final _GoMatch? match;
  Completer<Object?>? completer;
  Object? result;
  _GoEntry(this.key, this.uri, this.match, this.extra);
}

String _goJoin(String parent, String child) {
  if (child.startsWith('/')) return child;
  return parent.endsWith('/') ? '$parent$child' : '$parent/$child';
}

List<String> _goSplit(String path) => path.split('/').where((s) => s.isNotEmpty).toList();

class GoRouter extends RouterConfig<Object> {
  final List<GoRoute> routes;
  final GoRouterRedirect? redirect;
  final GoRouterWidgetBuilder? errorBuilder;
  final String initialLocation;
  final Listenable? refreshListenable;

  GoRouter({required this.routes, this.redirect, this.errorBuilder, this.initialLocation = '/', this.refreshListenable, GlobalKey<NavigatorState>? navigatorKey, bool debugLogDiagnostics = false})
      : super(routerDelegate: _GoDelegate(navigatorKey ?? GlobalKey<NavigatorState>()), backButtonDispatcher: RootBackButtonDispatcher()) {
    _delegate.router = this;
    refreshListenable?.addListener(() => _delegate.refresh());
  }

  _GoDelegate get _delegate => routerDelegate as _GoDelegate;

  static GoRouter of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<_GoScope>()!.router;

  void go(String location, {Object? extra}) => _delegate.go(location, extra);
  Future<T?> push<T extends Object?>(String location, {Object? extra}) => _delegate.push(location, extra).then((v) => v as T?);
  Future<T?> pushReplacement<T extends Object?>(String location, {Object? extra}) {
    _delegate.dropTop();
    return push<T>(location, extra: extra);
  }

  void replace(String location, {Object? extra}) => pushReplacement(location, extra: extra);
  void pop<T extends Object?>([T? result]) => _delegate.navigatorKey.currentState?.pop(result);
  bool canPop() => _delegate.navigatorKey.currentState?.canPop() ?? false;
  void refresh() => _delegate.refresh();

  String namedLocation(String name, {Map<String, String> pathParameters = const {}, Map<String, dynamic> queryParameters = const {}}) {
    String? find(List<GoRoute> list, String base) {
      for (final r in list) {
        final full = _goJoin(base, r.path);
        if (r.name == name) return full;
        final deeper = find(r.routes, full);
        if (deeper != null) return deeper;
      }
      return null;
    }

    var path = find(routes, '') ?? (throw Exception('Unknown route name: $name'));
    pathParameters.forEach((k, v) => path = path.replaceAll(':$k', Uri.encodeComponent(v)));
    if (queryParameters.isEmpty) return path;
    return Uri(path: path, queryParameters: queryParameters.map((k, v) => MapEntry(k, '$v'))).toString();
  }

  void goNamed(String name, {Map<String, String> pathParameters = const {}, Map<String, dynamic> queryParameters = const {}, Object? extra}) =>
      go(namedLocation(name, pathParameters: pathParameters, queryParameters: queryParameters), extra: extra);
  Future<T?> pushNamed<T extends Object?>(String name, {Map<String, String> pathParameters = const {}, Map<String, dynamic> queryParameters = const {}, Object? extra}) =>
      push<T>(namedLocation(name, pathParameters: pathParameters, queryParameters: queryParameters), extra: extra);

  List<_GoMatch>? _match(String path) {
    final target = _goSplit(path);
    List<_GoMatch>? walk(List<GoRoute> list, String base) {
      for (final r in list) {
        final full = _goJoin(base, r.path);
        final pattern = _goSplit(full);
        if (pattern.length > target.length) continue;
        final params = <String, String>{};
        var ok = true;
        for (var i = 0; i < pattern.length; i++) {
          if (pattern[i].startsWith(':')) {
            params[pattern[i].substring(1)] = Uri.decodeComponent(target[i]);
          } else if (pattern[i] != target[i]) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        final here = _GoMatch(r, '/${target.take(pattern.length).join('/')}', full, params);
        if (pattern.length == target.length) return [here];
        final rest = walk(r.routes, full);
        if (rest != null) return [here, ...rest];
      }
      return null;
    }

    return walk(routes, '');
  }

  GoRouterState _state(String uri, _GoMatch? m, Object? extra, {Map<String, String>? params}) {
    final parsed = Uri.parse(uri);
    return GoRouterState(
      uri: parsed,
      matchedLocation: m?.location ?? parsed.path,
      pathParameters: params ?? m?.params ?? const {},
      extra: extra,
      name: m?.route.name,
      fullPath: m?.fullPath,
      error: m == null ? Exception('No route for $uri') : null,
    );
  }
}

class _GoDelegate extends RouterDelegate<Object> with ChangeNotifier {
  final GlobalKey<NavigatorState> navigatorKey;
  _GoDelegate(this.navigatorKey);

  late GoRouter router;
  List<_GoEntry> _stack = [];
  BuildContext? _context;
  bool _started = false;
  int _count = 0;

  Future<void> _resolve(String location, Object? extra, void Function(String, List<_GoMatch>?) done, [int depth = 0]) async {
    final matches = router._match(Uri.parse(location).path);
    String? next;
    final state = router._state(location, matches?.last, extra);
    if (router.redirect != null) next = await router.redirect!(_context!, state);
    if (next == null && matches != null) {
      for (final m in matches) {
        if (m.route.redirect != null) next = await m.route.redirect!(_context!, router._state(location, m, extra));
        if (next != null) break;
      }
    }
    if (next != null && next != location && depth < 5) return _resolve(next, extra, done, depth + 1);
    done(location, matches);
  }

  void go(String location, Object? extra) {
    _resolve(location, extra, (uri, matches) {
      final old = _stack;
      if (matches == null) {
        _stack = [_GoEntry('error:$uri', uri, null, extra)];
      } else {
        _stack = [
          for (var i = 0; i < matches.length; i++)
            _GoEntry('go:${matches[i].location}', uri, matches[i], i == matches.length - 1 ? extra : null),
        ];
      }
      for (final e in old) {
        if (e.completer != null && !e.completer!.isCompleted) e.completer!.complete(null);
      }
      notifyListeners();
    });
  }

  Future<Object?> push(String location, Object? extra) {
    final completer = Completer<Object?>();
    _resolve(location, extra, (uri, matches) {
      final entry = _GoEntry('push:${_count++}', uri, matches?.last, extra)..completer = completer;
      _stack = [..._stack, entry];
      notifyListeners();
    });
    return completer.future;
  }

  void dropTop() {
    if (_stack.isNotEmpty) _stack = _stack.sublist(0, _stack.length - 1);
  }

  void refresh() {
    if (_stack.isEmpty) return;
    final top = _stack.last;
    _resolve(top.uri, top.extra, (uri, matches) {
      if (uri != top.uri) {
        go(uri, null);
      } else {
        notifyListeners();
      }
    });
  }

  void _removed(String key) {
    final i = _stack.indexWhere((e) => e.key == key);
    if (i < 0) return;
    final entry = _stack[i];
    _stack = [..._stack]..removeAt(i);
    if (entry.completer != null && !entry.completer!.isCompleted) entry.completer!.complete(entry.result);
    notifyListeners();
  }

  Page<Object?> _page(_GoEntry e) {
    final state = router._state(e.uri, e.match, e.extra);
    return MaterialPage<Object?>(
      key: ValueKey(e.key),
      onPopInvoked: (didPop, result) {
        if (didPop) e.result = result;
      },
      child: _GoPageScope(
        state: state,
        child: Builder(builder: (context) {
          if (e.match?.route.builder != null) return e.match!.route.builder!(context, state);
          if (router.errorBuilder != null) return router.errorBuilder!(context, state);
          return Scaffold(body: Center(child: Text('No page at ${e.uri}')));
        }),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return _GoScope(
      router: router,
      child: Builder(builder: (inner) {
        _context = inner;
        if (!_started) {
          _started = true;
          WidgetsBinding.instance.addPostFrameCallback((_) => go(router.initialLocation, null));
        }
        if (_stack.isEmpty) return const SizedBox();
        return Navigator(
          key: navigatorKey,
          pages: [for (final e in _stack) _page(e)],
          onDidRemovePage: (page) => _removed((page.key as ValueKey<String>).value),
        );
      }),
    );
  }

  @override
  Future<bool> popRoute() async => await navigatorKey.currentState?.maybePop() ?? false;

  @override
  Future<void> setNewRoutePath(Object configuration) async {}
}

class _GoScope extends InheritedWidget {
  final GoRouter router;
  const _GoScope({required this.router, required super.child});
  @override
  bool updateShouldNotify(_GoScope oldWidget) => false;
}

class _GoPageScope extends InheritedWidget {
  final GoRouterState state;
  const _GoPageScope({required this.state, required super.child});
  @override
  bool updateShouldNotify(_GoPageScope oldWidget) => true;
}

extension GoRouterHelper on BuildContext {
  void go(String location, {Object? extra}) => GoRouter.of(this).go(location, extra: extra);
  Future<T?> push<T extends Object?>(String location, {Object? extra}) => GoRouter.of(this).push<T>(location, extra: extra);
  Future<T?> pushReplacement<T extends Object?>(String location, {Object? extra}) => GoRouter.of(this).pushReplacement<T>(location, extra: extra);
  void replace(String location, {Object? extra}) => GoRouter.of(this).replace(location, extra: extra);
  void pop<T extends Object?>([T? result]) => GoRouter.of(this).pop<T>(result);
  bool canPop() => GoRouter.of(this).canPop();
  void goNamed(String name, {Map<String, String> pathParameters = const {}, Map<String, dynamic> queryParameters = const {}, Object? extra}) =>
      GoRouter.of(this).goNamed(name, pathParameters: pathParameters, queryParameters: queryParameters, extra: extra);
  Future<T?> pushNamed<T extends Object?>(String name, {Map<String, String> pathParameters = const {}, Map<String, dynamic> queryParameters = const {}, Object? extra}) =>
      GoRouter.of(this).pushNamed<T>(name, pathParameters: pathParameters, queryParameters: queryParameters, extra: extra);
}

