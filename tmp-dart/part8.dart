import 'dart:convert';

import 'package:flutter/material.dart';

// ===== Part 1: the habit model =====
enum HabitColor { amber, teal, purple, red }

extension HabitColorX on HabitColor {
  Color get color => switch (this) {
        HabitColor.amber => Colors.amber,
        HabitColor.teal => Colors.teal,
        HabitColor.purple => Colors.purple,
        HabitColor.red => Colors.red,
      };
}

extension DayKey on DateTime {
  String get dayKey => '$year-${month.toString().padLeft(2, '0')}-${day.toString().padLeft(2, '0')}';

  DateTime get dateOnly => DateTime(year, month, day);
}

class Habit {
  const Habit({
    required this.id,
    required this.name,
    this.color = HabitColor.teal,
    this.goalPerWeek = 7,
    this.doneDays = const <String>{},
  });
  final String id;
  final String name;
  final HabitColor color;
  final int goalPerWeek;
  final Set<String> doneDays;

  bool isDoneOn(DateTime day) => doneDays.contains(day.dayKey);

  Habit toggle(DateTime day) {
    final next = {...doneDays};
    if (!next.remove(day.dayKey)) next.add(day.dayKey);
    return copyWith(doneDays: next);
  }

  int streak(DateTime today) {
    var count = 0;
    var day = today.dateOnly;
    while (isDoneOn(day)) {
      count++;
      day = day.subtract(const Duration(days: 1));
    }
    return count;
  }

  int doneThisWeek(DateTime today) {
    final monday = today.dateOnly.subtract(Duration(days: today.weekday - 1));
    return List.generate(7, (i) => monday.add(Duration(days: i))).where(isDoneOn).length;
  }

  Habit copyWith({String? name, HabitColor? color, int? goalPerWeek, Set<String>? doneDays}) => Habit(
        id: id,
        name: name ?? this.name,
        color: color ?? this.color,
        goalPerWeek: goalPerWeek ?? this.goalPerWeek,
        doneDays: doneDays ?? this.doneDays,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'color': color.name,
        'goalPerWeek': goalPerWeek,
        'doneDays': doneDays.toList()..sort(),
      };

  factory Habit.fromJson(Map<String, dynamic> json) => Habit(
        id: json['id'] as String,
        name: json['name'] as String,
        color: HabitColor.values.byName(json['color'] as String? ?? 'teal'),
        goalPerWeek: json['goalPerWeek'] as int? ?? 7,
        doneDays: Set<String>.from(json['doneDays'] as List? ?? const []),
      );
}

final kToday = DateTime(2027, 3, 10); // a Wednesday
final kSampleHabits = [
  Habit(id: 'h1', name: 'Read 20 pages', color: HabitColor.amber, goalPerWeek: 5, doneDays: {'2027-03-08', '2027-03-09', '2027-03-10'}),
  Habit(id: 'h2', name: 'Drink water', doneDays: {'2027-03-09'}),
  Habit(id: 'h3', name: 'Practice Flutter', color: HabitColor.purple, goalPerWeek: 4, doneDays: {'2027-03-07', '2027-03-08', '2027-03-10'}),
];

// ===== Part 2: home screen widgets =====
class HabitTile extends StatelessWidget {
  const HabitTile({super.key, required this.habit, required this.today, required this.onToggle, this.onTap});
  final Habit habit;
  final DateTime today;
  final VoidCallback onToggle;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final done = habit.isDoneOn(today);
    final progress = (habit.doneThisWeek(today) / habit.goalPerWeek).clamp(0.0, 1.0).toDouble();
    return Card(
      child: ListTile(
        onTap: onTap,
        leading: CircleAvatar(
          backgroundColor: habit.color.color,
          child: Text(habit.name[0].toUpperCase()),
        ),
        title: Text(
          habit.name,
          style: TextStyle(decoration: done ? TextDecoration.lineThrough : null),
        ),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Streak ${habit.streak(today)} · ${habit.doneThisWeek(today)}/${habit.goalPerWeek} this week'),
            const SizedBox(height: 6),
            LinearProgressIndicator(value: progress),
          ],
        ),
        trailing: IconButton(
          icon: Icon(done ? Icons.check_circle : Icons.radio_button_unchecked),
          color: habit.color.color,
          onPressed: onToggle,
        ),
      ),
    );
  }
}

