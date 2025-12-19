import React, { useState, useEffect, useRef } from 'react';
import { db } from '../firebase';
import { collection, query, orderBy, onSnapshot, where } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import TempleDetailsModal from '../components/TempleDetailsModal';
import '../TreasureHuntSnake.css';
import templeLockedImg from '../assets/temple_locked.png';
import templeActiveImg from '../assets/temple_active.png';
import templeCompletedImg from '../assets/temple_completed.png';
import templeLostImg from '../assets/temple_lost.png';
import markerImg from '../assets/marker_camel.png';
import compassIcon from '../assets/compass_icon.png';

const SECTORS = {
    0: 'Training / Demo Mode',
    1: 'Periyazhwar Margam',
    2: 'Thirumangai Azhwar Margam',
    3: 'Thondaradippodi Azhwar Margam',
    4: 'Ramanujar Margam',
    5: 'Nammazhwar Margam'
};

const SectorHeader = ({ title, subtitle, stats }) => (
    <div className="sector-header">
        <h2 className="sector-title">{subtitle}</h2>
        {title && <p className="sector-subtitle">{title}</p>}
        {stats && (
            <div style={{ marginTop: '5px', fontSize: '0.85rem', color: '#4a3c28', background: 'rgba(255,255,255,0.4)', padding: '2px 8px', borderRadius: '12px', display: 'inline-block' }}>
                Keys: <strong>{stats.solved}</strong> Solved
                {stats.purchased > 0 && <span style={{ marginLeft: '5px', color: '#e65100' }}>(+ {stats.purchased} Purchased)</span>}
            </div>
        )}
    </div>
);

const TempleNode = ({ data, isLeftAligned, templeRef, onClick }) => {
    const { name, status, isFinalTreasure } = data;

    let currentIcon = templeLockedImg;
    if (status === 'active') currentIcon = templeActiveImg;
    if (status === 'completed') currentIcon = templeCompletedImg;
    if (status === 'lost') currentIcon = templeLostImg;

    const rowClasses = `node-row ${isLeftAligned ? 'left' : 'right'} ${status} ${isFinalTreasure ? 'final-treasure' : ''}`;

    return (
        <div className={rowClasses} ref={templeRef} onClick={() => onClick(data)}>
            <div className="temple-node">
                <img src={currentIcon} alt={name} className="temple-icon-img" />
                {status === 'active' && (
                    <img src={markerImg} alt="You are here" className="active-marker" />
                )}
                <div className="temple-name">{name}</div>
                {data.dd_name && (
                    <div style={{ fontSize: '0.8rem', color: '#6b5a40', fontStyle: 'italic' }}>
                        ({data.dd_name})
                    </div>
                )}
            </div>
        </div>
    );
};

