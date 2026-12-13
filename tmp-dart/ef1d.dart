import 'dart:convert';
import 'package:flutter/material.dart';



int _calls = 0;

// A fake server that is down on the first call.
final client = MockClient((request) async {
  await Future.delayed(const Duration(seconds: 1));
  _calls++;
  if (_calls == 1) return Response('Service unavailable', 503);
  if (request.url.path == '/rate' &&
      request.url.queryParameters['from'] == 'USD' &&
      request.url.queryParameters['to'] == 'AZN') {
    return Response(jsonEncode({'rate': 1.7}), 200);
  }
  return Response('Not found', 404);
});

void main() => runApp(const MaterialApp(debugShowCheckedModeBanner: false, home: RatePage()));

class RatePage extends StatefulWidget {
  const RatePage({super.key});

  @override
  State<RatePage> createState() => _RatePageState();
}

class _RatePageState extends State<RatePage> {
  bool _loading = true;
  String? _error;
  double? _rate;

  @override
  void initState() {
    super.initState();
    _load();
  }

  void _retry() {
    setState(() {
      _loading = true;
      _error = null;
    });
    _load();
  }

  Future<void> _load() async {
    try {
      final response = await client
          .get(Uri.https('api.devup.az', '/rate', {'from': 'USD', 'to': 'AZN'}))
          .timeout(const Duration(seconds: 5));
      if (response.statusCode != 200) {
        throw Exception('Server error ${response.statusCode}');
      }
      final data = jsonDecode(response.body) as Map<String, dynamic>;
      if (!mounted) return;
      setState(() {
        _rate = (data['rate'] as num).toDouble();
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'Could not load the rate ($e).';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    Widget body;
    if (_loading) {
      body = const CircularProgressIndicator();
    } else if (_error != null) {
      body = Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(_error!, textAlign: TextAlign.center),
          const SizedBox(height: 12),
          FilledButton(onPressed: _retry, child: const Text('Retry')),
        ],
      );
    } else {
      body = Text('1 USD = ${_rate!.toStringAsFixed(2)} AZN',
          style: Theme.of(context).textTheme.headlineMedium);
    }
    return Scaffold(
      appBar: AppBar(title: const Text('Exchange rate')),
      body: Center(
        child: Padding(padding: const EdgeInsets.all(24), child: body),
      ),
    );
  }
}

// ---- DevUp preview: a small stand-in for http (no real network in the preview) ----
class Response {
  final String body;
  final int statusCode;
  final Map<String, String> headers;
  final Request? request;
  Response(this.body, this.statusCode, {this.headers = const {}, this.request});
  List<int> get bodyBytes => body.codeUnits;
  String? get reasonPhrase => null;
}

class Request {
  final String method;
  final Uri url;
  final Map<String, String> headers;
  String body;
  Request(this.method, this.url, {Map<String, String>? headers, this.body = ''}) : headers = headers ?? {};
}

class ClientException implements Exception {
  final String message;
  final Uri? uri;
  ClientException(this.message, [this.uri]);
  @override
  String toString() => 'ClientException: $message';
}

class Client {
  Client();

  Future<Response> handle(Request request) async =>
      Response('The preview has no real network', 503, request: request);

  Future<Response> _send(String method, Uri url, Map<String, String>? headers, Object? body) =>
      handle(Request(method, url, headers: {...?headers}, body: body == null ? '' : '$body'));

  Future<Response> get(Uri url, {Map<String, String>? headers}) => _send('GET', url, headers, null);
  Future<Response> post(Uri url, {Map<String, String>? headers, Object? body}) => _send('POST', url, headers, body);
  Future<Response> put(Uri url, {Map<String, String>? headers, Object? body}) => _send('PUT', url, headers, body);
  Future<Response> patch(Uri url, {Map<String, String>? headers, Object? body}) => _send('PATCH', url, headers, body);
  Future<Response> delete(Uri url, {Map<String, String>? headers, Object? body}) => _send('DELETE', url, headers, body);
  void close() {}
}

Future<Response> httpGet(Uri url, {Map<String, String>? headers}) => Client().get(url, headers: headers);
Future<Response> httpPost(Uri url, {Map<String, String>? headers, Object? body}) => Client().post(url, headers: headers, body: body);
Future<Response> httpPut(Uri url, {Map<String, String>? headers, Object? body}) => Client().put(url, headers: headers, body: body);
Future<Response> httpPatch(Uri url, {Map<String, String>? headers, Object? body}) => Client().patch(url, headers: headers, body: body);
Future<Response> httpDelete(Uri url, {Map<String, String>? headers, Object? body}) => Client().delete(url, headers: headers, body: body);


// ---- DevUp preview: a small stand-in for http/testing ----
class MockClient extends Client {
  final Future<Response> Function(Request request) _handler;
  MockClient(this._handler);
  @override
  Future<Response> handle(Request request) => _handler(request);
}

