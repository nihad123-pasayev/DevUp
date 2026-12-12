// SQLite (sql.js) in a worker, filled with the company database
const CDN = "https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/";

export const SCHEMA = [
  ["customers", "id, name, city, joined"],
  ["products", "id, name, category, price"],
  ["orders", "id, customer_id, status, created"],
  ["order_items", "order_id, product_id, quantity"],
];

const SEED = `
CREATE TABLE customers(id INTEGER PRIMARY KEY, name TEXT, city TEXT, joined TEXT);
CREATE TABLE products(id INTEGER PRIMARY KEY, name TEXT, category TEXT, price REAL);
CREATE TABLE orders(id INTEGER PRIMARY KEY, customer_id INTEGER, status TEXT, created TEXT);
CREATE TABLE order_items(order_id INTEGER, product_id INTEGER, quantity INTEGER);
INSERT INTO customers VALUES (1,'Olivia Brown','Boston','2026-01-14'),(2,'Liam Chen','Austin','2026-02-03'),(3,'Sofia Rossi','Denver','2026-03-21'),
 (4,'Noah Kim','Boston','2026-04-09'),(5,'Mia Novak','Seattle','2026-05-30'),(6,'Lucas Meyer','Austin','2026-07-18'),(7,'Ava Silva','Denver','2026-08-02'),(8,'Ethan Park','Miami','2026-10-11');
INSERT INTO products VALUES (1,'Wireless Mouse','Accessories',24.9),(2,'Mechanical Keyboard','Accessories',89),(3,'USB-C Dock','Accessories',129.5),
 (4,'27in Monitor','Displays',249),(5,'Laptop Stand','Office',39),(6,'Desk Lamp','Office',32.5),(7,'Webcam','Video',74),(8,'Headset','Audio',99);
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<60)
INSERT INTO orders SELECT i, 1+(i*5)%7, CASE i%6 WHEN 0 THEN 'cancelled' WHEN 1 THEN 'pending' WHEN 2 THEN 'shipped' ELSE 'paid' END, date('2026-09-01','+'||(i*17%100)||' days') FROM n;
INSERT INTO order_items SELECT id, 1+(id*3)%8, 1+id%4 FROM orders;
INSERT INTO order_items SELECT id, 1+(id*7)%8, 1 FROM orders WHERE id%3=0;
`;

const source = `
importScripts("${CDN}sql-wasm.js");
const ready = initSqlJs({ locateFile: (f) => "${CDN}" + f }).then((SQL) => { const db = new SQL.Database(); db.run(${JSON.stringify(SEED)}); return db; });
onmessage = async (e) => {
  try {
    const db = await ready;
    const sets = db.exec(e.data).map((s) => ({ columns: s.columns, rows: s.values.slice(0, 200), total: s.values.length }));
    postMessage({ sets, changed: db.getRowsModified() });
  } catch (err) {
    postMessage({ error: String(err.message || err) });
  }
};`;

export function createDb() {
  const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
  const worker = new Worker(url);
  return {
    run: (sql) =>
      new Promise((resolve) => {
        const timer = setTimeout(() => {
          worker.terminate();
          resolve({ error: "The query ran too long. Press Reset database.", dead: true });
        }, 15000);
        worker.onmessage = (e) => {
          clearTimeout(timer);
          resolve(e.data);
        };
        worker.onerror = (e) => {
          e.preventDefault();
          clearTimeout(timer);
          resolve({ error: "Could not load the database engine." });
        };
        worker.postMessage(sql);
      }),
    close: () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    },
  };
}
