// ---- DevUp preview: a small stand-in for http/testing ----
class MockClient extends Client {
  final Future<Response> Function(Request request) _handler;
  MockClient(this._handler);
  @override
  Future<Response> handle(Request request) => _handler(request);
}
