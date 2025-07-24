// ip_blocker.js

// Lấy đối tượng Firestore từ instance Firebase đã được khởi tạo toàn cục
// Đảm bảo rằng home.html đã khởi tạo firebase.firestore() vào window.firebaseDbFirestore
const db = window.firebaseDbFirestore;

const BLOCKED_IPS_COLLECTION = "blocked_ips";
const BLOCKED_IP_CACHE_KEY = "blocked_ips_cache";
const CACHE_EXPIRATION_MS = 5 * 60 * 1000; // Cache 5 phút

/**
 * Lấy danh sách IP bị chặn từ Firestore hoặc cache.
 * IP bị chặn được lưu dưới dạng ID tài liệu trong bộ sưu tập 'blocked_ips'.
 * @returns {Promise<Set<string>>} Một Set chứa các địa chỉ IP bị chặn.
 */
async function getBlockedIPs() {
    console.log("IP_BLOCKER: Fetching blocked IPs from Firestore...");
    try {
        // Kiểm tra cache trước
        const cachedData = sessionStorage.getItem(BLOCKED_IP_CACHE_KEY);
        if (cachedData) {
            const { ips, timestamp } = JSON.parse(cachedData);
            if (Date.now() - timestamp < CACHE_EXPIRATION_MS) {
                console.log("IP_BLOCKER: Using cached blocked IPs.");
                return new Set(ips);
            } else {
                console.log("IP_BLOCKER: Blocked IPs cache expired, fetching new.");
            }
        }

        // Nếu không có cache hoặc cache hết hạn, lấy từ Firestore
        if (!db) {
            console.error("IP_BLOCKER: Firestore DB instance is not available. Ensure Firebase is initialized in home.html.");
            return new Set();
        }
        
        const snapshot = await db.collection(BLOCKED_IPS_COLLECTION).get();
        const blockedIPs = snapshot.docs.map(doc => doc.id); // Lấy ID của document làm IP
        console.log("IP_BLOCKER: Blocked IPs fetched from Firestore:", blockedIPs);

        // Cache lại danh sách IP bị chặn vào sessionStorage
        sessionStorage.setItem(BLOCKED_IP_CACHE_KEY, JSON.stringify({
            ips: blockedIPs,
            timestamp: Date.now()
        }));
        return new Set(blockedIPs);
    } catch (error) {
        console.error("IP_BLOCKER: Error fetching blocked IPs:", error);
        return new Set(); // Trả về tập hợp rỗng nếu có lỗi
    }
}

/**
 * Lấy địa chỉ IP công khai của người dùng.
 * @returns {Promise<string|null>} Địa chỉ IP hoặc null nếu có lỗi.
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

/**
 * Kiểm tra xem IP của người dùng có bị chặn hay không và chuyển hướng nếu cần.
 * Hàm này nên được gọi càng sớm càng tốt khi trang tải.
 */
async function checkAndBlockIp() {
    console.log('IP_BLOCKER: Starting IP block check...');

    // Đảm bảo Firebase DB đã sẵn sàng trước khi thực hiện các hoạt động DB
    if (!window.firebaseDbFirestore) {
        // Chờ một chút để Firebase có thể được khởi tạo trong home.html
        // Đây là một cách đơn giản, trong ứng dụng lớn hơn có thể dùng Promise hoặc event listener
        await new Promise(resolve => setTimeout(resolve, 500)); 
        if (!window.firebaseDbFirestore) {
             console.error("IP_BLOCKER: Firebase Firestore is still not available after waiting.");
             return false;
        }
    }

    const userIp = await getIpAddress();
    if (!userIp) {
        console.warn('IP_BLOCKER: Could not determine user IP, skipping block check.');
        return false;
    }

    const blockedIPsSet = await getBlockedIPs();
    console.log('IP_BLOCKER: User IP:', userIp, 'Blocked IPs:', Array.from(blockedIPsSet)); // Log Set as Array for readability

    if (blockedIPsSet.has(userIp)) {
        console.warn(`IP_BLOCKER: Địa chỉ IP ${userIp} bị chặn. Chuyển hướng đến trang bị chặn.`);
        // Redirect to the blocked page
        window.location.href = 'blocked.html';
        return true; // Trả về true nếu đã chuyển hướng
    }
    console.log('IP_BLOCKER: User IP is not blocked.');
    return false; // Trả về false nếu không bị chặn
}

// Gọi hàm kiểm tra IP ngay lập tức khi script được tải.
// Đảm bảo script này được tải sau khi firebase-app-compat.js và firebase.initializeApp đã chạy trong home.html
(async () => {
    console.log('IP_BLOCKER: Script loaded and executing immediately.');
    await checkAndBlockIp();
})();
