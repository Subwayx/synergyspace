import assert from "node:assert/strict";
import { spawn } from "node:child_process";
const server = spawn(process.execPath, ["server.mjs", "--empty"], {
  env: { ...process.env, PORT: 3199, SYNERGY_DB: ":memory:" },
  stdio: ["ignore", "pipe", "inherit"],
});
try {
  await new Promise((ok, no) => {
    server.stdout.once("data", ok);
    server.once("exit", () => no(Error("Server failed")));
  });
  function client() {
    let cookie = "";
    return async (action, values = {}, bad = false) => {
      const res = await fetch("http://127.0.0.1:3199/api", {
        method: action ? "POST" : "GET",
        headers: { cookie, "X-Synergy": "1" },
        body: action ? JSON.stringify({ action, ...values }) : undefined,
      });
      const body = await res.json();
      assert.equal(res.ok, !bad, action + " " + JSON.stringify(body));
      cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
      return body;
    };
  }
  const [host, a, b, c] = [client(), client(), client(), client()];
  const account = (name) => ({
    name,
    email: name + "@test.local",
    password: "class309!",
  });
  for (const [i, actor] of [host, a, b, c].entries())
    await actor("register", account("user" + i));
  await a("profile", { name: "Tenant", skills: "JS", projects: "Web" });
  await host("list", {
    title: "Studio",
    area: "KL",
    capacity: 2,
    photo: 0,
    price: 25,
    description: "Coffee",
  });
  const today = (await a()).today;
  const dates = { start: today, end: today, space: 1, terms: "9 to 5" };
  await host("request", dates, true);
  for (const actor of [a, b, c]) await actor("request", dates);
  const approve = (id) => ({ id, status: "Approved" });
  await a("decision", approve(1), true);
  await host("decision", approve(1));
  await host("decision", approve(2));
  await host("decision", approve(3), true);
  assert.equal((await b()).friends[0].skills, "JS");
  assert.equal((await c()).friends.length, 0);
  await c("rate", { kind: "peer", target: 2, stars: 5 }, true);
  await a("rate", { kind: "peer", target: 3, stars: 4 });
  await host("rate", { kind: "host", target: 2, stars: 5 });
  for (const [actor, stars] of [
    [a, 3],
    [b, 4],
    [a, 5],
  ])
    await actor("rate", { kind: "space", target: 1, stars });
  assert.equal((await a()).scores.find((x) => x.kind === "space").score, 4.5);
  await c("request", { ...dates, start: "2099-10-01", end: "2099-10-02" });
  await host("decision", approve(4));
  assert.equal((await c()).friends.length, 0);
  await host("decision", { id: 3, status: "Declined" });
  await a("logout");
  assert.ok(!(await a()).user);
  await a("login", { ...account("user1"), password: "bad-pass" }, true);
  await a("login", account("user1"));
  assert.equal((await a()).user.name, "Tenant");
  console.log(
    "Passed accounts, profiles, listing, permissions, capacity, dates, decisions, network, ratings and login",
  );
} finally {
  server.kill();
}