class EmptyHabits extends StatelessWidget {
  const EmptyHabits({super.key});

  @override
  Widget build(BuildContext context) => const Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.spa_outlined, size: 64),
            SizedBox(height: 12),
            Text('No habits yet. Tap + to add one.'),
          ],
        ),
      );
}

class AddHabitForm extends StatefulWidget {
  const AddHabitForm({super.key, required this.onSave});
  final ValueChanged<Habit> onSave;

  @override
  State<AddHabitForm> createState() => _AddHabitFormState();
}

class _AddHabitFormState extends State<AddHabitForm> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  HabitColor _color = HabitColor.teal;
  double _goal = 5;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  void _submit() {
    if (!_formKey.currentState!.validate()) return;
    widget.onSave(Habit(
      id: DateTime.now().microsecondsSinceEpoch.toString(),
      name: _name.text.trim(),
      color: _color,
      goalPerWeek: _goal.round(),
    ));
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Form(
        key: _formKey,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            TextFormField(
              controller: _name,
              decoration: const InputDecoration(labelText: 'Habit name'),
              validator: (v) => (v == null || v.trim().length < 2) ? 'Use at least 2 letters' : null,
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              children: [
                for (final c in HabitColor.values)
                  ChoiceChip(
                    label: Text(c.name),
                    avatar: CircleAvatar(backgroundColor: c.color),
                    selected: _color == c,
                    onSelected: (_) => setState(() => _color = c),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            Text('Goal: ${_goal.round()} days a week'),
            Slider(
              value: _goal,
              min: 1,
              max: 7,
              divisions: 6,
              label: '${_goal.round()}',
              onChanged: (v) => setState(() => _goal = v),
            ),
            FilledButton(onPressed: _submit, child: const Text('Save habit')),
          ],
        ),
      ),
    );
  }
}

// ===== Part 3: themes, detail and stats =====
final lightTheme = ThemeData(colorSchemeSeed: Colors.teal, brightness: Brightness.light);
final darkTheme = ThemeData(colorSchemeSeed: Colors.teal, brightness: Brightness.dark);

class DayCell extends StatelessWidget {
  const DayCell({super.key, required this.day, required this.done, required this.color});
  final DateTime day;
  final bool done;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: done ? color : Colors.transparent,
          border: Border.all(color: color),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Text('${day.day}'),
      );
}

class HabitDetailScreen extends StatelessWidget {
  const HabitDetailScreen({super.key, required this.habit, required this.today});
  final Habit habit;
  final DateTime today;

