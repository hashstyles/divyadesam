import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { doc, onSnapshot, updateDoc, setDoc } from 'firebase/firestore';
import { DECK_COMPOSITION, generateDeck } from '../data/divineSpadesData';
import { useNavigate } from 'react-router-dom';

const WIN_CONDITIONS = {
    azhwars: 3,
    acharyas: 3,
    prabandhams: 2,
    divya_desams: 4,
    pasurams: 250,
    granthams: 1, // Advanced
    philosophy: 1, // Advanced
};

export default function DivineSpades() {
    const { userProfile } = useAuth();
    const navigate = useNavigate();
    // Admin or Captain can reset/initialize
    const canControl = userProfile?.role === 'admin' || userProfile?.role === 'captain';

    // Determine Team: For MVP, we'll map User UID to Team. 
    // Ideally this is in userProfile.team ('teamA' or 'teamB').
    // Fallback: If no team in profile, admin is spectator.
    const myTeam = userProfile?.team || (userProfile?.role === 'admin' ? 'spectator' : null);

    const [gameState, setGameState] = useState(null);
    const [selectedCard, setSelectedCard] = useState(null);
    const [actionState, setActionState] = useState(null); // 'targeting', 'stealing', 'protecting', 'restoring'
    const [showHand, setShowHand] = useState(false);
    const [notification, setNotification] = useState('');

    // Load Game State
    useEffect(() => {
        const unsub = onSnapshot(doc(db, 'game_states', 'divine_spades'), (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data();
                setGameState(data);

                // Auto Draw Logic
                // If it's my turn, and phase is DRAW, auto-trigger draw after brief delay
                if (data.currentTurn === myTeam && data.phase === 'draw' && !data.winner) {
                    setTimeout(() => {
                        triggerAutoDraw(data); // Pass data to avoid stale state in closure
                    }, 1000);
                }
            }
        });
        return () => unsub();
    }, [myTeam]); // Re-subscribe if myTeam changes (unlikely during game)

    const initializeGame = async () => {
        if (!window.confirm("Start a new game? This will reset the current board.")) return;

        const newDeck = generateDeck();
        const teamAHand = newDeck.splice(0, 5);
        const teamBHand = newDeck.splice(0, 5);

        const newState = {
            deck: newDeck,
            discardPitch: [], // 'discard' is a reserved word in some contexts, using discardPitch (cricket/game term) or trash
            teams: {
                teamA: {
                    name: "Team A",
                    hand: teamAHand,
                    placed: {
                        azhwars: [],
                        acharyas: [],
                        prabandhams: [],
                        divya_desams: [],
                        granthams: [],
                        philosophy: [],
                        pasurams: 0, // Counter
                        pasurams: 0, // Counter
                        legendary: [],
                    },
                    rewards: [],
                    protectedCards: [], // IDs of protected cards
                },
                teamB: {
                    name: "Team B",
                    hand: teamBHand,
                    placed: {
                        azhwars: [],
                        acharyas: [],
                        prabandhams: [],
                        divya_desams: [],
                        granthams: [],
                        philosophy: [],
                        pasurams: 0,
                        legendary: [],
                    },
                    rewards: [],
                    protectedCards: [],
                }
            },
            currentTurn: 'teamA',
            phase: 'draw', // draw, action, end
            log: ["Game Started. Team A's turn."],
            winner: null
        };

        await setDoc(doc(db, 'game_states', 'divine_spades'), newState);
    };

    // Separate function for Auto-Draw to be called from Effect
    const triggerAutoDraw = async (currentState) => {
        // Validation again inside async execution
        if (currentState.phase !== 'draw') return;

        const team = currentState.currentTurn;
        const deck = [...currentState.deck];

        if (deck.length === 0) {
            // alert("Deck is empty! Reshuffling discard pile..."); 
            // Alert in auto-loop is bad. Just stop or shuffle.
            return;
        }

        const card = deck.shift();
        const teamData = currentState.teams[team];
        const newHand = [...teamData.hand, card];

        await updateDoc(doc(db, 'game_states', 'divine_spades'), {
            deck: deck,
            [`teams.${team}.hand`]: newHand,
            phase: 'action',
            log: [`${team} drew a card.`, ...currentState.log.slice(0, 10)]
        });
        setShowHand(true);
    };

    const handleDraw = async () => {
        // Manual draw fallback is kept, but UI hides it if auto works
        if (!gameState || gameState.phase !== 'draw') return;
        if (gameState.winner) return; // No drawing if game ended
        if (gameState.currentTurn !== myTeam) { alert("Not your turn!"); return; }

        triggerAutoDraw(gameState);
    };

    const handlePlayCard = async (card) => {
        if (!gameState || gameState.phase !== 'action') return;
        if (gameState.winner) return;
        if (gameState.currentTurn !== myTeam) { alert("Not your turn!"); return; }

        const team = gameState.currentTurn;

        // Handle Action Cards (Ayudham/Legendary) logic start
        if (card.type === 'ayudham') {
            setSelectedCard(card);
            // Set local interactive state
            if (card.subtype === 'steal') setActionState('stealing');
            if (card.subtype === 'protect') setActionState('protecting');
            if (card.subtype === 'remove') setActionState('removing');
            if (card.subtype === 'restore') {
                // Trigger restore immediately or show UI
                setActionState('restoring');
            }
            return;
        }

        if (card.type === 'legendary') {
            // "Divine Sankalpa" - Completes ONE missing requirement.
            // This is complex. For MVP, let's say it adds a "Wildcard" token or asks user what to complete.
            // Simplified: It counts as a "Wildcard" placed card?
            // User says: "Completes any ONE missing requirement... Removed from game after use."
            // We'll just place it in a 'legendary' slot and logic will count it.
            playToBoard(card, 'legendary');
            return;
        }

        if (card.type === 'pasuram') {
            // Add to counter
            const currentVal = gameState.teams[team].placed.pasurams || 0;
            const newVal = currentVal + card.value;

            // Remove from hand
            const newHand = gameState.teams[team].hand.filter(c => c.id !== card.id);

            await updateDoc(doc(db, 'game_states', 'divine_spades'), {
                [`teams.${team}.hand`]: newHand,
                [`teams.${team}.placed.pasurams`]: newVal,
                phase: 'end', // Auto end turn? Or allow play? "Choose ONE: Place a card" -> Yes, end turn.
                log: [`${team} played ${card.name} (+${card.value}).`, ...gameState.log.slice(0, 10)]
            });
            // Check win
            checkWin(team, { ...gameState.teams[team].placed, pasurams: newVal });
            return;
        }

        // Standard Cards (Azhwar, Acharya, etc.)
        playToBoard(card, getCategory(card.type));
    };

    const getCategory = (type) => {
        if (type === 'azhwar') return 'azhwars';
        if (type === 'acharya') return 'acharyas';
        if (type === 'prabandham') return 'prabandhams';
        if (type === 'divya_desam') return 'divya_desams';
        if (type === 'grantham') return 'granthams';
        if (type === 'philosophy') return 'philosophy';
        return 'others';
    };

    const playToBoard = async (card, category) => {
        const team = gameState.currentTurn;
        const newHand = gameState.teams[team].hand.filter(c => c.id !== card.id);
        const currentPlaced = gameState.teams[team].placed[category] || [];
        const newPlaced = [...currentPlaced, card];

        const updates = {
            [`teams.${team}.hand`]: newHand,
            [`teams.${team}.placed.${category}`]: newPlaced,
            phase: 'end',
            log: [`${team} placed ${card.name}.`, ...gameState.log.slice(0, 10)]
        };

        // Check Rewards
        const rewards = gameState.teams[team].rewards || [];
        const rewardUpdates = checkRewards(category, newPlaced, rewards);
        if (rewardUpdates) {
            updates[`teams.${team}.rewards`] = [...rewards, rewardUpdates.reward];
            alert(`🏆 Reward Unlocked: ${rewardUpdates.reward.name} (+${rewardUpdates.reward.value} Coins)`);
            updates.log = [`${team} earned ${rewardUpdates.reward.name}!`, ...updates.log];
        }

        await updateDoc(doc(db, 'game_states', 'divine_spades'), updates);

        checkWin(team, { ...gameState.teams[team].placed, [category]: newPlaced });
        setSelectedCard(null);
    };

    const checkRewards = (category, placed, existingRewards) => {
        const REWARD_defs = {
            'azhwars': { threshold: 3, id: 'rew_azhwar', name: 'Alwar Arul', value: 150 },
            'acharyas': { threshold: 3, id: 'rew_acharya', name: 'Acharya Anugraham', value: 100 },
            'prabandhams': { threshold: 2, id: 'rew_prabandham', name: 'Tamil Veda', value: 75 },
            'divya_desams': { threshold: 4, id: 'rew_dd', name: 'Pilgrim', value: 50 },
            // Pasurams handling logic is different, keeping it simple for sets now
        };

        const rule = REWARD_defs[category];
        if (!rule) return null;

        if (placed.length >= rule.threshold) {
            const alreadyEarned = existingRewards.find(r => r.id === rule.id);
            if (!alreadyEarned) {
                return { reward: rule };
            }
        }
        return null;
    };

    const checkWin = (team, placedState) => {
        // Implement Win Conditions
        // 3 Azhwars, 3 Acharyas, 2 Prabandhams, 4 Divya Desams, 250 Pasurams, 1 Grantham, 1 Philosophy
        const conditions = [
            (placedState.azhwars?.length || 0) >= WIN_CONDITIONS.azhwars,
            (placedState.acharyas?.length || 0) >= WIN_CONDITIONS.acharyas,
            (placedState.prabandhams?.length || 0) >= WIN_CONDITIONS.prabandhams,
            (placedState.divya_desams?.length || 0) >= WIN_CONDITIONS.divya_desams,
            (placedState.pasurams || 0) >= WIN_CONDITIONS.pasurams,
            (placedState.granthams?.length || 0) >= WIN_CONDITIONS.granthams,
            (placedState.philosophy?.length || 0) >= WIN_CONDITIONS.philosophy
        ];

        const fulfilledCount = conditions.filter(c => c).length;
        const requiredCount = conditions.length;

        // Check for Legendary Card
        const hasLegendary = placedState.legendary?.length > 0;

        // If all conditions met, OR (Legendary used AND all but one met)
        if (fulfilledCount === requiredCount || (hasLegendary && fulfilledCount >= requiredCount - 1)) {
            updateDoc(doc(db, 'game_states', 'divine_spades'), {
                winner: team,
                log: [`GAME OVER! ${team} WINS!`, ...gameState.log]
            });
        }
    };

    const endTurn = async () => {
        if (gameState.currentTurn !== myTeam) return;

        const nextTeam = gameState.currentTurn === 'teamA' ? 'teamB' : 'teamA';
        await updateDoc(doc(db, 'game_states', 'divine_spades'), {
            currentTurn: nextTeam,
            phase: 'draw',
            log: [`Turn passed to ${nextTeam}.`, ...gameState.log.slice(0, 10)]
        });
        setShowHand(false); // Hide hand for next player
    };

    // Ayudham Interaction Handlers
    const handleBoardCardClick = async (targetTeam, category, cardIndex, card) => {
        const currentTeam = gameState.currentTurn;

        if (actionState === 'stealing') {
            if (targetTeam === currentTeam) { alert("Can't steal your own card!"); return; }
            if (isProtected(targetTeam, card.id)) { alert("Card is Protected!"); return; }
            if (isSectionCompleted(targetTeam, category)) { alert("Cannot steal from a completed section!"); return; }

            // Execute Steal
            // Remove from target, Add to current
            const targetPlaced = [...gameState.teams[targetTeam].placed[category]];
            const stolenCard = targetPlaced.splice(cardIndex, 1)[0];
            const myPlaced = [...gameState.teams[currentTeam].placed[category], stolenCard];

            // Remove Ayudham from hand
            const newHand = gameState.teams[currentTeam].hand.filter(c => c.id !== selectedCard.id);

            await updateDoc(doc(db, 'game_states', 'divine_spades'), {
                [`teams.${targetTeam}.placed.${category}`]: targetPlaced,
                [`teams.${currentTeam}.placed.${category}`]: myPlaced,
                [`teams.${currentTeam}.hand`]: newHand,
                phase: 'end',
                log: [`${currentTeam} STOLE ${stolenCard.name} from ${targetTeam}!`, ...gameState.log]
            });
            resetAction();
        }
        else if (actionState === 'removing') {
            if (targetTeam === currentTeam) { alert("Don't remove your own card!"); return; }
            if (isProtected(targetTeam, card.id)) { alert("Card is Protected!"); return; }
            if (isSectionCompleted(targetTeam, category)) { alert("Cannot remove from a completed section!"); return; }

            const targetPlaced = [...gameState.teams[targetTeam].placed[category]];
            const removedCard = targetPlaced.splice(cardIndex, 1)[0];
            // Discard
            // Need a discard pile in state? I defined discardPitch
            // Let's add it.

            const newHand = gameState.teams[currentTeam].hand.filter(c => c.id !== selectedCard.id);

            await updateDoc(doc(db, 'game_states', 'divine_spades'), {
                [`teams.${targetTeam}.placed.${category}`]: targetPlaced,
                [`teams.${currentTeam}.hand`]: newHand,
                // discardPitch: arrayUnion(removedCard) (Using simple spread for now if I read it)
                phase: 'end',
                log: [`${currentTeam} REMOVED ${removedCard.name} from ${targetTeam}!`, ...gameState.log]
            });
            resetAction();
        }
        else if (actionState === 'protecting') {
            if (targetTeam !== currentTeam) { alert("Can only protect your own cards!"); return; }
            // Protecting implies putting a shield, safe to do even if completed (extra safety)

            // Add to protected list
            const currentProtected = gameState.teams[currentTeam].protectedCards || [];
            const newProtected = [...currentProtected, card.id];

            const newHand = gameState.teams[currentTeam].hand.filter(c => c.id !== selectedCard.id);

            await updateDoc(doc(db, 'game_states', 'divine_spades'), {
                [`teams.${currentTeam}.protectedCards`]: newProtected,
                [`teams.${currentTeam}.hand`]: newHand,
                phase: 'end',
                log: [`${currentTeam} PROTECTED ${card.name}.`, ...gameState.log]
            });
            resetAction();
        }
    };

    const isSectionCompleted = (team, category) => {
        // Check if the team has earned a reward for this category
        // OR check strictly based on count if rewards logic isn't fully retroactive
        const rewards = gameState.teams[team].rewards || [];
        const rewardIdMap = {
            'azhwars': 'rew_azhwar',
            'acharyas': 'rew_acharya',
            'prabandhams': 'rew_prabandham',
            'divya_desams': 'rew_dd'
        };
        const rId = rewardIdMap[category];
        if (rId && rewards.find(r => r.id === rId)) return true;

        // Fallback checks just in case
        if (category === 'azhwars' && gameState.teams[team].placed.azhwars?.length >= WIN_CONDITIONS.azhwars) return true;
        if (category === 'acharyas' && gameState.teams[team].placed.acharyas?.length >= WIN_CONDITIONS.acharyas) return true;

        return false;
    };

    const isProtected = (team, cardId) => {
        return gameState.teams[team].protectedCards?.includes(cardId);
    };

    const resetAction = () => {
        setSelectedCard(null);
        setActionState(null);
    };

    if (!gameState) return <div className="container p-4">Loading... {canControl && <button onClick={initializeGame}>Initialize</button>}</div>;

    return (
        <div className="container" style={{ paddingTop: '1rem', paddingBottom: '100px', maxWidth: '100vw', overflowX: 'hidden' }}>
            {/* Header */}
            <div className="glass-panel" style={{ marginBottom: '1rem', padding: '0.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ fontFamily: 'var(--font-titles)', margin: 0 }}>Divine Spades ♠️</h2>
                <div>
                    Turn: <span style={{ color: '#c5a059', fontWeight: 'bold' }}>{gameState.teams[gameState.currentTurn].name}</span>
                    ({gameState.phase === 'draw' ? 'Draw a Card' : 'Play or Pass'})
                </div>
                {canControl && <button className="btn-secondary" style={{ fontSize: '0.7rem' }} onClick={initializeGame}>Reset Game</button>}
            </div>

            {gameState.winner && (
                <div style={{ background: '#ffd700', color: 'black', padding: '2rem', textAlign: 'center', borderRadius: '10px', marginBottom: '1rem' }}>
                    <h1>🏆 {gameState.winner} WINS! 🏆</h1>
                </div>
            )}

            {/* Game Board */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                {/* Team Boards */}
                {['teamA', 'teamB'].map(teamKey => {
                    const team = gameState.teams[teamKey];
                    const isTurn = gameState.currentTurn === teamKey;
                    return (
                        <div key={teamKey} style={{
                            border: isTurn ? '2px solid #c5a059' : '1px solid #4a3c28',
                            borderRadius: '10px',
                            padding: '0.5rem',
                            background: 'rgba(0,0,0,0.3)'
                        }}>
                            <h3 style={{ color: '#c5a059', textAlign: 'center' }}>{team.name}</h3>
                            <div style={{ textAlign: 'center', fontSize: '0.8rem', marginBottom: '0.5rem' }}>
                                Pasurams: {team.placed.pasurams} / 250
                                <div style={{ display: 'flex', gap: '5px', justifyContent: 'center', marginTop: '5px' }}>
                                    {team.rewards?.map(r => (
                                        <span key={r.id} title={r.name} style={{ fontSize: '1.2rem' }}>🏆</span>
                                    ))}
                                </div>
                            </div>

                            {/* Placed Cards Areas */}
                            {['azhwars', 'acharyas', 'prabandhams', 'divya_desams', 'granthams', 'philosophy', 'legendary'].map(cat => (
                                <div key={cat} style={{ marginBottom: '0.5rem' }}>
                                    <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', opacity: 0.7 }}>{cat.replace('_', ' ')}</div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', minHeight: '30px' }}>
                                        {team.placed[cat] && team.placed[cat].map((card, idx) => (
                                            <div
                                                key={card.id}
                                                onClick={() => actionState && handleBoardCardClick(teamKey, cat, idx, card)}
                                                style={{
                                                    width: '40px', height: '50px',
                                                    background: isProtected(teamKey, card.id) ? '#4caf50' : (cat === 'legendary' ? '#ff69b4' : '#f5deb3'),
                                                    color: 'black',
                                                    fontSize: '0.6rem',
                                                    display: 'flex', justifyContent: 'center', alignItems: 'center', textAlign: 'center',
                                                    borderRadius: '4px',
                                                    cursor: actionState ? 'crosshair' : 'default',
                                                    border: isProtected(teamKey, card.id) ? '2px solid gold' : '1px solid #ccc'
                                                }}
                                                title={card.name}
                                            >
                                                {card.name.substring(0, 3)}
                                            </div>
                                        ))}
                                        {team.placed[cat].length === 0 && <div style={{ fontSize: '0.6rem', color: '#666', fontStyle: 'italic' }}>Empty</div>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    );
                })}
            </div>

            {/* Current Player Controls */}
            <div style={{ marginTop: '1rem', padding: '1rem', background: 'rgba(0,0,0,0.5)', borderRadius: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>


                    {/* Only show controls if it is MY turn */}
                    {myTeam === gameState.currentTurn && (
                        <>
                            {gameState.phase === 'draw' && (
                                <span style={{ marginLeft: '10px', fontSize: '0.9rem', fontStyle: 'italic' }}>Drawing card...</span>
                            )}
                            {gameState.phase === 'action' && (
                                <span style={{ marginLeft: '10px', fontSize: '0.9rem', color: '#aaa' }}>Select a card from hand to play.</span>
                            )}
                            {gameState.phase === 'end' && (
                                <button className="btn-secondary" onClick={endTurn} style={{ marginLeft: '10px' }}>End Turn</button>
                            )}
                        </>
                    )}
                    {!myTeam && <span style={{ marginLeft: '10px', color: '#aaa' }}>(Spectator View)</span>}
                </div>

                {/* Only show hand toggle if I am part of a team */}
                {myTeam && (
                    <button className="btn-secondary" onClick={() => setShowHand(!showHand)}>
                        {showHand ? 'Hide Hand' : 'Show Hand'}
                    </button>
                )}
            </div>

            {/* Hand - Only show MY team's hand */}
            {showHand && myTeam && gameState.teams[myTeam] && (
                <div style={{ display: 'flex', overflowX: 'auto', gap: '10px', paddingBottom: '10px' }}>
                    {[...gameState.teams[myTeam].hand].reverse().map(card => (
                        <div
                            key={card.id}
                            onClick={() => gameState.currentTurn === myTeam && gameState.phase === 'action' && handlePlayCard(card)}
                            style={{
                                minWidth: '110px', width: '110px', height: '160px',
                                background: 'var(--color-parchment)',
                                color: 'var(--color-ink-dark)',
                                borderRadius: '12px',
                                padding: '8px',
                                display: 'flex', flexDirection: 'column',
                                cursor: gameState.currentTurn === myTeam ? 'pointer' : 'not-allowed',
                                opacity: gameState.currentTurn === myTeam ? 1 : 0.7,
                                border: selectedCard?.id === card.id ? '3px solid #c5a059' : '1px solid #8b6c42',
                                transform: selectedCard?.id === card.id ? 'translateY(-15px) scale(1.05)' : 'none',
                                boxShadow: selectedCard?.id === card.id ? '0 10px 20px rgba(0,0,0,0.4)' : '0 4px 6px rgba(0,0,0,0.3)',
                                backgroundImage: getCardBackground(card.type),
                                transition: 'all 0.2s ease-in-out',
                                position: 'relative'
                            }}
                        >
                            <div style={{
                                fontSize: '0.65rem',
                                fontWeight: 'bold',
                                textTransform: 'uppercase',
                                borderBottom: '1px solid rgba(0,0,0,0.1)',
                                paddingBottom: '4px',
                                marginBottom: '8px',
                                display: 'flex',
                                justifyContent: 'space-between'
                            }}>
                                <span>{card.type === 'ayudham' ? '⚔' : '🎴'}</span>
                                <span>{card.type.substring(0, 8)}</span>
                            </div>
                            <div style={{
                                fontSize: '0.85rem',
                                textAlign: 'center',
                                margin: 'auto 0',
                                fontWeight: 'bold',
                                lineHeight: '1.2',
                                wordWrap: 'break-word'
                            }}>
                                {card.name}
                            </div>

                            {card.value && <div style={{ marginTop: 'auto', fontSize: '1rem', fontWeight: 'bold', textAlign: 'center', background: 'rgba(255,255,255,0.6)', borderRadius: '20px', padding: '2px 0' }}>+{card.value}</div>}
                            {card.subtype && <div style={{ marginTop: 'auto', fontSize: '0.7rem', color: '#b71c1c', textAlign: 'center', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px' }}>{card.subtype}</div>}
                            {card.region && <div style={{ marginTop: 'auto', fontSize: '0.7rem', color: '#555', textAlign: 'center', fontStyle: 'italic' }}>{card.region}</div>}
                        </div>
                    ))}
                </div>
            )}
            {actionState && <div style={{ color: '#ff6b6b', marginTop: '10px' }}>⚠ SELECT A TARGET ON THE BOARD TO {actionState.toUpperCase()}</div>}

            {/* Log */}
            <div style={{ marginTop: '1rem', maxHeight: '100px', overflowY: 'auto', background: 'rgba(0,0,0,0.5)', padding: '5px', borderRadius: '5px', fontSize: '0.8rem', color: '#ccc' }}>
                {gameState.log?.map((entry, i) => <div key={i}>{entry}</div>)}
            </div>
        </div>
    );
}

function getCardBackground(type) {
    // Parchment gradients
    switch (type) {
        case 'azhwar': return 'linear-gradient(to bottom right, #fff8e1, #ffecb3)'; // Gold-ish
        case 'acharya': return 'linear-gradient(to bottom right, #f5f5f5, #e0e0e0)'; // Silver-ish
        case 'prabandham': return 'linear-gradient(to bottom right, #e0f7fa, #b2ebf2)'; // Blue-ish
        case 'divya_desam': return 'linear-gradient(to bottom right, #e8f5e9, #c8e6c9)'; // Green-ish
        case 'ayudham': return 'linear-gradient(to bottom right, #ffebee, #ffcdd2)'; // Red-ish
        case 'legendary': return 'linear-gradient(to bottom right, #f3e5f5, #e1bee7)'; // Purple
        case 'pasuram': return 'linear-gradient(to bottom right, #fff3e0, #ffe0b2)'; // Orange
        default: return 'var(--color-parchment)';
    }
}
