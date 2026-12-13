import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:livestock_mobile/providers/app_provider.dart';
import 'package:livestock_mobile/screens/login_screen.dart';

void main() {
  testWidgets('login starts empty and validates missing credentials', (tester) async {
    await tester.pumpWidget(
      ChangeNotifierProvider(
        create: (_) => AppProvider(),
        child: const MaterialApp(home: LoginScreen()),
      ),
    );

    final fields = find.byType(TextField);
    expect(fields, findsNWidgets(2));
    expect(tester.widget<TextField>(fields.first).controller?.text, isEmpty);
    expect(tester.widget<TextField>(fields.last).controller?.text, isEmpty);
    expect(tester.widget<TextField>(fields.last).obscureText, isTrue);

    await tester.tap(find.byIcon(Icons.visibility_off));
    await tester.pump();
    expect(tester.widget<TextField>(fields.last).obscureText, isFalse);

    await tester.tap(find.text('Sign In'));
    await tester.pump();
    expect(find.text('Enter your email and password.'), findsOneWidget);
  });
}
