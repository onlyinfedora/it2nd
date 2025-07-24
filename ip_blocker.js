// ip_blocker.js

// Firebase Configuration should be handled by home.html
// Ensure that window.firebaseFirestore is correctly set in home.html

let firestoreDbInstance;

/**
 * Initializes Firebase for the IP blocker script by using the main app's instances.
 * This function ensures that window.firebaseFirestore is available before proceeding.
 */
async function initializeFirestoreForIpBlocker() {
    console.log('IP_BLOCKER: Attempting to get Firestore instance from main app...');
    // Wait until window.firebaseFirestore is defined
    while (typeof window.firebaseFirestore === 'undefined' || !window.firebaseFirestore) {
        console.log('IP_BLOCKER: Waiting for window.firebaseFirestore to be available...');
        await new Promise(resolve => setTimeout(resolve, 100)); // Wait 100ms before retrying
    }
    firestoreDbInstance = window.firebaseFirestore;
    console.log('IP_BLOCKER: Firestore instance obtained from main app.');
}


/**
 * Gets the user's public IP address.
 * @returns {Promise<string|null>} The IP address or null if an error occurs.
 */
async function getIpAddress() {
    console.log('IP_BLOCKER: Fetching user IP address...');
    try {
        const response = await fetch('https://api.ipify.org?format=json');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        console.log('IP_BLOCKER: User IP fetched:', data.ip);
        return data.ip;
    } catch (error) {
        console.error('IP_BLOCKER: Error fetching IP address:', error);
        return null;
    }
}

const BLOCKED_IPS_CACHE_KEY = 'blocked_ips_cache';
const CACHE_DURATION_MS = 5 * 60 * 1000; // Cache for 5 minutes

/**
 * Fetches the list of blocked IPs from Firestore or cache.
 * @returns {Promise<string[]>} An array of blocked IP addresses.
 */
async function fetchBlockedIpsFromFirestore() {
    console.log('IP_BLOCKER: Checking session storage for blocked IPs cache...');
    const cachedData = sessionStorage.getItem(BLOCKED_IPS_CACHE_KEY);
    if (cachedData) {
        try {
            const { timestamp, ips } = JSON.parse(cachedData);
            if (Date.now() - timestamp < CACHE_DURATION_MS) {
                console.log('IP_BLOCKER: Blocked IPs found in valid cache.');
                return ips;
            } else {
                console.log('IP_BLOCKER: Blocked IPs cache expired.');
            }
        } catch (e) {
            console.error('IP_BLOCKER: Error parsing cached data, fetching from Firestore:', e);
            sessionStorage.removeItem(BLOCKED_IPS_CACHE_KEY); // Clear invalid cache
        }
    }

    console.log('IP_BLOCKER: Fetching blocked IPs from Firestore...');
    try {
        // Ensure Firestore instance is ready
        await initializeFirestoreForIpBlocker(); 
        
        if (!firestoreDbInstance) {
            console.error('IP_BLOCKER: Firestore DB instance is not available for fetching blocked IPs.');
            return [];
        }

        const querySnapshot = await firestoreDbInstance.collection('blocked_ips').get();
        const blockedIps = [];
        querySnapshot.forEach(doc => {
            // In this setup, the document ID IS the IP address
            blockedIps.push(doc.id); 
        });

        // Store in session storage
        sessionStorage.setItem(BLOCKED_IPS_CACHE_KEY, JSON.stringify({
            timestamp: Date.now(),
            ips: blockedIps
        }));

        console.log('IP_BLOCKER: Blocked IPs fetched from Firestore:', blockedIps);
        return blockedIps;
    } catch (error) {
        console.error('IP_BLOCKER: Error fetching blocked IPs from Firestore:', error);
        // Fallback to an empty array if Firestore fails
        return []; 
    }
}

/**
 * Checks if the user's IP is blocked and redirects if necessary.
 * This function should be called as early as possible when the page loads.
 */
async function checkAndBlockIp() {
    console.log('IP_BLOCKER: Starting IP block check...');
    const userIp = await getIpAddress();
    if (!userIp) {
        console.warn('IP_BLOCKER: Could not determine user IP, skipping block check.');
        return false;
    }

    const blockedIPs = await fetchBlockedIpsFromFirestore();
    console.log('IP_BLOCKER: User IP:', userIp, 'Blocked IPs:', blockedIPs);

    if (blockedIPs.includes(userIp)) {
        console.warn(`IP_BLOCKER: Địa chỉ IP ${userIp} bị chặn. Chuyển hướng đến trang bị chặn.`);
        // Redirect to the blocked page
        window.location.href = 'blocked.html';
        return true; // Return true if redirected
    }
    console.log('IP_BLOCKER: User IP is not blocked.');
    return false; // Return false if not blocked
}

// Call the IP check and block function immediately when the script is loaded.
// This ensures that the IP check occurs before other page content is fully rendered.
(async () => {
    console.log('IP_BLOCKER: Script loaded and executing immediately.');
    await checkAndBlockIp();
})();