  List<DateTime> get last28Days => List.generate(28, (i) => today.dateOnly.subtract(Duration(days: 27 - i)));

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(habit.name)),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Current streak: ${habit.streak(today)} days', style: Theme.of(context).textTheme.titleMedium),
            Text('Goal: ${habit.goalPerWeek} days a week'),
            const SizedBox(height: 16),
            Expanded(
              child: GridView.count(
                crossAxisCount: 7,
                mainAxisSpacing: 6,
                crossAxisSpacing: 6,
                children: [
                  for (final d in last28Days) DayCell(day: d, done: habit.isDoneOn(d), color: habit.color.color),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class StatsView extends StatelessWidget {
  const StatsView({super.key, required this.habits, required this.today});
  final List<Habit> habits;
  final DateTime today;

  @override
  Widget build(BuildContext context) {
    final sorted = [...habits]..sort((a, b) => b.streak(today).compareTo(a.streak(today)));
    final totalDone = habits.fold<int>(0, (sum, h) => sum + h.doneThisWeek(today));
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text('Done this week: $totalDone', style: Theme.of(context).textTheme.headlineSmall),
        const SizedBox(height: 12),
        for (final (i, h) in sorted.indexed)
          ListTile(
            leading: Text('#${i + 1}'),
            title: Text(h.name),
            trailing: Text('${h.streak(today)} days'),
          ),
      ],
    );
  }
}

// ===== Part 4: shared state with ChangeNotifier =====
class HabitStore extends ChangeNotifier {
  HabitStore([List<Habit> initial = const []]) : _habits = [...initial];
  List<Habit> _habits;
  List<Habit> get habits => List.unmodifiable(_habits);

  Habit? byId(String id) {
    for (final h in _habits) {
      if (h.id == id) return h;
    }
    return null;
  }

  void add(Habit habit) {
    _habits = [..._habits, habit];
    notifyListeners();
  }

  void toggle(String id, DateTime day) {
    _habits = [for (final h in _habits) h.id == id ? h.toggle(day) : h];
    notifyListeners();
  }

  (Habit, int)? remove(String id) {
    final index = _habits.indexWhere((h) => h.id == id);
    if (index == -1) return null;
    final removed = _habits[index];
    _habits = [..._habits]..removeAt(index);
    notifyListeners();
    return (removed, index);
  }

  void restore(Habit habit, int index) {
    final at = index > _habits.length ? _habits.length : index;
    _habits = [..._habits]..insert(at, habit);
    notifyListeners();
  }
}

class StoreScope extends InheritedNotifier<HabitStore> {
  const StoreScope({super.key, required HabitStore store, required super.child}) : super(notifier: store);

  static HabitStore of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<StoreScope>()!.notifier!;
}

// ===== Part 5: saving habits on the device =====
// A tiny stand-in for the shared_preferences package, so the project runs in DartPad.
// The real package has the same getInstance, getString and setString calls.
class SharedPreferences {
  SharedPreferences._();
  static final Map<String, String> _disk = {};

  static Future<SharedPreferences> getInstance() async {
    await Future<void>.delayed(const Duration(milliseconds: 600));
    return SharedPreferences._();
  }

  String? getString(String key) => _disk[key];

  Future<bool> setString(String key, String value) async {
    _disk[key] = value;
    return true;
  }
}

class HabitRepository {
  HabitRepository(this._prefs);
  final SharedPreferences _prefs;
  static const _key = 'habits_v1';

  List<Habit> load() {
    final raw = _prefs.getString(_key);
    if (raw == null) return kSampleHabits;
    try {
      final list = jsonDecode(raw) as List;
      return [for (final item in list) Habit.fromJson(item as Map<String, dynamic>)];
    } on FormatException {
      return kSampleHabits;
    }
  }

  Future<void> save(List<Habit> habits) =>
      _prefs.setString(_key, jsonEncode([for (final h in habits) h.toJson()]));
}

Future<HabitStore> openStore() async {
  final prefs = await SharedPreferences.getInstance();
  final repo = HabitRepository(prefs);
  final store = HabitStore(repo.load());
  store.addListener(() => repo.save(store.habits));
  return store;
}

// ===== Part 6: cloud sync =====
// A tiny stand-in for supabase_flutter, so the project runs in DartPad.
// The real package has the same Supabase.instance.client.from('table').select() / .upsert() calls.
class FakeCloud {
  static bool online = true;
  static final List<Map<String, dynamic>> rows = [];
}

class PostgrestException implements Exception {
  const PostgrestException(this.message);
  final String message;

  @override
  String toString() => message;
}

class SupabaseQueryBuilder {
  SupabaseQueryBuilder(this.table);
  final String table;

  Future<void> _network() async {
    await Future<void>.delayed(const Duration(milliseconds: 700));
    if (!FakeCloud.online) throw const PostgrestException('No internet connection');
  }

  Future<List<Map<String, dynamic>>> select() async {
    await _network();
    return [for (final r in FakeCloud.rows) Map<String, dynamic>.from(r)];
  }

  Future<void> upsert(List<Map<String, dynamic>> values) async {
    await _network();
    for (final v in values) {
      FakeCloud.rows.removeWhere((r) => r['id'] == v['id']);
      FakeCloud.rows.add(Map<String, dynamic>.from(v));
    }
  }
}

class SupabaseClient {
  SupabaseQueryBuilder from(String table) => SupabaseQueryBuilder(table);
}

class Supabase {
  Supabase._();
  static final instance = Supabase._();
  final client = SupabaseClient();
}

enum SyncState { idle, syncing, done, failed }

class SyncService extends ChangeNotifier {
  SyncService(this.store);
  final HabitStore store;
  final _db = Supabase.instance.client;
  SyncState state = SyncState.idle;
  String? error;
  int cloudCount = 0;

  bool get online => FakeCloud.online;

  void setOnline(bool value) {
    FakeCloud.online = value;
    notifyListeners();
  }

  Future<void> sync() async {
    if (state == SyncState.syncing) return;
    state = SyncState.syncing;
    error = null;
    notifyListeners();
    try {
      await _db.from('habits').upsert([for (final h in store.habits) h.toJson()]);
      final rows = await _db.from('habits').select();
      cloudCount = rows.length;
      state = SyncState.done;
    } on PostgrestException catch (e) {
      error = e.message;
      state = SyncState.failed;
    }
    notifyListeners();
  }
}

class SyncBar extends StatelessWidget {
  const SyncBar({super.key, required this.sync});
  final SyncService sync;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: sync,
        builder: (context, _) {
          final busy = sync.state == SyncState.syncing;
          final text = switch (sync.state) {
            SyncState.idle => 'Not synced yet',
            SyncState.syncing => 'Syncing...',
            SyncState.done => 'Synced: ${sync.cloudCount} habits in the cloud',
            SyncState.failed => 'Sync failed: ${sync.error}',
          };
          final scheme = Theme.of(context).colorScheme;
          return Material(
            color: sync.state == SyncState.failed ? scheme.errorContainer : scheme.secondaryContainer,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12),
              child: Row(
                children: [
                  Expanded(child: Text(text)),
                  const Text('Online'),
                  Switch(value: sync.online, onChanged: sync.setOnline),
                  IconButton(
                    tooltip: 'Sync now',
                    onPressed: busy ? null : sync.sync,
                    icon: busy
                        ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                        : const Icon(Icons.cloud_upload_outlined),
                  ),
                ],
              ),
            ),
          );
        },
      );
}

