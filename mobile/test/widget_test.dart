import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:livestock_mobile/providers/app_provider.dart';
import 'package:livestock_mobile/screens/animal_profile_screen.dart';
import 'package:livestock_mobile/screens/login_screen.dart';

void main() {
  testWidgets('scanned profile shows the thumbnail or the species icon', (tester) async {
    const uid = 'LV-GOAT-2026-ABC123';
    const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVQYV2Ng'
        'AAIAAAUAAarVyFEAAAAASUVORK5CYII=';
    Future<void> showPhoto(String? thumbnail, {bool reduceMotion = false}) => tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: MediaQuery(
            data: MediaQueryData(disableAnimations: reduceMotion),
            child: AnimalProfileHeader(animal: {
              'name': 'Clover', 'animal_uid': uid, 'species': 'goat', 'thumbnail': thumbnail,
            }),
          ),
        ),
      ),
    );

    await showPhoto(pixel);
    final image = tester.widget<Image>(find.byType(Image));
    expect(image.image, isA<MemoryImage>());
    expect(image.semanticLabel, 'Photo of $uid');
    expect(find.text('🐐'), findsNothing);
    final photo = tester.getRect(find.byType(Image));
    final name = tester.getRect(find.text('Clover'));
    expect(photo.bottom, lessThan(name.top));
    expect(photo.center.dx, closeTo(name.center.dx, 1));
    final fade = find.descendant(of: find.byType(AnimalProfileHeader), matching: find.byType(Opacity));
    expect(tester.widget<Opacity>(fade).opacity, 0);
    await tester.pump(const Duration(milliseconds: 250));
    expect(tester.widget<Opacity>(fade).opacity, inExclusiveRange(0, 1));
    await tester.pump(const Duration(milliseconds: 250));
    expect(tester.widget<Opacity>(fade).opacity, 1);
    await showPhoto(pixel, reduceMotion: true);
    expect(fade, findsNothing);
    expect(find.byType(Image), findsOneWidget);

    for (final thumbnail in [null, 'invalid!']) {
      await showPhoto(thumbnail);
      expect(find.byType(Image), findsNothing);
      expect(find.text('🐐'), findsOneWidget);
    }
  });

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
