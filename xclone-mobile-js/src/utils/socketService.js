// Socket.IO Service for Real-time Features and Presence Tracking
import { io } from 'socket.io-client';
import config from '../config/index.js';

class SocketService {
    constructor() {
        this.socket = null;
        this.userId = null;
        this.isConnected = false;
        this.heartbeatInterval = null;
        this.onlineStatusCallbacks = [];
        this.activeRooms = new Set();
    }

    connect(userId) {
        if (this.socket && this.isConnected) {
            console.log('✅ Socket already connected');
            return;
        }

        this.userId = userId;
        const apiUrl = config.api?.baseURL || config.baseURL;

        console.log('🔌 Connecting to Socket.IO:', apiUrl);

        this.socket = io(apiUrl, {
            transports: ['websocket', 'polling'],
            // ── Render resilience settings ─────────────────────────────────────
            reconnection: true,
            reconnectionAttempts: Infinity,   // Never give up reconnecting
            reconnectionDelay: 1000,          // Start with 1s delay
            reconnectionDelayMax: 10000,      // Cap at 10s between attempts
            randomizationFactor: 0.3,         // Add jitter to avoid thundering herd
            timeout: 20000,                   // 20s connection timeout
            // Ping settings tuned for video streaming & network congestion resilience
            pingInterval: 25000,              // Ping server every 25s
            pingTimeout: 45000,               // Allow up to 45s so video uplink spikes do not cause false disconnects
        });

        this.socket.on('connect', () => {
            console.log('✅ Socket.IO connected');
            this.isConnected = true;

            // Register user for presence tracking
            this.socket.emit('user:register', { user_id: this.userId });
            // Also join personal room explicitly (needed after reconnects)
            this.socket.emit('join', { user_id: this.userId });
            this.flushPendingRegister();

            // Re-join all active rooms (e.g. space_*, etc.)
            for (const room of this.activeRooms) {
                console.log('🔄 Re-joining room on connect:', room);
                this.socket.emit('join', { room, user_id: this.userId });
            }

            // Start heartbeat
            this.startHeartbeat();
        });

        // Re-register presence after every automatic reconnect so that
        // calls and live chat resume without the user needing to refresh.
        this.socket.on('reconnect', (attemptNumber) => {
            console.log(`🔄 Socket.IO reconnected after ${attemptNumber} attempt(s). Re-registering presence & checking missed notices...`);
            if (this.userId) {
                this.socket.emit('user:register', { user_id: this.userId });
                this.socket.emit('join', { user_id: this.userId });
            }
            this.flushPendingRegister();
            // Re-join all tracked active rooms
            for (const room of this.activeRooms) {
                console.log('🔄 Re-joining room on reconnect:', room);
                this.socket.emit('join', { room, user_id: this.userId });
            }
            window.dispatchEvent(new CustomEvent('socket:reconnected'));
            if (window.notificationService && window.notificationService.checkMissedNotices) {
                window.notificationService.checkMissedNotices();
            }
        });

        this.socket.on('reconnect_attempt', (attemptNumber) => {
            console.log(`⏳ Socket.IO reconnect attempt #${attemptNumber}...`);
        });

        this.socket.on('reconnect_error', (error) => {
            console.warn('⚠️ Socket.IO reconnect error:', error.message);
        });

        this.socket.on('disconnect', () => {
            console.log('❌ Socket.IO disconnected');
            this.isConnected = false;
            this.stopHeartbeat();
        });

        // Listen for online/offline events
        this.socket.on('user:online', (data) => {
            console.log('👤 User came online:', data.user_id);
            this.notifyOnlineStatusChange(data.user_id, true);
        });

        this.socket.on('user:offline', (data) => {
            console.log('👤 User went offline:', data.user_id);
            this.notifyOnlineStatusChange(data.user_id, false);
        });

        // Listen for notifications
        this.socket.on('notification:new', (data) => {
            console.log('🔔 New notification:', data);
            const currentUserId = localStorage.getItem('userId');
            if (!currentUserId || currentUserId === '0' || currentUserId === 'null' || currentUserId === 'undefined') return;
            const targetId = data?.user_id || data?.to_user_id;
            if (targetId && String(targetId) !== String(currentUserId)) return;
            // Trigger notification display
            if (window.notificationService) {
                window.notificationService.handleIncomingNotification(data);
            }
        });

        // Listen for new notice board announcements
        this.socket.on('notice:new', (data) => {
            console.log('📢 New notice board announcement:', data);
            if (window.notificationService) {
                window.notificationService.triggerNoticeNotification(data);
            }
            window.dispatchEvent(new CustomEvent('notice:new', { detail: data }));
        });

        // Listen for feed updates
        this.socket.on('feed:new_post', (data) => {
            console.log('📰 New post in feed:', data);
            // Trigger feed refresh
            window.dispatchEvent(new CustomEvent('feed:refresh'));
        });

        // Listen for call events
        this.socket.on('call:incoming', (data) => {
            console.log('📞 Incoming call:', data);
            window.dispatchEvent(new CustomEvent('call:incoming', { detail: data }));
        });

        this.socket.on('call:ended', (data) => {
            console.log('📞 Call ended:', data);
            window.dispatchEvent(new CustomEvent('call:ended', { detail: data }));
        });

        // Listen for Space (Meeting) events
        this.socket.on('space:ended', (data) => {
            console.log('🏢 Space ended:', data);
            window.dispatchEvent(new CustomEvent('space:ended', { detail: data }));
        });

        this.socket.on('space:participant_joined', (data) => {
            console.log('🏢 Participant joined space:', data);
            window.dispatchEvent(new CustomEvent('space:participant_joined', { detail: data }));
        });

        this.socket.on('space:participant_left', (data) => {
            console.log('🏢 Participant left space:', data);
            window.dispatchEvent(new CustomEvent('space:participant_left', { detail: data }));
        });

        this.socket.on('space:lobby_updated', (data) => {
            console.log('🏢 Space lobby updated:', data);
            window.dispatchEvent(new CustomEvent('space:lobby_updated', { detail: data }));
        });

        this.socket.on('space:state_updated', (data) => {
            console.log('🏢 Space state updated:', data);
            window.dispatchEvent(new CustomEvent('space:state_updated', { detail: data }));
        });

        this.socket.on('space:signal', (data) => {
            console.log('🏢 Space signaling message:', data.type);
            window.dispatchEvent(new CustomEvent('space:signal', { detail: data }));
        });

        // Breakout rooms (BBB-style)
        ['space:breakouts_started', 'space:breakouts_updated', 'space:breakouts_ended', 'space:breakout_assigned', 'space:breakout_broadcast'].forEach((evt) => {
            this.socket.on(evt, (data) => {
                console.log('🏢', evt, data);
                window.dispatchEvent(new CustomEvent(evt, { detail: data }));
            });
        });

        // Talk extras: live polls + breakout help requests
        ['space:poll_updated', 'space:help_requested', 'space:recording'].forEach((evt) => {
            this.socket.on(evt, (data) => {
                console.log('🏢', evt, data);
                window.dispatchEvent(new CustomEvent(evt, { detail: data }));
            });
        });

        // In-call meeting messaging, reactions & moderation
        ['space:chat_message', 'space:reaction', 'space:force_muted', 'space:removed'].forEach((evt) => {
            this.socket.on(evt, (data) => {
                window.dispatchEvent(new CustomEvent(evt, { detail: data }));
            });
        });

        // Listen for Join Requests (Locked Talks)
        this.socket.on('join_request', (data) => {
            console.log('🔒 New join request:', data);
            window.dispatchEvent(new CustomEvent('join_request', { detail: data }));
        });

        this.socket.on('join_request_status', (data) => {
            console.log('🔒 Join request status update:', data);
            window.dispatchEvent(new CustomEvent('join_request_status', { detail: data }));
        });

        // Listen for unread count updates
        this.socket.on('unread:update', (data) => {
            console.log('💾 Unread counts updated:', data);
            // Dispatch events for interested components
            window.dispatchEvent(new CustomEvent('unread-update', { detail: data }));
            window.dispatchEvent(new CustomEvent('dm-refresh', { detail: data }));
            window.dispatchEvent(new CustomEvent('notifications-refresh', { detail: data }));
        });
    }

