import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { api } from "./api.mjs";
import { seed } from "./demo.mjs";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const db = new DatabaseSync(process.env.SYNERGY_DB || "synergy.sqlite");
db.exec("PRAGMA busy_timeout=5000");
if (!db.prepare("PRAGMA user_version").get().user_version) {
  db.exec("BEGIN");
  const file = "schema.sql";
  db.exec(readFileSync(file, "utf8"));
  if (!process.argv.includes("--empty")) await seed(database());
  db.exec("PRAGMA user_version=1; COMMIT");
}
function database() {
  return {
    prepare(q) {
      const st = db.prepare(q);
      return {
        bind(...args) {
          return {
            first: () => st.get(...args),
            all: () => ({ results: st.all(...args) }),
            run: () => st.run(...args),
          };
        },
        all: () => ({ results: st.all() }),
        first: () => st.get(),
        run: () => st.run(),
      };
    },
  };
}
const port = Number(process.env.PORT || 3090);
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1:" + port);
    if (url.pathname === "/api") {
      let body = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        body += part;
        if (body.length > 16000) throw Error("Too large");
      }
      const response = await api(
        new Request(url, {
          method: req.method,
          headers: req.headers,
          body: body || undefined,
        }),
        database(),
      );
      res.writeHead(response.status, Object.fromEntries(response.headers));
      return res.end(await response.text());
    }
    const path = url.pathname === "/" ? "/home.html" : url.pathname;
    if (!/^\/(home\.html|site\.css|site\.js|[\w-]+\.jpg)$/.test(path)) {
      res.writeHead(404);
      return res.end();
    }
    res.setHeader(
      "Content-Type",
      {
        html: "text/html; charset=utf-8",
        css: "text/css",
        js: "text/javascript",
        jpg: "image/jpeg",
      }[path.split(".").pop()],
    );
    res.end(readFileSync("." + path));
  } catch (e) {
    console.error(e);
    res.writeHead(400);
    res.end("Invalid request");
  }
}).listen(port, "127.0.0.1", () =>
  console.log("SynergySpace running at http://127.0.0.1:" + port),
);
