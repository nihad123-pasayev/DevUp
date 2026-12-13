import 'package:flutter/material.dart';
import 'dart:async';

class Order {
  final String item;
  final int quantity;
  final double price;

  const Order({required this.item, required this.quantity, required this.price});

  double get total => quantity * price;
}

final _router = GoRouter(
  routes: [
    GoRoute(
      path: '/',
      builder: (context, state) => const CartPage(),
    ),
    GoRoute(
      path: '/summary',
      builder: (context, state) {
        final order = state.extra as Order;
        return SummaryPage(order: order);
      },
    ),
  ],
);

void main() {
  runApp(MaterialApp.router(routerConfig: _router));
}

class CartPage extends StatefulWidget {
  const CartPage({super.key});

  @override
  State<CartPage> createState() => _CartPageState();
}

class _CartPageState extends State<CartPage> {
  static const _order = Order(item: 'Tea cups', quantity: 3, price: 4.5);
  String _status = 'Not ordered yet';

  Future<void> _checkout() async {
    final confirmed = await context.push<bool>('/summary', extra: _order);
    if (!mounted) return;
    setState(() {
      _status = confirmed == true ? 'Order placed' : 'Order cancelled';
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Cart')),
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text('${_order.quantity} x ${_order.item}'),
            const SizedBox(height: 8),
            Text(_status, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 16),
            FilledButton(onPressed: _checkout, child: const Text('Checkout')),
          ],
        ),
      ),
    );
  }
}

class SummaryPage extends StatelessWidget {
  final Order order;

  const SummaryPage({super.key, required this.order});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Summary')),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Item: ${order.item}'),
            Text('Quantity: ${order.quantity}'),
            Text('Total: ${order.total.toStringAsFixed(2)} AZN'),
            const SizedBox(height: 24),
            Row(
              children: [
                OutlinedButton(
                  onPressed: () => context.pop(false),
                  child: const Text('Cancel'),
                ),
                const SizedBox(width: 12),
                FilledButton(
                  onPressed: () => context.pop(true),
                  child: const Text('Confirm'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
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