    disconnect() {
        if (this.socket) {
            this.stopHeartbeat();
            this.socket.disconnect();
            this.socket = null;
            this.isConnected = false;
            this.userId = null;
        }
    }

    /**
     * Connect to a specific backend URL (used for LAN offline mode).
     * Disconnects from current server and reconnects to the local one.
     */
    connectToUrl(url, userId) {
        if (this.socket) {
            this.stopHeartbeat();
            this.socket.disconnect();
            this.socket = null;
        }
        this.isConnected = false;
        this.userId = userId;

        console.log('[Socket] Connecting to LAN backend at:', url);
        this.socket = io(url, {
            transports: ['websocket', 'polling'],
            reconnection: true,
            reconnectionDelay: 2000,
            reconnectionAttempts: 10,
            timeout: 5000
        });

        this.socket.on('connect', () => {
            console.log('[Socket] Connected to LAN backend:', url);
            this.isConnected = true;
            if (userId) {
                this.socket.emit('user:register', { user_id: userId });
                this.socket.emit('join', { user_id: userId });
            }
            for (const room of this.activeRooms) {
                this.socket.emit('join', { room, user_id: userId });
            }
            this.startHeartbeat();
        });

        this.socket.on('disconnect', () => {
            this.isConnected = false;
            this.stopHeartbeat();
        });

        // Re-attach all existing listeners so DM/call flows still work
        this.socket.on('user:online',  (d) => this.notifyOnlineStatusChange(d.user_id, true));
        this.socket.on('user:offline', (d) => this.notifyOnlineStatusChange(d.user_id, false));
        this.socket.on('unread:update', (d) => {
            window.dispatchEvent(new CustomEvent('unread-update', { detail: d }));
        });
        ['space:chat_message', 'space:reaction', 'space:force_muted', 'space:removed', 'space:ended', 'space:participant_joined', 'space:participant_left', 'space:lobby_updated', 'space:state_updated', 'space:signal'].forEach((evt) => {
            this.socket.on(evt, (data) => {
                window.dispatchEvent(new CustomEvent(evt, { detail: data }));
            });
        });
    }

