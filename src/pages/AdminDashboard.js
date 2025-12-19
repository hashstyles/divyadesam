import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { collection, getDocs, updateDoc, doc, setDoc, deleteDoc, query, where } from 'firebase/firestore';
import { pilgrimageData } from '../data';

export default function AdminDashboard() {
    const { userProfile } = useAuth();
    const [users, setUsers] = useState([]);
    const [teams, setTeams] = useState([]);
    const [temples, setTemples] = useState([]);
    const [demoStatus, setDemoStatus] = useState(null); // 'active', 'hidden', or null (not found)
    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState('');
    const [editingTemple, setEditingTemple] = useState(null); // Temple object being edited
    const [activeTab, setActiveTab] = useState('overview');
    const [pendingReviews, setPendingReviews] = useState([]);

    useEffect(() => {
        if (userProfile?.role === 'admin') {
            fetchData();
        } else {
            setLoading(false);
        }
    }, [userProfile]);

    async function fetchData() {
        setLoading(true);
        try {
            // Fetch Users
            const usersSnap = await getDocs(collection(db, 'users'));
            setUsers(usersSnap.docs.map(d => ({ uid: d.id, ...d.data() })));

            // Fetch Teams
            const teamsSnap = await getDocs(collection(db, 'teams'));
            setTeams(teamsSnap.docs.map(d => ({ id: d.id, ...d.data() })));

            // Fetch Temples
            const templesSnap = await getDocs(collection(db, 'temples'));
            const templeList = templesSnap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.order || 0) - (b.order || 0));
            setTemples(templeList);

            // Fetch Pending Reviews
            const reviewsQ = query(collection(db, 'temple_progress'), where('status', '==', 'review'));
            const reviewsSnap = await getDocs(reviewsQ);
            setPendingReviews(reviewsSnap.docs.map(d => ({ id: d.id, ...d.data() })));

            // Check Demo Status (if any day 0 exists)
            const demoT = templeList.find(t => t.day === 0);
            if (demoT) {
                setDemoStatus(demoT.status === 'hidden' ? 'inactive' : 'active');
            } else {
                setDemoStatus(null);
            }

        } catch (error) {
            console.error("Error fetching admin data:", error);
        }
        setLoading(false);
    }

    const updateUserRole = async (uid, newRole) => {
        try {
            await updateDoc(doc(db, 'users', uid), { role: newRole });
            setMessage(`User role updated to ${newRole}`);
            fetchData(); // Refresh
        } catch (e) {
            console.error(e);
            setMessage("Failed to update role");
        }
    };

    const updateUserTeam = async (uid, newTeamId) => {
        try {
            await updateDoc(doc(db, 'users', uid), { teamId: newTeamId });
            setMessage(`User assigned to team ${newTeamId}`);
            fetchData();
        } catch (e) {
            console.error(e);
            setMessage("Failed to update team assignment");
        }
    };

    const createTeam = async () => {
        const teamName = prompt("Enter new Team Name:");
        if (!teamName) return;
        const teamId = teamName.toLowerCase().replace(/\s+/g, '_');

        try {
            await setDoc(doc(db, 'teams', teamId), {
                name: teamName,
                score: 0,
                coins: 500,
                members: []
            });
            setMessage(`Team '${teamName}' created!`);
            fetchData();
        } catch (e) {
            console.error(e);
            setMessage("Failed to create team");
        }
    };

    const toggleDemo = async () => {
        const demoTemples = temples.filter(t => t.day === 0);
        if (demoTemples.length === 0) {
            alert("No Demo Temples found. Please Seed Data first.");
            return;
        }

        const isCurrentlyActive = demoStatus === 'active';
        const newStatus = isCurrentlyActive ? 'hidden' : 'locked';

        const confirmMsg = !isCurrentlyActive
            ? "Enable Demo Mode? This will HIDE the main pilgrimage and SHOW training temples."
            : "Disable Demo Mode? This will HIDE training temples and RESTORE the main pilgrimage.";

        if (!window.confirm(confirmMsg)) return;

        try {
            await Promise.all(demoTemples.map(t => updateDoc(doc(db, 'temples', t.id), { status: newStatus })));
            setMessage(`Demo Mode ${!isCurrentlyActive ? 'Enabled' : 'Disabled'}.`);
            fetchData();
        } catch (e) {
            console.error(e);
            setMessage('Failed to toggle demo: ' + e.message);
        }
    };

    const seedTraining = async () => {
        if (!window.confirm("Add Demo Temples?")) return;
        const demos = pilgrimageData.filter(d => d.day === 0);
        for (let i = 0; i < demos.length; i++) {
            const temple = demos[i];
            await setDoc(doc(db, 'temples', `demo_${i + 1}`), {
                ...temple,
                id: `demo_${i + 1}`,
                order: temple.divadesam_num,
                status: 'hidden',
                huntStartedAt: null
            });
        }
        setMessage("Training Temples Added!");
        fetchData();
    };

    const startHunt = async (templeId, templeName) => {
        if (!window.confirm(`Start Hunt for ${templeName}? This will start the timer for ALL teams.`)) return;
        try {
            await updateDoc(doc(db, 'temples', templeId), {
                huntStartedAt: Date.now(),
                status: 'active'
            });

            // --- DAY 5 TRIGGER LOGIC ---
            // If this is the "Trigger" temple (Day 5, Srirangam/Final), reveal the quest temples
            const currentT = temples.find(t => t.id === templeId);
            if (currentT && currentT.day === 5 && currentT.divadesam_num === 1) {
                // Find hidden Day 5 temples
                const day5Hidden = temples.filter(t => t.day === 5 && t.status === 'hidden' && t.id !== templeId);

                // Reveal them (Set to LOCKED so they appear on map, but are not 'Active' yet)
                const revealPromises = day5Hidden.map(t =>
                    updateDoc(doc(db, 'temples', t.id), { status: 'locked' })
                );

                if (revealPromises.length > 0) {
                    await Promise.all(revealPromises);
                    setMessage(`Hunt started! Also revealed ${revealPromises.length} Day 5 quest locations.`);
                    fetchData();
                    return;
                }
            }

            setMessage(`Hunt started for ${templeName}!`);
            fetchData();
        } catch (e) {
            console.error(e);
            setMessage("Failed to start hunt");
        }
    };

    const handleSaveTemple = async (e) => {
        e.preventDefault();
        if (!editingTemple) return;

        try {
            const templeRef = doc(db, 'temples', editingTemple.id);
            const { id, huntStartedAt, ...dataToUpdate } = editingTemple;
            await updateDoc(templeRef, dataToUpdate);
            setMessage(`Updated details for ${editingTemple.name}`);
            setEditingTemple(null);
            fetchData();
        } catch (err) {
            console.error(err);
            setMessage("Failed to update temple: " + err.message);
        }
    };

    const handleApprove = async (review) => {
        if (!window.confirm("Approve this photo? Team will get the Next Clue.")) return;
        try {
            await updateDoc(doc(db, 'temple_progress', review.id), {
                status: 'approved',
                completed: true,
                completedAt: Date.now(),
                approvedBy: userProfile.displayName
            });
            setMessage("Approved!");
            fetchData();
        } catch (e) {
            console.error(e);
            setMessage("Error approving: " + e.message);
        }
    };

    const handleReject = async (review) => {
        if (!window.confirm("Reject this photo?")) return;
        try {
            await updateDoc(doc(db, 'temple_progress', review.id), {
                status: 'rejected',
                rejectedAt: Date.now()
            });
            setMessage("Rejected. Team needs to upload again.");
            fetchData();
        } catch (e) {
            console.error(e);
            setMessage("Error rejecting: " + e.message);
        }
    };

    const resetGame = async () => {
        if (!window.confirm("⚠️ DANGER ZONE: Are you sure you want to RESET THE ENTIRE DNA HUNT?")) return;
        if (!window.confirm("⚠️ FINAL WARNING: This will reset ALL Temples, Team Scores, Keys, and Progress. This cannot be undone.")) return;
        if (prompt("Type 'RESET' to confirm:") !== 'RESET') return;

        setLoading(true);
        try {
            // 1. Reset Temples
            const templeDocs = await getDocs(collection(db, 'temples'));
            const updateTemples = templeDocs.docs.map(t => {
                const data = t.data();
                const isDemo = data.day === 0 || t.id.startsWith('demo_');
                const resetStatus = isDemo ? 'hidden' : 'locked';
                return updateDoc(doc(db, 'temples', t.id), {
                    status: resetStatus,
                    huntStartedAt: null,
                    lastEvent: null
                });
            });

            // 2. Clear Progress
            const progDocs = await getDocs(collection(db, 'temple_progress'));
            const deleteProgress = progDocs.docs.map(p => deleteDoc(doc(db, 'temple_progress', p.id)));

            // 3. Reset Teams
            const teamDocs = await getDocs(collection(db, 'teams'));
            const resetTeams = teamDocs.docs.map(t => updateDoc(doc(db, 'teams', t.id), {
                score: 0,
                keys: 0,
                coins: 500,
                purchasedKeysPerSector: {},
                ayudhamsCollected: [],
                superPowerCharges: 0
            }));

            await Promise.all([
                ...updateTemples.filter(p => p !== null),
                ...deleteProgress,
                ...resetTeams
            ]);

            setMessage("✅ GAME RESET SUCCESSFUL. All data restored to initial state.");
            fetchData();
        } catch (e) {
            console.error(e);
            setMessage("❌ Reset Failed: " + e.message);
        }
        setLoading(false);
    };

    if (!userProfile || userProfile.role !== 'admin') {
        return (
            <div className="container" style={{ paddingTop: '2rem', textAlign: 'center' }}>
                <div className="glass-panel" style={{ padding: '2rem' }}>
                    <h2>🚫 Access Denied</h2>
                    <p>This area is restricted to Game Masters only.</p>
                </div>
            </div>
        );
    }

    if (loading) return <div className="container" style={{ textAlign: 'center', marginTop: '2rem' }}>Loading Admin Panel...</div>;

    // --- RENDER HELPERS ---

    const TabButton = ({ id, label, icon }) => (
        <button
            onClick={() => setActiveTab(id)}
            style={{
                padding: '10px 20px',
                background: activeTab === id ? 'var(--color-ink-dark)' : 'transparent',
                color: activeTab === id ? 'var(--color-parchment)' : 'var(--color-ink-dark)',
                border: 'none',
                borderBottom: activeTab === id ? 'none' : '2px solid transparent',
                borderRadius: '8px 8px 0 0',
                cursor: 'pointer',
                fontWeight: 'bold',
                fontFamily: 'var(--font-titles)',
                opacity: activeTab === id ? 1 : 0.7,
                transition: 'all 0.2s'
            }}
        >
            {icon} {label}
        </button>
    );

    return (
        <div className="container" style={{ width: '100%', maxWidth: '100%', padding: '10px', paddingBottom: '80px', boxSizing: 'border-box' }}>

            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '2px solid #8b6c42', paddingBottom: '10px' }}>
                <h1 style={{ margin: 0, fontSize: '1.5rem' }}>🛠️ Admin</h1>
                <div style={{ fontSize: '0.8rem', opacity: 0.8, textAlign: 'right' }}>
                    {userProfile.displayName}
                </div>
            </div>

            {/* Notification */}
            {message && (
                <div style={{
                    background: '#eaddcf', color: '#4a3c28', padding: '10px',
                    borderRadius: '5px', marginBottom: '1rem', border: '1px solid #c5a059',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.9rem'
                }}>
                    <span>{message}</span>
                    <button onClick={() => setMessage('')} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.2rem', padding: '0 5px' }}>×</button>
                </div>
            )}

            {/* Navigation - Scrollable on Mobile */}
            <div style={{
                display: 'flex',
                gap: '5px',
                borderBottom: '2px solid var(--color-ink-dark)',
                marginBottom: '15px',
                overflowX: 'auto',
                whiteSpace: 'nowrap',
                paddingBottom: '2px',
                WebkitOverflowScrolling: 'touch' // Smooth scrolling for iOS
            }}>
                <TabButton id="overview" label="Overview" icon="📊" />
                <TabButton id="temples" label="Temples" icon="⛩️" />
                <TabButton id="teams" label="Teams" icon="🛡️" />
                <TabButton id="users" label="Users" icon="👥" />
                <button
                    onClick={() => setActiveTab('approvals')}
                    style={{
                        padding: '10px 20px',
                        background: activeTab === 'approvals' ? 'var(--color-ink-dark)' : 'transparent',
                        color: activeTab === 'approvals' ? 'var(--color-parchment)' : 'var(--color-ink-dark)',
                        border: 'none',
                        borderBottom: activeTab === 'approvals' ? 'none' : '2px solid transparent',
                        borderRadius: '8px 8px 0 0',
                        cursor: 'pointer',
                        fontWeight: 'bold',
                        fontFamily: 'var(--font-titles)',
                        opacity: activeTab === 'approvals' ? 1 : 0.7,
                        transition: 'all 0.2s',
                        position: 'relative'
                    }}
                >
                    ✅ Approvals
                    {pendingReviews.length > 0 && (
                        <span style={{
                            position: 'absolute', top: '5px', right: '5px',
                            background: 'red', color: 'white',
                            borderRadius: '50%', width: '18px', height: '18px',
                            fontSize: '0.7rem', display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                            {pendingReviews.length}
                        </span>
                    )}
                </button>
            </div>

            {/* CONTENT AREA */}
            <div className="glass-panel" style={{ padding: '15px', minHeight: '60vh', overflow: 'hidden' }}>

                {/* --- TAB: OVERVIEW --- */}
                {activeTab === 'overview' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>

                        {/* Quick Stats */}
                        <div style={{ background: 'rgba(255,255,255,0.5)', padding: '12px', borderRadius: '8px', border: '1px solid #d4c5a0' }}>
                            <h3 style={{ marginTop: 0, fontSize: '1.1rem' }}>📈 Live Status</h3>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '0.9rem' }}>
                                <div><strong>Teams:</strong> {teams.length}</div>
                                <div><strong>Users:</strong> {users.length}</div>
                                <div><strong>Hunts:</strong> {temples.filter(t => t.huntStartedAt).length}</div>
                                <div><strong>Demo:</strong> {demoStatus === 'active' ? <span style={{ color: 'green', fontWeight: 'bold' }}>ON</span> : <span style={{ opacity: 0.5 }}>OFF</span>}</div>
                            </div>
                        </div>

                        {/* Quick Actions */}
                        <div style={{ background: 'rgba(255,255,255,0.5)', padding: '12px', borderRadius: '8px', border: '1px solid #d4c5a0' }}>
                            <h3 style={{ marginTop: 0, fontSize: '1.1rem' }}>⚡ Quick Actions</h3>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                <button className="btn-secondary" onClick={() => window.location.href = '/seed'} style={{ textAlign: 'left', padding: '10px' }}>
                                    🌱 Go to Data Seeder
                                </button>
                                <button className="btn-secondary" onClick={createTeam} style={{ textAlign: 'left', padding: '10px' }}>
                                    ➕ Create New Team
                                </button>
                                {demoStatus && (
                                    <button
                                        className="btn-secondary"
                                        onClick={toggleDemo}
                                        style={{ textAlign: 'left', background: demoStatus === 'active' ? '#ffe0b2' : '#c8e6c9', padding: '10px' }}
                                    >
                                        {demoStatus === 'active' ? '🚫 Disable Demo Mode' : '🟢 Enable Demo Mode'}
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Danger Zone */}
                        <div style={{ background: '#ffebee', padding: '12px', borderRadius: '8px', border: '1px solid #ef5350' }}>
                            <h3 style={{ marginTop: 0, color: '#c62828', fontSize: '1.1rem' }}>⚠️ Danger Zone</h3>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                <button className="btn-secondary" onClick={seedTraining} style={{ textAlign: 'left', padding: '10px' }}>
                                    🔧 Re-Seed Training Data
                                </button>
                                <button
                                    className="btn-secondary"
                                    onClick={resetGame}
                                    style={{ textAlign: 'left', background: '#e53935', color: 'white', borderColor: '#b71c1c', padding: '10px' }}
                                >
                                    💣 RESET ENTIRE GAME
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* --- TAB: TEMPLES --- */}
                {activeTab === 'temples' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                        {/* Demo Temples */}
                        <div style={{ width: '100%' }}>
                            <h3 style={{ borderBottom: '1px solid #8b6c42', marginBottom: '10px', fontSize: '1.1rem' }}>Training / Demo</h3>
                            <div style={{ overflowX: 'auto', border: '1px solid #ccc', borderRadius: '8px' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', minWidth: '300px' }}>
                                    <thead style={{ background: '#fff' }}>
                                        <tr>
                                            <th style={{ padding: '8px', textAlign: 'left' }}>#</th>
                                            <th style={{ padding: '8px', textAlign: 'left' }}>Name</th>
                                            <th style={{ padding: '8px', textAlign: 'right' }}>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {temples.filter(t => t.day === 0).map(t => (
                                            <tr key={t.id} style={{ borderBottom: '1px solid #eee', background: t.huntStartedAt ? '#e8f5e9' : '#fff' }}>
                                                <td style={{ padding: '8px' }}>{t.divadesam_num}</td>
                                                <td style={{ padding: '8px' }}>
                                                    <div>{t.name.split(':')[0]}</div> {/* Shorten name for mobile */}
                                                    <div style={{ fontSize: '0.7em', opacity: 0.7 }}>{t.status}</div>
                                                </td>
                                                <td style={{ padding: '8px', textAlign: 'right' }}>
                                                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '5px' }}>
                                                        <button onClick={() => setEditingTemple(t)} style={{ border: '1px solid #ccc', background: '#fff', borderRadius: '4px', padding: '5px' }}>✏️</button>
                                                        {t.status === 'hidden' ? <span style={{ fontSize: '0.7rem', opacity: 0.5, alignSelf: 'center' }}>Hidden</span> : (
                                                            t.huntStartedAt ? <span style={{ fontSize: '1.2rem' }}>✅</span> :
                                                                <button className="btn-primary" onClick={() => startHunt(t.id, t.name)} style={{ fontSize: '0.7rem', padding: '5px 8px' }}>🚀</button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                        {temples.filter(t => t.day === 0).length === 0 && <tr><td colSpan="3" style={{ padding: '10px', fontStyle: 'italic', textAlign: 'center' }}>No data.</td></tr>}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Main Temples */}
                        <div style={{ width: '100%' }}>
                            <h3 style={{ borderBottom: '1px solid #8b6c42', marginBottom: '10px', fontSize: '1.1rem' }}>Pilgrimage</h3>
                            <div style={{ overflowX: 'auto', border: '1px solid #ccc', borderRadius: '8px' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', minWidth: '350px' }}>
                                    <thead style={{ background: '#fff' }}>
                                        <tr>
                                            <th style={{ padding: '8px', textAlign: 'left' }}>D</th>
                                            <th style={{ padding: '8px', textAlign: 'left' }}>Temple</th>
                                            <th style={{ padding: '8px', textAlign: 'right' }}>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {temples.filter(t => t.day !== 0).map(t => (
                                            <tr key={t.id} style={{ borderBottom: '1px solid #eee', background: t.huntStartedAt ? '#e8f5e9' : '#fff' }}>
                                                <td style={{ padding: '8px' }}>{t.day}</td>
                                                <td style={{ padding: '8px' }}>
                                                    <div style={{ fontWeight: 'bold' }}>{t.dd_name}</div>
                                                    <div style={{ fontSize: '0.75rem', opacity: 0.8 }}>{t.name.substring(0, 20)}...</div>
                                                    <div style={{ fontSize: '0.7rem' }}>⏱️ {t.timeLimit}m</div>
                                                </td>
                                                <td style={{ padding: '8px', textAlign: 'right' }}>
                                                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '5px' }}>
                                                        <button onClick={() => setEditingTemple(t)} style={{ border: '1px solid #ccc', background: '#fff', borderRadius: '4px', padding: '5px' }}>✏️</button>
                                                        {t.huntStartedAt ? <span style={{ fontSize: '1.2rem' }}>✅</span> :
                                                            <button className="btn-primary" onClick={() => startHunt(t.id, t.name)} style={{ fontSize: '0.7rem', padding: '5px 8px' }}>Start</button>
                                                        }
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {/* --- TAB: TEAMS --- */}
                {activeTab === 'teams' && (
                    <div>
                        <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ fontSize: '1.1rem', margin: 0 }}>Teams</h3>
                            <button className="btn-secondary" onClick={createTeam} style={{ padding: '5px 10px', fontSize: '0.8rem' }}>+ Create</button>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            {teams.map(team => (
                                <div key={team.id} style={{ background: 'rgba(255,255,255,0.6)', padding: '12px', borderRadius: '8px', border: '1px solid #c5a059' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
                                        <div style={{ fontWeight: 'bold', fontSize: '1rem', color: 'var(--color-ink-dark)' }}>{team.name}</div>
                                        <div style={{ fontSize: '0.7rem', opacity: 0.7 }}>{team.id}</div>
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '5px', fontSize: '0.9rem', textAlign: 'center', background: 'rgba(255,255,255,0.5)', padding: '5px', borderRadius: '4px' }}>
                                        <div>
                                            <div style={{ fontSize: '0.7rem' }}>Score</div>
                                            <strong>{team.score || 0}</strong>
                                        </div>
                                        <div>
                                            <div style={{ fontSize: '0.7rem' }}>Coins</div>
                                            <strong>{team.coins || 0}</strong>
                                        </div>
                                        <div>
                                            <div style={{ fontSize: '0.7rem' }}>Keys</div>
                                            <strong>{team.keys || 0}</strong>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* --- TAB: USERS --- */}
                {activeTab === 'users' && (
                    <div>
                        <div style={{ marginBottom: '1rem' }}>
                            <h3 style={{ fontSize: '1.1rem', margin: 0 }}>User Directory</h3>
                        </div>
                        <div style={{ overflowX: 'auto', background: 'rgba(255,255,255,0.5)', borderRadius: '8px' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', minWidth: '500px' }}>
                                <thead>
                                    <tr style={{ background: 'rgba(255,255,255,0.8)', textAlign: 'left', borderBottom: '2px solid #ccc' }}>
                                        <th style={{ padding: '8px' }}>User</th>
                                        <th style={{ padding: '8px' }}>Role</th>
                                        <th style={{ padding: '8px' }}>Team</th>
                                        <th style={{ padding: '8px' }}>⚡</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {users.map(user => (
                                        <tr key={user.uid} style={{ borderBottom: '1px solid rgba(0,0,0,0.05)', background: '#fff' }}>
                                            <td style={{ padding: '8px' }}>
                                                <div style={{ fontWeight: 'bold', fontSize: '0.9rem' }}>{user.displayName?.split(' ')[0] || 'No Name'}</div>
                                                <div style={{ fontSize: '0.7rem', opacity: 0.7, maxWidth: '100px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.email}</div>
                                            </td>
                                            <td style={{ padding: '8px' }}>
                                                <select
                                                    value={user.role || 'player'}
                                                    onChange={(e) => updateUserRole(user.uid, e.target.value)}
                                                    style={{ padding: '4px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '0.8rem', width: '100%' }}
                                                >
                                                    <option value="player">Player</option>
                                                    <option value="captain">Capt</option>
                                                    <option value="admin">Admin</option>
                                                </select>
                                            </td>
                                            <td style={{ padding: '8px' }}>
                                                <select
                                                    value={user.teamId || ''}
                                                    onChange={(e) => updateUserTeam(user.uid, e.target.value)}
                                                    style={{ padding: '4px', borderRadius: '4px', border: '1px solid #ccc', maxWidth: '100px', fontSize: '0.8rem' }}
                                                >
                                                    <option value="">-</option>
                                                    {teams.map(t => (
                                                        <option key={t.id} value={t.id}>{t.name}</option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td style={{ padding: '8px' }}>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={user.superPowerCharges || 0}
                                                    onChange={(e) => updateDoc(doc(db, 'users', user.uid), { superPowerCharges: parseInt(e.target.value) || 0 })}
                                                    style={{ width: '40px', padding: '2px', textAlign: 'center', fontSize: '0.9rem' }}
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* --- TAB: APPROVALS --- */}
            {activeTab === 'approvals' && (
                <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <h2 style={{ margin: 0 }}>📸 Photo Verifications</h2>
                        <button className="btn-secondary" onClick={fetchData}>🔄 Refresh</button>
                    </div>

                    {pendingReviews.length === 0 ? (
                        <div style={{ padding: '2rem', textAlign: 'center', opacity: 0.6 }}>No pending photos.</div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                            {pendingReviews.map(review => {
                                // Helper to find names
                                const tName = temples.find(t => t.id === review.templeId)?.name || review.templeId;
                                const teamName = teams.find(t => t.id === review.teamId)?.name || review.teamId;

                                return (
                                    <div key={review.id} className="glass-panel" style={{ padding: '15px', background: '#fff' }}>
                                        <div style={{ fontWeight: 'bold', color: '#8b6c42' }}>{tName}</div>
                                        <div style={{ fontSize: '0.9rem', color: '#666', marginBottom: '10px' }}>Team: {teamName}</div>

                                        {review.uploadedImage ? (
                                            <div style={{ margin: '10px 0', textAlign: 'center' }}>
                                                <img
                                                    src={review.uploadedImage}
                                                    alt="Proof"
                                                    style={{ maxWidth: '100%', maxHeight: '300px', borderRadius: '8px', border: '2px solid #333' }}
                                                />
                                            </div>
                                        ) : (
                                            <div style={{ padding: '20px', background: '#eee', textAlign: 'center', marginBottom: '10px' }}>No Image Data (Text Only?)</div>
                                        )}

                                        <div style={{ display: 'flex', gap: '10px' }}>
                                            <button
                                                onClick={() => handleReject(review)}
                                                style={{ flex: 1, padding: '10px', background: '#ffebee', color: '#c62828', border: '1px solid #c62828', borderRadius: '5px' }}
                                            >
                                                Reject
                                            </button>
                                            <button
                                                onClick={() => handleApprove(review)}
                                                style={{ flex: 1, padding: '10px', background: '#e8f5e9', color: '#2e7d32', border: '1px solid #2e7d32', borderRadius: '5px', fontWeight: 'bold' }}
                                            >
                                                ✅ APPROVE
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* --- EDIT MODAL (Full Control) --- */}
            {editingTemple && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, width: '100%', height: '100%',
                    background: 'rgba(0,0,0,0.8)', zIndex: 9999,
                    display: 'flex', flexDirection: 'column', justifyContent: 'flex-end'
                }}>
                    <div className="glass-panel" style={{
                        width: '100%', height: '90vh', overflowY: 'auto',
                        background: '#fcf6e9', padding: '15px', borderTop: '4px solid #8b6c42',
                        borderRadius: '15px 15px 0 0', display: 'flex', flexDirection: 'column'
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '15px', alignItems: 'center', flexShrink: 0 }}>
                            <h3 style={{ margin: 0, fontSize: '1.2rem' }}>Edit Temple Data</h3>
                            <button onClick={() => setEditingTemple(null)} style={{ background: '#eee', border: 'none', borderRadius: '50%', width: '30px', height: '30px', fontSize: '1rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
                        </div>

                        <form onSubmit={handleSaveTemple} style={{ display: 'flex', flexDirection: 'column', gap: '15px', paddingBottom: '40px' }}>

                            {/* Basics Row */}
                            <div style={{ display: 'flex', gap: '10px' }}>
                                <div style={{ flex: 1 }}>
                                    <label style={{ fontSize: '0.75rem', fontWeight: 'bold', display: 'block', marginBottom: '2px', color: '#666' }}>ORDER / #</label>
                                    <input
                                        type="number"
                                        value={editingTemple.divadesam_num || editingTemple.order || ''}
                                        onChange={e => setEditingTemple({ ...editingTemple, divadesam_num: parseInt(e.target.value), order: parseInt(e.target.value) })}
                                        style={{ width: '100%', padding: '10px', fontSize: '1rem', textAlign: 'center' }}
                                    />
                                </div>
                                <div style={{ flex: 2 }}>
                                    <label style={{ fontSize: '0.75rem', fontWeight: 'bold', display: 'block', marginBottom: '2px', color: '#666' }}>TIME LIMIT (MINS)</label>
                                    <input
                                        type="number"
                                        value={editingTemple.timeLimit || ''}
                                        onChange={e => setEditingTemple({ ...editingTemple, timeLimit: parseInt(e.target.value) || 0 })}
                                        placeholder="45"
                                        style={{ width: '100%', padding: '10px', fontSize: '1rem', fontWeight: 'bold' }}
                                    />
                                </div>
                            </div>

                            {/* Name Row */}
                            <div>
                                <label style={{ fontSize: '0.75rem', fontWeight: 'bold', display: 'block', marginBottom: '2px', color: '#666' }}>TEMPLE NAME</label>
                                <input
                                    type="text"
                                    value={editingTemple.name || ''}
                                    onChange={e => setEditingTemple({ ...editingTemple, name: e.target.value })}
                                    style={{ width: '100%', padding: '10px', fontSize: '1rem' }}
                                />
                            </div>

                            <div>
                                <label style={{ fontSize: '0.75rem', fontWeight: 'bold', display: 'block', marginBottom: '2px', color: '#666' }}>OFFICIAL DD NAME</label>
                                <input
                                    type="text"
                                    value={editingTemple.dd_name || ''}
                                    onChange={e => setEditingTemple({ ...editingTemple, dd_name: e.target.value })}
                                    style={{ width: '100%', padding: '10px', fontSize: '1rem' }}
                                />
                            </div>

                            {/* Answer */}
                            <div style={{ background: '#e8f5e9', padding: '10px', borderRadius: '8px', border: '1px solid #c8e6c9' }}>
                                <label style={{ fontSize: '0.75rem', fontWeight: 'bold', display: 'block', marginBottom: '2px', color: '#2e7d32' }}>SECRET ANSWER</label>
                                <input
                                    type="text"
                                    value={editingTemple.answer || ''}
                                    onChange={e => setEditingTemple({ ...editingTemple, answer: e.target.value })}
                                    style={{ width: '100%', padding: '10px', fontSize: '1.1rem', fontWeight: 'bold', color: '#1b5e20', border: '1px solid #2e7d32' }}
                                />
                            </div>

                            {/* Content Section */}
                            <div style={{ borderTop: '1px dashed #ccc', margin: '5px 0' }}></div>
                            <h4 style={{ margin: 0, color: '#8b6c42' }}>📜 Riddles & Puranam</h4>

                            <div>
                                <label style={{ fontSize: '0.75rem', fontWeight: 'bold', display: 'block', marginBottom: '2px', color: '#666' }}>RIDDLE (ENGLISH)</label>
                                <textarea
                                    rows="3"
                                    value={editingTemple.clue || ''}
                                    onChange={e => setEditingTemple({ ...editingTemple, clue: e.target.value })}
                                    style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '2px solid #8b6c42', fontSize: '0.9rem' }}
                                />
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                <div>
                                    <label style={{ fontSize: '0.75rem', fontWeight: 'bold', display: 'block', marginBottom: '2px', color: '#666' }}>RIDDLE (TAMIL)</label>
                                    <textarea
                                        rows="3"
                                        value={editingTemple.clue_ta || ''}
                                        onChange={e => setEditingTemple({ ...editingTemple, clue_ta: e.target.value })}
                                        style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #ccc', fontSize: '0.9rem' }}
                                    />
                                </div>
                                <div>
                                    <label style={{ fontSize: '0.75rem', fontWeight: 'bold', display: 'block', marginBottom: '2px', color: '#666' }}>RIDDLE (KANNADA)</label>
                                    <textarea
                                        rows="3"
                                        value={editingTemple.clue_kn || ''}
                                        onChange={e => setEditingTemple({ ...editingTemple, clue_kn: e.target.value })}
                                        style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #ccc', fontSize: '0.9rem' }}
                                    />
                                </div>
                            </div>

                            <div>
                                <label style={{ fontSize: '0.75rem', fontWeight: 'bold', display: 'block', marginBottom: '2px', color: '#666' }}>STHALA PURANAM (STORY)</label>
                                <textarea
                                    rows="4"
                                    value={editingTemple.sthalapuranam || ''}
                                    onChange={e => setEditingTemple({ ...editingTemple, sthalapuranam: e.target.value })}
                                    style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #ccc', fontSize: '0.9rem' }}
                                />
                            </div>

                            {/* Hints Section */}
                            <div style={{ borderTop: '1px dashed #ccc', margin: '5px 0' }}></div>
                            <h4 style={{ margin: 0, color: '#8b6c42' }}>💡 Hints</h4>

                            <div>
                                <label style={{ fontSize: '0.75rem', fontWeight: 'bold', display: 'block', marginBottom: '2px', color: '#666' }}>HINT 1 (DESCRIPTIVE)</label>
                                <input
                                    type="text"
                                    value={editingTemple.hint_1 || ''}
                                    onChange={e => setEditingTemple({ ...editingTemple, hint_1: e.target.value })}
                                    style={{ width: '100%', padding: '10px', fontSize: '0.9rem' }}
                                />
                            </div>

                            <div>
                                <label style={{ fontSize: '0.75rem', fontWeight: 'bold', display: 'block', marginBottom: '2px', color: '#666' }}>HINT 2 (EASY / LETTERS)</label>
                                <input
                                    type="text"
                                    value={editingTemple.hint_2 || ''}
                                    onChange={e => setEditingTemple({ ...editingTemple, hint_2: e.target.value })}
                                    style={{ width: '100%', padding: '10px', fontSize: '0.9rem' }}
                                />
                            </div>

                            {/* --- PHOTO CHALLENGE MODE --- */}
                            <div style={{ background: '#fff3e0', padding: '12px', borderRadius: '8px', border: '1px solid #ffb74d', marginTop: '10px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '10px', gap: '10px' }}>
                                    <input
                                        type="checkbox"
                                        id="photoMode"
                                        checked={editingTemple.isPhotoChallenge || false}
                                        onChange={e => setEditingTemple({ ...editingTemple, isPhotoChallenge: e.target.checked })}
                                        style={{ width: '20px', height: '20px' }}
                                    />
                                    <label htmlFor="photoMode" style={{ fontWeight: 'bold', color: '#e65100' }}>📸 Enable Photo Upload Mode</label>
                                </div>

                                {editingTemple.isPhotoChallenge && (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                        <div>
                                            <label style={{ fontSize: '0.75rem', fontWeight: 'bold', display: 'block', marginBottom: '2px', color: '#e65100' }}>PHOTO MISSION (Replaces Riddle)</label>
                                            <textarea
                                                value={editingTemple.missionBrief || ''}
                                                onChange={e => setEditingTemple({ ...editingTemple, missionBrief: e.target.value })}
                                                placeholder="e.g. Go to Dashavataram Temple and take a selfie..."
                                                style={{ width: '100%', padding: '10px', fontSize: '0.9rem' }}
                                            />
                                        </div>
                                        <div>
                                            <label style={{ fontSize: '0.75rem', fontWeight: 'bold', display: 'block', marginBottom: '2px', color: '#e65100' }}>SUCCESS CLUE (The Actual Clue)</label>
                                            <textarea
                                                value={editingTemple.photoSuccessMessage || ''}
                                                onChange={e => setEditingTemple({ ...editingTemple, photoSuccessMessage: e.target.value })}
                                                placeholder="e.g. The next location is..."
                                                style={{ width: '100%', padding: '10px', fontSize: '0.9rem' }}
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Save Button */}
                            <button type="submit" className="btn-primary" style={{ marginTop: '10px', padding: '15px', fontSize: '1.2rem', position: 'sticky', bottom: '0', zIndex: 10, boxShadow: '0 -5px 10px rgba(0,0,0,0.1)' }}>
                                💾 UPDATE TEMPLE
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
