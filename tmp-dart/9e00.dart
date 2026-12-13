import 'package:flutter/material.dart';
import 'dart:async'; import 'package:flutter/scheduler.dart';

class Todo {
  final String id;
  final String title;
  final bool done;

  const Todo({required this.id, required this.title, this.done = false});

  Todo copyWith({bool? done}) {
    return Todo(id: id, title: title, done: done ?? this.done);
  }
}

class TodosNotifier extends Notifier<List<Todo>> {
  @override
  List<Todo> build() {
    return const [
      Todo(id: '1', title: 'Buy bread'),
      Todo(id: '2', title: 'Call grandma'),
    ];
  }

  void add(String title) {
    state = [...state, Todo(id: '${DateTime.now().microsecondsSinceEpoch}', title: title)];
  }

  void toggle(String id) {
    state = [
      for (final todo in state)
        if (todo.id == id) todo.copyWith(done: !todo.done) else todo,
    ];
  }

  void remove(String id) {
    state = state.where((todo) => todo.id != id).toList();
  }
}

final todosProvider = NotifierProvider<TodosNotifier, List<Todo>>(TodosNotifier.new);

final remainingProvider = Provider<int>((ref) {
  return ref.watch(todosProvider).where((todo) => !todo.done).length;
});

void main() {
  runApp(const ProviderScope(child: MaterialApp(home: TodoPage())));
}

class TodoPage extends ConsumerStatefulWidget {
  const TodoPage({super.key});

  @override
  ConsumerState<TodoPage> createState() => _TodoPageState();
}

class _TodoPageState extends ConsumerState<TodoPage> {
  final _controller = TextEditingController();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _add() {
    final title = _controller.text.trim();
    if (title.isEmpty) return;
    ref.read(todosProvider.notifier).add(title);
    _controller.clear();
  }