    startHeartbeat() {
        // Send heartbeat every 30 seconds
        this.heartbeatInterval = setInterval(() => {
            if (this.socket && this.isConnected && this.userId) {
                this.socket.emit('user:heartbeat', { user_id: this.userId });
            }
        }, 30000);
    }

    stopHeartbeat() {
        if (this.heartbeatInterval) {
            clearInterval(this.heartbeatInterval);
            this.heartbeatInterval = null;
        }
    }

    // Subscribe to online status changes
    onOnlineStatusChange(callback) {
        this.onlineStatusCallbacks.push(callback);
    }

    notifyOnlineStatusChange(userId, isOnline) {
        this.onlineStatusCallbacks.forEach(callback => {
            try {
                callback(userId, isOnline);
            } catch (err) {
                console.error('Error in online status callback:', err);
            }
        });
    }

    // Join a room (for spaces, DMs, etc.)
    joinRoom(roomId, user = null) {
        if (!roomId) return;
        this.activeRooms.add(roomId);
        const uid = user?.id || this.userId;
        const uname = user?.username || '';
        if (this.socket && this.isConnected) {
            this.socket.emit('join', { room: roomId, user_id: uid, username: uname });
        }
    }

    emit(event, data) {
        if (this.socket && this.isConnected) {
            this.socket.emit(event, data);
        }
    }

    // Leave a room
    leaveRoom(roomId) {
        if (!roomId) return;
        this.activeRooms.delete(roomId);
        if (this.socket && this.isConnected) {
            this.socket.emit('leave', { room: roomId, user_id: this.userId });
        }
    }

    // Register presence + join your personal room. Required for guests too:
    // app-startup registration only covers the logged-in account, so link
    // joiners would otherwise never receive approval/DM/call events.
    registerUser(userId) {
        if (!userId) return;
        if (this.socket && this.isConnected) {
            this.socket.emit('user:register', { user_id: userId });
            this.socket.emit('join', { user_id: userId });
        } else {
            this._pendingRegister = userId;
        }
    }

    flushPendingRegister() {
        if (this._pendingRegister && this.socket && this.isConnected) {
            const uid = this._pendingRegister;
            this._pendingRegister = null;
            this.registerUser(uid);
        }
    }
}

export default new SocketService();
