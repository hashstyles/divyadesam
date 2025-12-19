import React, { useState } from 'react';
import { db } from '../firebase';
import { collection, doc, writeBatch, query, getDocs, setDoc } from 'firebase/firestore';
import { pilgrimageData, DEFAULT_TEMPLE_FIELDS } from '../data';
import { generateDeck } from '../data/divineSpadesData';
import { useNavigate } from 'react-router-dom';

export default function SeedData() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');

    const handleSeed = async () => {
        setLoading(true);
        setMessage('Starting seed...');

        try {
            setMessage('Clearing old data from Firestore...');
            const q = query(collection(db, 'temples'));
            const snapshot = await getDocs(q);
            const deleteBatch = writeBatch(db);

            snapshot.docs.forEach((doc) => {
                deleteBatch.delete(doc.ref);
            });
            await deleteBatch.commit();
            console.log("Deleted old docs.");

            setMessage('Uploading new Chozhanadu itinerary with detailed schema...');
            const batch = writeBatch(db);
            let order = 1;



            for (const item of pilgrimageData) {
                if (item.type === 'header') continue;

                // Use the Divya Desam Number as the ID if available, else fallback
                const docId = item.divadesam_num ? item.divadesam_num.toString() : `auto_${order}`;
                const docRef = doc(collection(db, 'temples'), docId);

                const templeData = {
                    divadesam_num: item.divadesam_num || null,
                    name: item.name,
                    dd_name: item.dd_name || '',
                    day: item.day,
                    sector: item.sector || '',
                    status: item.status || 'locked',

                    // Detailed Fields (Use provided or default)
                    perumal: item.perumal || DEFAULT_TEMPLE_FIELDS.perumal,
                    thayar: item.thayar || DEFAULT_TEMPLE_FIELDS.thayar,
                    teertham: item.teertham || DEFAULT_TEMPLE_FIELDS.teertham,
                    vimanam: item.vimanam || DEFAULT_TEMPLE_FIELDS.vimanam,
                    sthalapuranam: item.sthalapuranam || DEFAULT_TEMPLE_FIELDS.sthalapuranam,

                    // Game Data
                    // Game Data
                    clue: item.clue || `Riddle for ${item.name}`,
                    clue_ta: item.clue_ta || '',
                    clue_kn: item.clue_kn || '',
                    hint_1: item.hint_1 || `First Hint for ${item.name}`,
                    hint_2: item.hint_2 || `Second Hint for ${item.name}`,
                    answer: item.answer || 'answer',

                    timeLimit: item.timeLimit || 45, // Default 45 mins
                    order: order++
                };

                if (item.isFinalTreasure) templeData.isFinalTreasure = true;

                batch.set(docRef, templeData);
            }

            await batch.commit();
            setMessage('Database re-seeded successfully with Detailed Schema!');
        } catch (err) {
            console.error(err);
            setMessage('Error seeding database: ' + err.message);
        }
        setLoading(false);
    };

    async function handleSeedGames() {
        setLoading(true);
        setMessage('Seeding games data...');
        try {
            const batch = writeBatch(db);

            // 1. Register Games
            const games = [
                { id: 'dna', name: 'Divya Nidhi Anveshana', type: 'treasure_hunt', enabled: true },
                { id: 'divine_feud', name: 'Divine Feud', type: 'family_feud', enabled: true },
                { id: 'nishidham', name: 'Nishidham', type: 'taboo', enabled: true },
                { id: 'divine_spades', name: 'Divine Spades', type: 'card_game', enabled: true }
            ];
            games.forEach(g => {
                batch.set(doc(db, 'games', g.id), g);
            });

            // 2. Divine Feud Questions
            const feudQuestions = [
                {
                    id: 'q1',
                    question: "Most popular temple prasadams",
                    answers: [
                        { text: "Sakkarai Pongal", points: 40, revealed: false },
                        { text: "Puliyodharai", points: 30, revealed: false },
                        { text: "Laddu", points: 20, revealed: false },
                        { text: "Ven Pongal", points: 10, revealed: false }
                    ]
                },
                {
                    id: 'q2',
                    question: "Famous Azhwars",
                    answers: [
                        { text: "Nammazhwar", points: 35, revealed: false },
                        { text: "Andal", points: 30, revealed: false },
                        { text: "Ramanuja", points: 20, revealed: false },
                        { text: "Thirumangai Azhwar", points: 15, revealed: false }
                    ]
                }
            ];
            feudQuestions.forEach(q => {
                const { id, ...data } = q;
                batch.set(doc(db, 'divine_feud_questions', id), data);
            });

            // 3. Nishidham Cards
            const nishidhamCards = [
                {
                    id: 'c1',
                    word: "Margazhi",
                    forbidden: ["Andal", "Thiruppavai", "Month", "Festival", "Cold"],
                    difficulty: "medium"
                },
                {
                    id: 'c2',
                    word: "Garuda",
                    forbidden: ["Vehicle", "Vishnu", "Bird", "Eagle", "Vahana", "Perumal"],
                    difficulty: "medium"
                },
                {
                    id: 'c3',
                    word: "Tirumala",
                    forbidden: ["Venkateswara", "Hills", "Laddu", "Balaji", "Andhra"],
                    difficulty: "easy"
                }
            ];
            nishidhamCards.forEach(c => {
                const { id, ...data } = c;
                batch.set(doc(db, 'nishidham_cards', id), data);
            });

            await batch.commit();
            setMessage('Games data seeded successfully!');
        } catch (error) {
            console.error(error);
            setMessage('Failed to seed games: ' + error.message);
        }
        setLoading(false);
    }

    async function handleSeedDivineSpades() {
        setLoading(true);
        setMessage('Initializing Divine Spades Game State...');
        try {
            const newDeck = generateDeck();
            const teamAHand = newDeck.splice(0, 5);
            const teamBHand = newDeck.splice(0, 5);

            const newState = {
                deck: newDeck,
                discardPitch: [],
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
                            pasurams: 0,
                            legendary: [],
                        },
                        protectedCards: [],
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
                        protectedCards: [],
                    }
                },
                currentTurn: 'teamA',
                phase: 'draw',
                log: ["Game Initialized via Seed Tool."],
                winner: null
            };

            await setDoc(doc(db, 'game_states', 'divine_spades'), newState);
            setMessage('Divine Spades Initialized Successfully!');
        } catch (error) {
            console.error(error);
            setMessage('Failed to seed Divine Spades: ' + error.message);
        }
        setLoading(false);
    }

    return (
        <div className="container" style={{ padding: '2rem', textAlign: 'center', position: 'relative' }}>
            <button
                onClick={() => navigate('/games')}
                style={{
                    position: 'absolute',
                    top: '1rem',
                    left: '1rem',
                    background: 'none',
                    border: 'none',
                    fontSize: '1.5rem',
                    cursor: 'pointer',
                    color: 'var(--color-ink-dark)'
                }}
                title="Back to Games"
            >
                ⬅
            </button>
            <h1 style={{ marginTop: '2rem' }}>Admin Data Seeder</h1>
            <p>This tool will wipe the 'temples' collection and re-upload the Detailed Itinerary.</p>
            <button className="btn-primary" onClick={handleSeed} disabled={loading}>
                {loading ? 'Seeding...' : 'Seed Firestore DB'}
            </button>
            {message && <div style={{ marginTop: '1rem', color: 'var(--primary-accent)', fontWeight: 'bold' }}>{message}</div>}

            <hr style={{ margin: '2rem 0', borderColor: '#8b6c42' }} />

            <h2>Seed Games Data</h2>
            <p>Populate sample data for Divine Feud and Nishidham.</p>
            <button className="btn-secondary" onClick={handleSeedGames} disabled={loading}>
                {loading ? 'Seeding Games...' : 'Seed Games Data'}
            </button>

            <hr style={{ margin: '2rem 0', borderColor: '#8b6c42' }} />
            <h2>Divine Spades</h2>
            <p>Initialize the game board for Divine Spades.</p>
            <button className="btn-primary" onClick={handleSeedDivineSpades} disabled={loading}>
                {loading ? 'Seeding Spades...' : 'Initialize Divine Spades'}
            </button>
        </div>
    );
}
