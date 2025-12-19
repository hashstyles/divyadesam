const admin = require('firebase-admin');
const { pilgrimageData } = require('../src/data');

// Initialize Firebase Admin SDK
// REPLACE WITH YOUR SERVICE ACCOUNT KEY PATH
const serviceAccount = require('./serviceAccountKey.json');

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function migrate() {
    console.log("Starting Migration...");
    const batch = db.batch();

    // Day 0: Training Temples must be active
    const day0Temples = pilgrimageData.filter(t => t.day === 0);

    day0Temples.forEach((temple, index) => {
        // Use a clean ID like 'demo_1' instead of random
        const id = `demo_${index + 1}`;
        const ref = db.collection('temples').doc(id);

        batch.set(ref, {
            ...temple,
            order: index + 1, // Start orders at 1 for Demo
            huntStartedAt: Date.now(), // Auto-start demo temples
            status: 'active'
        });
    });

    await batch.commit();
    console.log("Migration Complete: Added Demo Temples.");
}

migrate();
