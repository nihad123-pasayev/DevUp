import 'package:flutter/material.dart';


void main() {
  runApp(
    MaterialApp(
      theme: ThemeData(
        colorSchemeSeed: Colors.teal,
        textTheme: GoogleFonts.latoTextTheme(),
      ),
      home: const TravelerPage(),
    ),
  );
}

class TravelerPage extends StatelessWidget {
  const TravelerPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Traveler')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Center(
            child: CircleAvatar(
              radius: 48,
              backgroundImage: NetworkImage('https://picsum.photos/id/64/200'),
            ),
          ),
          const SizedBox(height: 12),
          Center(
            child: Text(
              'Nigar Aliyeva',
              style: GoogleFonts.poppins(
                fontSize: 24,
                fontWeight: FontWeight.bold,
              ),
            ),
          ),
          const ListTile(
            leading: Icon(Icons.flag),
            title: Text('12 countries'),
          ),
          const ListTile(
            leading: Icon(Icons.photo_camera),
            title: Text('340 photos'),
          ),
          Image.network(
            'https://picsum.photos/id/1018/600/300',
            height: 180,
            fit: BoxFit.cover,
            errorBuilder: (context, error, stackTrace) =>
                const Icon(Icons.broken_image, size: 48),
          ),
        ],
      ),
    );
  }
}

