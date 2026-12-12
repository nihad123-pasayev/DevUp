// The company's internal REST API, running inside the browser. Data resets when the app is reopened.
export const freshData = () => ({
  products: [
    { id: 1, name: "Wireless Mouse", price: 24.9, stock: 58 },
    { id: 2, name: "Mechanical Keyboard", price: 89, stock: 12 },
    { id: 3, name: "USB-C Dock", price: 129.5, stock: 0 },
    { id: 4, name: "27in Monitor", price: 249, stock: 7 },
  ],
  orders: [
    { id: 101, customer: "Olivia Brown", productId: 2, quantity: 1, status: "paid" },
    { id: 102, customer: "Liam Chen", productId: 1, quantity: 3, status: "pending" },
    { id: 103, customer: "Sofia Rossi", productId: 4, quantity: 2, status: "shipped" },
  ],
});

export const DOCS = [
  ["POST", "/login", 'Body: {"email":"dev@company.com","password":"devup123"} returns a token'],
  ["GET", "/products", "All products. Query: ?inStock=true"],
  ["GET", "/products/1", "One product"],
  ["POST", "/products", "Token needed. Body: name, price, stock"],
  ["GET", "/orders", "Token needed. Query: ?status=pending"],
  ["PATCH", "/orders/102", "Token needed. Body: status (pending, paid, shipped, cancelled)"],
  ["DELETE", "/orders/102", "Token needed. Only pending orders"],
];

const TOKEN = "dev-token-4821";
const reply = (status, body) => ({ status, body });

export function request(data, method, url, headerText, bodyText) {
  const [path, query = ""] = url.trim().replace(/^https?:\/\/[^/]+/, "").split("?");
  const params = new URLSearchParams(query);
  const [, table, rawId] = path.match(/^\/(\w+)(?:\/(\d+))?\/?$/) || [];
  let body = null;
  if (bodyText.trim() && method !== "GET") {
    try {
      body = JSON.parse(bodyText);
    } catch {
      return reply(400, { error: "Body is not valid JSON" });
    }
  }
  const authed = headerText.split("\n").some((l) => l.trim().toLowerCase() === `authorization: bearer ${TOKEN}`);

  if (table === "login") {
    if (method !== "POST") return reply(405, { error: "Use POST" });
    return body?.email && body?.password === "devup123" ? reply(200, { token: TOKEN }) : reply(401, { error: "Wrong email or password" });
  }
  if (table !== "products" && table !== "orders") return reply(404, { error: "No such endpoint" });
  if ((table === "orders" || method !== "GET") && !authed) return reply(401, { error: "Send the header Authorization: Bearer <token>" });

  const list = data[table];
  const item = rawId ? list.find((x) => x.id === Number(rawId)) : null;
  if (rawId && !item) return reply(404, { error: "Not found" });

  if (method === "GET") {
    if (item) return reply(200, item);
    let out = list;
    if (params.get("inStock") === "true") out = out.filter((x) => x.stock > 0);
    if (params.get("status")) out = out.filter((x) => x.status === params.get("status"));
    return reply(200, out);
  }
  if (method === "POST" && table === "products" && !item) {
    if (!body?.name || !(body.price > 0) || !Number.isInteger(body.stock) || body.stock < 0) return reply(422, { error: "name, price > 0 and a whole stock number are required" });
    const made = { id: Math.max(0, ...list.map((x) => x.id)) + 1, name: body.name, price: body.price, stock: body.stock };
    list.push(made);
    return reply(201, made);
  }
  if (method === "PATCH" && table === "orders" && item) {
    if (!["pending", "paid", "shipped", "cancelled"].includes(body?.status)) return reply(422, { error: "Unknown status" });
    item.status = body.status;
    return reply(200, item);
  }
  if (method === "DELETE" && table === "orders" && item) {
    if (item.status !== "pending") return reply(409, { error: "Only pending orders can be deleted" });
    list.splice(list.indexOf(item), 1);
    return reply(204, null);
  }
  return reply(405, { error: "Method not allowed here" });
}