  @override
  Widget build(BuildContext context) {
    final todos = ref.watch(todosProvider);
    final remaining = ref.watch(remainingProvider);

    return Scaffold(
      appBar: AppBar(title: Text('Todos ($remaining left)')),
      body: Column(
        children: [
          Expanded(
            child: ListView(
              children: [
                for (final todo in todos)
                  ListTile(
                    leading: Checkbox(
                      value: todo.done,
                      onChanged: (_) => ref.read(todosProvider.notifier).toggle(todo.id),
                    ),
                    title: Text(todo.title),
                    trailing: IconButton(
                      tooltip: 'Delete ${todo.title}',
                      icon: const Icon(Icons.delete),
                      onPressed: () => ref.read(todosProvider.notifier).remove(todo.id),
                    ),
                  ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _controller,
                    decoration: const InputDecoration(labelText: 'New todo'),
                    onSubmitted: (_) => _add(),
                  ),
                ),
                const SizedBox(width: 8),
                FilledButton(onPressed: _add, child: const Text('Add')),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// ---- DevUp preview: a small stand-in for flutter_riverpod ----
abstract class ProviderBase<S> {
  S create(_RpElement<S> ref);
  bool get autoDispose => false;
}

abstract class Ref {
  T watch<T>(ProviderBase<T> provider);
  T read<T>(ProviderBase<T> provider);
  void listen<T>(ProviderBase<T> provider, void Function(T? previous, T next) listener);
  void invalidate(ProviderBase<dynamic> provider);
  void invalidateSelf();
  T refresh<T>(ProviderBase<T> provider);
  void onDispose(void Function() callback);
}

class ProviderContainer {
  final Map<ProviderBase<dynamic>, _RpElement<dynamic>> _elements = {};
  final Map<ProviderBase<dynamic>, ProviderBase<dynamic>> _overrides = {};

  ProviderContainer({List<Override> overrides = const []}) {
    for (final o in overrides) {
      _overrides[o.origin] = o.replacement;
    }
  }

  _RpElement<T> _element<T>(ProviderBase<T> provider) {
    final found = _elements[provider];
    if (found != null) return found as _RpElement<T>;
    final element = _RpElement<T>(this, (_overrides[provider] as ProviderBase<T>?) ?? provider);
    _elements[provider] = element;
    element.build();
    return element;
  }

  T read<T>(ProviderBase<T> provider) => _element(provider).value;

  void invalidate(ProviderBase<dynamic> provider) {
    if (provider is _RpFuture) {
      invalidate(provider.parent);
    } else {
      _elements[provider]?.build();
    }
  }

  T refresh<T>(ProviderBase<T> provider) {
    invalidate(provider);
    return read(provider);
  }

  void dispose() {
    for (final e in _elements.values) {
      e.clean();
    }
    _elements.clear();
  }
}

class _RpElement<S> implements Ref {
  final ProviderContainer container;
  final ProviderBase<S> provider;
  _RpElement(this.container, this.provider);

  late S value;
  bool has = false;
  Object? error;
  Object? notifier;
  Future<dynamic>? future;
  int generation = 0;
  final Set<void Function()> listeners = {};
  final List<void Function()> _cleanup = [];

  void set(S next) {
    final same = has && (identical(value, next) || (next is! AsyncValue && value == next));
    value = next;
    has = true;
    if (!same) {
      for (final l in List.of(listeners)) {
        l();
      }
    }
  }

  void clean() {
    for (final c in _cleanup) {
      c();
    }
    _cleanup.clear();
  }

  void build() {
    clean();
    generation++;
    set(provider.create(this));
  }

  void subscribe(void Function() listener) => listeners.add(listener);

  @override
  T watch<T>(ProviderBase<T> other) {
    final e = container._element(other);
    void changed() => build();
    e.listeners.add(changed);
    _cleanup.add(() => e.listeners.remove(changed));
    return e.value;
  }

  @override
  T read<T>(ProviderBase<T> other) => container.read(other);
  @override
  void listen<T>(ProviderBase<T> other, void Function(T? previous, T next) listener) {
    final e = container._element(other);
    T previous = e.value;
    void changed() {
      final next = e.value;
      listener(previous, next);
      previous = next;
    }

    e.listeners.add(changed);
    _cleanup.add(() => e.listeners.remove(changed));
  }

  @override
  void invalidate(ProviderBase<dynamic> other) => container.invalidate(other);
  @override
  void invalidateSelf() => build();
  @override
  T refresh<T>(ProviderBase<T> other) => container.refresh(other);
  @override
  void onDispose(void Function() callback) => _cleanup.add(callback);
}

class Override {
  final ProviderBase<dynamic> origin;
  final ProviderBase<dynamic> replacement;
  Override(this.origin, this.replacement);
}

class Provider<T> extends ProviderBase<T> {
  final T Function(Ref ref) _create;
  Provider(this._create);
  @override
  T create(_RpElement<T> ref) => _create(ref);
  Override overrideWithValue(T value) => Override(this, Provider<T>((_) => value));
  Override overrideWith(T Function(Ref ref) create) => Override(this, Provider<T>(create));
}

class StateController<T> {
  final _RpElement<T> _e;
  StateController(this._e);
  T get state => _e.value;
  set state(T v) => _e.set(v);
  void update(T Function(T state) change) => state = change(state);
}

class StateProvider<T> extends ProviderBase<T> {
  final T Function(Ref ref) _create;
  StateProvider(this._create);
  @override
  T create(_RpElement<T> ref) => _create(ref);
  ProviderBase<StateController<T>> get notifier => _cached ??= _RpStateNotifier<T>(this);
  ProviderBase<StateController<T>>? _cached;
}

class _RpStateNotifier<T> extends ProviderBase<StateController<T>> {
  final StateProvider<T> parent;
  _RpStateNotifier(this.parent);
  @override
  StateController<T> create(_RpElement<StateController<T>> ref) => StateController<T>(ref.container._element(parent));
}

sealed class AsyncValue<T> {
  const AsyncValue();
  static Future<AsyncValue<T>> guard<T>(Future<T> Function() future) async {
    try {
      return AsyncData<T>(await future());
    } catch (e, st) {
      return AsyncError<T>(e, st);
    }
  }

  T? get value => null;
  Object? get error => null;
  StackTrace? get stackTrace => null;
  bool get hasValue => false;
  bool get hasError => error != null;
  bool get isLoading => false;
  T get requireValue => hasValue ? value as T : throw StateError('No value yet');

  R when<R>({required R Function(T data) data, required R Function(Object error, StackTrace stackTrace) error, required R Function() loading, bool skipLoadingOnRefresh = true}) {
    if (isLoading && !(skipLoadingOnRefresh && (hasValue || hasError))) return loading();
    if (hasError) return error(this.error!, stackTrace ?? StackTrace.empty);
    return data(value as T);
  }

  R maybeWhen<R>({R Function(T data)? data, R Function(Object error, StackTrace stackTrace)? error, R Function()? loading, required R Function() orElse}) => when(
      data: data ?? (_) => orElse(), error: error ?? (_, _) => orElse(), loading: loading ?? orElse);
  R? whenOrNull<R>({R Function(T data)? data, R Function(Object error, StackTrace stackTrace)? error, R Function()? loading}) => when(
      data: data ?? (_) => null, error: error ?? (_, _) => null, loading: loading ?? () => null);
}

class AsyncData<T> extends AsyncValue<T> {
  @override
  final T value;
  const AsyncData(this.value);
  @override
  bool get hasValue => true;
}

class AsyncError<T> extends AsyncValue<T> {
  @override
  final Object error;
  @override
  final StackTrace stackTrace;
  const AsyncError(this.error, this.stackTrace);
}

class AsyncLoading<T> extends AsyncValue<T> {
  final AsyncValue<T>? previous;
  const AsyncLoading([this.previous]);
  @override
  bool get isLoading => true;
  @override
  T? get value => previous?.value;
  @override
  bool get hasValue => previous?.hasValue ?? false;
  @override
  Object? get error => previous?.error;
  @override
  StackTrace? get stackTrace => previous?.stackTrace;
}

void _rpRun<T>(_RpElement<AsyncValue<T>> ref, Future<T> future) {
  final generation = ref.generation;
  ref.future = future;
  future.then((v) {
    if (generation == ref.generation) ref.set(AsyncData<T>(v));
  }, onError: (Object e, StackTrace st) {
    if (generation == ref.generation) ref.set(AsyncError<T>(e, st));
  });
}

class _RpFuture<T> extends ProviderBase<Future<T>> {
  final ProviderBase<AsyncValue<T>> parent;
  _RpFuture(this.parent);
  @override
  Future<T> create(_RpElement<Future<T>> ref) {
    final source = ref.container._element(parent);
    void changed() {
      final f = source.future as Future<T>;
      if (!identical(f, ref.value)) ref.set(f);
    }

    source.listeners.add(changed);
    ref.onDispose(() => source.listeners.remove(changed));
    return source.future as Future<T>;
  }
}

class FutureProvider<T> extends ProviderBase<AsyncValue<T>> {
  final Future<T> Function(Ref ref) _create;
  FutureProvider(this._create);
  @override
  AsyncValue<T> create(_RpElement<AsyncValue<T>> ref) {
    final loading = AsyncLoading<T>(ref.has ? ref.value : null);
    _rpRun<T>(ref, Future<T>.sync(() => _create(ref)));
    return loading;
  }

  ProviderBase<Future<T>> get future => _cached ??= _RpFuture<T>(this);
  ProviderBase<Future<T>>? _cached;
  Override overrideWith(Future<T> Function(Ref ref) create) => Override(this, FutureProvider<T>(create));
}

class StreamProvider<T> extends ProviderBase<AsyncValue<T>> {
  final Stream<T> Function(Ref ref) _create;
  StreamProvider(this._create);
  @override
  AsyncValue<T> create(_RpElement<AsyncValue<T>> ref) {
    final sub = _create(ref).listen((v) => ref.set(AsyncData<T>(v)), onError: (Object e, StackTrace st) => ref.set(AsyncError<T>(e, st)));
    ref.onDispose(sub.cancel);
    return AsyncLoading<T>();
  }
}

abstract class Notifier<S> {
  late _RpElement<S> _e;
  Ref get ref => _e;
  S build();
  S get state => _e.value;
  set state(S v) => _e.set(v);
}

class NotifierProvider<N extends Notifier<S>, S> extends ProviderBase<S> {
  final N Function() _create;
  NotifierProvider(this._create);
  @override
  S create(_RpElement<S> ref) {
    final n = (ref.notifier as N?) ?? (_create().._e = ref);
    ref.notifier = n;
    return n.build();
  }

  ProviderBase<N> get notifier => _cached ??= _RpNotifierRef<N, S>(this);
  ProviderBase<N>? _cached;
  Override overrideWith(N Function() create) => Override(this, NotifierProvider<N, S>(create));
}

class _RpNotifierRef<N, S> extends ProviderBase<N> {
  final ProviderBase<S> parent;
  _RpNotifierRef(this.parent);
  @override
  N create(_RpElement<N> ref) => ref.container._element(parent).notifier as N;
}

abstract class AsyncNotifier<T> {
  late _RpElement<AsyncValue<T>> _e;
  Ref get ref => _e;
  FutureOr<T> build();
  AsyncValue<T> get state => _e.value;
  set state(AsyncValue<T> v) => _e.set(v);
  Future<T> get future => _e.future as Future<T>;
}

class AsyncNotifierProvider<N extends AsyncNotifier<T>, T> extends ProviderBase<AsyncValue<T>> {
  final N Function() _create;
  AsyncNotifierProvider(this._create);
  @override
  AsyncValue<T> create(_RpElement<AsyncValue<T>> ref) {
    final n = (ref.notifier as N?) ?? (_create().._e = ref);
    ref.notifier = n;
    final loading = AsyncLoading<T>(ref.has ? ref.value : null);
    _rpRun<T>(ref, Future<T>.sync(() => n.build()));
    return loading;
  }

  ProviderBase<N> get notifier => _cached ??= _RpNotifierRef<N, AsyncValue<T>>(this);
  ProviderBase<N>? _cached;
  ProviderBase<Future<T>> get future => _cachedFuture ??= _RpFuture<T>(this);
  ProviderBase<Future<T>>? _cachedFuture;
}

class ProviderScope extends StatefulWidget {
  final Widget child;
  final List<Override> overrides;
  const ProviderScope({super.key, required this.child, this.overrides = const []});
  @override
  State<ProviderScope> createState() => _ProviderScopeState();
}

class _ProviderScopeState extends State<ProviderScope> {
  late final container = ProviderContainer(overrides: widget.overrides);
  @override
  void dispose() {
    container.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => _RpScope(container: container, child: widget.child);
}

class _RpScope extends InheritedWidget {
  final ProviderContainer container;
  const _RpScope({required this.container, required super.child});
  @override
  bool updateShouldNotify(_RpScope oldWidget) => false;
}

abstract class WidgetRef {
  T watch<T>(ProviderBase<T> provider);
  T read<T>(ProviderBase<T> provider);
  void listen<T>(ProviderBase<T> provider, void Function(T? previous, T next) listener);
  void invalidate(ProviderBase<dynamic> provider);
  T refresh<T>(ProviderBase<T> provider);
}

abstract class ConsumerStatefulWidget extends StatefulWidget {
  const ConsumerStatefulWidget({super.key});
  @override
  ConsumerState<ConsumerStatefulWidget> createState();
}

abstract class ConsumerState<W extends ConsumerStatefulWidget> extends State<W> implements WidgetRef {
  final Map<ProviderBase<dynamic>, void Function()> _watched = {};
  final Map<ProviderBase<dynamic>, void Function()> _listened = {};

  WidgetRef get ref => this;
  ProviderContainer get _container => context.getInheritedWidgetOfExactType<_RpScope>()!.container;

  void _rebuild() {
    if (!mounted) return;
    if (WidgetsBinding.instance.schedulerPhase == SchedulerPhase.persistentCallbacks) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) setState(() {});
      });
    } else {
      setState(() {});
    }
  }

  @override
  T watch<T>(ProviderBase<T> provider) {
    final e = _container._element(provider);
    if (!_watched.containsKey(provider)) {
      void changed() => _rebuild();
      e.listeners.add(changed);
      _watched[provider] = () => e.listeners.remove(changed);
    }
    return e.value;
  }

  @override
  T read<T>(ProviderBase<T> provider) => _container.read(provider);
  @override
  void listen<T>(ProviderBase<T> provider, void Function(T? previous, T next) listener) {
    final e = _container._element(provider);
    _listened.remove(provider)?.call();
    T previous = e.value;
    void changed() {
      final next = e.value;
      listener(previous, next);
      previous = next;
    }

    e.listeners.add(changed);
    _listened[provider] = () => e.listeners.remove(changed);
  }

  @override
  void invalidate(ProviderBase<dynamic> provider) => _container.invalidate(provider);
  @override
  T refresh<T>(ProviderBase<T> provider) => _container.refresh(provider);

  @override
  void dispose() {
    for (final stop in [..._watched.values, ..._listened.values]) {
      stop();
    }
    super.dispose();
  }
}

abstract class ConsumerWidget extends ConsumerStatefulWidget {
  const ConsumerWidget({super.key});
  Widget build(BuildContext context, WidgetRef ref);
  @override
  ConsumerState<ConsumerWidget> createState() => _ConsumerWidgetState();
}

class _ConsumerWidgetState extends ConsumerState<ConsumerWidget> {
  @override
  Widget build(BuildContext context) => widget.build(context, this);
}

class Consumer extends ConsumerWidget {
  final Widget Function(BuildContext context, WidgetRef ref, Widget? child) builder;
  final Widget? child;
  const Consumer({super.key, required this.builder, this.child});
  @override
  Widget build(BuildContext context, WidgetRef ref) => builder(context, ref, child);
}

