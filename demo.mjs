import { password } from "./api.mjs";
export async function seed(db) {
  const run = (q, ...args) =>
    db
      .prepare(q)
      .bind(...args)
      .run();
  const people = [
    [
      "Morgan",
      "Product design, research",
      "A directory for independent makers",
    ],
    ["Alex", "Architecture, photography", "Flexible workspaces for small teams"],
    ["Robin", "JavaScript, Python", "Looking for a designer for a travel app"],
    ["Kai", "UI design, illustration", "Accessible tools for travellers"],
  ];
  for (const [name, skills, projects] of people) {
    await run(
      "INSERT INTO users(name,skills,projects,bio,email,password) VALUES(?,?,?,?,?,?)",
      name,
      skills,
      projects,
      "Based in Kuala Lumpur. Open to collaborating on local projects.",
      name.toLowerCase() + "@demo.test",
      await password("LocalDemo309!"),
    );
  }
  const rooms = [
    [
      "The Workshop",
      "Subang Jaya",
      32,
      6,
      5,
      "Flexible tables, whiteboards, coffee and space for small group projects.",
    ],
    [
      "Common Ground",
      "Petaling Jaya",
      38,
      10,
      4,
      "A neighbourhood studio near the train station with fast Wi-Fi, printing and lockers.",
    ],
    [
      "Fieldwork",
      "Bangsar",
      55,
      5,
      3,
      "A quiet floor for focused work with adjustable chairs and a shared pantry.",
    ],
    [
      "The Loft",
      "Mont Kiara",
      60,
      8,
      2,
      "An open studio for creative teams with meeting booths, natural light and coffee.",
    ],
    [
      "Forma Studio",
      "KLCC",
      48,
      12,
      1,
      "A shared design office with high-speed internet, phone booths and a stocked kitchen.",
    ],
    [
      "Canopy House",
      "Bangsar South",
      35,
      4,
      0,
      "A bright, plant-filled studio with shared desks, free coffee and reliable Wi-Fi. Five minutes from the LRT.",
    ],
  ];
  for (const room of rooms)
    await run(
      "INSERT INTO spaces(owner,title,area,price,capacity,photo,description) VALUES(2,?,?,?,?,?,?)",
      ...room,
    );
  const day = (n) =>
    new Date(Date.now() + 28800000 + n * 86400000).toISOString().slice(0, 10);
  for (const [tenant, start, end, status] of [
    [3, -5, -3, "Approved"],
    [4, -4, -2, "Approved"],
    [1, -10, -8, "Approved"],
    [3, 0, 1, "Pending"],
  ]) {
    await run(
      "INSERT INTO leases(tenant,space,start,end,terms,status) VALUES(?,6,?,?,?,?)",
      tenant,
      day(start),
      day(end),
      "One desk, 9 am to 6 pm. Wi-Fi and coffee included.",
      status,
    );
  }
  for (const row of [
    [3, "space", 6, 5],
    [4, "space", 6, 4],
    [4, "peer", 3, 5],
    [2, "host", 4, 5],
  ])
    await run(
      "INSERT INTO ratings(author,kind,target,stars) VALUES(?,?,?,?)",
      ...row,
    );
}
