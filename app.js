// ============================================================================
// SynergySpace - Frontend Application (JavaScript)
// CSC309: Programming on the Web
// Description: Client-side logic for authentication, space browsing, leasing,
//              implicit social networking, and reputation rating.
// ============================================================================

// Global Application State
let currentUser = null;
let allSpaces = [];

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    checkSavedSession();
});

// --- Session & Authentication Handling ---

function checkSavedSession() {
    const saved = localStorage.getItem('synergy_user');
    if (saved) {
        try {
            currentUser = JSON.parse(saved);
            updateAuthUI();
            loadAllData();
        } catch (e) {
            localStorage.removeItem('synergy_user');
            showAuthScreen();
        }
    } else {
        // Show login/register screen first (required by project spec)
        showAuthScreen();
    }
}

function updateAuthUI() {
    const authStatus = document.getElementById('authStatus');
    const authSection = document.getElementById('authSection');

    if (currentUser) {
        authSection.classList.add('hidden');
        // Show nav links now that user is logged in
        document.getElementById('navLinks').style.display = 'flex';
        authStatus.innerHTML = `
            <div class="user-badge">
                <span>👤 <strong>${escapeHtml(currentUser.name)}</strong></span>
                <span class="role-pill">${escapeHtml(currentUser.role)}</span>
                <span style="color: var(--star-gold); font-size: 0.85rem;">★ ${currentUser.reputationScore.toFixed(1)}</span>
                <button class="btn btn-sm btn-outline" onclick="logout()">Logout</button>
            </div>
        `;
    } else {
        authStatus.innerHTML = `
            <button class="btn btn-sm btn-primary" onclick="showAuthScreen()">Sign In / Register</button>
        `;
    }
}

function showAuthScreen() {
    document.getElementById('authSection').classList.remove('hidden');
    // Hide tabs content when signing in
    document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
    // Hide nav links until user signs in
    document.getElementById('navLinks').style.display = 'none';
}

async function quickLogin(username, password) {
    try {
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await res.json();
        if (res.ok) {
            currentUser = data.user;
            localStorage.setItem('synergy_user', JSON.stringify(currentUser));
            updateAuthUI();
            showAlert(`Welcome, ${currentUser.name}! Logged in as ${currentUser.role}.`, 'success');
            // Switch to Browse Spaces tab
            switchTab('spacesTab');
            loadAllData();
        } else {
            showAlert(data.error || 'Login failed', 'error');
        }
    } catch (err) {
        showAlert('Could not connect to server. Ensure node server.js is running.', 'error');
    }
}

function logout() {
    currentUser = null;
    localStorage.removeItem('synergy_user');
    updateAuthUI();
    showAlert('You have been logged out.', 'success');
    showAuthScreen();
}

// --- Navigation Tabs ---

