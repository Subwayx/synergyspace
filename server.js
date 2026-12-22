const {randomBytes, scryptSync, timingSafeEqual} = require('node:crypto');
function hashPassword(value, salt = randomBytes(16).toString('hex')) {
    return salt + ':' + scryptSync(String(value), salt, 64).toString('hex');
}
function matches(value, stored) {
    if (!stored || !stored.includes(':')) return false;
    const digest = hashPassword(value, stored.split(':')[0]);
    return digest.length === stored.length && timingSafeEqual(Buffer.from(digest), Buffer.from(stored));
}
// ============================================================================
// SynergySpace - Server (Node.js)
// CSC309: Programming on the Web
// Description: Lightweight web server and REST API for coworking space rental,
//              user profiles, implicit social networking, and reputation system.
// ============================================================================

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

// --- Helper Functions to Read and Write Database (JSON File) ---

function readData() {
    try {
        if (!fs.existsSync(DATA_FILE)) {
            const initialData = { users: [], spaces: [], leases: [] };
            fs.writeFileSync(DATA_FILE, JSON.stringify(initialData, null, 2));
            return initialData;
        }
        const content = fs.readFileSync(DATA_FILE, 'utf-8');
        return JSON.parse(content);
    } catch (err) {
        console.error('Error reading data.json:', err);
        return { users: [], spaces: [], leases: [] };
    }
}

function writeData(data) {
    try {
        fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
        return true;
    } catch (err) {
        console.error('Error writing data.json:', err);
        return false;
    }
}

// Parse JSON request body helper
function parseBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => {
            body += chunk.toString();
        });
        req.on('end', () => {
            try {
                if (!body) {
                    resolve({});
                } else {
                    resolve(JSON.parse(body));
                }
            } catch (err) {
                reject(err);
            }
        });
        req.on('error', err => reject(err));
    });
}

// Send JSON HTTP response helper
function sendJSON(res, statusCode, data) {
    res.writeHead(statusCode, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end(JSON.stringify(data));
}

// Serve static frontend files (HTML, CSS, JS)
function serveStaticFile(res, filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes = {
        '.html': 'text/html',
        '.css': 'text/css',
        '.js': 'application/javascript',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.svg': 'image/svg+xml'
    };
    const contentType = mimeTypes[ext] || 'text/plain';

    fs.readFile(filePath, (err, content) => {
        if (err) {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('404 Not Found');
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content);
        }
    });
}

// Calculate average reputation score
function calculateAverage(ratings) {
    if (!ratings || ratings.length === 0) return 5.0;
    const total = ratings.reduce((sum, r) => sum + Number(r.score), 0);
    return Math.round((total / ratings.length) * 10) / 10;
}

// --- Main HTTP Request Handler ---

