const $ = (q) => document.querySelector(q),
  main = $("main"),
  dialog = $("dialog");
const photos = [
  "1497366754035-f200968a6e72",
  "1497366811353-6870744d04b2",
  "1497366858526-0766cadbe8fa",
  "1524758631624-e2822e304c36",
  "1497366216548-37526070297c",
  "1497366412874-3415097a27e7",
].map((x) => "/" + x + ".jpg");
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const paths = {
  explore: "Explore",
  rentals: "My rentals",
  network: "My network",
  owner: "Hosting",
  profile: "Profile",
};
let data, user, page, timer;
function toast(msg) {
  clearTimeout(timer);
  $("#notice").textContent = msg;
  timer = setTimeout(() => ($("#notice").textContent = ""), 4000);
}
function modal(html) {
  $("#content").innerHTML = html;
  dialog.showModal();
  dialog.scrollTop = 0;
}
const button = (label, js, cls = "") =>
  `<button type="button" class="${cls}" onclick="${js}">${label}</button>`;
const field = (
  label,
  key,
  value = "",
  type = "text",
  attrs = 'required maxlength="100"',
) =>
  `<label>${label}<input name="${key}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
const area = (label, key, value = "", max = 400, req = "") =>
  `<label>${label}<textarea name="${key}" maxlength="${max}" ${req}>${esc(value)}</textarea></label>`;
const form = (action, html, label) =>
  `<form data-action="${action}">${html}<p class="error" role="alert"></p><button>${label}</button></form>`;
const hidden = (key, value) =>
  `<input type="hidden" name="${key}" value="${value}">`;
const score = (kind, id) => {
  const r = data.scores.find((r) => r.kind === kind && r.target === id);
  return r
    ? `<span class="score"><b>★</b> ${r.score.toFixed(1)} <small>(${r.votes})</small></span>`
    : "<small>No ratings yet</small>";
};
function rate(kind, id) {
  const n =
    data.mine.find((r) => r.kind === kind && r.target === id)?.stars || 0;
  return `<div class="stars">Rate ${kind === "space" ? "space" : "tenant"} ${[1, 2, 3, 4, 5].map((i) => `<button aria-label="Rate ${i} stars" class="${i <= n ? "gold" : ""}" onclick="send({action:'rate',kind:'${kind}',target:${id},stars:${i}})">★</button>`).join("")}</div>`;
}
let chosenRole = "customer";
let requestedSpace = null;
function auth(reg = false, space = null) {
  requestedSpace = space;
  chosenRole = page === "owner" ? "owner" : "customer";
  location.hash = reg ? "signup" : "signin";
}
function accountPage(reg) {
  const roleCard = (value, title, subtitle, path) => `
    <label class="choice">
      <input type="radio" name="role" value="${value}" ${chosenRole===value?"checked":""} required>
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>
      <strong>${title}</strong><span>${subtitle}</span>
    </label>`;
  main.innerHTML = `<div class="access">
    <aside><div><p>SynergySpace</p><h2 id="pitch"></h2></div></aside>
    <section>
    <h1>${reg?"Create your account":"Welcome back"}</h1>
    <p>${reg?"Choose how you’d like to get started.":"Choose how you’d like to sign in."}</p>
    <form data-action="${reg?"register":"login"}">
      <fieldset class="choices" aria-label="Choose your role">
        ${roleCard("customer","Customer","Rent a desk","M4 10h16v4H4z M6 14v6m12-6v6M8 10V4h8v6")}
        ${roleCard("owner","Owner","Host a space","M3 21h18M5 21V3h11v18m0-12h4v12M9 7h3M9 11h3M9 15h3")}
      </fieldset>
      ${reg?field("Full name","name","","text",'required autocomplete="name" maxlength="60" placeholder="Your full name"'):""}
      ${field("Email address","email","","email",'required autocomplete="email" maxlength="150" placeholder="you@example.com"')}
      <div class="pass"><label for="pass">Password</label>
        <input id="pass" type="password" name="password" required minlength="8" maxlength="128" autocomplete="${reg?"new":"current"}-password" placeholder="${reg?"At least 8 characters":"Enter your password"}">
        <button type="button" aria-controls="pass" aria-pressed="false">Show</button>
      </div>
      <p class="error" role="alert"></p>
      <button type="submit"></button>
    </form>
    <p class="switch">${reg?"Already have an account?":"New to SynergySpace?"} <a href="#${reg?"signin":"signup"}">${reg?"Sign in":"Sign up"}</a></p>
    <small>One account gives you both roles. Switch anytime after signing in.</small>
    </section></div>`;
  function updateRole() {
    chosenRole = $(".choice input:checked").value;
    const owner = chosenRole === "owner";
    $("#pitch").textContent = owner ? "Give your empty desks a purpose." : "Find a desk. Meet your next teammate.";
    $(".access aside").style.backgroundImage = `linear-gradient(0deg, #062e29ec, transparent 76%),url("${photos[owner?1:3]}")`;
    $(".access [type=submit]").textContent = (reg?"Sign up as ":"Sign in as ") + (owner?"Owner":"Customer");
  }
  $(".choices").onchange = updateRole;
  updateRole();
  $(".pass button").onclick = function () {
    const show = $("#pass").type === "password";
    $("#pass").type = show ? "text" : "password";
    this.textContent = show ? "Hide" : "Show";
    this.setAttribute("aria-pressed", String(show));
  };
}
async function send(payload) {
  try {
    const resp = await fetch("/api", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Synergy": "1" },
      body: JSON.stringify(payload),
    });
    const result = await resp.json();
    if (!resp.ok) throw Error(result.error);
    dialog.close();
    const signingIn = ["login","register"].includes(payload.action);
    if (signingIn && payload.role === "owner") requestedSpace = null;
    if (payload.action === "logout") {
      requestedSpace = null;
      chosenRole = "customer";
    }
    const next = {
      request: "rentals",
      list: "owner",
      logout: "explore",
      login: payload.role === "owner" ? "owner" : "explore",
      register: payload.role === "owner" ? "owner" : "explore",
    }[payload.action];
    if (next && location.hash !== "#" + next) location.hash = next;
    else await load();
    toast(
      {
        login: "Signed in",
        logout: "Signed out",
        request: "Request sent",
        list: "Space listed",
        register: "Account created",
        rate: "Rating saved",
      }[payload.action] || "Changes saved",
    );
  } catch (e) {
    const box = $(dialog.open ? "dialog .error" : "main .error");
    if (box) box.textContent = e.message;
    else toast(e.message);
  }
}
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target,
    b = f.querySelector("button[type=submit],button:not([type])");
  if (b) b.disabled = true;
  await send({
    action: f.dataset.action,
    ...Object.fromEntries(new FormData(f)),
  });
  if (b) b.disabled = false;
});
async function load() {
  try {
    data = await (await fetch("/api")).json();
    user = data.user;
    page = location.hash.slice(1) || "explore";
    const access = !user && ["signin","signup"].includes(page);
    document.body.classList.toggle("access-page", access);
    if (access) {
      $("nav").innerHTML = "";
      $("#account").innerHTML = '<a href="#explore">Browse spaces</a>';
      accountPage(page === "signup");
      return;
    }
    if (!Object.hasOwn(paths,page)) page = "explore";
    const hosting = user && (page === "owner" ||
      (page === "profile" && sessionStorage.getItem("mode") === "owner"));
    if (user) sessionStorage.setItem("mode", hosting ? "owner" : "customer");
    const links = !user ? ["explore","owner"] :
      hosting ? ["owner","profile"] : ["explore","rentals","network"];
    $("nav").innerHTML = links.map(k =>
      `<a href="#${k}" class="${page === k ? "on" : ""}">${paths[k]}</a>`
    ).join("");
    $("#account").innerHTML = user
      ? `<a class="role-toggle" href="#${hosting?"explore":"owner"}">Switch to ${hosting?"Customer":"Owner"}</a>
         <a href="#profile" aria-label="My profile" class="avatar">${esc(user.name.slice(0,1))}</a>` +
        button("Sign out", "send({action:'logout'})", "link")
      : button("Sign in", "auth()", "link") + button("Sign up", "auth(true)");
    if (!user && page !== "explore") {
      main.innerHTML =
        `<h1>${paths[page]}</h1><p>Sign in to manage your spaces, rentals and connections.</p>` +
        button("Sign in", "auth()");
      return;
    }
    ({ explore, rentals, owner, profile, network })[page]();
    if (user && page === "explore" && requestedSpace) {
      const id = requestedSpace;
      requestedSpace = null;
      if (data.spaces.some(s => s.id === id)) details(id);
    }
  } catch (e) {
    main.textContent = "Unable to load. Please refresh.";
    console.error(e);
  }
}
window.onhashchange = () => {
  dialog.close();
  load();
  scrollTo(0, 0);
};
const photo = (s) => `<img src="${photos[s.photo]}" alt="">`;
function card(s) {
  return `<article tabindex="0" role="button" onclick="details(${s.id})" onkeydown="if(event.key==='Enter')this.click()"><div class="image">${photo(s)}<span>${s.capacity} desk${s.capacity === 1 ? "" : "s"}</span></div><div class="row"><h3>${esc(s.title)}</h3>${score("space", s.id)}</div><div class="row"><span class="muted">⌖ &nbsp;${esc(s.area)}</span><span><strong>RM ${s.price}</strong> / day</span></div></article>`;
}
function explore() {
  main.innerHTML = `<section class="hero"><h1>Find your workspace.</h1><p>Rent a desk and meet the people working alongside you.</p>
 <div class="search"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input id="q" aria-label="Search spaces" placeholder="Search by space or location" oninput="results()"><input id="max" aria-label="Maximum price per day" type="number" min="1" placeholder="Max RM / day" oninput="results()">${button("Search", "results();$('#results').scrollIntoView({behavior:'smooth'})")}</div></section>
 <div class="row section" id="results"><h2>Explore spaces <small id="count"></small></h2><select aria-label="Sort spaces" id="sort" onchange="results()"><option value="">Newest first</option><option value="price">Lowest price</option><option value="rating">Top rated</option></select></div><div class="grid"></div>`;
  results();
}
function results() {
  const q = $("#q").value.toLowerCase().trim(),
    max = Number($("#max").value) || Infinity;
  const list = data.spaces.filter(
    (s) =>
      (s.title + " " + s.area + " " + s.description)
        .toLowerCase()
        .includes(q) && s.price <= max,
  );
  const avg = (s) =>
    data.scores.find((r) => r.kind === "space" && r.target === s.id)?.score ||
    0;
  if ($("#sort").value === "price") list.sort((a, b) => a.price - b.price);
  if ($("#sort").value === "rating") list.sort((a, b) => avg(b) - avg(a));
  $("#count").textContent = "(" + list.length + ")";
  $(".grid").innerHTML =
    list.map(card).join("") ||
    (data.spaces.length
      ? "No matches. Try another location or price."
      : "No listings yet. Open Hosting to list your first space." +
        (!user &&
        location.hostname !== "127.0.0.1" &&
        location.hostname !== "localhost"
          ? button(
              "Load class demo accounts & listings",
              "send({action:'demo'})",
            )
          : ""));
}
function details(id) {
  const s = data.spaces.find((s) => s.id === id);
  const date = (key) =>
    field(
      key === "start" ? "First day" : "Last day",
      key,
      data.today,
      "date",
      `min="${data.today}" required onchange="total(${s.price})"`,
    );
  modal(
    photo(s) +
      `<div class="row"><h2>${esc(s.title)}</h2>${score("space", id)}</div><p>${esc(s.area)} · ${s.capacity} desks · Hosted by ${esc(s.host)}</p><p>${esc(s.description)}</p><strong>RM ${s.price} per desk / day</strong>` +
      (!user
        ? button("Sign in to request", `auth(false, ${id})`)
        : user.id === s.owner
          ? "<p>You host this space.</p>"
          : form(
              "request",
              hidden("space", id) +
                '<div class="pair">' +
                date("start") +
                date("end") +
                "</div>" +
                area(
                  "Proposed agreement",
                  "terms",
                  "One desk, 9 am to 6 pm. Wi-Fi included.",
                  500,
                  "required",
                ) +
                `<strong id="total">Total RM ${s.price}</strong><small>Dates include both days. The host must approve your request and terms. Your email is shared with the host.</small>`,
              "Request desk",
            )),
  );
}
const days = (a, b) => 1 + (Date.parse(b) - Date.parse(a)) / 86400000;
function total(price) {
  const n = days($("[name=start]").value, $("[name=end]").value);
  $("#total").textContent =
    n > 0 ? "Total RM " + n * price : "Check the rental dates";
}
function listing() {
  modal(
    "<h2>List a space</h2>" +
      form(
        "list",
        field("Space name", "title", "", "text", 'required maxlength="80"') +
          field("Location", "area") +
          '<div class="pair">' +
          field(
            "RM per desk / day",
            "price",
            35,
            "number",
            "min=1 max=10000 required",
          ) +
          field("Desks", "capacity", 4, "number", "min=1 max=200 required") +
          "</div>" +
          area(
            "Amenities, hours and details",
            "description",
            "",
            700,
            "required",
          ) +
          'Choose a cover<div class="covers">' +
          photos
            .map(
              (url, i) =>
                `<label><input type="radio" name="photo" value="${i}" aria-label="Cover ${i + 1}" ${i ? "" : "checked"}><img src="${url}" alt=""></label>`,
            )
            .join("") +
          "</div>",
        "Publish listing",
      ),
  );
}
function agreements(host) {
  return (
    data.leases
      .filter((l) => (host ? l.tenant !== user.id : l.tenant === user.id))
      .map((l) => {
        const s = data.spaces.find((s) => s.id === l.space);
        const act = (status) =>
          button(
            status === "Approved"
              ? "Approve"
              : status === "Declined"
                ? "Decline"
                : "Withdraw",
            `send({action:'decision',id:${l.id},status:'${status}'})`,
            status === "Approved" ? "" : "outline",
          );
        return `<section class="box"><div class="row"><h3>${esc(s.title)}</h3><span class="tag">${l.status}</span></div>
 <p>${host ? "Tenant · " + esc(l.name) + " · " + score("peer", l.tenant) : "Host · " + esc(s.host)} · ${esc(host ? l.email : l.hostEmail)}</p>
 <strong>${l.start} to ${l.end} · RM ${s.price * days(l.start, l.end)} total</strong><p>${esc(l.terms)}</p>
 ${l.status === "Pending" ? (host ? act("Approved") + act("Declined") : act("Withdrawn")) : ""}
 ${l.status === "Approved" && l.end <= data.today ? rate(host ? "host" : "space", host ? l.tenant : s.id) : ""}</section>`;
      })
      .join("") || "<p>No rental requests yet.</p>"
  );
}
function owner() {
  main.innerHTML =
    '<div class="row"><h1>Hosting</h1>' +
    button("List a space", "listing()") +
    "</div><h2>Rental requests</h2>" +
    agreements(true) +
    '<h2>Your listings</h2><div class="grid">' +
    data.spaces
      .filter((s) => s.owner === user.id)
      .map(card)
      .join("") +
    "</div>";
}
function rentals() {
  main.innerHTML =
    "<h1>My rentals</h1><p>Rate a space from the last day of an approved rental.</p>" +
    agreements(false);
}
function network() {
  main.innerHTML =
    '<h1>My network</h1><p>Meet tenants whose approved dates overlap with yours. Connections stay here after the rental.</p><div class="grid">' +
    (data.friends
      .map(
        (f) =>
          `<section class="box"><div class="row"><h3>${esc(f.name)}</h3>${score("peer", f.id)}</div><p>${esc(f.title)}<br>${f.since} to ${f.until}</p><p>${esc(f.bio)}</p><strong>Skills</strong><p>${esc(f.skills) || "Not added"}</p><strong>Project interests</strong><p>${esc(f.projects) || "Not added"}</p>${rate("peer", f.id)}</section>`,
      )
      .join("") ||
      "Your first connection will appear once you share a workspace.") +
    "</div>";
}
function profile() {
  main.innerHTML =
    '<section class="box narrow"><h1>My profile</h1><p>' +
    esc(user.email) +
    "</p>Peer rating " +
    score("peer", user.id) +
    " · Host feedback " +
    score("host", user.id) +
    form(
      "profile",
      field("Full name", "name", user.name, "text", 'required maxlength="60"') +
        area("About me", "bio", user.bio) +
        area("Professional skills", "skills", user.skills, 200) +
        area("Project interests", "projects", user.projects, 300),
      "Save profile",
    ) +
    "</section>";
}
load();