// ===== Part 7: languages and self-tests =====
enum AppLang { en, az }

class AppStrings {
  const AppStrings(this.lang);
  final AppLang lang;

  String get today => switch (lang) {
        AppLang.en => 'Today',
        AppLang.az => 'Bu gün',
      };
  String get stats => switch (lang) {
        AppLang.en => 'Stats',
        AppLang.az => 'Statistika',
      };
  String get addHabit => switch (lang) {
        AppLang.en => 'Add habit',
        AppLang.az => 'Vərdiş əlavə et',
      };

  String streakDays(int n) => switch (lang) {
        AppLang.en => n == 1 ? '1 day in a row' : '$n days in a row',
        AppLang.az => '$n gün ardıcıl',
      };
}

class LangScope extends InheritedWidget {
  const LangScope({super.key, required this.strings, required super.child});
  final AppStrings strings;

  static AppStrings of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<LangScope>()?.strings ?? const AppStrings(AppLang.en);

  @override
  bool updateShouldNotify(LangScope oldWidget) => strings.lang != oldWidget.strings.lang;
}

class TestResult {
  const TestResult(this.name, this.passed);
  final String name;
  final bool passed;
}

List<TestResult> runSelfTests() {
  final results = <TestResult>[];
  void check(String name, bool Function() body) {
    try {
      results.add(TestResult(name, body()));
    } catch (_) {
      results.add(TestResult(name, false));
    }
  }

  final day = DateTime(2027, 3, 10);
  const h = Habit(id: 't', name: 'Test');
  check('dayKey pads month and day', () => DateTime(2027, 3, 5).dayKey == '2027-03-05');
  check('toggle adds the day', () => h.toggle(day).isDoneOn(day));
  check('toggle twice removes it again', () => !h.toggle(day).toggle(day).isDoneOn(day));
  check('streak counts days in a row', () => kSampleHabits.first.streak(day) == 3);
  check('the week starts on Monday', () => kSampleHabits[2].doneThisWeek(day) == 2);
  check('JSON round trip keeps the days', () => Habit.fromJson(kSampleHabits.first.toJson()).doneDays.length == 3);
  check('store can undo a delete', () {
    final store = HabitStore(kSampleHabits);
    final removed = store.remove('h2');
    if (removed == null) return false;
    store.restore(removed.$1, removed.$2);
    return store.habits[1].id == 'h2';
  });
  check('streak texts in both languages', () =>
      const AppStrings(AppLang.en).streakDays(1) == '1 day in a row' &&
      const AppStrings(AppLang.az).streakDays(3) == '3 gün ardıcıl');
  return results;
}

