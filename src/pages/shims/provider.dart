// ---- DevUp preview: a small stand-in for provider ----
abstract class SingleChildProvider extends StatelessWidget {
  const SingleChildProvider({super.key});
  Widget nest(Widget child);
}

class Provider<T> extends SingleChildProvider {
  final T Function(BuildContext context)? create;
  final T? value;
  final Widget? child;
  final void Function(BuildContext context, T value)? dispose;
  const Provider({super.key, required this.create, this.dispose, this.child}) : value = null;
  const Provider.value({super.key, required T this.value, this.child}) : create = null, dispose = null;

  static T of<T>(BuildContext context, {bool listen = true}) {
    final _PvScope<T>? scope = listen
        ? context.dependOnInheritedWidgetOfExactType<_PvScope<T>>()
        : context.getInheritedWidgetOfExactType<_PvScope<T>>();
    if (scope == null) throw StateError('No provider of $T found above this widget');
    return scope.holder.read();
  }

  @override
  Widget nest(Widget child) => _PvHost<T>(create: create, value: value, dispose: dispose, child: child);
  @override
  Widget build(BuildContext context) => nest(child!);
}

class ChangeNotifierProvider<T extends ChangeNotifier> extends Provider<T> {
  ChangeNotifierProvider({super.key, required T Function(BuildContext context) create, super.child})
      : super(create: create, dispose: (_, v) => v.dispose());
  const ChangeNotifierProvider.value({super.key, required super.value, super.child}) : super.value();
}

class MultiProvider extends StatelessWidget {
  final List<SingleChildProvider> providers;
  final Widget child;
  const MultiProvider({super.key, required this.providers, required this.child});
  @override
  Widget build(BuildContext context) {
    var tree = child;
    for (final p in providers.reversed) {
      tree = p.nest(tree);
    }
    return tree;
  }
}

class _PvHost<T> extends StatefulWidget {
  final T Function(BuildContext context)? create;
  final T? value;
  final void Function(BuildContext context, T value)? dispose;
  final Widget child;
  const _PvHost({required this.create, required this.value, required this.dispose, required this.child});
  @override
  State<_PvHost<T>> createState() => _PvHostState<T>();
}

class _PvHostState<T> extends State<_PvHost<T>> {
  T? _made;
  bool _has = false;
  Listenable? _listening;
  int _version = 0;

  void _changed() {
    if (mounted) setState(() => _version++);
  }

  void _listen(Object? v) {
    if (identical(v, _listening)) return;
    _listening?.removeListener(_changed);
    _listening = v is Listenable ? v : null;
    _listening?.addListener(_changed);
  }

  T read() {
    if (widget.create == null) return widget.value as T;
    if (!_has) {
      _made = widget.create!(context);
      _has = true;
      _listen(_made);
    }
    return _made as T;
  }

  @override
  void dispose() {
    _listening?.removeListener(_changed);
    if (_has) widget.dispose?.call(context, _made as T);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.create == null) _listen(widget.value);
    return _PvScope<T>(holder: this, version: _version, value: widget.value, child: widget.child);
  }
}

class _PvScope<T> extends InheritedWidget {
  final _PvHostState<T> holder;
  final int version;
  final T? value;
  const _PvScope({required this.holder, required this.version, required this.value, required super.child});
  @override
  bool updateShouldNotify(_PvScope<T> oldWidget) => oldWidget.version != version || oldWidget.value != value;
}

class Consumer<T> extends StatelessWidget {
  final Widget Function(BuildContext context, T value, Widget? child) builder;
  final Widget? child;
  const Consumer({super.key, required this.builder, this.child});
  @override
  Widget build(BuildContext context) => builder(context, Provider.of<T>(context), child);
}

class Selector<A, S> extends StatelessWidget {
  final S Function(BuildContext context, A value) selector;
  final Widget Function(BuildContext context, S value, Widget? child) builder;
  final Widget? child;
  const Selector({super.key, required this.selector, required this.builder, this.child});
  @override
  Widget build(BuildContext context) => builder(context, selector(context, Provider.of<A>(context)), child);
}

extension ProviderContext on BuildContext {
  T read<T>() => Provider.of<T>(this, listen: false);
  T watch<T>() => Provider.of<T>(this);
  R select<T, R>(R Function(T value) selector) => selector(Provider.of<T>(this));
}
