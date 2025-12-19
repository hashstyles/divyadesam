import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { db, storage } from '../firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

export default function Profile() {
    const { currentUser, userProfile } = useAuth();
    const navigate = useNavigate();
    const [displayName, setDisplayName] = useState('');
    const [photo, setPhoto] = useState(null);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');

    useEffect(() => {
        if (userProfile) {
            setDisplayName(userProfile.displayName || '');
        }
    }, [userProfile]);

    async function handleUpdate(e) {
        e.preventDefault();
        setLoading(true);
        setMessage('');

        try {
            const updates = { displayName };

            if (photo) {
                const fileRef = ref(storage, `profiles/${currentUser.uid}`);
                await uploadBytes(fileRef, photo);
                const url = await getDownloadURL(fileRef);
                updates.photoURL = url;
            }

            const userRef = doc(db, 'users', currentUser.uid);
            await updateDoc(userRef, updates);
            setMessage('Profile updated successfully!');
        } catch (error) {
            console.error(error);
            if (error.code === 'storage/unauthorized') {
                setMessage('Permission denied. Please check your Firebase Storage Rules in the Console.');
            } else {
                setMessage('Failed to update profile: ' + error.message);
            }
        }
        setLoading(false);
    }

    if (!userProfile) return <div>Loading...</div>;

    return (
        <div className="container" style={{ paddingTop: '2rem' }}>
            <div className="glass-panel" style={{ padding: '1.5rem' }}>
                <h2 style={{ marginBottom: '1.5rem' }}>My Profile</h2>
                {message && <p style={{ color: 'var(--primary)', marginBottom: '1rem' }}>{message}</p>}

                <div style={{ marginBottom: '1rem', textAlign: 'center' }}>
                    <div style={{
                        width: '100px',
                        height: '100px',
                        borderRadius: '50%',
                        background: userProfile.photoURL ? `url(${userProfile.photoURL}) center/cover` : 'var(--primary)',
                        border: '2px solid var(--primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '2rem',
                        color: 'black',
                        fontWeight: 'bold',
                        margin: '0 auto' // Center the div itself
                    }}>
                        {!userProfile.photoURL && (userProfile.displayName?.[0] || 'U')}
                    </div>
                </div>

                <form onSubmit={handleUpdate} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.8rem' }}>Email (Read Only)</label>
                        <input type="text" value={userProfile.email} disabled style={{ opacity: 0.7, background: 'rgba(0,0,0,0.05)' }} />
                    </div>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.8rem' }}>Actual Name (Read Only)</label>
                        <input type="text" value={userProfile.name} disabled style={{ opacity: 0.7, background: 'rgba(0,0,0,0.05)' }} />
                    </div>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.8rem' }}>Team (Read Only)</label>
                        <input type="text" value={userProfile.teamId} disabled style={{ opacity: 0.7, background: 'rgba(0,0,0,0.05)' }} />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.8rem' }}>Display Name</label>
                        <input
                            type="text"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.3rem', fontWeight: 'bold', fontSize: '0.8rem' }}>Profile Photo</label>
                        <input type="file" onChange={(e) => setPhoto(e.target.files[0])} />
                    </div>

                    <button disabled={loading} className="btn-primary" type="submit">Update Profile</button>
                    <div style={{ marginTop: '1rem', borderTop: '1px dashed #8b6c42', paddingTop: '1rem' }}>
                        <button
                            type="button"
                            className="btn-secondary"
                            style={{ width: '100%' }}
                            onClick={() => navigate('/team-profile')}
                        >
                            View Team Profile 🛡️
                        </button>
                    </div>

                    {/* Admin Access */}
                    {userProfile.role === 'admin' && (
                        <div style={{ marginTop: '1rem', borderTop: '1px dashed red', paddingTop: '1rem', textAlign: 'center' }}>
                            <h4 style={{ color: 'red', marginBottom: '0.5rem' }}>Game Master Zone</h4>
                            <button
                                type="button"
                                className="btn-secondary"
                                style={{ width: '100%', background: 'red', color: 'white', borderColor: 'darkred' }}
                                onClick={() => navigate('/admin')}
                            >
                                🛠️ Open Admin Dashboard
                            </button>
                        </div>
                    )}

                    <div style={{ marginTop: '2rem', textAlign: 'center', borderTop: '1px solid #ccc', paddingTop: '1rem' }}>
                        <button
                            type="button"
                            className="btn-secondary"
                            style={{ width: '100%', borderColor: '#d32f2f', color: '#d32f2f' }}
                            onClick={() => {
                                import('firebase/auth').then(({ signOut }) => {
                                    import('../firebase').then(({ auth }) => {
                                        signOut(auth).then(() => navigate('/login'));
                                    });
                                });
                            }}
                        >
                            Logout 🚪
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
