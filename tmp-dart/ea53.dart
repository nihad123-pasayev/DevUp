import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';



// Milestone 1: the Product model
class Product {
  final int id;
  final String title;
  final double price;
  final bool inStock;

  const Product({
    required this.id,
    required this.title,
    required this.price,
    required this.inStock,
  });

  factory Product.fromJson(Map<String, dynamic> json) {
    return Product(
      id: json['id'] as int,
      title: json['title'] as String,
      price: (json['price'] as num).toDouble(),
      inStock: json['in_stock'] as bool? ?? false,
    );
  }
}

// Milestone 2: the fake server
String serverMode = 'normal';

final MockClient fakeServer = MockClient((request) async {
  await Future.delayed(const Duration(milliseconds: 700));
  if (serverMode == 'down') {
    return Response('Service unavailable', 503);
  }
  if (serverMode == 'empty') {
    return Response('[]', 200);
  }
  return Response(
    jsonEncode([
      {'id': 1, 'title': 'Pomegranate juice', 'price': 4.5, 'in_stock': true},
      {'id': 2, 'title': 'Baku tea set', 'price': 39, 'in_stock': true},
      {'id': 3, 'title': 'Shaki halva', 'price': 12.8, 'in_stock': false},
    ]),
    200,
  );
});

// Milestone 3: the repository and its failure
class ProductsFailure implements Exception {
  final String message;
  const ProductsFailure(this.message);
}

abstract class ProductsRepository {
  Future<List<Product>> getProducts({bool forceRefresh = false});
}

class HttpProductsRepository implements ProductsRepository {
  final Client client;
  HttpProductsRepository(this.client);

  @override
  Future<List<Product>> getProducts({bool forceRefresh = false}) async {
    try {
      final response = await client
          .get(Uri.https('api.bakushop.az', '/products'))
          .timeout(const Duration(seconds: 5));
      if (response.statusCode != 200) {
        throw ProductsFailure('Server error ${response.statusCode}');
      }
      final list = jsonDecode(response.body) as List;
      return list
          .map((item) => Product.fromJson(item as Map<String, dynamic>))
          .toList();
    } on TimeoutException {
      throw const ProductsFailure('The server is too slow');
    }
  }
}

// Milestone 4: the cache with a time limit
class CachedProductsRepository implements ProductsRepository {
  final ProductsRepository remote;
  CachedProductsRepository(this.remote);

  static const ttl = Duration(minutes: 1);
  List<Product>? _cache;
  DateTime? _savedAt;
  bool usedBackup = false;

  @override
  Future<List<Product>> getProducts({bool forceRefresh = false}) async {
    final cached = _cache;
    final savedAt = _savedAt;
    if (!forceRefresh &&
        cached != null &&
        savedAt != null &&
        DateTime.now().difference(savedAt) < ttl) {
      usedBackup = false;
      return cached;
    }
    try {
      final fresh = await remote.getProducts();
      _cache = fresh;
      _savedAt = DateTime.now();
      usedBackup = false;
      return fresh;
    } on ProductsFailure {
      if (cached == null || cached.isEmpty) rethrow;
      usedBackup = true;
      return cached;
    }
  }
}

// Milestone 5: the screen states
sealed class ProductsState {
  const ProductsState();
}

class ProductsLoading extends ProductsState {
  const ProductsLoading();
}

class ProductsEmpty extends ProductsState {
  const ProductsEmpty();
}

class ProductsLoaded extends ProductsState {
  final List<Product> products;
  final bool offline;
  const ProductsLoaded(this.products, {this.offline = false});
}

class ProductsFailed extends ProductsState {
  final String message;
  const ProductsFailed(this.message);
}

// Milestone 6: the page and its loading logic
final CachedProductsRepository repository =
    CachedProductsRepository(HttpProductsRepository(fakeServer));

class ProductsPage extends StatefulWidget {
  const ProductsPage({super.key});

  @override
  State<ProductsPage> createState() => _ProductsPageState();
}

class _ProductsPageState extends State<ProductsPage> {
  ProductsState _state = const ProductsLoading();

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load({bool forceRefresh = false}) async {
    try {
      final products = await repository.getProducts(forceRefresh: forceRefresh);
      if (!mounted) return;
      setState(() {
        _state = products.isEmpty
            ? const ProductsEmpty()
            : ProductsLoaded(products, offline: repository.usedBackup);
      });
    } on ProductsFailure catch (e) {
      if (!mounted) return;
      setState(() => _state = ProductsFailed(e.message));
    }
  }

  Future<void> _retry() async {
    setState(() => _state = const ProductsLoading());
    await _load(forceRefresh: true);
  }

  void _changeMode(String mode) {
    setState(() => serverMode = mode);
    _retry();
  }

  // Milestone 7: the body for every state
  Widget _buildBody() {
    final state = _state;
    return switch (state) {
      ProductsLoading() => const Center(child: CircularProgressIndicator()),
      ProductsFailed(:final message) => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.cloud_off, size: 48),
              const SizedBox(height: 8),
              Text(message),
              const SizedBox(height: 12),
              FilledButton(onPressed: _retry, child: const Text('Retry')),
            ],
          ),
        ),
      ProductsEmpty() => RefreshIndicator(
          onRefresh: () => _load(forceRefresh: true),
          child: ListView(
            children: const [
              SizedBox(height: 120),
              Icon(Icons.inventory_2_outlined, size: 48),
              SizedBox(height: 8),
              Center(child: Text('No products yet')),
            ],
          ),
        ),
      ProductsLoaded(:final products, :final offline) => RefreshIndicator(
          onRefresh: () => _load(forceRefresh: true),
          child: ListView(
            children: [
              if (offline)
                Container(
                  color: Colors.amber.shade100,
                  padding: const EdgeInsets.all(12),
                  child: const Text('Offline: showing saved products'),
                ),
              for (final product in products)
                ListTile(
                  title: Text(product.title),
                  subtitle: Text(product.inStock ? 'In stock' : 'Sold out'),
                  trailing: Text('${product.price.toStringAsFixed(2)} AZN'),
                ),
            ],
          ),
        ),
    };
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Baku Shop')),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(8),
            child: Wrap(
              spacing: 8,
              children: [
                for (final mode in ['normal', 'empty', 'down'])
                  ChoiceChip(
                    label: Text(mode),
                    selected: serverMode == mode,
                    onSelected: (_) => _changeMode(mode),
                  ),
              ],
            ),
          ),
          Expanded(child: _buildBody()),
        ],
      ),
    );
  }
}

// Milestone 8: the app and main
class ShopApp extends StatelessWidget {
  const ShopApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'Baku Shop',
      theme: ThemeData(colorSchemeSeed: Colors.teal),
      home: const ProductsPage(),
    );
  }
}

void main() {
  runApp(const ShopApp());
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

