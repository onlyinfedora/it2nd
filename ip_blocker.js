// ip_blocker.js

// Loại bỏ firebaseConfigForIpBlocker và initializeFirebaseForIpBlocker
// Script này sẽ sử dụng window.firebaseFirestore đã được khởi tạo trong home.html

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
        // SỬA LỖI: Đảm bảo window.firebaseFirestore khả dụng
        if (typeof window.firebaseFirestore === 'undefined' || !window.firebaseFirestore) {
            console.error('IP_BLOCKER: window.firebaseFirestore is not available. Ensure Firebase Firestore is initialized in home.html before loading ip_blocker.js.');
            return [];
        }

        // XÓA DÒNG NÀY: const { collection, getDocs } = await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js");
        
        // SỬA LỖI: Truy cập collection và get bằng cách gọi trực tiếp trên instance
        const querySnapshot = await window.firebaseFirestore.collection('blocked_ips').get(); 
        const blockedIps = [];
        querySnapshot.forEach(doc => {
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
        return []; 
    }
}

/**
 * Checks if the user's IP is blocked and redirects if necessary.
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
        window.location.href = 'blocked.html';
        return true; 
    }
    console.log('IP_BLOCKER: User IP is not blocked.');
    return false; 
}

// Call the IP check and block function immediately when the script is loaded.
(async () => {
    console.log('IP_BLOCKER: Script loaded and executing immediately.');
    await checkAndBlockIp();
})();