// ---- DevUp preview: a small stand-in for google_fonts (the preview shows the default font) ----
class GoogleFonts {
  static TextStyle roboto({TextStyle? textStyle, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, Color? color, Color? backgroundColor, double? letterSpacing, double? wordSpacing, double? height, TextDecoration? decoration}) =>
      (textStyle ?? const TextStyle()).copyWith(fontSize: fontSize, fontWeight: fontWeight, fontStyle: fontStyle, color: color, backgroundColor: backgroundColor, letterSpacing: letterSpacing, wordSpacing: wordSpacing, height: height, decoration: decoration);
  static TextTheme robotoTextTheme([TextTheme? textTheme]) => textTheme ?? Typography.material2021().black;
  static TextStyle lato({TextStyle? textStyle, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, Color? color, Color? backgroundColor, double? letterSpacing, double? wordSpacing, double? height, TextDecoration? decoration}) =>
      (textStyle ?? const TextStyle()).copyWith(fontSize: fontSize, fontWeight: fontWeight, fontStyle: fontStyle, color: color, backgroundColor: backgroundColor, letterSpacing: letterSpacing, wordSpacing: wordSpacing, height: height, decoration: decoration);
  static TextTheme latoTextTheme([TextTheme? textTheme]) => textTheme ?? Typography.material2021().black;
  static TextStyle poppins({TextStyle? textStyle, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, Color? color, Color? backgroundColor, double? letterSpacing, double? wordSpacing, double? height, TextDecoration? decoration}) =>
      (textStyle ?? const TextStyle()).copyWith(fontSize: fontSize, fontWeight: fontWeight, fontStyle: fontStyle, color: color, backgroundColor: backgroundColor, letterSpacing: letterSpacing, wordSpacing: wordSpacing, height: height, decoration: decoration);
  static TextTheme poppinsTextTheme([TextTheme? textTheme]) => textTheme ?? Typography.material2021().black;
  static TextStyle openSans({TextStyle? textStyle, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, Color? color, Color? backgroundColor, double? letterSpacing, double? wordSpacing, double? height, TextDecoration? decoration}) =>
      (textStyle ?? const TextStyle()).copyWith(fontSize: fontSize, fontWeight: fontWeight, fontStyle: fontStyle, color: color, backgroundColor: backgroundColor, letterSpacing: letterSpacing, wordSpacing: wordSpacing, height: height, decoration: decoration);
  static TextTheme openSansTextTheme([TextTheme? textTheme]) => textTheme ?? Typography.material2021().black;
  static TextStyle montserrat({TextStyle? textStyle, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, Color? color, Color? backgroundColor, double? letterSpacing, double? wordSpacing, double? height, TextDecoration? decoration}) =>
      (textStyle ?? const TextStyle()).copyWith(fontSize: fontSize, fontWeight: fontWeight, fontStyle: fontStyle, color: color, backgroundColor: backgroundColor, letterSpacing: letterSpacing, wordSpacing: wordSpacing, height: height, decoration: decoration);
  static TextTheme montserratTextTheme([TextTheme? textTheme]) => textTheme ?? Typography.material2021().black;
  static TextStyle inter({TextStyle? textStyle, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, Color? color, Color? backgroundColor, double? letterSpacing, double? wordSpacing, double? height, TextDecoration? decoration}) =>
      (textStyle ?? const TextStyle()).copyWith(fontSize: fontSize, fontWeight: fontWeight, fontStyle: fontStyle, color: color, backgroundColor: backgroundColor, letterSpacing: letterSpacing, wordSpacing: wordSpacing, height: height, decoration: decoration);
  static TextTheme interTextTheme([TextTheme? textTheme]) => textTheme ?? Typography.material2021().black;
  static TextStyle nunito({TextStyle? textStyle, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, Color? color, Color? backgroundColor, double? letterSpacing, double? wordSpacing, double? height, TextDecoration? decoration}) =>
      (textStyle ?? const TextStyle()).copyWith(fontSize: fontSize, fontWeight: fontWeight, fontStyle: fontStyle, color: color, backgroundColor: backgroundColor, letterSpacing: letterSpacing, wordSpacing: wordSpacing, height: height, decoration: decoration);
  static TextTheme nunitoTextTheme([TextTheme? textTheme]) => textTheme ?? Typography.material2021().black;
  static TextStyle oswald({TextStyle? textStyle, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, Color? color, Color? backgroundColor, double? letterSpacing, double? wordSpacing, double? height, TextDecoration? decoration}) =>
      (textStyle ?? const TextStyle()).copyWith(fontSize: fontSize, fontWeight: fontWeight, fontStyle: fontStyle, color: color, backgroundColor: backgroundColor, letterSpacing: letterSpacing, wordSpacing: wordSpacing, height: height, decoration: decoration);
  static TextTheme oswaldTextTheme([TextTheme? textTheme]) => textTheme ?? Typography.material2021().black;
  static TextStyle raleway({TextStyle? textStyle, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, Color? color, Color? backgroundColor, double? letterSpacing, double? wordSpacing, double? height, TextDecoration? decoration}) =>
      (textStyle ?? const TextStyle()).copyWith(fontSize: fontSize, fontWeight: fontWeight, fontStyle: fontStyle, color: color, backgroundColor: backgroundColor, letterSpacing: letterSpacing, wordSpacing: wordSpacing, height: height, decoration: decoration);
  static TextTheme ralewayTextTheme([TextTheme? textTheme]) => textTheme ?? Typography.material2021().black;
  static TextStyle lora({TextStyle? textStyle, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, Color? color, Color? backgroundColor, double? letterSpacing, double? wordSpacing, double? height, TextDecoration? decoration}) =>
      (textStyle ?? const TextStyle()).copyWith(fontSize: fontSize, fontWeight: fontWeight, fontStyle: fontStyle, color: color, backgroundColor: backgroundColor, letterSpacing: letterSpacing, wordSpacing: wordSpacing, height: height, decoration: decoration);
  static TextTheme loraTextTheme([TextTheme? textTheme]) => textTheme ?? Typography.material2021().black;
  static TextStyle merriweather({TextStyle? textStyle, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, Color? color, Color? backgroundColor, double? letterSpacing, double? wordSpacing, double? height, TextDecoration? decoration}) =>
      (textStyle ?? const TextStyle()).copyWith(fontSize: fontSize, fontWeight: fontWeight, fontStyle: fontStyle, color: color, backgroundColor: backgroundColor, letterSpacing: letterSpacing, wordSpacing: wordSpacing, height: height, decoration: decoration);
  static TextTheme merriweatherTextTheme([TextTheme? textTheme]) => textTheme ?? Typography.material2021().black;
  static TextStyle playfairDisplay({TextStyle? textStyle, double? fontSize, FontWeight? fontWeight, FontStyle? fontStyle, Color? color, Color? backgroundColor, double? letterSpacing, double? wordSpacing, double? height, TextDecoration? decoration}) =>
      (textStyle ?? const TextStyle()).copyWith(fontSize: fontSize, fontWeight: fontWeight, fontStyle: fontStyle, color: color, backgroundColor: backgroundColor, letterSpacing: letterSpacing, wordSpacing: wordSpacing, height: height, decoration: decoration);
  static TextTheme playfairDisplayTextTheme([TextTheme? textTheme]) => textTheme ?? Typography.material2021().black;
}

