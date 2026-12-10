import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'package:ofra_store_app/main.dart' as app;

void main() {
  testWidgets('OFRA store app smoke test', (WidgetTester tester) async {
    app.main();
    await tester.pump();
    expect(find.byType(MaterialApp), findsWidgets);
  });
}
