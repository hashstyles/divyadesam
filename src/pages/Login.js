import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const { currentUser, login, resetPassword } = useAuth();
    const navigate = useNavigate();

    // Redirect once user is logged in (handling state update race condition)
    React.useEffect(() => {
        if (currentUser) {
            navigate('/');
        }
    }, [currentUser, navigate]);

    async function handleSubmit(e) {
        e.preventDefault();
        try {
            setError('');
            setLoading(true);
            await login(email, password);
            // Navigation handled by useEffect
        } catch (err) {
            setError('Failed to log in: ' + err.message);
            setLoading(false);
        }
    }

    async function handleForgotPassword() {
        if (!email) return setError('Please enter your email to reset password');
        try {
            setError('');
            setLoading(true);
            await resetPassword(email);
            setError('Check your inbox for further instructions');
        } catch {
            setError('Failed to reset password');
        }
        setLoading(false);
    }

    return (
        <div className="full-screen" style={{ justifyContent: 'center', alignItems: 'center', padding: '2rem' }}>
            <div className="glass-panel" style={{ padding: '2rem', width: '100%', maxWidth: '400px', textAlign: 'center' }}>
                <h2 style={{ marginBottom: '2rem', fontSize: '1.8rem', color: 'var(--color-ink-dark)' }}>Divya Desam</h2>
                <h4 style={{ marginBottom: '2rem', color: 'var(--color-brown-light)' }}>Pilgrimage Login</h4>

                {error && <div style={{ color: '#d32f2f', marginBottom: '1rem', fontWeight: 'bold' }}>{error}</div>}

                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
                    <input
                        type="email"
                        placeholder="Email Address"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        autoComplete="email"
                    />
                    <input
                        type="password"
                        placeholder="Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoComplete="current-password"
                    />
                    <button disabled={loading} className="btn-primary" type="submit">
                        Begin Journey
                    </button>
                </form>
                <div style={{ marginTop: '1.5rem', textAlign: 'center' }}>
                    <button onClick={handleForgotPassword} style={{ background: 'none', border: 'none', color: 'var(--color-ink-dark)', fontStyle: 'italic', cursor: 'pointer', textDecoration: 'underline' }}>
                        Forgot Password?
                    </button>
                </div>
            </div>
        </div>
    );
}
