import 'dart:convert';

import 'package:flutter/material.dart';

// ===== Part 1: the habit model =====
enum HabitColor { amber, teal, purple, red }

extension HabitColorX on HabitColor {
  // TODO 1: return Colors.amber, Colors.teal, Colors.purple or Colors.red with a switch expression
  Color get color => Colors.grey;
}

extension DayKey on DateTime {
  // TODO 2: return the date as "2027-03-10" (month and day always with two digits)
  String get dayKey => '';

  // TODO 3: return the same date at midnight (no hours or minutes)
  DateTime get dateOnly => this;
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

  // TODO 4: is this habit done on that day?
  bool isDoneOn(DateTime day) => false;

  // TODO 5: return a new habit with the day added, or removed if it was already there
  Habit toggle(DateTime day) => this;

  // TODO 6: count the days in a row that are done, going back from today
  int streak(DateTime today) => 0;

  // TODO 7: how many days of this week (Monday to Sunday) are done?
  int doneThisWeek(DateTime today) => 0;

  // TODO 8: copy the habit and change only the values you pass
  Habit copyWith({String? name, HabitColor? color, int? goalPerWeek, Set<String>? doneDays}) => this;

  // TODO 9: turn the habit into a JSON map
  Map<String, dynamic> toJson() => {};

  // TODO 10: build a habit from a JSON map
  factory Habit.fromJson(Map<String, dynamic> json) => Habit(id: '', name: '');
}

final kToday = DateTime(2027, 3, 10); // a Wednesday
final kSampleHabits = [
  Habit(id: 'h1', name: 'Read 20 pages', color: HabitColor.amber, goalPerWeek: 5, doneDays: {'2027-03-08', '2027-03-09', '2027-03-10'}),
  Habit(id: 'h2', name: 'Drink water', doneDays: {'2027-03-09'}),
  Habit(id: 'h3', name: 'Practice Flutter', color: HabitColor.purple, goalPerWeek: 4, doneDays: {'2027-03-07', '2027-03-08', '2027-03-10'}),
];

// ===== App shell (changes in every part) =====
class HabitHiveApp extends StatelessWidget {
  const HabitHiveApp({super.key});

  @override
  Widget build(BuildContext context) {
    final copy = Habit.fromJson(kSampleHabits.first.toJson());
    return MaterialApp(
      home: Scaffold(
        appBar: AppBar(title: const Text('HabitHive data check')),
        body: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text('Today is ${kToday.dayKey}'),
            for (final h in kSampleHabits)
              ListTile(
                leading: CircleAvatar(backgroundColor: h.color.color),
                title: Text(h.name),
                subtitle: Text('Streak ${h.streak(kToday)} · ${h.doneThisWeek(kToday)}/${h.goalPerWeek} this week'),
              ),
            Text('JSON copy: ${copy.name} with ${copy.doneDays.length} done days'),
          ],
        ),
      ),
    );
  }
}

void main() => runApp(const HabitHiveApp());
