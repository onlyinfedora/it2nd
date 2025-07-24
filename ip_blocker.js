// ip_blocker.js

// Firebase Configuration (Replace with your actual Firebase config)
const firebaseConfigForIpBlocker = {
    apiKey: "AIzaSyBqIdghVJLR_kU2jewT6GTJ1c9Ttpp-4DU",
    authDomain: "it2nd-17d4b.firebaseapp.com",
    databaseURL: "https://it2nd-17d4b-default-rtdb.firebaseio.com",
    projectId: "it2nd-17d4b",
    storageBucket: "it2nd-17d4b.appspot.com",
    messagingSenderId: "846663701463",
    appId: "1:846663701463:web:89e03045c949650b80f192"
  }; 

let firebaseAppIpBlocker;
let firebaseDbIpBlocker;

/**
 * Initializes Firebase for the IP blocker script.
 * Uses the main app's instances if already initialized, otherwise initializes a new one.
 */
async function initializeFirebaseForIpBlocker() {
    console.log('IP_BLOCKER: Attempting to initialize Firebase...');
    if (typeof window.firebaseApp === 'undefined' || !window.firebaseApp) {
        console.log('IP_BLOCKER: Main Firebase app not found, initializing a dedicated app.');
        const { initializeApp } = await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js");
        const { getFirestore } = await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js");
        
        try {
            firebaseAppIpBlocker = initializeApp(firebaseConfigForIpBlocker, "ipBlockerApp"); // Use a unique name
            firebaseDbIpBlocker = getFirestore(firebaseAppIpBlocker);
            console.log('IP_BLOCKER: Dedicated Firebase app initialized successfully.');
        } catch (e) {
            console.error('IP_BLOCKER: Error initializing dedicated Firebase app:', e);
            // If initialization fails, try to get existing app if it was somehow initialized without window.firebaseApp
            if (e.code === 'app/duplicate-app') {
                console.warn('IP_BLOCKER: Duplicate app error, trying to get existing app.');
                const { getApp } = await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js");
                firebaseAppIpBlocker = getApp("ipBlockerApp");
                firebaseDbIpBlocker = getFirestore(firebaseAppIpBlocker);
                console.log('IP_BLOCKER: Re-used existing Firebase app.');
            }
        }
    } else {
        console.log('IP_BLOCKER: Main Firebase app found, using its instances.');
        firebaseAppIpBlocker = window.firebaseApp;
        firebaseDbIpBlocker = window.firebaseDb;
    }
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
        await initializeFirebaseForIpBlocker(); // Ensure Firebase is initialized
        if (!firebaseDbIpBlocker) {
            console.error('IP_BLOCKER: Firestore DB instance is not available.');
            return [];
        }
        const { collection, getDocs } = await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js");
        
        const querySnapshot = await getDocs(collection(firebaseDbIpBlocker, 'blocked_ips'));
        const blockedIps = [];
        querySnapshot.forEach(doc => {
            const ipData = doc.data();
            if (ipData.ip) {
                blockedIps.push(ipData.ip);
            }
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

/**
 * Saves the user's IP address to Firestore (collection: visitor_ips)
 */
async function saveUserIpToFirestore(ip) {
    try {
        await initializeFirebaseForIpBlocker();
        if (!firebaseDbIpBlocker) return;

        const { doc, setDoc, getDoc } = await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js");
        const ipDocRef = doc(firebaseDbIpBlocker, "visitor_ips", ip);
        const docSnap = await getDoc(ipDocRef);

        if (!docSnap.exists()) {
            await setDoc(ipDocRef, {
                ip: ip,
                timestamp: new Date().toISOString()
            });
            console.log(`IP_BLOCKER: Đã lưu IP mới vào Firestore: ${ip}`);
        } else {
            console.log(`IP_BLOCKER: IP ${ip} đã có trong Firestore, không lưu lại.`);
        }
    } catch (error) {
        console.error("IP_BLOCKER: Lỗi khi lưu IP vào Firestore:", error);
    }
}


async function checkAndBlockIp() {
    console.log('IP_BLOCKER: Starting IP block check...');
    const userIp = await getIpAddress();
    await saveUserIpToFirestore(userIp);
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
