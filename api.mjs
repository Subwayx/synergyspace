// SQL is shared between the local SQLite server and the hosted D1 worker.
export async function password(value, salt = crypto.randomUUID()) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(value),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: enc.encode(salt),
      iterations: 100000,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return salt + ":" + btoa(String.fromCharCode(...new Uint8Array(bits)));
}
const network = `SELECT DISTINCT u.id,u.name,u.bio,u.skills,u.projects,s.title,a.space,
 max(a.start,b.start) AS since,min(a.end,b.end) AS until
 FROM leases a JOIN leases b ON a.space=b.space AND a.tenant<>b.tenant
 JOIN users u ON u.id=b.tenant JOIN spaces s ON s.id=a.space
 WHERE a.tenant=? AND a.status='Approved' AND b.status='Approved'
 AND a.start<=b.end AND b.start<=a.end AND max(a.start,b.start)<=?`;
export async function api(req, db) {
  const sql = (q, ...args) =>
    args.length ? db.prepare(q).bind(...args) : db.prepare(q);
  const all = async (...args) => (await sql(...args).all()).results;
  const one = (...args) => sql(...args).first();
  const run = (...args) => sql(...args).run();
  const headers = { "Cache-Control": "no-store" };
  function check(ok, msg = "Action not allowed") {
    if (!ok) throw new Error(msg);
  }
  const today = new Date(Date.now() + 28800000).toISOString().slice(0, 10);
  try {
    const token =
      req.headers.get("cookie")?.match(/(?:^|; *)synergy=([\w-]+)/)?.[1] || "";
    const user = await one(
      "SELECT id,name,email,bio,skills,projects FROM users JOIN sessions ON uid=id WHERE token=? AND expires>?",
      token,
      Date.now(),
    );
    const uid = user?.id || 0;
    if (req.method === "GET") {
      const spaces = await all(
        "SELECT s.*,u.name AS host FROM spaces s JOIN users u ON s.owner=u.id ORDER BY s.id DESC",
      );
      const scores = await all(
        "SELECT kind,target,round(avg(stars),1) score,count(*) votes FROM ratings GROUP BY kind,target",
      );
      const leases = uid
        ? await all(
            `SELECT l.*,u.name,u.skills,u.projects,u.bio,u.email,h.email hostEmail FROM leases l JOIN users u ON l.tenant=u.id JOIN spaces s ON s.id=l.space JOIN users h ON h.id=s.owner WHERE l.tenant=? OR s.owner=? ORDER BY l.id DESC`,
            uid,
            uid,
          )
        : [];
      const friends = uid ? await all(network, uid, today) : [];
      const mine = uid
        ? await all("SELECT * FROM ratings WHERE author=?", uid)
        : [];
      return Response.json(
        { today, user, spaces, scores, leases, friends, mine },
        { headers },
      );
    }
    check(req.method === "POST" && req.headers.get("X-Synergy") === "1");
    const p = await req.json(),
      a = p.action;
    const field = (key, max = 100, required = true) => {
      const v = String(p[key] ?? "").trim();
      check(
        (!required || v) && v.length <= max,
        "Check " + key + " (maximum " + max + " characters).",
      );
      return v;
    };
    const number = (key, max = 1e9, min = 1) => {
      const n = Number(p[key]);
      check(Number.isInteger(n) && n >= min && n <= max, "Invalid " + key);
      return n;
    };
    const profile = () => [
      field("name", 60),
      field("skills", 200, false),
      field("projects", 300, false),
      field("bio", 400, false),
    ];
    if (a === "login" || a === "register") {
      const email = field("email", 150).toLowerCase();
      check(
        /^\S+@\S+\.\S+$/.test(email) &&
          typeof p.password === "string" &&
          p.password.length >= 8 &&
          p.password.length <= 128,
        "Enter a valid email and 8–128 character password.",
      );
      let record = await one(
        "SELECT id,password FROM users WHERE email=?",
        email,
      );
      if (a === "register") {
        check(!record, "Email already registered.");
        record = await one(
          "INSERT INTO users(name,skills,projects,bio,email,password) VALUES(?,?,?,?,?,?) RETURNING id",
          ...profile(),
          email,
          await password(p.password),
        );
      } else
        check(
          record &&
            record.password ===
              (await password(p.password, record.password.split(":")[0])),
          "Incorrect email or password.",
        );
      const key = crypto.randomUUID();
      await run(
        "INSERT INTO sessions VALUES(?,?,?)",
        key,
        record.id,
        Date.now() + 604800000,
      );
      headers["Set-Cookie"] =
        "synergy=" +
        key +
        "; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800" +
        (req.url.startsWith("https:") ? "; Secure" : "");
    } else {
      check(uid, "Sign in to continue.");
      if (a === "logout") {
        await run("DELETE FROM sessions WHERE token=?", token);
        headers["Set-Cookie"] =
          "synergy=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax";
      } else if (a === "profile")
        await run(
          "UPDATE users SET name=?,skills=?,projects=?,bio=? WHERE id=?",
          ...profile(),
          uid,
        );
      else if (a === "list")
        await run(
          "INSERT INTO spaces(owner,title,area,price,capacity,photo,description) VALUES(?,?,?,?,?,?,?)",
          uid,
          field("title", 80),
          field("area"),
          number("price", 10000),
          number("capacity", 200),
          number("photo", 5, 0),
          field("description", 700),
        );
      else if (a === "request") {
        const start = field("start"),
          end = field("end"),
          space = number("space");
        for (const d of [start, end])
          check(
            /^\d{4}-\d\d-\d\d$/.test(d) &&
              !isNaN(Date.parse(d)) &&
              new Date(d).toISOString().startsWith(d),
            "Invalid date.",
          );
        check(
          start >= today && end >= start && end.slice(0, 4) <= "2100",
          "Choose valid rental dates.",
        );
        check(
          await one(
            "SELECT id FROM spaces WHERE id=? AND owner<>?",
            space,
            uid,
          ),
        );
        check(
          !(await one(
            "SELECT id FROM leases WHERE tenant=? AND space=? AND status IN ('Pending','Approved') AND start<=? AND end>=?",
            uid,
            space,
            end,
            start,
          )),
          "You already requested these dates.",
        );
        await run(
          "INSERT INTO leases(tenant,space,start,end,terms,status) VALUES(?,?,?,?,?,'Pending')",
          uid,
          space,
          start,
          end,
          field("terms", 500),
        );
      } else if (a === "decision") {
        const id = number("id"),
          status = field("status");
        check(["Approved", "Declined", "Withdrawn"].includes(status));
        // A capacity violation can begin on the requested start or another lease start.
        const changed = await one(
          `UPDATE leases AS l SET status=? WHERE l.id=? AND l.status='Pending'
 AND ((?='Withdrawn' AND l.tenant=?) OR (?<>'Withdrawn' AND EXISTS(SELECT 1 FROM spaces s WHERE s.id=l.space AND s.owner=?)))
 AND (?<>'Approved' OR (l.start>=? AND NOT EXISTS(
 SELECT 1 FROM leases d WHERE d.space=l.space AND d.start BETWEEN l.start AND l.end
 AND (SELECT count(*) FROM leases x WHERE x.space=l.space AND x.status='Approved' AND x.start<=d.start AND x.end>=d.start)>=(SELECT capacity FROM spaces WHERE id=l.space)
 ))) RETURNING id`,
          status,
          id,
          status,
          uid,
          status,
          uid,
          status,
          today,
        );
        check(
          changed,
          "Unavailable, expired or already decided. Check desk capacity and dates.",
        );
      } else if (a === "rate") {
        const kind = field("kind"),
          target = number("target");
        let allowed = false;
        if (kind === "space")
          allowed = await one(
            "SELECT id FROM leases WHERE tenant=? AND space=? AND status='Approved' AND end<=?",
            uid,
            target,
            today,
          );
        if (kind === "host")
          allowed = await one(
            "SELECT l.id FROM leases l JOIN spaces s ON s.id=l.space WHERE owner=? AND tenant=? AND status='Approved' AND end<=?",
            uid,
            target,
            today,
          );
        if (kind === "peer")
          allowed = (await all(network, uid, today)).some(
            (f) => f.id === target,
          );
        check(allowed, "You need an eligible rental or connection first.");
        await run(
          "INSERT INTO ratings(author,kind,target,stars) VALUES(?,?,?,?) ON CONFLICT(author,kind,target) DO UPDATE SET stars=excluded.stars",
          uid,
          kind,
          target,
          number("stars", 5),
        );
      } else check(false);
    }
    return Response.json({ ok: true }, { headers });
  } catch (e) {
    if (/SQLITE|D1_ERROR|constraint/i.test(e.message)) {
      console.error(e);
      return Response.json(
        { error: "Database conflict. Refresh and try again." },
        { status: 409, headers },
      );
    }
    return Response.json({ error: e.message }, { status: 400, headers });
  }
}
