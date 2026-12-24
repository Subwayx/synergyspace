-- sqlite3 -readonly -header -column synergy.sqlite < View-Bookings.sql

SELECT l.id AS ID,
       customer.name AS Customer,
       s.title AS Workspace,
       owner.name AS Owner,
       l.start AS Start,
       l.end AS End,
       l.status AS Status
FROM leases AS l
JOIN users AS customer ON customer.id = l.tenant
JOIN spaces AS s ON s.id = l.space
JOIN users AS owner ON owner.id = s.owner
ORDER BY l.id;
