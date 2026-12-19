import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import 'package:ofra_store_app/main.dart' as app;

void main() {
  testWidgets('OFRA store app smoke test', (WidgetTester tester) async {
    await tester.pumpWidget(const ProviderScope(child: app.OfraStoreApp()));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 1));
    expect(find.byType(MaterialApp), findsWidgets);
  });
}
