import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { doc, getDoc, onSnapshot, updateDoc, collection, getDocs, setDoc } from 'firebase/firestore';

export default function Nishidham() {
    const { userProfile } = useAuth();
    const hasAdminAccess = userProfile?.role === 'admin';

    const [gameState, setGameState] = useState(null);
    const [currentCard, setCurrentCard] = useState(null);
    const [allCards, setAllCards] = useState([]);
    const [timeLeft, setTimeLeft] = useState(0);

    // Fetch All Cards (Admin)
    useEffect(() => {
        if (hasAdminAccess) {
            getDocs(collection(db, 'nishidham_cards')).then(snap => {
                setAllCards(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            });
        }
    }, [hasAdminAccess]);

    // Sync Game State
    useEffect(() => {
        const unsub = onSnapshot(doc(db, 'game_states', 'nishidham'), (docSnap) => {
            if (docSnap.exists()) {
                setGameState(docSnap.data());
            } else if (hasAdminAccess) {
                // Initialize
                setDoc(doc(db, 'game_states', 'nishidham'), {
                    currentCardId: null,
                    timerEndTime: null,
                    scores: { teamA: 0, teamB: 0 },
                    activeTeam: 'teamA'
                });
            }
        });
        return () => unsub();
    }, [hasAdminAccess]);

    // Fetch Current Card
    useEffect(() => {
        if (gameState?.currentCardId) {
            getDoc(doc(db, 'nishidham_cards', gameState.currentCardId)).then(snap => {
                if (snap.exists()) setCurrentCard(snap.data());
            });
        } else {
            setCurrentCard(null);
        }
    }, [gameState?.currentCardId]);

    // Timer Logic
    useEffect(() => {
        if (gameState?.timerEndTime) {
            const interval = setInterval(() => {
                const remaining = Math.max(0, Math.ceil((gameState.timerEndTime - Date.now()) / 1000));
                setTimeLeft(remaining);
                if (remaining <= 0) clearInterval(interval);
            }, 1000);
            return () => clearInterval(interval);
        } else {
            setTimeLeft(0);
        }
    }, [gameState?.timerEndTime]);

    const startTimer = async () => {
        await updateDoc(doc(db, 'game_states', 'nishidham'), {
            timerEndTime: Date.now() + 60000 // 60 seconds
        });
    };

    const stopTimer = async () => {
        await updateDoc(doc(db, 'game_states', 'nishidham'), {
            timerEndTime: null
        });
    };

    const updateScore = async (delta) => {
        if (!gameState) return;
        const team = gameState.activeTeam || 'teamA';
        const current = gameState.scores[team] || 0;
        await updateDoc(doc(db, 'game_states', 'nishidham'), {
            [`scores.${team}`]: current + delta,
            currentCardId: null, // Clear card after result
            timerEndTime: null // Stop timer
        });
    };

    const nextTurn = async () => {
        const nextTeam = gameState.activeTeam === 'teamA' ? 'teamB' : 'teamA';
        await updateDoc(doc(db, 'game_states', 'nishidham'), {
            activeTeam: nextTeam,
            currentCardId: null,
            timerEndTime: null
        });
    };

    if (!gameState) return <div className="container p-4 text-center">Loading Nishidham...</div>;

    return (
        <div className="container" style={{ paddingTop: '2rem', paddingBottom: '100px', minHeight: '100vh', color: 'var(--color-ink-dark)' }}>
            <div className="glass-panel" style={{ padding: '1rem', textAlign: 'center' }}>

                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2rem', background: 'rgba(0,0,0,0.1)', padding: '10px', borderRadius: '10px' }}>
                    <div style={{ opacity: gameState.activeTeam === 'teamA' ? 1 : 0.5, transform: gameState.activeTeam === 'teamA' ? 'scale(1.1)' : 'scale(1)' }}>
                        <div>Team A</div>
                        <div style={{ fontSize: '2rem', fontWeight: 'bold' }}>{gameState.scores.teamA}</div>
                    </div>
                    <div>
                        <h2 style={{ fontFamily: 'var(--font-titles)', color: 'var(--color-ink-dark)', margin: 0 }}>🚫 Nishidham</h2>
                        <div style={{ fontSize: '2rem', color: timeLeft < 10 ? 'red' : 'green', fontWeight: 'bold' }}>{timeLeft}s</div>
                    </div>
                    <div style={{ opacity: gameState.activeTeam === 'teamB' ? 1 : 0.5, transform: gameState.activeTeam === 'teamB' ? 'scale(1.1)' : 'scale(1)' }}>
                        <div>Team B</div>
                        <div style={{ fontSize: '2rem', fontWeight: 'bold' }}>{gameState.scores.teamB}</div>
                    </div>
                </div>

                {/* Card Display */}
                <div style={{ minHeight: '300px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {currentCard ? (
                        <div style={{
                            background: '#fffbf0',
                            border: '4px double #8b6c42',
                            borderRadius: '15px',
                            padding: '2rem',
                            width: '100%',
                            maxWidth: '350px',
                            boxShadow: '0 10px 30px rgba(0,0,0,0.3)'
                        }}>
                            <h3 style={{ fontSize: '2rem', color: '#2a2218', borderBottom: '2px solid #8b6c42', paddingBottom: '10px', marginBottom: '20px' }}>
                                {currentCard.word}
                            </h3>
                            <div style={{ textAlign: 'left', background: '#eaddcf', padding: '15px', borderRadius: '10px' }}>
                                <div style={{ fontSize: '0.9rem', color: 'red', fontWeight: 'bold', marginBottom: '10px', textTransform: 'uppercase' }}>Forbidden Words:</div>
                                <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '1.1rem', color: '#5a3a1a', lineHeight: '1.6' }}>
                                    {currentCard.forbidden.map((word, i) => (
                                        <li key={i} style={{ display: 'flex', alignItems: 'center' }}>
                                            <span style={{ marginRight: '10px', fontSize: '0.8rem' }}>🚫</span> {word}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    ) : (
                        <div style={{ fontStyle: 'italic', color: '#8b6c42' }}>
                            {hasAdminAccess ? "Select a card to begin round" : "Get ready for the next round..."}
                        </div>
                    )}
                </div>

                {/* Controls */}
                {hasAdminAccess && (
                    <div style={{ marginTop: '2rem', padding: '1rem', border: '2px dashed red', borderRadius: '10px' }}>
                        <h4 style={{ color: 'red', marginTop: 0 }}>Admin Controls</h4>

                        {!currentCard && (
                            <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', justifyContent: 'center', marginBottom: '1rem' }}>
                                {allCards.map(c => (
                                    <button
                                        key={c.id}
                                        className="btn-secondary"
                                        style={{ fontSize: '0.8rem' }}
                                        onClick={() => updateDoc(doc(db, 'game_states', 'nishidham'), { currentCardId: c.id })}
                                    >
                                        {c.word}
                                    </button>
                                ))}
                            </div>
                        )}

                        {currentCard && (
                            <>
                                <div style={{ marginBottom: '1rem' }}>
                                    {!gameState.timerEndTime ? (
                                        <button className="btn-primary" onClick={startTimer}>▶ Start Timer</button>
                                    ) : (
                                        <button className="btn-secondary" onClick={stopTimer} style={{ background: 'red', color: 'white' }}>⏹ Stop Timer</button>
                                    )}
                                </div>
                                <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                                    <button className="btn-primary" style={{ background: 'green' }} onClick={() => updateScore(1)}>✅ Correct</button>
                                    <button className="btn-primary" style={{ background: 'red' }} onClick={() => updateScore(-1)}>🚫 Taboo</button>
                                    <button className="btn-secondary" onClick={() => updateDoc(doc(db, 'game_states', 'nishidham'), { currentCardId: null })}>Skip</button>
                                </div>
                            </>
                        )}

                        <div style={{ marginTop: '1rem', borderTop: '1px solid #ccc', paddingTop: '10px' }}>
                            <button className="btn-secondary" onClick={nextTurn}>Switch Active Team ({gameState.activeTeam === 'teamA' ? '-> Team B' : '-> Team A'})</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
