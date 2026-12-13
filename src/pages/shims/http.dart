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