function setupEventListeners() {
    // Navigation buttons
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.getAttribute('data-tab');
            switchTab(tabId);
        });
    });

    // Auth screen tab switcher (Login vs Register)
    document.getElementById('showLoginBtn').addEventListener('click', () => {
        document.getElementById('showLoginBtn').classList.add('active');
        document.getElementById('showRegisterBtn').classList.remove('active');
        document.getElementById('loginForm').classList.remove('hidden');
        document.getElementById('registerForm').classList.add('hidden');
    });

    document.getElementById('showRegisterBtn').addEventListener('click', () => {
        document.getElementById('showRegisterBtn').classList.add('active');
        document.getElementById('showLoginBtn').classList.remove('active');
        document.getElementById('registerForm').classList.remove('hidden');
        document.getElementById('loginForm').classList.add('hidden');
    });

    // Login Form Submit
    document.getElementById('loginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('loginUsername').value;
        const password = document.getElementById('loginPassword').value;
        quickLogin(username, password);
    });

    // Register Form Submit
    document.getElementById('registerForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const newUser = {
            name: document.getElementById('regName').value,
            username: document.getElementById('regUsername').value,
            email: document.getElementById('regEmail').value,
            password: document.getElementById('regPassword').value,
            role: document.getElementById('regRole').value,
            skills: document.getElementById('regSkills').value,
            projects: document.getElementById('regProjects').value,
            bio: document.getElementById('regBio').value
        };

        try {
            const res = await fetch('/api/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newUser)
            });
            const data = await res.json();
            if (res.ok) {
                currentUser = data.user;
                localStorage.setItem('synergy_user', JSON.stringify(currentUser));
                updateAuthUI();
                showAlert('Account created successfully! Welcome to SynergySpace.', 'success');
                switchTab('spacesTab');
                loadAllData();
            } else {
                showAlert(data.error || 'Registration failed', 'error');
            }
        } catch (err) {
            showAlert('Failed to connect to server: ' + err.message, 'error');
        }
    });

    // Search filter for spaces
    document.getElementById('spaceSearchInput').addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase();
        const filtered = allSpaces.filter(s =>
            s.title.toLowerCase().includes(query) ||
            s.location.toLowerCase().includes(query) ||
            (s.amenities && s.amenities.some(a => a.toLowerCase().includes(query)))
        );
        renderSpaces(filtered);
    });

    // Owner Form: List new space
    document.getElementById('newSpaceForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!currentUser) {
            showAlert('Please sign in first to list a space.', 'error');
            return;
        }

        const newSpace = {
            ownerId: currentUser.id,
            ownerName: currentUser.name,
            title: document.getElementById('newSpaceTitle').value,
            location: document.getElementById('newSpaceLocation').value,
            price: document.getElementById('newSpacePrice').value,
            capacity: document.getElementById('newSpaceCapacity').value,
            amenities: document.getElementById('newSpaceAmenities').value,
            description: document.getElementById('newSpaceDesc').value
        };

        try {
            const res = await fetch('/api/spaces', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newSpace)
            });
            const data = await res.json();
            if (res.ok) {
                showAlert('New space listed successfully!', 'success');
                document.getElementById('newSpaceForm').reset();
                loadSpaces();
                loadRecommendations();
            } else {
                showAlert(data.error || 'Failed to list space', 'error');
            }
        } catch (err) {
            showAlert('Server error: ' + err.message, 'error');
        }
    });

    // Profile Edit Form Submit
    document.getElementById('editProfileForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!currentUser) return;

        const updatedProfile = {
            id: currentUser.id,
            name: document.getElementById('editName').value,
            bio: document.getElementById('editBio').value,
            skills: document.getElementById('editSkills').value,
            projects: document.getElementById('editProjects').value,
            role: document.getElementById('editRole').value
        };

        try {
            const res = await fetch('/api/profile', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updatedProfile)
            });
            const data = await res.json();
            if (res.ok) {
                currentUser = data.user;
                localStorage.setItem('synergy_user', JSON.stringify(currentUser));
                updateAuthUI();
                renderProfile();
                showAlert('Profile updated successfully!', 'success');
            } else {
                showAlert(data.error || 'Update failed', 'error');
            }
        } catch (err) {
            showAlert('Server error: ' + err.message, 'error');
        }
    });

    // Lease Modal Form Submit
    document.getElementById('leaseForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!currentUser) {
            showAlert('Please login to lease a space.', 'error');
            return;
        }

        const leaseData = {
            spaceId: document.getElementById('leaseSpaceId').value,
            tenantId: currentUser.id,
            tenantName: currentUser.name,
            startDate: document.getElementById('leaseStartDate').value,
            endDate: document.getElementById('leaseEndDate').value
        };

        try {
            const res = await fetch('/api/leases', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(leaseData)
            });
            const data = await res.json();
            if (res.ok) {
                showAlert('Workspace leased! You are now automatically connected to peers in this space.', 'success');
                closeModals();
                loadNetwork(); // Refresh social network!
            } else {
                showAlert(data.error || 'Could not arrange lease', 'error');
            }
        } catch (err) {
            showAlert('Server error: ' + err.message, 'error');
        }
    });

    // Rate Space Form Submit
    document.getElementById('rateSpaceForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const spaceId = document.getElementById('rateSpaceId').value;
        const score = document.getElementById('spaceRatingScore').value;
        const comment = document.getElementById('spaceRatingComment').value;

        try {
            const res = await fetch('/api/rate/space', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    spaceId,
                    tenantId: currentUser ? currentUser.id : 'anon',
                    tenantName: currentUser ? currentUser.name : 'Anonymous',
                    score,
                    comment
                })
            });
            const data = await res.json();
            if (res.ok) {
                showAlert('Thank you! Your space rating has been recorded.', 'success');
                closeModals();
                loadSpaces();
                loadRecommendations();
            } else {
                showAlert(data.error || 'Failed to submit rating', 'error');
            }
        } catch (err) {
            showAlert('Server error: ' + err.message, 'error');
        }
    });

    // Rate Tenant Form Submit
    document.getElementById('rateTenantForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const targetUserId = document.getElementById('rateTenantTargetId').value;
        const score = document.getElementById('tenantRatingScore').value;
        const comment = document.getElementById('tenantRatingComment').value;

        try {
            const res = await fetch('/api/rate/tenant', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    targetUserId,
                    fromUserId: currentUser ? currentUser.id : 'anon',
                    fromUserName: currentUser ? currentUser.name : 'Peer',
                    score,
                    comment
                })
            });
            const data = await res.json();
            if (res.ok) {
                showAlert('Peer review submitted successfully!', 'success');
                closeModals();
                loadNetwork();
                loadRecommendations();
            } else {
                showAlert(data.error || 'Failed to submit rating', 'error');
            }
        } catch (err) {
            showAlert('Server error: ' + err.message, 'error');
        }
    });
}

