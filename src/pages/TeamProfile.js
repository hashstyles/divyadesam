import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { db, storage } from '../firebase';
import { doc, getDoc, updateDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

export default function TeamProfile() {
    const { userProfile } = useAuth();
    const [team, setTeam] = useState(null);
    const [members, setMembers] = useState([]);
    const [displayName, setDisplayName] = useState('');
    const [photo, setPhoto] = useState(null);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');

    useEffect(() => {
        async function fetchData() {
            if (userProfile && userProfile.teamId) {
                // Fetch Team Data
                const teamRef = doc(db, 'teams', userProfile.teamId);
                const teamSnap = await getDoc(teamRef);
                if (teamSnap.exists()) {
                    setTeam(teamSnap.data());
                    setDisplayName(teamSnap.data().name || '');
                }

                // Fetch Team Members
                const membersQuery = query(collection(db, 'users'), where('teamId', '==', userProfile.teamId));
                const membersSnap = await getDocs(membersQuery);
                const membersList = membersSnap.docs.map(doc => doc.data());
                setMembers(membersList);
            }
        }
        fetchData();
    }, [userProfile]);

    async function handleUpdate(e) {
        e.preventDefault();
        setLoading(true);
        setMessage('');
        try {
            const updates = { name: displayName };
            if (photo) {
                const fileRef = ref(storage, `teams/${userProfile.teamId}`);
                await uploadBytes(fileRef, photo);
                const url = await getDownloadURL(fileRef);
                updates.photoURL = url;
            }
            const teamRef = doc(db, 'teams', userProfile.teamId);
            await updateDoc(teamRef, updates);
            setMessage('Team updated successfully!');
            // Update local state to reflect change immediately if needed
            setTeam(prev => ({ ...prev, ...updates }));
        } catch (err) {
            console.error(err);
            if (err.code === 'storage/unauthorized') {
                setMessage('Permission denied. Check Firebase Storage Rules.');
            } else {
                setMessage('Failed to update team.');
            }
        }
        setLoading(false);
    }

    if (!userProfile?.teamId) {
        return <div className="container" style={{ paddingTop: '2rem' }}>
            <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center' }}>
                <h3>You are not assigned to a team yet.</h3>
            </div>
        </div>;
    }

    if (!team) return <div style={{ textAlign: 'center', marginTop: '2rem' }}>Loading Team...</div>;

    return (
        <div className="container" style={{ paddingTop: '2rem', paddingBottom: '100px' }}>
            <div className="glass-panel" style={{ padding: '1.5rem' }}>
                <h2 style={{ marginBottom: '1.5rem', fontFamily: 'var(--font-titles)', borderBottom: '1px dashed var(--color-ink-dark)', paddingBottom: '10px' }}>Team Profile</h2>
                {message && <p style={{ color: 'var(--primary)', marginBottom: '1rem' }}>{message}</p>}

                <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
                    <div style={{
                        width: '120px',
                        height: '120px',
                        margin: '0 auto',
                        borderRadius: '50%',
                        overflow: 'hidden',
                        border: '4px double var(--color-ink-dark)',
                        background: '#eaddcf',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                        {team.photoURL ? (
                            <img src={team.photoURL} alt="Team" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                            <span style={{ fontSize: '3rem' }}>🛡️</span>
                        )}
                    </div>
                    <h3 style={{ marginTop: '1rem', color: 'var(--color-ink-dark)', fontFamily: 'var(--font-titles)' }}>{team.name}</h3>
                </div>

                <form onSubmit={handleUpdate} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '2rem' }}>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.8rem' }}>Display Name</label>
                        <input
                            type="text"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            style={{ width: '100%' }} // Styles handled by global input css
                        />
                    </div>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.8rem' }}>Team Photo</label>
                        <input type="file" onChange={(e) => setPhoto(e.target.files[0])} />
                    </div>
                    <button disabled={loading} className="btn-primary" type="submit">Update Team Details</button>
                </form>

                <div style={{ borderTop: '2px dashed var(--color-ink-dark)', paddingTop: '1.5rem' }}>
                    <h3 style={{ fontFamily: 'var(--font-titles)', marginBottom: '1rem' }}>Team Members ({members.length})</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                        {members.map((member, index) => (
                            <div key={index} style={{
                                display: 'flex',
                                alignItems: 'center',
                                padding: '0.8rem',
                                background: 'rgba(255,255,255,0.4)',
                                borderRadius: '8px',
                                border: '1px solid #c5a059'
                            }}>
                                <div style={{
                                    width: '40px',
                                    height: '40px',
                                    borderRadius: '50%',
                                    background: member.photoURL ? `url(${member.photoURL}) center/cover` : 'var(--primary)',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    marginRight: '1rem',
                                    border: '1px solid var(--color-ink-dark)'
                                }}>
                                    {!member.photoURL && (member.displayName?.[0] || 'U')}
                                </div>
                                <div>
                                    <div style={{ fontWeight: 'bold', color: 'var(--color-ink-dark)' }}>{member.displayName || 'Unknown Pilgrim'}</div>
                                    <div style={{ fontSize: '0.8rem', fontStyle: 'italic', color: '#6b5a40' }}>{member.role || 'Member'}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