class SelfTestScreen extends StatelessWidget {
  const SelfTestScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final results = runSelfTests();
    final passed = results.where((r) => r.passed).length;
    return Scaffold(
      appBar: AppBar(title: Text('Self-tests: $passed/${results.length} passed')),
      body: ListView(
        children: [
          for (final r in results)
            ListTile(
              leading: Icon(r.passed ? Icons.check_circle : Icons.cancel, color: r.passed ? Colors.green : Colors.red),
              title: Text(r.name),
            ),
        ],
      ),
    );
  }
}

// ===== Part 8: ready for release =====
// TODO 1: the version as "1.0.0+1" (version name + build number, like pubspec.yaml)
const kAppVersion = '1.0';
const kPrivacyUrl = 'https://habithive.example.com/privacy';

class ReleaseCheck {
  const ReleaseCheck(this.label, this.passed);
  final String label;
  final bool passed;
}

List<ReleaseCheck> releaseChecks({required String version, required String privacyUrl, required List<TestResult> tests}) {
  // TODO 2: a RegExp for versions like 1.0.0+1, used with hasMatch
  // TODO 3: a check that the privacy URL starts with https://
  // TODO 4: a check that there is at least one test and that every test passed
  return [];
}

class AboutScreen extends StatefulWidget {
  const AboutScreen({super.key});

  @override
  State<AboutScreen> createState() => _AboutScreenState();
}

class _AboutScreenState extends State<AboutScreen> {
  final _manual = <String, bool>{
    'App icon and splash screen': false,
    'Store screenshots': false,
    'Store description': false,
  };

  @override
  Widget build(BuildContext context) {
    final auto = releaseChecks(version: kAppVersion, privacyUrl: kPrivacyUrl, tests: runSelfTests());
    // TODO 5: ready = every automatic check passed AND every manual box is ticked
    const ready = false;
    return Scaffold(
      appBar: AppBar(title: const Text('About HabitHive')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('Version $kAppVersion', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 8),
          for (final c in auto)
            ListTile(
              leading: Icon(c.passed ? Icons.check_circle : Icons.error, color: c.passed ? Colors.green : Colors.red),
              title: Text(c.label),
            ),
          const Divider(),
          // TODO 6: a CheckboxListTile for every entry in _manual that updates the map with setState
          const SizedBox(height: 16),
          FilledButton.icon(
            onPressed: ready
                ? () => ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Ready to ship!')))
                : null,
            icon: const Icon(Icons.rocket_launch),
            label: Text(ready ? 'Ready for release' : 'Finish the checklist'),
          ),
        ],
      ),
    );
  }
}

class AdaptiveHome extends StatelessWidget {
  const AdaptiveHome({super.key, required this.list, required this.side});
  final Widget list;
  final Widget side;

  // TODO 7: with LayoutBuilder, put list and side in a Row when maxWidth is 700 or more; otherwise show only list
  @override
  Widget build(BuildContext context) => list;
}

// ===== App shell (changes in every part) =====
class HabitHiveApp extends StatefulWidget {
  const HabitHiveApp({super.key});

  @override
  State<HabitHiveApp> createState() => _HabitHiveAppState();
}

class _HabitHiveAppState extends State<HabitHiveApp> {
  late final Future<HabitStore> _storeFuture = openStore();
  ThemeMode _mode = ThemeMode.light;
  AppLang _lang = AppLang.en;

