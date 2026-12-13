import 'package:flutter/material.dart';
import 'dart:async';

const cities = ['Baku', 'Ganja', 'Sheki', 'Lankaran', 'Quba'];

class FavoritesCubit extends Cubit<Set<String>> {
  FavoritesCubit() : super(const {});

  void toggle(String city) {
    final next = {...state};
    if (!next.remove(city)) next.add(city);
    emit(next);
  }
}

void main() {
  runApp(
    BlocProvider(
      create: (context) => FavoritesCubit(),
      child: const MaterialApp(home: CitiesPage()),
    ),
  );
}

class FavoritesBadge extends StatelessWidget {
  const FavoritesBadge({super.key});

  @override
  Widget build(BuildContext context) {
    final count = context.select<FavoritesCubit, int>((cubit) => cubit.state.length);
    return Padding(
      padding: const EdgeInsets.only(right: 16),
      child: Center(child: Text('Favorites: $count')),
    );
  }
}

class CitiesPage extends StatefulWidget {
  const CitiesPage({super.key});

  @override
  State<CitiesPage> createState() => _CitiesPageState();
}

class _CitiesPageState extends State<CitiesPage> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final visible = cities
        .where((city) => city.toLowerCase().contains(_query.toLowerCase()))
        .toList();

    return Scaffold(
      appBar: AppBar(
        title: const Text('Cities'),
        actions: const [FavoritesBadge()],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(16),
            child: TextField(
              decoration: const InputDecoration(
                labelText: 'Search',
                prefixIcon: Icon(Icons.search),
              ),
              onChanged: (value) => setState(() => _query = value),
            ),
          ),
          Expanded(
            child: BlocBuilder<FavoritesCubit, Set<String>>(
              builder: (context, favorites) {
                return ListView(
                  children: [
                    for (final city in visible)
                      ListTile(
                        title: Text(city),
                        trailing: IconButton(
                          tooltip: 'Favorite $city',
                          icon: Icon(
                            favorites.contains(city) ? Icons.star : Icons.star_border,
                          ),
                          onPressed: () => context.read<FavoritesCubit>().toggle(city),
                        ),
                      ),
                  ],
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

// ---- DevUp preview: a small stand-in for flutter_bloc ----
abstract class BlocBase<S> {
  S _state;
  bool _emitted = false;
  final _controller = StreamController<S>.broadcast();
  BlocBase(this._state);

  S get state => _state;
  Stream<S> get stream => _controller.stream;
  bool get isClosed => _controller.isClosed;

  void emit(S next) {
    if (isClosed) throw StateError('Cannot emit new states after calling close');
    if (next == _state && _emitted) return;
    onChange(Change<S>(currentState: _state, nextState: next));
    _state = next;
    _emitted = true;
    _controller.add(next);
  }

  void onChange(Change<S> change) {}
  void addError(Object error, [StackTrace? stackTrace]) => onError(error, stackTrace ?? StackTrace.current);
  void onError(Object error, StackTrace stackTrace) {}
  Future<void> close() => _controller.close();
}

class Change<S> {
  final S currentState;
  final S nextState;
  const Change({required this.currentState, required this.nextState});
  @override
  String toString() => 'Change { currentState: $currentState, nextState: $nextState }';
}

abstract class Cubit<S> extends BlocBase<S> {
  Cubit(super.initialState);
}

class Emitter<S> {
  final Bloc<dynamic, S> _bloc;
  Emitter(this._bloc);
  bool get isDone => _bloc.isClosed;
  void call(S state) => _bloc.emit(state);
  Future<void> forEach<T>(Stream<T> stream, {required S Function(T data) onData, S Function(Object error, StackTrace stackTrace)? onError}) async {
    await for (final data in stream) {
      if (isDone) break;
      call(onData(data));
    }
  }
}

abstract class Bloc<E, S> extends BlocBase<S> {
  Bloc(super.initialState);
  final List<bool Function(E)> _tests = [];
  final List<FutureOr<void> Function(E)> _handlers = [];

  void on<T extends E>(FutureOr<void> Function(T event, Emitter<S> emit) handler) {
    _tests.add((e) => e is T);
    _handlers.add((e) => handler(e as T, Emitter<S>(this)));
  }

  void add(E event) {
    onEvent(event);
    for (var i = 0; i < _tests.length; i++) {
      if (_tests[i](event)) {
        scheduleMicrotask(() async => await _handlers[i](event));
      }
    }
  }

  void onEvent(E event) {}
}

abstract class BlocProviderBase extends StatelessWidget {
  const BlocProviderBase({super.key});
  Widget nest(Widget child);
}

class BlocProvider<B extends BlocBase<dynamic>> extends BlocProviderBase {
  final B Function(BuildContext context)? create;
  final B? value;
  final Widget? child;
  final bool lazy;
  const BlocProvider({super.key, required B Function(BuildContext context) this.create, this.child, this.lazy = true}) : value = null;
  const BlocProvider.value({super.key, required B this.value, this.child}) : create = null, lazy = true;

  static B of<B extends BlocBase<dynamic>>(BuildContext context, {bool listen = false}) {
    final _BlocScope<B>? scope = listen
        ? context.dependOnInheritedWidgetOfExactType<_BlocScope<B>>()
        : context.getInheritedWidgetOfExactType<_BlocScope<B>>();
    if (scope == null) throw StateError('No BlocProvider of $B found above this widget');
    return scope.holder.read();
  }

  @override
  Widget nest(Widget child) => _BlocHost<B>(create: create, value: value, lazy: lazy, child: child);
  @override
  Widget build(BuildContext context) => nest(child!);
}

class MultiBlocProvider extends StatelessWidget {
  final List<BlocProviderBase> providers;
  final Widget child;
  const MultiBlocProvider({super.key, required this.providers, required this.child});
  @override
  Widget build(BuildContext context) {
    var tree = child;
    for (final p in providers.reversed) {
      tree = p.nest(tree);
    }
    return tree;
  }
}

class _BlocHost<B extends BlocBase<dynamic>> extends StatefulWidget {
  final B Function(BuildContext context)? create;
  final B? value;
  final bool lazy;
  final Widget child;
  const _BlocHost({required this.create, required this.value, required this.lazy, required this.child});
  @override
  State<_BlocHost<B>> createState() => _BlocHostState<B>();
}

class _BlocHostState<B extends BlocBase<dynamic>> extends State<_BlocHost<B>> {
  B? _made;
  StreamSubscription<dynamic>? _sub;
  Object? _listening;
  int _version = 0;

  void _listen(B bloc) {
    if (identical(bloc, _listening)) return;
    _sub?.cancel();
    _listening = bloc;
    _sub = bloc.stream.listen((_) {
      if (mounted) setState(() => _version++);
    });
  }

  B read() {
    if (widget.create == null) return widget.value!;
    if (_made == null) {
      _made = widget.create!(context);
      _listen(_made!);
    }
    return _made!;
  }

  @override
  void initState() {
    super.initState();
    if (!widget.lazy) read();
  }

  @override
  void dispose() {
    _sub?.cancel();
    _made?.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.create == null) _listen(widget.value!);
    return _BlocScope<B>(holder: this, version: _version, child: widget.child);
  }
}

class _BlocScope<B extends BlocBase<dynamic>> extends InheritedWidget {
  final _BlocHostState<B> holder;
  final int version;
  const _BlocScope({required this.holder, required this.version, required super.child});
  @override
  bool updateShouldNotify(_BlocScope<B> oldWidget) => oldWidget.version != version;
}

class BlocConsumer<B extends BlocBase<S>, S> extends StatefulWidget {
  final B? bloc;
  final Widget Function(BuildContext context, S state) builder;
  final void Function(BuildContext context, S state)? listener;
  final bool Function(S previous, S current)? buildWhen;
  final bool Function(S previous, S current)? listenWhen;
  const BlocConsumer({super.key, this.bloc, required this.builder, this.listener, this.buildWhen, this.listenWhen});
  @override
  State<BlocConsumer<B, S>> createState() => _BlocConsumerState<B, S>();
}

class _BlocConsumerState<B extends BlocBase<S>, S> extends State<BlocConsumer<B, S>> {
  late B _bloc;
  late S _previous;
  late S _shown;
  StreamSubscription<S>? _sub;

  void _attach(B bloc) {
    _bloc = bloc;
    _previous = bloc.state;
    _shown = bloc.state;
    _sub = bloc.stream.listen((state) {
      if (!mounted) return;
      if (widget.listener != null && (widget.listenWhen?.call(_previous, state) ?? true)) {
        widget.listener!(context, state);
      }
      if (widget.buildWhen?.call(_previous, state) ?? true) {
        setState(() => _shown = state);
      }
      _previous = state;
    });
  }

  @override
  void initState() {
    super.initState();
    _attach(widget.bloc ?? BlocProvider.of<B>(context));
  }

  @override
  void didUpdateWidget(BlocConsumer<B, S> oldWidget) {
    super.didUpdateWidget(oldWidget);
    final next = widget.bloc ?? BlocProvider.of<B>(context);
    if (!identical(next, _bloc)) {
      _sub?.cancel();
      _attach(next);
    }
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.builder(context, _shown);
}

class BlocBuilder<B extends BlocBase<S>, S> extends StatelessWidget {
  final B? bloc;
  final Widget Function(BuildContext context, S state) builder;
  final bool Function(S previous, S current)? buildWhen;
  const BlocBuilder({super.key, this.bloc, required this.builder, this.buildWhen});
  @override
  Widget build(BuildContext context) => BlocConsumer<B, S>(bloc: bloc, builder: builder, buildWhen: buildWhen);
}

class BlocListener<B extends BlocBase<S>, S> extends StatelessWidget {
  final B? bloc;
  final void Function(BuildContext context, S state) listener;
  final bool Function(S previous, S current)? listenWhen;
  final Widget child;
  const BlocListener({super.key, this.bloc, required this.listener, this.listenWhen, required this.child});
  @override
  Widget build(BuildContext context) => BlocConsumer<B, S>(
      bloc: bloc, listener: listener, listenWhen: listenWhen, buildWhen: (_, _) => false, builder: (_, _) => child);
}

extension BlocContext on BuildContext {
  B read<B extends BlocBase<dynamic>>() => BlocProvider.of<B>(this);
  B watch<B extends BlocBase<dynamic>>() => BlocProvider.of<B>(this, listen: true);
  R select<B extends BlocBase<dynamic>, R>(R Function(B bloc) selector) => selector(BlocProvider.of<B>(this, listen: true));
}