function switchTab(tabId) {
    document.getElementById('authSection').classList.add('hidden');

    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.getAttribute('data-tab') === tabId) {
            btn.classList.add('active');
        }
    });

    const targetTab = document.getElementById(tabId);
    if (targetTab) {
        targetTab.classList.add('active');
    }

    // Refresh data corresponding to tab
    if (tabId === 'networkTab') loadNetwork();
    if (tabId === 'recommendationsTab') loadRecommendations();
    if (tabId === 'ownerTab') loadOwnerLeases();
    if (tabId === 'profileTab') renderProfile();
}

function loadAllData() {
    loadSpaces();
    loadNetwork();
    loadRecommendations();
    loadOwnerLeases();
    renderProfile();
}

// --- 1. Browse Spaces Component ---

async function loadSpaces() {
    try {
        const res = await fetch('/api/spaces');
        allSpaces = await res.json();
        renderSpaces(allSpaces);
    } catch (err) {
        console.error('Error fetching spaces:', err);
    }
}

function renderSpaces(spaces) {
    const grid = document.getElementById('spacesGrid');
    if (!spaces || spaces.length === 0) {
        grid.innerHTML = '<p class="subtitle">No coworking spaces found matching your criteria.</p>';
        return;
    }

    grid.innerHTML = spaces.map(space => {
        const stars = '★'.repeat(Math.round(space.reputationScore || 5)) + '☆'.repeat(5 - Math.round(space.reputationScore || 5));
        const amenitiesHtml = (space.amenities || []).map(a => `<span class="amenity-tag">${escapeHtml(a)}</span>`).join('');
        const reviewsCount = space.ratings ? space.ratings.length : 0;

        return `
            <div class="space-card">
                <div>
                    <h3 class="space-title">${escapeHtml(space.title)}</h3>
                    <p class="space-location">📍 ${escapeHtml(space.location)} &bull; Host: <em>${escapeHtml(space.ownerName)}</em></p>
                    
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <span class="space-price">$${space.price} <small style="font-size: 0.8rem; color: var(--text-muted);">/ day</small></span>
                        <div class="space-rating">
                            <span>${stars}</span>
                            <span>${(space.reputationScore || 5.0).toFixed(1)}</span>
                            <small style="color: var(--text-muted);">(${reviewsCount})</small>
                        </div>
                    </div>

                    <p class="space-desc">${escapeHtml(space.description)}</p>

                    <div class="amenities-list">
                        ${amenitiesHtml}
                    </div>
                </div>

                <div>
                    <div class="space-actions">
                        <button class="btn btn-primary" onclick="openLeaseModal('${space.id}', '${escapeHtml(space.title)}')">Lease Space</button>
                        <button class="btn btn-outline" onclick="openRateSpaceModal('${space.id}', '${escapeHtml(space.title)}')">Rate Space</button>
                    </div>

                    ${reviewsCount > 0 ? `
                        <div class="reviews-section">
                            <strong>Recent Reviews:</strong>
                            ${space.ratings.slice(-2).map(r => `
                                <div class="review-item">
                                    <div class="review-header">
                                        <span>${escapeHtml(r.tenantName)}</span>
                                        <span style="color: var(--star-gold);">${'★'.repeat(r.score)}</span>
                                    </div>
                                    <p style="font-size: 0.8rem; color: #475569;">"${escapeHtml(r.comment)}"</p>
                                </div>
                            `).join('')}
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

// --- 2. Implicit Social Networking Component ---

async function loadNetwork() {
    const container = document.getElementById('coworkersContainer');
    if (!currentUser) {
        container.innerHTML = '<p class="subtitle">Please sign in to view your coworking network.</p>';
        return;
    }

    try {
        const res = await fetch(`/api/network?userId=${currentUser.id}`);
        const data = await res.json();

        if (!data.friends || data.friends.length === 0) {
            container.innerHTML = `
                <div class="card" style="text-align: center; padding: 40px 20px;">
                    <h3>No Co-Workers Found Yet</h3>
                    <p class="subtitle" style="margin: 10px 0 20px;">
                        ${escapeHtml(data.message)}
                    </p>
                    <button class="btn btn-primary" onclick="switchTab('spacesTab')">Browse & Lease a Space Now</button>
                </div>
            `;
            return;
        }

        const friendsHtml = data.friends.map(friend => {
            const stars = '★'.repeat(Math.round(friend.reputationScore || 5)) + '☆'.repeat(5 - Math.round(friend.reputationScore || 5));
            const skillsHtml = (friend.skills || []).map(s => `<span class="skill-pill">${escapeHtml(s)}</span>`).join('');
            const initials = friend.name ? friend.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : 'U';

            return `
                <div class="coworker-card card">
                    <div>
                        <div class="coworker-header">
                            <div class="avatar">${initials}</div>
                            <div class="coworker-info">
                                <h4>${escapeHtml(friend.name)}</h4>
                                <span style="color: var(--star-gold); font-size: 0.9rem;">${stars} ${(friend.reputationScore || 5.0).toFixed(1)}</span>
                            </div>
                        </div>

                        <div class="shared-space-badge">
                            🤝 Sharing: ${friend.sharedSpaces ? friend.sharedSpaces.join(', ') : 'Same Space'}
                        </div>

                        <p style="font-size: 0.9rem; margin-bottom: 8px;">${escapeHtml(friend.bio || 'Coworking professional')}</p>

                        <div class="skills-container">
                            <strong style="font-size: 0.8rem; color: var(--text-muted); display: block; margin-bottom: 2px;">Professional Skills:</strong>
                            ${skillsHtml || '<span style="font-size: 0.8rem; color: var(--text-muted);">None listed</span>'}
                        </div>

                        ${friend.projects ? `
                            <div class="project-box">
                                <strong>💡 Interested Project:</strong>
                                <p>${escapeHtml(friend.projects)}</p>
                            </div>
                        ` : ''}
                    </div>

                    <div style="display: flex; gap: 8px; margin-top: 15px;">
                        <button class="btn btn-sm btn-primary" style="flex: 1;" onclick="connectWithPeer('${escapeHtml(friend.name)}')">Collaborate / Say Hi</button>
                        <button class="btn btn-sm btn-outline" onclick="openRateTenantModal('${friend.id}', '${escapeHtml(friend.name)}')">Rate Peer</button>
                    </div>
                </div>
            `;
        }).join('');

        container.innerHTML = `
            <div class="cards-grid">
                ${friendsHtml}
            </div>
        `;
    } catch (err) {
        console.error('Network load error:', err);
    }
}

function connectWithPeer(peerName) {
    showAlert(`💬 Synergy Connection: You reached out to ${peerName}! In a full deployment, this initiates a direct messaging and teaming channel.`, 'success');
}

// --- 3. Recommendations Component ---

async function loadRecommendations() {
    try {
        const res = await fetch('/api/recommendations');
        const data = await res.json();

        // Top Spaces
        const topSpacesList = document.getElementById('topSpacesList');
        if (data.recommendedSpaces && data.recommendedSpaces.length > 0) {
            topSpacesList.innerHTML = data.recommendedSpaces.map(s => `
                <div class="recom-item">
                    <div>
                        <strong style="font-size: 1rem; color: var(--text-dark);">${escapeHtml(s.title)}</strong>
                        <p style="font-size: 0.85rem; color: var(--text-muted);">${escapeHtml(s.location)} &bull; $${s.price}/day</p>
                    </div>
                    <span class="recom-score">★ ${(s.reputationScore || 5.0).toFixed(1)}</span>
                </div>
            `).join('');
        } else {
            topSpacesList.innerHTML = '<p class="small-text">No space recommendations available yet.</p>';
        }

        // Top Collaborators
        const topCollaboratorsList = document.getElementById('topCollaboratorsList');
        if (data.recommendedCollaborators && data.recommendedCollaborators.length > 0) {
            topCollaboratorsList.innerHTML = data.recommendedCollaborators.map(u => `
                <div class="recom-item">
                    <div>
                        <strong style="font-size: 1rem; color: var(--text-dark);">${escapeHtml(u.name)}</strong>
                        <p style="font-size: 0.85rem; color: var(--text-muted);">${(u.skills || []).slice(0, 3).join(', ') || 'Freelancer'}</p>
                    </div>
                    <span class="recom-score">★ ${(u.reputationScore || 5.0).toFixed(1)}</span>
                </div>
            `).join('');
        } else {
            topCollaboratorsList.innerHTML = '<p class="small-text">No collaborator recommendations available yet.</p>';
        }
    } catch (err) {
        console.error('Recommendations load error:', err);
    }
}

// --- 4. Owner Dashboard Component ---

async function loadOwnerLeases() {
    const container = document.getElementById('ownerLeasesContainer');
    if (!currentUser) {
        container.innerHTML = '<p class="subtitle">Please sign in as a space Owner to manage leases.</p>';
        return;
    }

    try {
        const res = await fetch('/api/leases');
        const leases = await res.json();

        if (!leases || leases.length === 0) {
            container.innerHTML = '<p class="subtitle">No active leases or arrangements at the moment.</p>';
            return;
        }

        container.innerHTML = `
            <table style="width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 0.9rem;">
                <thead>
                    <tr style="text-align: left; border-bottom: 2px solid var(--border-color); color: var(--text-muted);">
                        <th style="padding: 8px;">Workspace</th>
                        <th style="padding: 8px;">Tenant</th>
                        <th style="padding: 8px;">Lease Dates</th>
                        <th style="padding: 8px;">Status</th>
                        <th style="padding: 8px;">Owner Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${leases.map(l => `
                        <tr style="border-bottom: 1px solid var(--border-color);">
                            <td style="padding: 10px 8px; font-weight: 600;">${escapeHtml(l.spaceTitle)}</td>
                            <td style="padding: 10px 8px;">${escapeHtml(l.tenantName)}</td>
                            <td style="padding: 10px 8px; color: var(--text-muted);">${l.startDate} to ${l.endDate}</td>
                            <td style="padding: 10px 8px;"><span class="role-pill" style="background:#ecfdf5; color:#059669;">${l.status}</span></td>
                            <td style="padding: 10px 8px;">
                                <button class="btn btn-sm btn-outline" onclick="openRateTenantModal('${l.tenantId}', '${escapeHtml(l.tenantName)}')">Rate Tenant</button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    } catch (err) {
        console.error('Owner leases load error:', err);
    }
}

// --- 5. User Profiling Component ---

async function renderProfile() {
    if (!currentUser) return;

    try {
        const res = await fetch(`/api/profile?id=${currentUser.id}`);
        if (res.ok) {
            currentUser = await res.json();
            localStorage.setItem('synergy_user', JSON.stringify(currentUser));
        }
    } catch (e) {
        // Fallback to local
    }

    const displayCard = document.getElementById('profileDisplayCard');
    const initials = currentUser.name ? currentUser.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : 'U';
    const stars = '★'.repeat(Math.round(currentUser.reputationScore || 5)) + '☆'.repeat(5 - Math.round(currentUser.reputationScore || 5));
    const skillsHtml = (currentUser.skills || []).map(s => `<span class="skill-pill">${escapeHtml(s)}</span>`).join('');
    const reviews = currentUser.ratings || [];

    displayCard.innerHTML = `
        <div class="profile-avatar">${initials}</div>
        <h2>${escapeHtml(currentUser.name)}</h2>
        <p style="color: var(--text-muted); margin-bottom: 8px;">@${escapeHtml(currentUser.username)} &bull; <span class="role-pill">${escapeHtml(currentUser.role)}</span></p>
        
        <div style="margin: 12px 0;">
            <div style="color: var(--star-gold); font-size: 1.1rem; font-weight: bold;">
                ${stars} ${(currentUser.reputationScore || 5.0).toFixed(1)} / 5.0
            </div>
            <p class="small-text" style="color: var(--text-muted);">Reputation score computed from ${reviews.length} peer/owner reviews.</p>
        </div>

        <p style="margin: 12px 0; font-size: 0.95rem;">${escapeHtml(currentUser.bio || 'No bio written yet.')}</p>

        <div style="margin: 12px 0;">
            <strong>Professional Skills:</strong>
            <div class="skills-container">${skillsHtml || '<span style="color: var(--text-muted); font-size: 0.85rem;">None listed</span>'}</div>
        </div>

        ${currentUser.projects ? `
            <div class="project-box">
                <strong>💡 Project Interests:</strong>
                <p>${escapeHtml(currentUser.projects)}</p>
            </div>
        ` : ''}

        ${reviews.length > 0 ? `
            <div style="margin-top: 20px; border-top: 1px solid var(--border-color); padding-top: 12px;">
                <h4>Reviews & Reputation Feedback:</h4>
                <div style="margin-top: 8px;">
                    ${reviews.map(r => `
                        <div class="review-item">
                            <div class="review-header">
                                <span>${escapeHtml(r.fromUserName)}</span>
                                <span style="color: var(--star-gold);">${'★'.repeat(r.score)}</span>
                            </div>
                            <p style="font-size: 0.85rem; color: #475569;">"${escapeHtml(r.comment)}"</p>
                            <small style="color: var(--text-muted); font-size: 0.75rem;">${r.date || ''}</small>
                        </div>
                    `).join('')}
                </div>
            </div>
        ` : ''}
    `;

    // Pre-populate Edit Profile Form
    document.getElementById('editName').value = currentUser.name || '';
    document.getElementById('editBio').value = currentUser.bio || '';
    document.getElementById('editSkills').value = (currentUser.skills || []).join(', ');
    document.getElementById('editProjects').value = currentUser.projects || '';
    document.getElementById('editRole').value = currentUser.role || 'tenant';
}

// --- Modals & Helpers ---

function openLeaseModal(spaceId, spaceTitle) {
    if (!currentUser) {
        showAlert('Please sign in first before arranging a lease.', 'error');
        showAuthScreen();
        return;
    }
    document.getElementById('leaseSpaceId').value = spaceId;
    document.getElementById('leaseModalTitle').innerText = `Lease ${spaceTitle}`;
    document.getElementById('leaseModalDesc').innerText = `Confirm your lease arrangement to unlock the implicit social network of coworkers sharing this space.`;

    const today = new Date().toISOString().split('T')[0];
    document.getElementById('leaseStartDate').value = today;

    const nextMonth = new Date();
    nextMonth.setDate(nextMonth.getDate() + 30);
    document.getElementById('leaseEndDate').value = nextMonth.toISOString().split('T')[0];

    document.getElementById('leaseModal').classList.remove('hidden');
}

function openRateSpaceModal(spaceId, spaceTitle) {
    document.getElementById('rateSpaceId').value = spaceId;
    document.getElementById('rateSpaceTitle').innerText = `Rate ${spaceTitle}`;
    document.getElementById('rateSpaceModal').classList.remove('hidden');
}

function openRateTenantModal(targetUserId, targetUserName) {
    document.getElementById('rateTenantTargetId').value = targetUserId;
    document.getElementById('rateTenantTitle').innerText = `Rate ${targetUserName}`;
    document.getElementById('rateTenantModal').classList.remove('hidden');
}

function closeModals() {
    document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
}

function showAlert(message, type = 'success') {
    const box = document.getElementById('alertBox');
    box.innerText = message;
    box.className = `alert-box alert-${type}`;
    box.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    setTimeout(() => {
        box.classList.add('hidden');
    }, 4500);
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