const server = http.createServer(async (req, res) => {
    // Handle CORS preflight options
    if (req.method === 'OPTIONS') {
        res.writeHead(204, {
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
        });
        res.end();
        return;
    }

    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;
    const query = parsedUrl.query;
    const method = req.method;

    console.log(`[${new Date().toLocaleTimeString()}] ${method} ${pathname}`);

    // =========================================================================
    // API ROUTES
    // =========================================================================

    // 1. User Authentication: Register
    if (method === 'POST' && pathname === '/api/register') {
        try {
            const body = await parseBody(req);
            const { username, password, name, email, role, skills, projects, bio } = body;

            if (!username || !password || !name) {
                return sendJSON(res, 400, { error: 'Username, password, and name are required.' });
            }

            const db = readData();
            const existingUser = db.users.find(u => u.username.toLowerCase() === username.toLowerCase());
            if (existingUser) {
                return sendJSON(res, 400, { error: 'Username is already taken.' });
            }

            const newUser = {
                id: 'u_' + Date.now(),
                username: username.trim(),
                password: hashPassword(password),
                name: name.trim(),
                email: email || '',
                role: role || 'tenant', // 'tenant', 'owner', or 'both'
                bio: bio || 'Excited to be part of SynergySpace!',
                skills: Array.isArray(skills) ? skills : (skills ? skills.split(',').map(s => s.trim()) : []),
                projects: projects || '',
                reputationScore: 5.0,
                ratings: []
            };

            db.users.push(newUser);
            writeData(db);

            // Don't return password in client response
            const { password: _, ...userSafe } = newUser;
            return sendJSON(res, 201, { message: 'Registration successful', user: userSafe });
        } catch (err) {
            return sendJSON(res, 500, { error: 'Failed to register: ' + err.message });
        }
    }

    // 1. User Authentication: Login
    if (method === 'POST' && pathname === '/api/login') {
        try {
            const body = await parseBody(req);
            const { username, password } = body;

            const db = readData();
            const user = db.users.find(u => u.username.toLowerCase() === (username || '').toLowerCase());

            if (!user || !matches(password, user.password)) {
                return sendJSON(res, 401, { error: 'Invalid username or password.' });
            }

            const { password: _, ...userSafe } = user;
            return sendJSON(res, 200, { message: 'Login successful', user: userSafe });
        } catch (err) {
            return sendJSON(res, 500, { error: 'Login error: ' + err.message });
        }
    }

    // 2. User Profiling: Get Profile
    if (method === 'GET' && pathname === '/api/profile') {
        const userId = query.id;
        const db = readData();
        const user = db.users.find(u => u.id === userId);

        if (!user) {
            return sendJSON(res, 404, { error: 'User not found.' });
        }

        const { password: _, ...userSafe } = user;
        return sendJSON(res, 200, userSafe);
    }

    // 2. User Profiling: Update Profile
    if (method === 'PUT' && pathname === '/api/profile') {
        try {
            const body = await parseBody(req);
            const { id, name, email, bio, skills, projects, role } = body;

            const db = readData();
            const user = db.users.find(u => u.id === id);

            if (!user) {
                return sendJSON(res, 404, { error: 'User not found.' });
            }

            if (name) user.name = name.trim();
            if (email !== undefined) user.email = email.trim();
            if (bio !== undefined) user.bio = bio.trim();
            if (role) user.role = role;
            if (projects !== undefined) user.projects = projects.trim();
            if (skills) {
                user.skills = Array.isArray(skills) ? skills : skills.split(',').map(s => s.trim()).filter(Boolean);
            }

            writeData(db);
            const { password: _, ...userSafe } = user;
            return sendJSON(res, 200, { message: 'Profile updated successfully', user: userSafe });
        } catch (err) {
            return sendJSON(res, 500, { error: 'Profile update failed: ' + err.message });
        }
    }

    // 3. Coworking Spaces: List all spaces
    if (method === 'GET' && pathname === '/api/spaces') {
        const db = readData();
        return sendJSON(res, 200, db.spaces);
    }

    // 3. Coworking Spaces: List a new space (Owner action)
    if (method === 'POST' && pathname === '/api/spaces') {
        try {
            const body = await parseBody(req);
            const { ownerId, ownerName, title, description, location, price, capacity, amenities } = body;

            if (!title || !location || !price || !ownerId) {
                return sendJSON(res, 400, { error: 'Title, location, price, and ownerId are required.' });
            }

            const db = readData();
            const newSpace = {
                id: 's_' + Date.now(),
                ownerId: ownerId,
                ownerName: ownerName || 'Space Owner',
                title: title.trim(),
                description: description || 'Great shared working space with modern amenities.',
                location: location.trim(),
                price: Number(price) || 20,
                capacity: Number(capacity) || 5,
                amenities: Array.isArray(amenities) ? amenities : (amenities ? amenities.split(',').map(a => a.trim()) : ['High-Speed WiFi']),
                reputationScore: 5.0,
                ratings: []
            };

            db.spaces.push(newSpace);
            writeData(db);

            return sendJSON(res, 201, { message: 'Space listed successfully', space: newSpace });
        } catch (err) {
            return sendJSON(res, 500, { error: 'Failed to list space: ' + err.message });
        }
    }

    // 3. Lease Arrangements: Get leases (by tenant or owner)
    if (method === 'GET' && pathname === '/api/leases') {
        const db = readData();
        let leases = db.leases || [];

        if (query.tenantId) {
            leases = leases.filter(l => l.tenantId === query.tenantId);
        }
        if (query.spaceId) {
            leases = leases.filter(l => l.spaceId === query.spaceId);
        }

        return sendJSON(res, 200, leases);
    }

    // 3. Lease Arrangements: Express interest / Lease space (Tenant action)
    if (method === 'POST' && pathname === '/api/leases') {
        try {
            const body = await parseBody(req);
            const { spaceId, tenantId, tenantName, startDate, endDate } = body;

            if (!spaceId || !tenantId) {
                return sendJSON(res, 400, { error: 'spaceId and tenantId are required.' });
            }

            const db = readData();
            const space = db.spaces.find(s => s.id === spaceId);
            if (!space) {
                return sendJSON(res, 404, { error: 'Space not found.' });
            }

            // Check if tenant already has an active lease for this space
            const existing = (db.leases || []).find(l => l.spaceId === spaceId && l.tenantId === tenantId && l.status === 'active');
            if (existing) {
                return sendJSON(res, 400, { error: 'You already have an active lease for this coworking space.' });
            }

            const newLease = {
                id: 'l_' + Date.now(),
                spaceId: space.id,
                spaceTitle: space.title,
                tenantId: tenantId,
                tenantName: tenantName || 'Tenant',
                startDate: startDate || new Date().toISOString().split('T')[0],
                endDate: endDate || '2026-12-31',
                status: 'active'
            };

            if (!db.leases) db.leases = [];
            db.leases.push(newLease);
            writeData(db);

            return sendJSON(res, 201, { message: 'Lease arrangement confirmed!', lease: newLease });
        } catch (err) {
            return sendJSON(res, 500, { error: 'Failed to create lease: ' + err.message });
        }
    }

    // 4. Implicit Social Networking:
    // Users sharing the same space at the same time are automatically considered 'friends'!
    if (method === 'GET' && pathname === '/api/network') {
        const userId = query.userId;
        if (!userId) {
            return sendJSON(res, 400, { error: 'userId query parameter is required.' });
        }

        const db = readData();
        const allLeases = db.leases || [];

        // Find all active spaces this user is currently leasing
        const myActiveLeases = allLeases.filter(l => l.tenantId === userId && l.status === 'active');
        const mySpaceIds = myActiveLeases.map(l => l.spaceId);

        if (mySpaceIds.length === 0) {
            return sendJSON(res, 200, {
                message: 'You do not have any active leases yet. Lease a space to join its implicit social network!',
                activeSpaces: [],
                friends: []
            });
        }

        // Find all other tenants sharing any of these active spaces
        const spaceFriendsMap = {};

        myActiveLeases.forEach(myLease => {
            const spaceObj = db.spaces.find(s => s.id === myLease.spaceId);
            const spaceName = spaceObj ? spaceObj.title : myLease.spaceTitle;

            // Find co-tenants
            const coLeases = allLeases.filter(l =>
                l.spaceId === myLease.spaceId &&
                l.status === 'active' &&
                l.tenantId !== userId
            );

            coLeases.forEach(coLease => {
                const friendUser = db.users.find(u => u.id === coLease.tenantId);
                if (friendUser) {
                    if (!spaceFriendsMap[friendUser.id]) {
                        const { password: _, ...friendSafe } = friendUser;
                        spaceFriendsMap[friendUser.id] = {
                            ...friendSafe,
                            sharedSpaces: [spaceName],
                            leaseDetails: {
                                startDate: coLease.startDate,
                                endDate: coLease.endDate
                            }
                        };
                    } else {
                        spaceFriendsMap[friendUser.id].sharedSpaces.push(spaceName);
                    }
                }
            });
        });

        const friendsList = Object.values(spaceFriendsMap);

        return sendJSON(res, 200, {
            message: `Found ${friendsList.length} fellow co-workers sharing space with you!`,
            activeSpacesCount: mySpaceIds.length,
            friends: friendsList
        });
    }

    // 5. Reputation System: Rate a Space (Tenant rates space)
    if (method === 'POST' && pathname === '/api/rate/space') {
        try {
            const body = await parseBody(req);
            const { spaceId, tenantId, tenantName, score, comment } = body;

            if (!spaceId || !score) {
                return sendJSON(res, 400, { error: 'spaceId and score are required.' });
            }

            const db = readData();
            const space = db.spaces.find(s => s.id === spaceId);
            if (!space) {
                return sendJSON(res, 404, { error: 'Space not found.' });
            }

            if (!space.ratings) space.ratings = [];

            // Add rating
            space.ratings.push({
                tenantId: tenantId || 'anonymous',
                tenantName: tenantName || 'Anonymous Tenant',
                score: Number(score),
                comment: comment || '',
                date: new Date().toISOString().split('T')[0]
            });

            // Recalculate average reputation score
            space.reputationScore = calculateAverage(space.ratings);
            writeData(db);

            return sendJSON(res, 200, {
                message: 'Space rating submitted successfully!',
                reputationScore: space.reputationScore
            });
        } catch (err) {
            return sendJSON(res, 500, { error: 'Rating space failed: ' + err.message });
        }
    }

    // 5. Reputation System: Rate a Tenant (Peer or Owner rates a tenant)
    if (method === 'POST' && pathname === '/api/rate/tenant') {
        try {
            const body = await parseBody(req);
            const { targetUserId, fromUserId, fromUserName, score, comment } = body;

            if (!targetUserId || !score) {
                return sendJSON(res, 400, { error: 'targetUserId and score are required.' });
            }

            const db = readData();
            const targetUser = db.users.find(u => u.id === targetUserId);
            if (!targetUser) {
                return sendJSON(res, 404, { error: 'Target user not found.' });
            }

            if (!targetUser.ratings) targetUser.ratings = [];

            // Add rating
            targetUser.ratings.push({
                fromUserId: fromUserId || 'anonymous',
                fromUserName: fromUserName || 'A Co-Worker',
                score: Number(score),
                comment: comment || '',
                date: new Date().toISOString().split('T')[0]
            });

            // Recalculate average reputation score
            targetUser.reputationScore = calculateAverage(targetUser.ratings);
            writeData(db);

            return sendJSON(res, 200, {
                message: 'Tenant rating submitted successfully!',
                reputationScore: targetUser.reputationScore
            });
        } catch (err) {
            return sendJSON(res, 500, { error: 'Rating tenant failed: ' + err.message });
        }
    }

    // 5. Recommendations: Top Spaces and Top Collaborators
    if (method === 'GET' && pathname === '/api/recommendations') {
        const db = readData();

        // Sort spaces by reputation score descending
        const topSpaces = [...db.spaces]
            .sort((a, b) => (b.reputationScore || 0) - (a.reputationScore || 0))
            .slice(0, 3);

        // Sort tenants by reputation score descending
        const topCollaborators = [...db.users]
            .filter(u => u.role === 'tenant' || u.role === 'both')
            .sort((a, b) => (b.reputationScore || 0) - (a.reputationScore || 0))
            .slice(0, 3)
            .map(u => {
                const { password: _, ...safe } = u;
                return safe;
            });

        return sendJSON(res, 200, {
            recommendedSpaces: topSpaces,
            recommendedCollaborators: topCollaborators
        });
    }

    // =========================================================================
    // STATIC FRONTEND FILE SERVING
    // =========================================================================

    let filePath = path.join(__dirname, pathname === '/' ? 'index.html' : pathname);

    // If file exists, serve it
    if (['/', '/index.html', '/style.css', '/app.js'].includes(pathname) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        return serveStaticFile(res, filePath);
    }

    // Default 404 for unknown routes
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('404 Not Found');
});

// Start the server
server.listen(PORT, '127.0.0.1', () => {
    console.log(`====================================================`);
    console.log(` SynergySpace server is running!`);
    console.log(` Open in your browser: http://127.0.0.1:${PORT}`);
    console.log(`====================================================`);
});
