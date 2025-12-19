import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { doc, getDoc, updateDoc, setDoc, onSnapshot, runTransaction, collection } from 'firebase/firestore';

export default function TempleDetailsModal({ temple, onClose, userProfile, team }) {
    const [activeTab, setActiveTab] = useState('info');
    const [hintLang, setHintLang] = useState('en');
    const [answer, setAnswer] = useState('');
    const [answerStatus, setAnswerStatus] = useState(null); // success, error
    const [submissionState, setSubmissionState] = useState('input'); // 'input', 'success', 'late'
    // const [hints, setHints] = useState({}); // Removed state, using temple.hints directly

    // Game Logic State
    const [progress, setProgress] = useState(null);
    const [loadingProgress, setLoadingProgress] = useState(false);
    const [lockoutTimer, setLockoutTimer] = useState(0);
    const [clueCooldown, setClueCooldown] = useState(0);
    const [teamMessage, setTeamMessage] = useState(null); // Team Notifications
    const [globalMessage, setGlobalMessage] = useState(null); // Global Notifications
    const [huntTimer, setHuntTimer] = useState(null); // Temple Timer

    const [earnedReward, setEarnedReward] = useState(null); // For Success UI

    // SUPER KEYS (Hidden in specific temples)
    const SUPER_KEY_LOCATIONS = [9, 21, 33];

    // AYUDHAM ARSENAL (Randomly awarded for Clean Solves)
    const AYUDHAM_LIST = [
        { id: 'shanku', name: 'Shanku (Conch)', type: 'ayudham' },
        { id: 'chakra', name: 'Chakra (Discus)', type: 'ayudham' },
        { id: 'gada', name: 'Gadha (Mace)', type: 'ayudham' },
        { id: 'nandaka', name: 'Nandaka (Sword)', type: 'ayudham' }
    ];

    // Admin Bypass Progress (Derived)
    const currentProgress = progress || (userProfile?.role === 'admin' ? { cluesRevealed: 999, completed: false, wrongAttempts: 0 } : null);

    // Live Temple Data (to handle Admin updates real-time)
    const [liveTemple, setLiveTemple] = useState(null);
    const currentTemple = liveTemple ? { ...temple, ...liveTemple } : temple;

    // Listen for Global Events & Updates
    useEffect(() => {
        if (!temple.id) return;
        const unsub = onSnapshot(doc(db, 'temples', temple.id), (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data();
                setLiveTemple(data); // Sync live data

                // 1. Notification Toast Logic
                if (data.lastEvent && data.lastEvent.timestamp > Date.now() - 5000) {
                    if (data.lastEvent.user !== userProfile.displayName) {
                        setGlobalMessage(data.lastEvent);
                        setTimeout(() => setGlobalMessage(null), 4000);
                    }
                }

                // 2. LIVE LOST STATE
                if (data.status === 'completed') {
                    if (data.winnerTeamId && data.winnerTeamId !== userProfile.teamId) {
                        if (submissionState !== 'success') {
                            setSubmissionState('late');
                            setHuntTimer(null);
                        }
                    } else if (progress && !progress.completed) {
                        if (submissionState !== 'success') {
                            setSubmissionState('late');
                            setHuntTimer(null);
                        }
                    }
                }
            }
        });
        return () => unsub();
    }, [temple.id, userProfile.displayName, progress, submissionState]);

    // Initial Load of Progress
    useEffect(() => {
        if (!userProfile?.teamId || !temple.id) return;

        const progId = `${temple.id}_${userProfile.teamId}`;
        const progRef = doc(db, 'temple_progress', progId);

        const unsub = onSnapshot(progRef, (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data();
                setProgress(data);

                // DATA HEALING
                if (!data.teamId || !data.templeId) {
                    updateDoc(progRef, {
                        teamId: userProfile.teamId,
                        templeId: temple.id
                    }).catch(console.error);
                }

                if (data.lastEvent && data.lastEvent.timestamp > Date.now() - 5000) {
                    if (data.lastEvent.user !== userProfile.displayName) {
                        setTeamMessage(data.lastEvent);
                        setTimeout(() => setTeamMessage(null), 4000);
                    }
                }
            } else {
                setDoc(progRef, {
                    teamId: userProfile.teamId,
                    templeId: temple.id,
                    cluesRevealed: 0,
                    lastClueRevealedAt: 0,
                    wrongAttempts: 0,
                    lockoutUntil: 0,
                    completed: false
                });
            }
        });

        return () => unsub();
    }, [userProfile, temple.id]);

    // Fetch Team Data
    const [teamData, setTeamData] = useState(team);
    useEffect(() => {
        if (team) {
            setTeamData(team);
            return;
        }
        if (!userProfile?.teamId) return;

        const unsub = onSnapshot(doc(db, 'teams', userProfile.teamId), (snap) => {
            if (snap.exists()) setTeamData({ id: snap.id, ...snap.data() });
        });
        return () => unsub();
    }, [team, userProfile?.teamId]);

    // Timer Tick
    useEffect(() => {
        const timer = setInterval(() => {
            const now = Date.now();

            if (progress?.lockoutUntil && progress.lockoutUntil > now) {
                setLockoutTimer(Math.ceil((progress.lockoutUntil - now) / 1000));
            } else {
                setLockoutTimer(0);
            }

            if (progress?.cluesRevealed === 1 && progress?.lastClueRevealedAt) {
                const canRevealNextAt = progress.lastClueRevealedAt + (5 * 60 * 1000);
                if (canRevealNextAt > now) {
                    setClueCooldown(Math.ceil((canRevealNextAt - now) / 1000));
                } else {
                    setClueCooldown(0);
                }
            } else {
                setClueCooldown(0);
            }

            // Hunt Timer (Strictly from Live Temple Data)
            if (currentTemple.huntStartedAt && !progress?.completed && submissionState !== 'success' && submissionState !== 'late') {
                const limitMins = currentTemple.timeLimit || 45; // Default if missing

                const hasShanku = teamData?.ayudhamsCollected?.some(a => a.includes('Shanku'));
                const extendedLimit = hasShanku ? limitMins + 5 : limitMins;

                const endTime = currentTemple.huntStartedAt + (extendedLimit * 60 * 1000);
                const remaining = endTime - now;

                if (remaining > 0) {
                    setHuntTimer(Math.ceil(remaining / 1000));
                } else if (huntTimer !== 0) {
                    setHuntTimer(0);
                    setSubmissionState('timeUp');
                }
            } else {
                setHuntTimer(null);
            }

        }, 1000);

        return () => clearInterval(timer);
    }, [progress, currentTemple.timeLimit, currentTemple.huntStartedAt, huntTimer, teamData, submissionState, currentTemple]);

    // ACTION: Buy Key
    const buyKey = async () => {
        if (!teamData) return;

        const now = Date.now();
        const start = currentTemple.huntStartedAt || 0;
        if (now < start + (10 * 60 * 1000)) {
            const waitSecs = Math.ceil((start + (10 * 60 * 1000) - now) / 1000);
            alert(`Too early! Key store opens in ${Math.floor(waitSecs / 60)}m ${waitSecs % 60}s.`);
            return;
        }

        const hasNandaka = teamData.ayudhamsCollected?.some(a => a.includes('Nandaka'));
        const keyCost = hasNandaka ? 50 : 100;

        if ((teamData.coins || 0) < keyCost) {
            alert(`Insufficient Funds! You need ${keyCost} Coins.`);
            return;
        }

        const sectorId = currentTemple.day || 1;
        const purchasedInSector = teamData.purchasedKeysPerSector?.[sectorId] || 0;
        if (purchasedInSector >= 1) {
            alert("Quota Exceeded! You can only buy 1 Key per Sector.");
            return;
        }

        if (!window.confirm("Buy Key?")) return;

        try {
            await runTransaction(db, async (transaction) => {
                const teamRef = doc(db, 'teams', userProfile.teamId);
                const progRef = doc(db, 'temple_progress', `${temple.id}_${userProfile.teamId}`);

                const tDoc = await transaction.get(teamRef);
                if (!tDoc.exists()) throw "Team not found";
                const tData = tDoc.data();

                const txHasNandaka = tData.ayudhamsCollected?.some(a => a.includes('Nandaka'));
                const txCost = txHasNandaka ? 50 : 100;

                if (tData.coins < txCost) throw "Insufficient Coins";
                if ((tData.purchasedKeysPerSector?.[sectorId] || 0) >= 1) throw "Sector Quota Full";

                const newPurchasedMap = { ...(tData.purchasedKeysPerSector || {}) };
                newPurchasedMap[sectorId] = (newPurchasedMap[sectorId] || 0) + 1;

                transaction.update(teamRef, {
                    coins: tData.coins - txCost,
                    keys: (tData.keys || 0) + 1,
                    purchasedKeysPerSector: newPurchasedMap
                });

                transaction.update(progRef, {
                    completed: true,
                    method: 'purchased',
                    purchasedBy: userProfile.displayName,
                    completedAt: Date.now()
                });

                transaction.set(doc(collection(db, 'audit_logs')), {
                    type: 'KEY_PURCHASE',
                    teamId: userProfile.teamId,
                    user: userProfile.displayName,
                    templeId: temple.id,
                    cost: txCost,
                    timestamp: Date.now()
                });
            });
            alert("Key Purchased!");
            onClose();
        } catch (e) {
            alert("Failed: " + e);
        }
    };

    // ACTION: Buy Clue
    const buyClue = async (hintNum, cost) => {
        if (!teamData) return;
        if (hintNum === 1 && progress?.hint1Purchased) return;
        if (hintNum === 2 && progress?.hint2Purchased) return;
        if ((teamData.coins || 0) < cost) {
            alert("Not enough coins!");
            return;
        }

        const updates = {};
        if (hintNum === 1) updates.hint1Purchased = true;
        if (hintNum === 2) updates.hint2Purchased = true;

        const currentLevel = progress?.cluesRevealed || 0;
        if (hintNum > currentLevel) updates.cluesRevealed = hintNum;
        updates.lastClueRevealedAt = Date.now();

        try {
            await runTransaction(db, async (transaction) => {
                const teamRef = doc(db, 'teams', userProfile.teamId);
                const progRef = doc(db, 'temple_progress', `${temple.id}_${userProfile.teamId}`);
                const tDoc = await transaction.get(teamRef);
                if (tDoc.data().coins < cost) throw "Insufficient Coins";
                transaction.update(teamRef, { coins: tDoc.data().coins - cost });
                transaction.update(progRef, updates);
            });
        } catch (err) {
            alert("Purchase failed: " + err);
        }
    };

    const smashLockout = async () => {
        try {
            await updateDoc(doc(db, 'temple_progress', `${temple.id}_${userProfile.teamId}`), {
                lockoutUntil: 0,
                lockoutLevel: 0
            });
            setLockoutTimer(0);
            alert("💥 GADHA POWER! Lockout Smashed!");
        } catch (e) { alert("Failed: " + e); }
    };

    const useChakra = () => {
        const fullAnswer = currentTemple.answer || "";
        if (fullAnswer.length < 3) { alert("Answer too short!"); return; }
        const mid = Math.floor(fullAnswer.length / 2);
        const vision = `${fullAnswer[0]}...${fullAnswer[mid]}...${fullAnswer[fullAnswer.length - 1]}`;
        alert(`🔮 CHAKRA VISION REVEALS: \n\n ${vision.toUpperCase()}`);
    };

    const submitAnswer = async (e) => {
        e.preventDefault();
        if (lockoutTimer > 0) return;

        const validAnswer = currentTemple.answer || "om namo narayanaya";
        const isCorrect = answer.toLowerCase().trim() === validAnswer.toLowerCase();
        const progRef = doc(db, 'temple_progress', `${temple.id}_${userProfile.teamId}`);

        try {
            await runTransaction(db, async (transaction) => {
                const sfDoc = await transaction.get(progRef);
                if (!sfDoc.exists()) throw "Error";
                const data = sfDoc.data();
                if (data.completed) return;
                if (data.lockoutUntil && data.lockoutUntil > Date.now()) throw "Locked out";

                let teamDoc = null;
                if (isCorrect && userProfile.teamId) {
                    teamDoc = await transaction.get(doc(db, 'teams', userProfile.teamId));
                }

                const globalTempleRef = doc(db, 'temples', temple.id);
                const globalTempleDoc = await transaction.get(globalTempleRef);
                const isFirstToSolve = globalTempleDoc.data().status !== 'completed';

                const eventData = {
                    type: isCorrect ? 'solved' : 'wrong',
                    user: userProfile.displayName,
                    timestamp: Date.now()
                };

                const auditRef = doc(collection(db, 'audit_logs'));
                transaction.set(auditRef, {
                    templeId: temple.id,
                    teamId: userProfile.teamId,
                    userDisplayName: userProfile.displayName,
                    answer: answer,
                    isCorrect: isCorrect,
                    isFirstToSolve: isCorrect ? isFirstToSolve : false,
                    timestamp: Date.now()
                });

                if (isCorrect) {
                    let bonusCoins = 50;
                    let keysToAdd = 1;
                    let earnedAyudham = null;
                    let earnedSuperKey = false;
                    let speedsterBonus = false;
                    let streakBonus = false;

                    if (SUPER_KEY_LOCATIONS.includes(currentTemple.order)) {
                        earnedSuperKey = true;
                        keysToAdd = 2;
                        bonusCoins += 50;
                    }

                    if (!data.hint1Purchased && !data.hint2Purchased) {
                        const randomIndex = Math.floor(Math.random() * AYUDHAM_LIST.length);
                        earnedAyudham = AYUDHAM_LIST[randomIndex].name;
                        bonusCoins += 200;
                    }

                    const startTime = currentTemple.huntStartedAt || 0;
                    if (startTime > 0 && (Date.now() - startTime <= 5 * 60 * 1000)) {
                        speedsterBonus = true;
                        bonusCoins += 50;
                    }

                    let newStreak = 1;
                    if (teamDoc && teamDoc.exists()) {
                        const tData = teamDoc.data();
                        newStreak = (tData.winStreak || 0) + 1;
                        if (newStreak % 3 === 0) {
                            streakBonus = true;
                            bonusCoins += 100;
                        }
                    }

                    if (teamDoc && teamDoc.exists()) {
                        const tData = teamDoc.data();
                        const updates = {
                            coins: (tData.coins || 0) + bonusCoins,
                            keys: (tData.keys || 0) + keysToAdd,
                            winStreak: newStreak,
                            superKeysCount: earnedSuperKey ? (tData.superKeysCount || 0) + 1 : (tData.superKeysCount || 0)
                        };
                        if (earnedAyudham) updates.ayudhamsCollected = [...(tData.ayudhamsCollected || []), earnedAyudham];
                        transaction.update(doc(db, 'teams', userProfile.teamId), updates);
                    }

                    transaction.update(progRef, {
                        completed: true,
                        keyEarned: true,
                        keyCount: keysToAdd,
                        ayudhamEarned: earnedAyudham,
                        superKeyEarned: earnedSuperKey,
                        solvedBy: userProfile.displayName,
                        lastEvent: eventData,
                        wrongAttempts: 0,
                        completedAt: Date.now()
                    });

                    if (currentTemple.day !== 0) {
                        transaction.update(globalTempleRef, {
                            status: 'completed',
                            winnerTeamId: userProfile.teamId,
                            winnerTeamName: (teamDoc && teamDoc.exists()) ? teamDoc.data().name : 'Unknown Team',
                            completedAt: Date.now(),
                            lastEvent: eventData
                        });
                    } else {
                        // Demo Mode: Don't lock the temple, allow others to play
                        transaction.update(globalTempleRef, {
                            lastEvent: eventData
                        });
                    }

                } else {
                    const newWrongAttempts = (data.wrongAttempts || 0) + 1;
                    let updates = { wrongAttempts: newWrongAttempts, lastEvent: eventData };
                    if (newWrongAttempts % 3 === 0) {
                        const isSecondLockout = newWrongAttempts >= 6;
                        updates.lockoutUntil = Date.now() + ((isSecondLockout ? 10 : 5) * 60 * 1000);
                        updates.lockoutLevel = isSecondLockout ? 2 : 1;
                    }
                    transaction.update(progRef, updates);
                    transaction.update(globalTempleRef, { lastEvent: eventData });
                }
            });

            if (isCorrect) setSubmissionState('success');
            else setAnswerStatus('error');

        } catch (err) {
            console.log(err);
            setSubmissionState(err.toString().includes("TOO LATE") ? 'late' : submissionState);
            if (err.toString().includes("Locked out")) alert("Locked out!");
        }
    };

    const resizeImage = (file) => {
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = (event) => {
                const img = new Image();
                img.src = event.target.result;
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    const MAX_WIDTH = 500;
                    const scaleSize = MAX_WIDTH / img.width;
                    canvas.width = MAX_WIDTH;
                    canvas.height = img.height * scaleSize;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    resolve(canvas.toDataURL('image/jpeg', 0.7)); // Compress to 70% quality
                };
            };
        });
    };

    const handlePhotoUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (!window.confirm("Upload this photo for verification?")) return;

        try {
            setLoadingProgress(true);
            const base64 = await resizeImage(file);
            const progRef = doc(db, 'temple_progress', `${temple.id}_${userProfile.teamId}`);

            await setDoc(progRef, {
                teamId: userProfile.teamId,
                templeId: temple.id,
                uploadedImage: base64,
                status: 'review',
                uploadedAt: Date.now()
            }, { merge: true });

            alert("Photo uploaded! Waiting for verification.");
            setSubmissionState('review'); // Local state update
        } catch (err) {
            console.error(err);
            alert("Upload failed.");
        } finally {
            setLoadingProgress(false);
        }
    };

    const renderFeedbackView = () => {
        if (submissionState === 'success' || currentProgress?.completed) {
            // PHOTO CHALLENGE SUCCESS
            if (currentTemple.isPhotoChallenge) {
                return (
                    <div style={{ textAlign: 'center', padding: '1.5rem', background: '#e8f5e9', borderRadius: '12px', border: '1px solid #2e7d32' }}>
                        <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🎉</div>
                        <h3 style={{ color: '#2e7d32', marginTop: 0 }}>Verified!</h3>
                        <div style={{ background: '#fff', padding: '15px', borderRadius: '8px', border: '2px dashed #2e7d32', margin: '1rem 0' }}>
                            <p style={{ fontWeight: 'bold', color: '#1b5e20', fontSize: '1.2rem', marginBottom: '5px' }}>SECRET CLUE REVEALED:</p>
                            <p style={{ fontSize: '1.1rem', fontFamily: 'monospace' }}>{currentTemple.photoSuccessMessage || "Proceed to the next location."}</p>
                        </div>
                        <button className="btn-primary" onClick={onClose} style={{ width: '100%', marginTop: '10px' }}>Back to Map</button>
                    </div>
                );
            }

            // STANDARD SUCCESS
            const earnedAyudham = currentProgress?.ayudhamEarned || earnedReward?.ayudham;
            const earnedSuperKey = currentProgress?.superKeyEarned || earnedReward?.superKey;
            const displayKeys = earnedSuperKey ? 2 : 1;
            const displayCoins = earnedAyudham ? 300 : (earnedSuperKey ? 100 : 50);

            return (
                <div style={{ textAlign: 'center', padding: '1.5rem', background: '#e8f5e9', borderRadius: '12px', border: '1px solid #2e7d32' }}>
                    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🎉</div>
                    <h3 style={{ color: '#2e7d32', marginTop: 0 }}>Congratulations!</h3>
                    <p style={{ fontWeight: 'bold' }}>Unlocked!</p>
                    <div style={{ margin: '1rem 0', display: 'flex', justifyContent: 'center', gap: '10px' }}>
                        <div style={{ background: '#fff', padding: '5px 10px', borderRadius: '15px' }}>🗝️ +{displayKeys}</div>
                        <div style={{ background: '#fff', padding: '5px 10px', borderRadius: '15px' }}>🪙 +{displayCoins}</div>
                    </div>
                    {earnedAyudham && <p>⚔️ {earnedAyudham}</p>}
                    {earnedSuperKey && <p>🗝️✨ SUPER KEY!</p>}
                    <button className="btn-primary" onClick={onClose} style={{ width: '100%', marginTop: '10px' }}>Back to Map</button>
                </div>
            );
        }
        if (submissionState === 'late' || (currentTemple.status === 'completed' && !currentProgress?.completed)) {
            return (
                <div style={{ textAlign: 'center', padding: '1.5rem', background: '#ffebee', borderRadius: '12px', border: '1px solid #c62828' }}>
                    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🔒</div>
                    <h3>Too Late!</h3>
                    <p>{globalMessage?.user || "Another Team"} won.</p>
                    <button className="btn-secondary" onClick={onClose} style={{ width: '100%' }}>Back</button>
                </div>
            );
        }
        if (submissionState === 'timeUp') {
            return (
                <div style={{ textAlign: 'center', padding: '1.5rem', background: '#fff3e0', borderRadius: '12px', border: '1px solid #e65100' }}>
                    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>⏳</div>
                    <h3>Time's Up!</h3>
                    <button className="btn-secondary" onClick={onClose} style={{ width: '100%' }}>Back</button>
                </div>
            );
        }
        return null; // Render Form
    };

    const formatTime = (sec) => {
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    };

    return (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '10px' }}>
            <div className="glass-panel" style={{
                width: '100%', maxWidth: '500px', maxHeight: '90vh', overflowY: 'auto', position: 'relative', padding: '1.5rem',
                background: 'var(--color-parchment)', color: 'var(--color-ink-dark)', border: '4px double var(--color-ink-dark)', boxShadow: '0 10px 30px rgba(0,0,0,0.7)'
            }}>
                <button className="notranslate" onClick={onClose} style={{ position: 'absolute', right: '10px', top: '10px', background: 'var(--color-ink-dark)', border: '2px solid var(--color-gold)', color: 'var(--color-gold)', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', zIndex: 10 }}>✕</button>

                {huntTimer !== null && (
                    <div style={{
                        position: 'sticky', top: '-1.5rem', margin: '-1.5rem -1.5rem 1rem -1.5rem',
                        padding: '10px', background: huntTimer < 300 ? '#ffebee' : '#f0f4c3',
                        borderBottom: '1px solid #8b6c42', textAlign: 'center',
                        fontWeight: 'bold', color: huntTimer < 300 ? '#c62828' : '#827717',
                        zIndex: 5, fontFamily: 'monospace', fontSize: '1.1rem'
                    }}>
                        ⏳ {formatTime(huntTimer)}
                        {teamData?.ayudhamsCollected?.some(a => a.includes('Shanku')) && (
                            <span style={{ fontSize: '0.8rem', marginLeft: '8px', color: '#1565c0' }}>
                                (+5m 🐚)
                            </span>
                        )}
                    </div>
                )}

                <h2 style={{ textAlign: 'center', fontFamily: 'var(--font-titles)', color: 'var(--color-ink-dark)', marginTop: '0.5rem', borderBottom: '1px dashed #8b6c42', paddingBottom: '10px' }}>{currentTemple.name}</h2>
                <div style={{ textAlign: 'center', color: '#6b5a40', fontSize: '0.9rem', marginBottom: '1.5rem', fontStyle: 'italic' }}>Day {currentTemple.day} - {currentTemple.sector}</div>

                {(globalMessage || teamMessage) && (
                    <div style={{ padding: '8px', borderRadius: '4px', background: '#d4edda', color: '#155724', textAlign: 'center', marginBottom: '10px' }}>
                        {(globalMessage || teamMessage).user} {(globalMessage || teamMessage).type === 'solved' ? 'solved it!' : 'failed!'}
                    </div>
                )}

                {(currentTemple.status === 'locked' && userProfile?.role !== 'admin') ? (
                    <div style={{ textAlign: 'center', padding: '2rem' }}>
                        <h3>🔒 Locked</h3>
                        <p>Unlock previous temples first.</p>
                    </div>
                ) : (
                    <>
                        <div style={{ display: 'flex', gap: '5px', marginBottom: '1.5rem', background: 'rgba(0,0,0,0.05)', padding: '5px', borderRadius: '8px' }}>
                            <button className={activeTab === 'info' ? 'btn-primary' : 'btn-secondary'} onClick={() => setActiveTab('info')} style={{ flex: 1, fontSize: '0.9rem' }}>Info</button>
                            <button className={activeTab === 'dna' ? 'btn-primary' : 'btn-secondary'} onClick={() => setActiveTab('dna')} style={{ flex: 1, fontSize: '0.9rem' }}>Riddle</button>
                        </div>

                        {activeTab === 'info' && (
                            <div style={{ textAlign: 'left', lineHeight: '1.6' }}>
                                <div style={{ background: 'rgba(255,255,255,0.5)', padding: '1rem', borderRadius: '8px', border: '1px solid #d4c5a0' }}>
                                    <p><strong>Divya Desam:</strong> {currentTemple.dd_name}</p>
                                    <p><strong>Perumal:</strong> {currentTemple.perumal}</p>
                                    <p><strong>Thayar:</strong> {currentTemple.thayar}</p>
                                    <p><strong>Teertham:</strong> {currentTemple.teertham}</p>
                                    <p><strong>Vimanam:</strong> {currentTemple.vimanam}</p>
                                    <div style={{ marginTop: '1rem', borderTop: '1px solid #d4c5a0', paddingTop: '10px' }}>
                                        <strong>Sthala Puranam:</strong>
                                        <p style={{ fontStyle: 'italic', marginTop: '0.5rem', fontSize: '0.95rem' }}>{currentTemple.sthalapuranam}</p>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'dna' && currentProgress && (
                            <div>
                                {renderFeedbackView() ? renderFeedbackView() : (
                                    <>
                                        <div style={{ textAlign: 'right', marginBottom: '10px', fontSize: '0.9rem', fontWeight: 'bold' }}>
                                            🪙 {team?.coins || 0} | ⚡ {userProfile.superPowerCharges || 0}
                                        </div>

                                        {/* --- MAIN CLUE (The Riddle) --- */}
                                        <div style={{ marginBottom: '1rem', background: '#fff3e0', padding: '1rem', borderRadius: '8px', border: '1px solid #ffe0b2' }}>

                                            {/* LANGUAGE TOGGLE */}
                                            <div style={{ display: 'flex', justifyContent: 'center', gap: '5px', marginBottom: '10px' }}>
                                                <button onClick={() => setHintLang('en')} style={{ padding: '4px 10px', fontSize: '0.8rem', borderRadius: '15px', border: '1px solid #e65100', background: hintLang === 'en' ? '#e65100' : 'transparent', color: hintLang === 'en' ? 'white' : '#e65100' }}>English</button>
                                                <button onClick={() => setHintLang('ta')} style={{ padding: '4px 10px', fontSize: '0.8rem', borderRadius: '15px', border: '1px solid #e65100', background: hintLang === 'ta' ? '#e65100' : 'transparent', color: hintLang === 'ta' ? 'white' : '#e65100' }}>Tamil</button>
                                                <button onClick={() => setHintLang('kn')} style={{ padding: '4px 10px', fontSize: '0.8rem', borderRadius: '15px', border: '1px solid #e65100', background: hintLang === 'kn' ? '#e65100' : 'transparent', color: hintLang === 'kn' ? 'white' : '#e65100' }}>Kannada</button>
                                            </div>

                                            <h4 style={{ marginTop: 0, color: '#e65100', textAlign: 'center' }}>📜 The Riddle</h4>

                                            <div style={{ minHeight: '60px', textAlign: 'center' }}>
                                                {hintLang === 'en' && <p style={{ fontStyle: 'italic', fontWeight: 'bold' }}>{currentTemple.clue || "No English Riddle."}</p>}
                                                {hintLang === 'ta' && <p style={{ fontStyle: 'italic', fontWeight: 'bold', fontFamily: 'serif' }}>{currentTemple.clue_ta || "No Tamil Riddle."}</p>}
                                                {hintLang === 'kn' && <p style={{ fontStyle: 'italic', fontWeight: 'bold', fontFamily: 'serif' }}>{currentTemple.clue_kn || "No Kannada Riddle."}</p>}
                                            </div>
                                        </div>




                                        {/* --- HINT 1 --- */}
                                        <div style={{ marginBottom: '1rem', background: '#eaddcf', padding: '1rem', borderRadius: '8px', border: '1px solid #d4c5a0' }}>
                                            <h4 style={{ marginTop: 0 }}>Hint 1</h4>
                                            {currentProgress.hint1Purchased || userProfile?.role === 'admin' ? (
                                                <p style={{ fontStyle: 'italic' }}>{currentTemple.hint_1 || "No hint available."}</p>
                                            ) : (
                                                <button
                                                    className="btn-secondary"
                                                    style={{ width: '100%', background: '#d4c5a0' }}
                                                    onClick={() => buyClue(1, 20)}
                                                >
                                                    Reveal Hint 1 (20 Coins)
                                                </button>
                                            )}
                                        </div>

                                        {/* --- HINT 2 --- */}
                                        <div style={{ marginBottom: '1rem', background: '#eaddcf', padding: '1rem', borderRadius: '8px', border: '1px solid #d4c5a0' }}>
                                            <h4 style={{ marginTop: 0 }}>Hint 2</h4>
                                            {currentProgress.hint2Purchased || userProfile?.role === 'admin' ? (
                                                <div>
                                                    <p style={{ fontStyle: 'italic', marginBottom: '10px' }}>{currentTemple.hint_2 || "No second hint available."}</p>
                                                    {/* Masked Answer Display */}
                                                    {currentTemple.answer && (
                                                        <div style={{
                                                            background: '#fff', padding: '10px', borderRadius: '4px', textAlign: 'center', fontFamily: 'monospace', fontSize: '1.2rem', letterSpacing: '5px', border: '1px dashed #8b6c42'
                                                        }}>
                                                            {(() => {
                                                                const cleanAns = currentTemple.answer.trim();
                                                                if (cleanAns.length <= 2) return cleanAns;
                                                                const first = cleanAns.charAt(0);
                                                                const last = cleanAns.charAt(cleanAns.length - 1);
                                                                const masked = Array(cleanAns.length - 2).fill('_').join('');
                                                                return `${first} ${masked} ${last}`.toUpperCase();
                                                            })()}
                                                        </div>
                                                    )}
                                                </div>
                                            ) : (
                                                <button
                                                    className="btn-secondary"
                                                    style={{ width: '100%', background: '#d4c5a0' }}
                                                    onClick={() => buyClue(2, 30)}
                                                >
                                                    Reveal Hint 2 (30 Coins)
                                                </button>
                                            )}
                                        </div>

                                        {/* --- DIVINE INVENTORY --- */}
                                        {teamData?.ayudhamsCollected?.length > 0 && (
                                            <div style={{ marginBottom: '1rem', padding: '10px', background: '#e3f2fd', borderRadius: '8px', border: '1px solid #90caf9' }}>
                                                <h4 style={{ margin: '0 0 10px 0', color: '#1565c0', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                                    ⚔️ Divine Inventory
                                                </h4>
                                                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>

                                                    {/* ACTIVE POWERS */}
                                                    {/* Gadha: Only show if LOCKED OUT + Have Gadha */}
                                                    {lockoutTimer > 0 && teamData.ayudhamsCollected.some(a => a.includes('Gadha')) && (
                                                        <button
                                                            onClick={smashLockout}
                                                            style={{ padding: '6px 12px', background: '#d32f2f', color: 'white', border: 'none', borderRadius: '20px', cursor: 'pointer', fontWeight: 'bold' }}
                                                        >
                                                            💥 Use Gadha (Smash Lock)
                                                        </button>
                                                    )}

                                                    {/* Chakra: Only show if Answerable + Have Chakra */}
                                                    {lockoutTimer === 0 && teamData.ayudhamsCollected.some(a => a.includes('Chakra')) && (
                                                        <button
                                                            onClick={useChakra}
                                                            style={{ padding: '6px 12px', background: '#7b1fa2', color: 'white', border: 'none', borderRadius: '20px', cursor: 'pointer', fontWeight: 'bold' }}
                                                        >
                                                            🔮 Use Chakra (Vision)
                                                        </button>
                                                    )}

                                                    {/* PASSIVE POWERS (Badges) */}
                                                    {teamData.ayudhamsCollected.some(a => a.includes('Shanku')) && (
                                                        <span style={{ padding: '6px 12px', background: '#fff', border: '1px solid #1565c0', color: '#1565c0', borderRadius: '20px', fontSize: '0.85rem' }}>
                                                            🐚 Shanku Active (+5m)
                                                        </span>
                                                    )}
                                                    {teamData.ayudhamsCollected.some(a => a.includes('Nandaka')) && (
                                                        <span style={{ padding: '6px 12px', background: '#fff', border: '1px solid #1565c0', color: '#1565c0', borderRadius: '20px', fontSize: '0.85rem' }}>
                                                            ⚔️ Nandaka Active (Half Cost)
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        )}

                                        {/* --- ANSWER SECTION --- */}
                                        {/* Answer Form (Only shown if renderFeedbackView returns null) */}
                                        {answerStatus === 'success' || currentProgress.completed ? (
                                            /* Safety fallback, though renderFeedbackView handles this */
                                            null
                                        ) : (
                                            <>
                                                {currentTemple.status === 'completed' ? (
                                                    null
                                                ) : (
                                                    currentTemple.isPhotoChallenge ? (
                                                        <div style={{ textAlign: 'center', padding: '1rem', background: '#e3f2fd', borderRadius: '8px', border: '1px solid #2196f3' }}>
                                                            <h3 style={{ color: '#1565c0', marginTop: 0 }}>📸 Photo Verification</h3>

                                                            {(currentProgress?.status === 'review' || submissionState === 'review') ? (
                                                                <div style={{ padding: '20px', background: '#fff', borderRadius: '8px' }}>
                                                                    <div style={{ fontSize: '2rem' }}>⏳</div>
                                                                    <p><strong>Under Review</strong></p>
                                                                    <p>Please wait for Archarya approval.</p>
                                                                </div>
                                                            ) : (
                                                                <>
                                                                    <p style={{ marginBottom: '15px', fontStyle: 'italic' }}>{currentTemple.missionBrief || "Upload proof to unlock the next clue."}</p>
                                                                    {currentProgress?.status === 'rejected' && <p style={{ color: 'red', fontWeight: 'bold' }}>❌ Last upload rejected. Try again.</p>}

                                                                    <input
                                                                        type="file"
                                                                        accept="image/*"
                                                                        onChange={handlePhotoUpload}
                                                                        disabled={loadingProgress}
                                                                        style={{ display: 'block', margin: '0 auto 10px auto', maxWidth: '100%' }}
                                                                    />
                                                                    {loadingProgress && <p>Compressing & Uploading...</p>}
                                                                </>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <form onSubmit={submitAnswer}>
                                                            {lockoutTimer > 0 ? (
                                                                <div style={{ textAlign: 'center', padding: '1rem', background: '#ffebee', borderRadius: '8px', border: '1px solid #b71c1c' }}>
                                                                    <h3 style={{ color: '#b71c1c', marginTop: 0 }}>Locked Out!</h3>
                                                                    <p style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>{formatTime(lockoutTimer)}</p>
                                                                    <p>Too many wrong attempts.</p>
                                                                </div>
                                                            ) : (
                                                                <>
                                                                    <div style={{ marginBottom: '1rem' }}>
                                                                        <input
                                                                            type="text"
                                                                            value={answer}
                                                                            onChange={(e) => { setAnswer(e.target.value); setAnswerStatus(null); }}
                                                                            placeholder="Answer"
                                                                            style={{ width: '100%', padding: '1rem', borderRadius: '8px', border: '2px solid #8b6c42', background: '#fffbf0', color: '#4a3c28', fontSize: '1rem' }}
                                                                        />
                                                                    </div>
                                                                    {answerStatus === 'error' && <p style={{ color: '#d32f2f', textAlign: 'center', marginBottom: '1rem', fontWeight: 'bold' }}>Incorrect answer. Try again.</p>}
                                                                    <button className="btn-primary" style={{ width: '100%' }}>Submit</button>
                                                                </>
                                                            )}
                                                        </form>
                                                    )
                                                )}
                                            </>
                                        )}
                                    </>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>
        </div >
    );
}