  @override
  Widget build(BuildContext context) => FutureBuilder<HabitStore>(
        future: _storeFuture,
        builder: (context, snap) {
          if (snap.hasError) {
            return MaterialApp(home: Scaffold(body: Center(child: Text('Could not load habits: ${snap.error}'))));
          }
          if (!snap.hasData) {
            return MaterialApp(
              theme: lightTheme,
              home: const Scaffold(body: Center(child: CircularProgressIndicator())),
            );
          }
          return StoreScope(
            store: snap.data!,
            child: MaterialApp(
              theme: lightTheme,
              darkTheme: darkTheme,
              themeMode: _mode,
              builder: (context, child) => LangScope(strings: AppStrings(_lang), child: child!),
              home: HomeScreen(
                dark: _mode == ThemeMode.dark,
                onDarkChanged: (v) => setState(() => _mode = v ? ThemeMode.dark : ThemeMode.light),
                onToggleLang: () => setState(() => _lang = _lang == AppLang.en ? AppLang.az : AppLang.en),
              ),
            ),
          );
        },
      );
}

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, required this.dark, required this.onDarkChanged, required this.onToggleLang});
  final bool dark;
  final ValueChanged<bool> onDarkChanged;
  final VoidCallback onToggleLang;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  int _tab = 0;
  // TODO 8: wrap the tabs in AdaptiveHome (StatsView on the side), add an info button that opens AboutScreen,
  //         and hide the debug banner in MaterialApp
  SyncService? _sync;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _sync ??= SyncService(StoreScope.of(context));
  }

  @override
  void dispose() {
    _sync?.dispose();
    super.dispose();
  }

  void _openDetail(HabitStore store, Habit h) {
    final latest = store.byId(h.id) ?? h;
    Navigator.push(
      context,
      MaterialPageRoute<void>(builder: (_) => HabitDetailScreen(habit: latest, today: kToday)),
    );
  }

  void _openAdd(HabitStore store) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (sheetContext) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.of(sheetContext).viewInsets.bottom),
        child: AddHabitForm(onSave: (h) {
          store.add(h);
          Navigator.pop(sheetContext);
        }),
      ),
    );
  }

  void _openTests() {
    Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const SelfTestScreen()));
  }

  void _remove(HabitStore store, Habit h) {
    final removed = store.remove(h.id);
    if (removed == null) return;
    final (habit, index) = removed;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(
        content: Text('${habit.name} deleted'),
        action: SnackBarAction(label: 'Undo', onPressed: () => store.restore(habit, index)),
      ));
  }

  Widget _today(HabitStore store) => store.habits.isEmpty
      ? const EmptyHabits()
      : ListView(
          padding: const EdgeInsets.all(12),
          children: [
            for (final h in store.habits)
              Dismissible(
                key: ValueKey(h.id),
                direction: DismissDirection.endToStart,
                background: Container(
                  color: Colors.red,
                  alignment: Alignment.centerRight,
                  padding: const EdgeInsets.only(right: 20),
                  child: const Icon(Icons.delete, color: Colors.white),
                ),
                onDismissed: (_) => _remove(store, h),
                child: HabitTile(
                  habit: h,
                  today: kToday,
                  onToggle: () => store.toggle(h.id, kToday),
                  onTap: () => _openDetail(store, h),
                ),
              ),
          ],
        );

  @override
  Widget build(BuildContext context) {
    final store = StoreScope.of(context);
    final s = LangScope.of(context);
    return Scaffold(
      appBar: AppBar(
        title: const Text('HabitHive'),
        actions: [
          TextButton(onPressed: widget.onToggleLang, child: Text(s.lang.name.toUpperCase())),
          IconButton(tooltip: 'Self-tests', icon: const Icon(Icons.science_outlined), onPressed: _openTests),
          const Icon(Icons.dark_mode_outlined),
          Switch(value: widget.dark, onChanged: widget.onDarkChanged),
        ],
      ),
      body: Column(
        children: [
          SyncBar(sync: _sync!),
          Expanded(
            child: IndexedStack(
              index: _tab,
              children: [_today(store), StatsView(habits: store.habits, today: kToday)],
            ),
          ),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.today), label: s.today),
          NavigationDestination(icon: const Icon(Icons.bar_chart), label: s.stats),
        ],
      ),
      floatingActionButton: _tab == 0 ? FloatingActionButton(tooltip: s.addHabit, onPressed: () => _openAdd(store), child: const Icon(Icons.add)) : null,
    );
  }
}

void main() => runApp(const HabitHiveApp());
