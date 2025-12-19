import React, { useEffect, useState } from 'react';
import { db } from '../firebase';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';

export default function Dashboard() {
    const [teams, setTeams] = useState([]);
    const [users, setUsers] = useState([]);
    const [progressData, setProgressData] = useState([]);
    const [expandedTeam, setExpandedTeam] = useState(null);

    useEffect(() => {
        // 1. Fetch Teams (Rank by Keys)
        const qTeams = query(collection(db, 'teams'), orderBy('keys', 'desc'));
        const unsubscribeTeams = onSnapshot(qTeams, (snapshot) => {
            setTeams(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        });

        // 2. Fetch Users (to map to teams)
        const qUsers = query(collection(db, 'users'));
        const unsubscribeUsers = onSnapshot(qUsers, (snapshot) => {
            setUsers(snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() })));
        });

        // 3. Fetch Progress (to count individual solves)
        const qProgress = query(collection(db, 'temple_progress'));
        const unsubscribeProgress = onSnapshot(qProgress, (snapshot) => {
            setProgressData(snapshot.docs.map(doc => doc.data()));
        });

        return () => {
            unsubscribeTeams();
            unsubscribeUsers();
            unsubscribeProgress();
        };
    }, []);

    const getMemberStats = (displayName) => {
        if (!displayName) return 0;
        // Count how many times this user is listed as 'solvedBy' or 'purchasedBy'
        // 'solvedBy' tracks riddle solves. 'purchasedBy' tracks key purchases.
        return progressData.filter(p => p.solvedBy === displayName || p.purchasedBy === displayName).length;
    };



    return (
        <div className="container" style={{ paddingBottom: '100px', paddingTop: '20px' }}>
            <h1 style={{ textAlign: 'center', marginBottom: '1.5rem', fontFamily: 'var(--font-titles)', color: 'var(--color-ink-dark)' }}>🏆 Leaderboard</h1>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {teams.map((team, index) => {
                    const isLeader = index === 0;
                    const isExpanded = expandedTeam === team.id;
                    const teamMembers = users.filter(u => u.teamId === team.id);
                    const weapons = team.ayudhamsCollected || [];

                    return (
                        <div
                            key={team.id}
                            className="glass-panel"
                            style={{
                                padding: '0',
                                border: isLeader ? '2px solid #ffd700' : '1px solid var(--color-gold)',
                                background: isLeader ? 'linear-gradient(to right, rgba(255, 215, 0, 0.1), rgba(255,255,255,0.6))' : 'rgba(255,255,255,0.6)',
                                overflow: 'hidden',
                                transition: 'all 0.3s ease'
                            }}
                        >
                            {/* Header Section (Click to Expand) */}
                            <div
                                onClick={() => setExpandedTeam(isExpanded ? null : team.id)}
                                style={{
                                    padding: '1.5rem',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    cursor: 'pointer',
                                    position: 'relative'
                                }}
                            >
                                {/* Team Info */}
                                <div style={{ flex: 1 }}>
                                    <h3 style={{ margin: 0, color: 'var(--color-ink-dark)', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        {team.name} {isLeader && '👑'}
                                        <span style={{ fontSize: '0.8rem', opacity: 0.6, fontWeight: 'normal' }}>
                                            {isExpanded ? '▼' : '▶'}
                                        </span>
                                    </h3>
                                    <div style={{ display: 'flex', gap: '15px', marginTop: '5px', fontSize: '0.9rem', color: '#6b5a40' }}>
                                        <span>🪙 Coins: <strong>{team.coins || 0}</strong></span>
                                        {team.superKeysCount > 0 && <span style={{ color: '#00838f' }}>🗝️ Super Keys: <strong>{team.superKeysCount}</strong></span>}
                                    </div>

                                    {/* Ayudhams (Smaller Display in Header) */}
                                    {weapons.length > 0 && (
                                        <div style={{ marginTop: '8px', fontSize: '0.85rem', color: '#e65100', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                            <span>⚔️ Ayudhams:</span>
                                            {weapons.map((w, i) => (
                                                <span key={i} title={w} style={{ background: '#fff3e0', padding: '2px 6px', borderRadius: '4px', border: '1px solid #ffcc80' }}>
                                                    {w.split(' ')[0]} {/* Show just first name e.g. "Chakra" */}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Main Rank Metric: KEYS */}
                                <div style={{ textAlign: 'right' }}>
                                    <div style={{ fontSize: '0.8rem', color: '#8b6c42' }}>Keys Collected</div>
                                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--color-primary)' }}>
                                        🗝️ {team.keys || 0}
                                    </div>
                                </div>
                            </div>

                            {/* Members Section (Expanded) */}
                            {isExpanded && (
                                <div style={{
                                    background: 'rgba(255,255,255,0.5)',
                                    borderTop: '1px solid rgba(0,0,0,0.1)',
                                    padding: '1rem'
                                }}>
                                    {/* Full Arsenal List (Detailed) */}
                                    {weapons.length > 0 && (
                                        <div style={{ marginBottom: '1rem', padding: '10px', background: '#fff8e1', borderRadius: '8px', border: '1px solid #ffe082' }}>
                                            <h4 style={{ margin: '0 0 5px 0', fontSize: '0.9rem', color: '#e65100' }}>⚔️ Collected Ayudhams</h4>
                                            <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '0.9rem', color: '#bf360c' }}>
                                                {weapons.map((w, i) => <li key={i}>{w}</li>)}
                                            </ul>
                                        </div>
                                    )}

                                    <h4 style={{ margin: '0 0 10px 0', fontSize: '0.9rem', color: '#8b6c42', textTransform: 'uppercase' }}>Team Members</h4>
                                    {teamMembers.length > 0 ? (
                                        <div style={{ display: 'grid', gap: '10px' }}>
                                            {teamMembers.map(member => {
                                                const solves = getMemberStats(member.displayName);
                                                return (
                                                    <div key={member.uid} style={{
                                                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                                        padding: '8px', background: 'rgba(255,255,255,0.6)', borderRadius: '6px'
                                                    }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                            <div style={{ fontWeight: 'bold', color: '#4a3c28' }}>{member.displayName}</div>
                                                            {member.role === 'captain' && <span style={{ fontSize: '0.7rem', background: '#e3f2fd', color: '#1565c0', padding: '2px 6px', borderRadius: '4px' }}>C</span>}
                                                        </div>
                                                        <div style={{ fontSize: '0.85rem', color: '#6b5a40' }}>
                                                            {solves > 0 && <span>🏆 {solves} Solves</span>}
                                                            {member.superPowerCharges > 0 && <span style={{ marginLeft: '10px' }}>⚡ {member.superPowerCharges}</span>}
                                                            {solves === 0 && !member.superPowerCharges && <span style={{ opacity: 0.5 }}>-</span>}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div style={{ fontStyle: 'italic', opacity: 0.6, fontSize: '0.9rem' }}>No members found.</div>
                                    )}
                                </div>
                            )}

                        </div>
                    );
                })}
            </div>

            {teams.length === 0 && <div style={{ textAlign: 'center', marginTop: '2rem', fontStyle: 'italic' }}>No teams registered yet.</div>}


        </div>
    );
}
