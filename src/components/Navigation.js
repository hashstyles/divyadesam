import React from 'react';
import { Link, useLocation } from 'react-router-dom';

export default function Navigation() {
    const location = useLocation();
    const navItems = [
        { label: 'DNA Hunt', path: '/dna', icon: '🗺️' },
        { label: 'Games', path: '/games', icon: '🎮' },
        { label: 'Dashboard', path: '/dashboard', icon: '🏆' },
        { label: 'Profile', path: '/profile', icon: '👤' },
    ];

    if (location.pathname === '/' || location.pathname === '/login' || location.pathname === '/seed') return null;

    return (
        <nav className="glass-panel" style={{
            position: 'fixed',
            bottom: '15px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '90%',
            maxWidth: '400px',
            display: 'flex',
            justifyContent: 'space-around',
            padding: '0.8rem',
            zIndex: 1000,
            borderRadius: '30px',
            background: 'linear-gradient(to right, #4a3c28, #3e3223)', // Dark wood gradient
            border: '1px solid #c5a059', // Antique Gold (Thinner)
            boxShadow: '0 8px 20px rgba(0,0,0,0.6)'
        }}>
            {navItems.map(item => {
                const isActive = location.pathname === item.path;
                return (
                    <Link key={item.path} to={item.path} style={{
                        textDecoration: 'none',
                        color: isActive ? '#f0e2c0' : '#8b6c42', // Active Cream, Inactive Brown
                        filter: isActive ? 'drop-shadow(0 0 5px rgba(255,255,255,0.3))' : 'grayscale(0.5)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        fontSize: '0.8rem',
                        gap: '4px',
                        transition: 'all 0.3s'
                    }}>
                        <span className="notranslate" style={{ fontSize: '1.4rem' }}>{item.icon}</span>
                        <span style={{ fontFamily: 'var(--font-titles)', fontSize: '0.7rem' }}>{item.label}</span>
                    </Link>
                );
            })}
        </nav>
    );
}
