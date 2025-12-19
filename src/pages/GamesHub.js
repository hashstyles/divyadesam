import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';

export default function GamesHub() {
    const navigate = useNavigate();
    const [games, setGames] = useState([
        { id: 'divine_feud', name: 'Divine Feud', description: 'Guess the most popular answers in this family-style showdown.', icon: '🏆', path: '/games/divine-feud', status: 'Active' },
        { id: 'nishidham', name: 'Nishidham', description: 'Describe the word without using the forbidden terms!', icon: '🚫', path: '/games/nishidham', status: 'Active' },
        { id: 'divine_spades', name: 'Divine Spades', description: 'Collect Azhwars, Acharyas, and Prabandhams in this strategic card game.', icon: '♠️', path: '/games/divine-spades', status: 'Active' },
        { id: 'coming_soon', name: 'More Games Coming Soon', description: 'Quizzes, Rapid Fire, and Audio clues awaiting you.', icon: '⏳', path: '#', status: 'Coming Soon' }
    ]);

    return (
        <div className="container" style={{ paddingTop: '2rem', paddingBottom: '100px' }}>
            <div className="glass-panel" style={{ padding: '1.5rem', textAlign: 'center' }}>
                <h1 style={{ fontFamily: 'var(--font-titles)', color: 'var(--color-ink-dark)', marginBottom: '0.5rem' }}>Games Hub</h1>
                <p style={{ fontStyle: 'italic', marginBottom: '2rem', color: '#6b5a40' }}>Choose your challenge</p>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem' }}>
                    {games.map(game => (
                        <div
                            key={game.id}
                            onClick={() => {
                                if (game.status === 'Active') {
                                    navigate(game.path);
                                }
                            }}
                            style={{
                                background: game.status === 'Active' ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.05)',
                                border: '2px solid #c5a059',
                                borderRadius: '15px',
                                padding: '1.5rem',
                                cursor: game.status === 'Active' ? 'pointer' : 'not-allowed',
                                transition: 'transform 0.2s, box-shadow 0.2s',
                                opacity: game.status === 'Active' ? 1 : 0.7,
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                position: 'relative'
                            }}
                            className="game-card"
                            onMouseEnter={(e) => {
                                if (game.status === 'Active') {
                                    e.currentTarget.style.transform = 'translateY(-5px)';
                                    e.currentTarget.style.boxShadow = '0 10px 20px rgba(0,0,0,0.2)';
                                }
                            }}
                            onMouseLeave={(e) => {
                                e.currentTarget.style.transform = 'translateY(0)';
                                e.currentTarget.style.boxShadow = 'none';
                            }}
                        >
                            <div className="notranslate" style={{ fontSize: '3rem', marginBottom: '1rem' }}>{game.icon}</div>
                            <h3 style={{ fontFamily: 'var(--font-titles)', color: 'var(--color-ink-dark)', marginBottom: '0.5rem' }}>{game.name}</h3>
                            <p style={{ fontSize: '0.9rem', color: '#4a3c28', marginBottom: '1rem', lineHeight: '1.4' }}>{game.description}</p>

                            {game.status === 'Active' ? (
                                <button className="btn-primary" style={{ marginTop: 'auto', width: '100%', fontSize: '0.9rem' }}>
                                    Play Now ▶
                                </button>
                            ) : (
                                <div style={{
                                    marginTop: 'auto',
                                    padding: '0.5rem 1rem',
                                    background: '#8b6c42',
                                    color: 'white',
                                    borderRadius: '20px',
                                    fontSize: '0.8rem',
                                    opacity: 0.8
                                }}>
                                    Coming Soon
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
