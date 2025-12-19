import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { doc, getDoc, onSnapshot, updateDoc, collection, getDocs } from 'firebase/firestore';

export default function DivineFeud() {
    const { userProfile } = useAuth();
    const isAdmin = userProfile?.role === 'admin' || userProfile?.role === 'captain'; // Allow captains to admin for testing? User said Only Admin. Sticking to Admin.
    // Actually user said: "Only admin can: Create questions, Control rounds, Adjust scores". Players: "View & play".
    const hasAdminAccess = userProfile?.role === 'admin';

    const [gameState, setGameState] = useState(null);
    const [currentQuestion, setCurrentQuestion] = useState(null);
    const [allQuestions, setAllQuestions] = useState([]);
    const [loading, setLoading] = useState(true);

    // Fetch All Questions (for Admin to select)
    useEffect(() => {
        async function loadQs() {
            const snap = await getDocs(collection(db, 'divine_feud_questions'));
            setAllQuestions(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        }
        if (hasAdminAccess) loadQs();
    }, [hasAdminAccess]);

    // Sync Game State
    useEffect(() => {
        const unsub = onSnapshot(doc(db, 'game_states', 'divine_feud'), (docSnap) => {
            if (docSnap.exists()) {
                setGameState(docSnap.data());
            } else {
                // Initialize if missing
                if (hasAdminAccess) {
                    updateDoc(doc(db, 'game_states', 'divine_feud'), {
                        currentQuestionId: null,
                        revealedIndices: [],
                        scores: { teamA: 0, teamB: 0 }, // Placeholder logic
                        teamNames: { teamA: "Team A", teamB: "Team B" }
                    }).catch(err => {
                        // Create if not exists (updateDoc fails on non-existent)
                        // Actually better to use setDoc in a real app, but assuming manual init or handling via error catch? 
                        // For now, I'll rely on the seed or create it if I can.
                        // I will add a 'Initialize Game' button for admin if state is null.
                    });
                }
            }
            setLoading(false);
        });
        return () => unsub();
    }, [hasAdminAccess]);

    // Fetch Current Question Details when ID changes
    useEffect(() => {
        if (gameState?.currentQuestionId) {
            getDoc(doc(db, 'divine_feud_questions', gameState.currentQuestionId)).then(snap => {
                if (snap.exists()) {
                    setCurrentQuestion(snap.data());
                }
            });
        } else {
            setCurrentQuestion(null);
        }
    }, [gameState?.currentQuestionId]);

    const handleReveal = async (index) => {
        if (!gameState) return;
        const newRevealed = [...gameState.revealedIndices, index];
        await updateDoc(doc(db, 'game_states', 'divine_feud'), {
            revealedIndices: newRevealed
        });
    };

    const handleSelectQuestion = async (qId) => {
        await updateDoc(doc(db, 'game_states', 'divine_feud'), {
            currentQuestionId: qId,
            revealedIndices: []
        }); // Preserving scores
    };

    const handleScore = async (team, points) => {
        const currentScore = gameState?.scores?.[team] || 0;
        await updateDoc(doc(db, 'game_states', 'divine_feud'), {
            [`scores.${team}`]: currentScore + points
        });
    };

    if (loading) return <div className="container p-4 text-center">Loading Divine Actions...</div>;

    if (!gameState && !hasAdminAccess) return <div className="container p-4 text-center">Waiting for the Game Master to start...</div>;

    // Initializer for Admin
    if (!gameState && hasAdminAccess) {
        const initGame = async () => {
            const { setDoc } = require('firebase/firestore');
            await setDoc(doc(db, 'game_states', 'divine_feud'), {
                currentQuestionId: null,
                revealedIndices: [],
                scores: { teamA: 0, teamB: 0 },
                teamNames: { teamA: "Team A", teamB: "Team B" }
            });
        };
        return <div className="container p-4"><button className="btn-primary" onClick={initGame}>Initialize Game State</button></div>;
    }

    return (
        <div className="container" style={{ paddingTop: '2rem', paddingBottom: '100px', minHeight: '100vh' }}>
            <div className="glass-panel" style={{ padding: '1rem' }}>
                {/* Header / Scoreboard */}
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2rem', background: 'rgba(0,0,0,0.2)', padding: '10px', borderRadius: '10px' }}>
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '0.8rem', color: '#ffd700' }}>{gameState.teamNames?.teamA || 'Team A'}</div>
                        <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'white' }}>{gameState.scores?.teamA || 0}</div>
                        {hasAdminAccess && <button style={{ fontSize: '0.7rem' }} onClick={() => handleScore('teamA', 10)}>+10</button>}
                    </div>
                    <div style={{ textAlign: 'center' }}>
                        <h2 style={{ fontFamily: 'var(--font-titles)', color: '#ffd700', margin: 0 }}>Divine Feud</h2>
                        <span style={{ fontSize: '2rem' }}>🏆</span>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '0.8rem', color: '#ffd700' }}>{gameState.teamNames?.teamB || 'Team B'}</div>
                        <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'white' }}>{gameState.scores?.teamB || 0}</div>
                        {hasAdminAccess && <button style={{ fontSize: '0.7rem' }} onClick={() => handleScore('teamB', 10)}>+10</button>}
                    </div>
                </div>

                {/* Question Area */}
                <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
                    {currentQuestion ? (
                        <>
                            <h3 style={{ color: 'var(--color-ink-dark)', background: 'var(--color-parchment)', padding: '1rem', borderRadius: '8px', border: '2px solid #8b6c42', display: 'inline-block' }}>
                                {currentQuestion.question}
                            </h3>

                            <div style={{ marginTop: '2rem', display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '600px', margin: '2rem auto' }}>
                                {currentQuestion.answers.map((ans, idx) => {
                                    const isRevealed = gameState.revealedIndices.includes(idx);
                                    return (
                                        <div key={idx} style={{
                                            display: 'flex',
                                            border: '2px solid #8b6c42',
                                            borderRadius: '50px',
                                            overflow: 'hidden',
                                            height: '50px',
                                            background: isRevealed ? 'linear-gradient(to right, #4a3c28, #2a2218)' : '#ccc'
                                        }}>
                                            <div style={{
                                                flex: 1,
                                                display: 'flex',
                                                alignItems: 'center',
                                                paddingLeft: '20px',
                                                color: isRevealed ? '#ffd700' : 'transparent',
                                                fontSize: '1.2rem',
                                                fontWeight: 'bold',
                                                textShadow: isRevealed ? '0 0 10px rgba(255,215,0,0.5)' : 'none'
                                            }}>
                                                {isRevealed ? ans.text : (idx + 1)}
                                            </div>
                                            <div style={{
                                                width: '60px',
                                                background: isRevealed ? '#c5a059' : '#bbb',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                borderLeft: '2px solid #8b6c42',
                                                fontWeight: 'bold',
                                                color: '#2a2218'
                                            }}>
                                                {isRevealed ? ans.points : '-'}
                                            </div>
                                            {hasAdminAccess && !isRevealed && (
                                                <button
                                                    onClick={() => handleReveal(idx)}
                                                    style={{ position: 'absolute', right: '10px', opacity: 0.5 }}
                                                >👀</button>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </>
                    ) : (
                        <p style={{ fontStyle: 'italic' }}>Waiting for question...</p>
                    )}
                </div>

                {/* Admin Controls */}
                {hasAdminAccess && (
                    <div style={{ marginTop: '3rem', padding: '1rem', border: '2px dashed red', borderRadius: '10px', background: 'rgba(0,0,0,0.8)' }}>
                        <h4 style={{ color: 'red', marginTop: 0 }}>Admin Controls</h4>
                        <p style={{ color: 'white', fontSize: '0.8rem' }}>Select a Question to make it Active:</p>
                        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                            {allQuestions.map(q => (
                                <button
                                    key={q.id}
                                    className="btn-secondary"
                                    style={{ fontSize: '0.8rem', padding: '5px 10px' }}
                                    onClick={() => handleSelectQuestion(q.id)}
                                >
                                    {q.question.substring(0, 15)}...
                                </button>
                            ))}
                        </div>
                        <div style={{ marginTop: '1rem' }}>
                            <button className="btn-secondary" style={{ background: 'red', color: 'white' }} onClick={() => updateDoc(doc(db, 'game_states', 'divine_feud'), { currentQuestionId: null })}>Clear Board</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