export default function TreasureHunt() {
    const [temples, setTemples] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showRules, setShowRules] = useState(false);
    const [selectedTemple, setSelectedTemple] = useState(null);
    const { userProfile } = useAuth();
    const activeTempleRef = useRef(null);

    useEffect(() => {
        // 1. Listen to Global Temples (Base State)
        const qTemples = query(collection(db, 'temples'), orderBy('order', 'asc'));
        const unsubscribeTemples = onSnapshot(qTemples, (snapshot) => {
            const rawData = snapshot.docs
                .map(d => ({ id: d.id, ...d.data() }))
                .filter(t => t.status !== 'hidden'); // EXCLUDE HIDDEN TEMPLES

            // --- USER REQUEST: DISABLE ACTUAL TREASURE IF DEMO IS ON ---
            // Check if any Day 0 (Demo) temple is present
            const isDemoMode = rawData.some(t => t.day === 0);

            let finalData = [];
            if (isDemoMode) {
                // If Demo is ON, ONLY show Day 0 temples
                finalData = rawData.filter(t => t.day === 0);
            } else {
                // If Demo is OFF, show everything else (Day 1+)
                finalData = rawData.filter(t => t.day !== 0);
            }

            setTemples(finalData);
            setLoading(false);
        });
        return unsubscribeTemples; // Clean up on unmount
    }, []);

    // 2. Listen to Team Progress (User Specific Override)
    const [teamProgress, setTeamProgress] = useState({});
    const [progressLoaded, setProgressLoaded] = useState(false);

    useEffect(() => {
        if (!userProfile?.teamId) {
            setProgressLoaded(true);
            return;
        }

        // Query progress for THIS team
        const qProgress = query(collection(db, 'temple_progress'), where('teamId', '==', userProfile.teamId));

        const unsubscribeProgress = onSnapshot(qProgress, (snapshot) => {
            const progMap = {};
            snapshot.docs.forEach(d => {
                progMap[d.id] = d.data();
            });
            setTeamProgress(progMap);
            setProgressLoaded(true);
        });

        return unsubscribeProgress;
    }, [userProfile?.teamId]);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (activeTempleRef.current) {
                activeTempleRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }, 800);
        return () => clearTimeout(timer);
    }, [temples]);

    // Pre-calculate Sector Stats
    const statsByDay = {};
    temples.forEach(t => {
        const day = t.day || 1;
        if (!statsByDay[day]) statsByDay[day] = { solved: 0, purchased: 0 };

        if (userProfile?.teamId) {
            const prog = teamProgress[`${t.id}_${userProfile.teamId}`];
            if (prog?.completed) {
                if (prog.method === 'purchased') {
                    statsByDay[day].purchased++;
                } else if (prog.keyEarned) {
                    statsByDay[day].solved++;
                }
            }
        }
    });

    // Merge Logic
    const displayList = [];
    let previousTempleDone = false; // Tracks if the previous temple was finished (completed or lost)
    let templeCounter = 0; // Local counter for alignment
    let currentDay = 0;

    temples.forEach((item) => {
        // 1. Header Logic
        if (item.day && item.day !== currentDay) {
            currentDay = item.day;
            const sectorName = SECTORS[currentDay] || `Day ${currentDay} Sector`;
            displayList.push({
                type: 'header',
                id: `h_${currentDay}`,
                title: `Day ${currentDay}`,
                subtitle: sectorName,
                stats: statsByDay[currentDay]
            });
        }

        // 2. Status Logic (Winner vs Loser)
        let effectiveStatus = item.status; // Default matches global (locked/active/completed)

        if (userProfile?.teamId) {
            const progId = `${item.id}_${userProfile.teamId}`;
            const myProg = teamProgress[progId];

            if (myProg?.completed) {
                // We solved it!
                effectiveStatus = 'completed';
            } else if (item.status === 'completed') {
                // Someone else solved it. 
                // Only mark as LOST if we are sure we haven't solved it (data loaded)
                if (progressLoaded) {
                    effectiveStatus = 'lost';
                }
                // If not loaded yet, effectiveStatus stays as item.status (likely 'completed' or 'active' from cached global)
                // But we want to avoid showing 'lost' prematurely. 
                // Actually, if item.status is 'completed' (global), defaulting to it means showing 'completed' icon?
                // The global icon for 'completed' is typically GOLD. We don't want that for losers either.
                // But better to show Gold for 200ms then Grey, than Grey for 200ms then Gold for winner.
                // Wait. 
                // Winner wants to see Gold. Loser wants to see Grey. 
                // If we default to global 'completed' (Gold), then Loser sees Gold -> Grey. 
                // If we default to 'lost' (Grey), Winner sees Grey -> Gold.
                // User complained about "Winner sees Lost". So we must avoid the Grey flash.
                // So default to Gold (global state) is safer for Winner experience.

                // So: if (progressLoaded && !myProg.completed) -> 'lost'. 
                // Otherwise leave it as item.status (which is 'completed'). 
            }
        }

        // 3. Alignment Logic
        templeCounter++;
        const isLeft = templeCounter % 2 !== 0;

        displayList.push({
            ...item,
            status: effectiveStatus,
            isLeftAligned: isLeft
        });
    });

    const jumpToCurrent = () => {
        if (activeTempleRef.current) {
            activeTempleRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    };

    if (loading) return <div className="loading-spinner">Loading Map...</div>;

    return (
        <div className="app-container full-screen">
            {/* Header */}
            <header className="sticky-header">
                <div className="compass-icon"></div>
                <div style={{ flex: 1 }}>
                    <h1 style={{ fontSize: '1.2rem', margin: 0, lineHeight: 1 }}>Divya Nidhi Anveshana</h1>
                    <div style={{ fontSize: '0.9rem', color: '#6b5a40' }}>Treasure Hunt Map</div>
                </div>
                <button
                    onClick={() => setShowRules(true)}
                    style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer', marginLeft: '10px' }}
                >
                    ℹ️
                </button>
            </header>


            {/* Rules Modal */}
            {
                showRules && (
                    <div style={{
                        position: 'fixed', top: 0, left: 0, width: '100%', height: '100%',
                        background: 'rgba(0,0,0,0.8)', zIndex: 3000,
                        display: 'flex', justifyContent: 'center', alignItems: 'center'
                    }}>
                        <div className="glass-panel" style={{
                            maxWidth: '500px', width: '100%', maxHeight: '85vh', overflowY: 'auto',
                            background: '#fcf6e9', position: 'relative', padding: '20px',
                            border: '2px solid #8b6c42', color: '#4a3c28'
                        }}>
                            <button className="notranslate" onClick={() => setShowRules(false)} style={{ position: 'absolute', right: '10px', top: '10px', background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer' }}>✕</button>

                            <h2 style={{ textAlign: 'center', borderBottom: '1px dashed #8b6c42', paddingBottom: '10px', marginBottom: '10px' }}>🗝️ Divya Nidhi Anveshana (DNA)</h2>
                            <h4 style={{ textAlign: 'center', marginBottom: '15px', fontStyle: 'italic', color: '#6b5a40' }}>A Sacred Treasure Hunt Across Divya Desams</h4>

                            <div style={{ fontSize: '0.9rem', lineHeight: '1.6' }}>

                                <h4 style={{ marginTop: '15px', color: '#c5a059' }}>🌸 What is Divya Nidhi Anveshana?</h4>
                                <p>Divya Nidhi Anveshana (DNA) is a team-based treasure hunt designed to make our Divya Desam yatra:</p>
                                <ul style={{ listStyle: 'disc', paddingLeft: '20px', marginTop: '5px' }}>
                                    <li>Informative</li>
                                    <li>Fun</li>
                                    <li>Engaging</li>
                                    <li>Memorable</li>
                                </ul>
                                <p style={{ marginTop: '10px' }}>Through riddles, exploration, teamwork, and friendly competition, participants will observe temples deeply, learn their significance, and experience Divya Desam yatra joyfully.</p>
                                <p style={{ fontStyle: 'italic', marginTop: '10px', color: '#8b6c42' }}>"This is not a race — it is a journey of discovery."</p>

                                <h4 style={{ marginTop: '15px', color: '#c5a059' }}>👥 Teams & Setup</h4>
                                <ul style={{ listStyle: 'disc', paddingLeft: '20px' }}>
                                    <li>There are 2 teams</li>
                                    <li>Each team has 4 members</li>
                                    <li>Teams remain fixed throughout the journey</li>
                                </ul>
                                <p style={{ marginTop: '5px' }}>Each team starts with:</p>

                                <h5 style={{ marginTop: '10px', color: '#8b6c42' }}>🪙 Initial Coins</h5>
                                <ul style={{ listStyle: 'disc', paddingLeft: '20px' }}>
                                    <li>200 coins per team</li>
                                    <li>Coins are valuable.</li>
                                    <li>Spend wisely.</li>
                                </ul>

                                <h4 style={{ marginTop: '15px', color: '#c5a059' }}>🛕 The Journey Structure</h4>
                                <h5 style={{ marginTop: '10px', color: '#8b6c42' }}>Temples Covered</h5>
                                <ul style={{ listStyle: 'disc', paddingLeft: '20px' }}>
                                    <li>34 Divya Desams before Srirangam</li>
                                    <li>Srirangam is the final and special phase</li>
                                </ul>

                                <h4 style={{ marginTop: '15px', color: '#c5a059' }}>🛤️ Day-wise Mārgams (Sectors)</h4>
                                <p>The journey is divided into four spiritual mārgams, each representing the path shown by a great Acharya / Azhwar.</p>
                                <p>Each day follows one mārgam:</p>
                                <ul style={{ listStyle: 'none', paddingLeft: '0', marginTop: '10px' }}>
                                    <li style={{ marginBottom: '10px', background: 'rgba(235, 220, 203, 0.3)', padding: '8px', borderRadius: '5px' }}>
                                        <strong>Day 1 – Periyāzhwar Mārgam</strong>
                                        <div style={{ fontSize: '0.85rem', fontStyle: 'italic' }}>Bhakti, joy, and celebration of the Lord</div>
                                    </li>
                                    <li style={{ marginBottom: '10px', background: 'rgba(235, 220, 203, 0.3)', padding: '8px', borderRadius: '5px' }}>
                                        <strong>Day 2 – Thirumangai Azhwar Mārgam</strong>
                                        <div style={{ fontSize: '0.85rem', fontStyle: 'italic' }}>Energy, action, and deep temple exploration</div>
                                    </li>
                                    <li style={{ marginBottom: '10px', background: 'rgba(235, 220, 203, 0.3)', padding: '8px', borderRadius: '5px' }}>
                                        <strong>Day 3 – Āndāl Mārgam</strong>
                                        <div style={{ fontSize: '0.85rem', fontStyle: 'italic' }}>Love, devotion, and surrender</div>
                                    </li>
                                    <li style={{ marginBottom: '10px', background: 'rgba(235, 220, 203, 0.3)', padding: '8px', borderRadius: '5px' }}>
                                        <strong>Day 4 – Rāmānujar Mārgam</strong>
                                        <div style={{ fontSize: '0.85rem', fontStyle: 'italic' }}>Discipline, order, and collective progress</div>
                                    </li>
                                </ul>
                                <p>Each mārgam forms a sector and contains a specific set of Divya Desams.</p>

                                <h4 style={{ marginTop: '15px', color: '#c5a059' }}>🌼 Day 5 – The Final Divine Treasure</h4>
                                <ul style={{ listStyle: 'disc', paddingLeft: '20px' }}>
                                    <li>Day 5 is exclusively at Srirangam</li>
                                    <li>This is the culmination of all four mārgams</li>
                                    <li>Details of the final divine treasure will be revealed only on Day 5</li>
                                </ul>

                                <h4 style={{ marginTop: '15px', color: '#c5a059' }}>🧩 Temple Riddle & Keys</h4>
                                <p>At each Divya Desam (except Srirangam):</p>
                                <ul style={{ listStyle: 'none', paddingLeft: '10px' }}>
                                    <li>A riddle is revealed after reaching the temple</li>
                                    <li>Teams must find the answer within the temple premises</li>
                                    <li>Internet search is discouraged — observe, ask, explore</li>
                                </ul>

                                <h4 style={{ marginTop: '15px', color: '#c5a059' }}>🗝️ Keys</h4>
                                <p>The first team to solve the riddle:</p>
                                <ul style={{ listStyle: 'none', paddingLeft: '10px' }}>
                                    <li>✅ Earns 1 key</li>
                                </ul>
                                <p>The other team:</p>
                                <ul style={{ listStyle: 'none', paddingLeft: '10px' }}>
                                    <li>❌ Earns no key for that temple</li>
                                </ul>
                                <p>Keys are essential to progress.</p>

                                <h4 style={{ marginTop: '15px', color: '#c5a059' }}>💡 Hints & Clues (Optional)</h4>
                                <p>If a team gets stuck, they may buy clues using coins.</p>
                                <h5 style={{ marginTop: '10px', color: '#8b6c42' }}>Clue Options</h5>
                                <p><strong>1️⃣ Descriptive Clue</strong></p>
                                <ul style={{ listStyle: 'none', paddingLeft: '10px' }}>
                                    <li>Gives a clearer explanation</li>
                                    <li>Cost: 20 coins</li>
                                </ul>
                                <p style={{ marginTop: '5px' }}><strong>2️⃣ Letter Clue</strong></p>
                                <ul style={{ listStyle: 'none', paddingLeft: '10px' }}>
                                    <li>Reveals first and last letter of the answer</li>
                                    <li>Cost: 30 coins</li>
                                </ul>

                                <h4 style={{ marginTop: '15px', color: '#c5a059' }}>🪙 Coins – How They Work</h4>
                                <p>Coins are used to:</p>
                                <ul style={{ listStyle: 'disc', paddingLeft: '20px' }}>
                                    <li>Refer Clues (when stuck)</li>
                                    <li>Purchase Keys (to meet requirements)</li>
                                </ul>
                                <p>Coins can be earned by:</p>
                                <ul style={{ listStyle: 'disc', paddingLeft: '20px' }}>
                                    <li>Playing mini-games</li>
                                    <li>Special bonus activities (as announced)</li>
                                </ul>

                                <h4 style={{ marginTop: '15px', color: '#c5a059' }}>🗝️ Buying a Key</h4>
                                <ul style={{ listStyle: 'none', paddingLeft: '10px' }}>
                                    <li>A team may buy 1 key per sector</li>
                                    <li>Cost: 100 coins</li>
                                </ul>
                                <p>Purchased keys:</p>
                                <ul style={{ listStyle: 'none', paddingLeft: '10px' }}>
                                    <li>✅ Count toward total key count</li>
                                    <li>❌ Do NOT count toward minimum keys per sector</li>
                                </ul>

                                <h4 style={{ marginTop: '15px', color: '#c5a059' }}>🎯 Qualification for Final Day (Srirangam)</h4>
                                <p>To be eligible for the final divine treasure at Srirangam, a team must have:</p>
                                <ul style={{ listStyle: 'none', paddingLeft: '10px' }}>
                                    <li>1️⃣ At least 2 keys from each mārgam (sector)</li>
                                    <li>2️⃣ Minimum 10 keys total</li>
                                    <li>3️⃣ At least 100 coins balance</li>
                                </ul>
                                <p>These conditions ensure:</p>
                                <ul style={{ listStyle: 'none', paddingLeft: '10px' }}>
                                    <li>Consistent effort</li>
                                    <li>Smart use of resources</li>
                                    <li>Fair and meaningful progression</li>
                                </ul>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Jump Button */}
            <button
                onClick={jumpToCurrent}
                style={{
                    position: 'fixed',
                    bottom: '80px',
                    right: '20px',
                    zIndex: 101,
                    width: '90px',
                    height: '90px',
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.5))',
                    transition: 'transform 0.2s'
                }}
            >
                <img src={compassIcon} alt="Jump to Current" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            </button>

            {/* Scroll Map */}
            <div className="snake-scroll-map">
                {displayList.map((item) => {
                    if (item.type === 'header') {
                        return <SectorHeader key={item.id} title={item.title} subtitle={item.subtitle} />;
                    }

                    // It's a temple
                    const isActive = item.status === 'active';

                    return (
                        <TempleNode
                            key={item.id}
                            data={item}
                            isLeftAligned={item.isLeftAligned} // Use the pre-calculated isLeftAligned
                            templeRef={isActive ? activeTempleRef : null}
                            onClick={(data) => {
                                // Optional: Block locking at list level or inside modal? 
                                // User said "we show locked as locked". Modal handles it nicely.
                                setSelectedTemple(data);
                            }}
                        />
                    );
                })}
            </div>

            {
                selectedTemple && (
                    <TempleDetailsModal
                        temple={selectedTemple}
                        onClose={() => setSelectedTemple(null)}
                        userProfile={userProfile}
                    />
                )
            }
        </div >
    );
}
