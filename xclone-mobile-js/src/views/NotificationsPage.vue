<template>
  <ion-page>
    <ion-header class="ion-no-border">
      <ion-toolbar class="notif-toolbar">
        <ion-title class="notif-header-title">Notifications</ion-title>
        <ion-buttons slot="end">
          <button
            type="button"
            class="mark-read-pill"
            @click="markAllRead"
            :disabled="loading || notifications.length === 0"
          >
            Mark all read
          </button>
        </ion-buttons>
      </ion-toolbar>
      <div class="notif-filters" v-if="!loading && notifications.length > 0">
        <button
          v-for="tab in filterTabs"
          :key="tab.key"
          type="button"
          class="notif-filter-pill"
          :class="{ active: activeFilter === tab.key }"
          @click="activeFilter = tab.key"
        >
          {{ tab.label }}
        </button>
      </div>
    </ion-header>

    <ion-content class="notif-content">
      <div v-if="loading" class="loading-container">
        <ion-spinner></ion-spinner>
      </div>

      <div v-else>
        <div v-if="filteredNotifications.length === 0" class="empty-state">
          <div class="empty-emoji">🔔</div>
          <div class="empty-title">You're all caught up</div>
          <div class="empty-sub">No notifications in this view right now.</div>
        </div>

        <div v-else class="notif-list">
          <div
            v-for="n in filteredNotifications"
            :key="n.id"
            class="notif-row"
            :class="{ unread: !n.read }"
            @click="openNotification(n)"
          >
            <div class="notif-avatar-wrap">
              <img
                :src="getImageUrl(n.actor_profile_pic)"
                class="notif-avatar"
                alt=""
                @error="e => (e.target.src = defaultAvatar)"
              />
              <span class="notif-type-badge" :class="'type-' + (n.type || 'default')">
                <ion-icon :icon="getTypeIcon(n.type)"></ion-icon>
              </span>
            </div>

            <div class="notif-body">
              <div class="notif-message-row">
                <span class="notif-message">{{ n.message || fallbackMessage(n) }}</span>
                <VerificationBadge :tier="n.actor_verification_tier" />
              </div>
              <div class="notif-time">{{ formatRelativeTime(n.created_at) }}</div>
            </div>

            <span v-if="!n.read" class="notif-dot"></span>
          </div>
        </div>
      </div>
    </ion-content>
  </ion-page>
</template>

<script>
import {
  IonPage,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonSpinner,
  IonButtons,
  IonIcon
} from '@ionic/vue';
import { mail, chatbubble, heart, personAdd, notifications as notificationsIcon } from 'ionicons/icons';
import axios from 'axios';
import config from '@/config/index.js';
import VerificationBadge from '@/components/VerificationBadge.vue';
import { saveNotificationsOffline, getOfflineNotifications, isNetworkOffline } from '@/utils/offlineDb.js';

export default {
  name: 'NotificationsPage',
  components: {
    IonPage,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonSpinner,
    IonButtons,
    IonIcon,
    VerificationBadge
  },
  data() {
    return {
      userId: localStorage.getItem('userId'),
      API_URL: config.api.baseURL,
      notifications: [],
      loading: false,
      activeFilter: 'all',
      filterTabs: [
        { key: 'all', label: 'All' },
        { key: 'unread', label: 'Unread' },
        { key: 'messages', label: 'Messages' },
        { key: 'activity', label: 'Activity' }
      ],
    defaultAvatar:
        'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%23cbd5e0"%3E%3Cpath d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/%3E%3C/svg%3E'
    };
  },
  computed: {
    filteredNotifications() {
      if (this.activeFilter === 'unread') {
        return this.notifications.filter(n => !n.read);
      }
      if (this.activeFilter === 'messages') {
        return this.notifications.filter(n => n.type === 'message' || (n.message || '').toLowerCase().includes('sent you a message'));
      }
      if (this.activeFilter === 'activity') {
        return this.notifications.filter(n => n.type !== 'message' && !(n.message || '').toLowerCase().includes('sent you a message'));
      }
      return this.notifications;
    }
  },
  methods: {
    getTypeIcon(type) {
      if (type === 'message') return mail;
      if (type === 'like') return heart;
      if (type === 'follow') return personAdd;
      if (type === 'comment' || type === 'mention') return chatbubble;
      return notificationsIcon;
    },
    getImageUrl(imageData) {
      if (!imageData || imageData === '') return this.defaultAvatar;
      if (typeof imageData !== 'string') return this.defaultAvatar;
      if (imageData.startsWith('http')) return imageData;
      if (imageData.startsWith('data:image')) return imageData;
      if (imageData.startsWith('/static/')) return `${this.API_URL}${imageData}`;
      // Fix: Handle base64 images properly
      if (imageData.length > 100 && !imageData.startsWith('http') && !imageData.startsWith('data:image') && !imageData.startsWith('/static/')) {
        return `data:image/png;base64,${imageData}`;
      }
      return imageData;
    },

    fallbackMessage(n) {
      if (n?.type === 'follow') return `@${n.actor_username} followed you`;
      if (n?.type === 'mention') return `@${n.actor_username} mentioned you`;
      if (n?.type === 'new_post') return `@${n.actor_username} posted`;
      return 'Notification';
    },

    formatRelativeTime(timestamp) {
      try {
        const date = new Date(timestamp);
        const now = new Date();
        const diffMs = now - date;
        const diffSec = Math.floor(diffMs / 1000);
        if (diffSec < 60) return 'Just now';
        const diffMin = Math.floor(diffSec / 60);
        if (diffMin < 60) return `${diffMin}m ago`;
        const diffH = Math.floor(diffMin / 60);
        if (diffH < 24) return `${diffH}h ago`;
        const diffD = Math.floor(diffH / 24);
        if (diffD < 7) return `${diffD}d ago`;
        return date.toLocaleDateString();
      } catch {
        return '';
      }
    },

    async loadNotifications() {
      if (!this.userId) {
        this.$router.push('/login');
        return;
      }
      this.loading = true;
      try {
        // Handle offline
        if (isNetworkOffline()) {
          console.log('📡 OFFLINE: Loading notifications from IndexedDB');
          const cachedNotifs = await getOfflineNotifications();
          if (cachedNotifs && cachedNotifs.length > 0) {
            this.notifications = cachedNotifs;
            this.loading = false;
            return;
          }
        }

        const res = await axios.get(`${this.API_URL}/api/notifications`, {
          params: { user_id: this.userId, limit: 50, offset: 0 }
        });
        
        this.notifications = res.data.notifications || [];

        // Save to offline DB
        if (this.notifications.length > 0) {
          await saveNotificationsOffline(this.notifications);
        }
      } catch (e) {
        console.error('Load notifications error:', e);
        // Fallback to offline on error
        const cachedNotifs = await getOfflineNotifications();
        if (cachedNotifs) {
          this.notifications = cachedNotifs;
        } else {
          this.notifications = [];
        }
      } finally {
        this.loading = false;
      }
    },

    async markRead(notificationId) {
      try {
        const item = this.notifications.find(n => n.id === notificationId);
        if (item) item.read = 1;
        await saveNotificationsOffline(this.notifications);
        await axios.post(`${this.API_URL}/api/notifications/mark_read`, {
          user_id: this.userId,
          notification_id: notificationId
        });
        window.dispatchEvent(new Event('notifications-refresh'));
      } catch (e) {
        console.error('Mark read error:', e);
      }
    },

    async markAllRead() {
      try {
        this.notifications.forEach(n => { n.read = 1; });
        await saveNotificationsOffline(this.notifications);
        await axios.post(`${this.API_URL}/api/notifications/mark_all_read`, {
          user_id: this.userId
        });
        window.dispatchEvent(new Event('notifications-refresh'));
      } catch (e) {
        console.error('Mark all read error:', e);
      }
    },

    async openNotification(n) {
      if (!n) return;
      if (!n.read) await this.markRead(n.id);

      if (n.type === 'mention' && n.post_id) {
        this.$router.push({ path: '/tabs/feed', query: { post_id: n.post_id } });
        return;
      }

      if ((n.type === 'follow' || n.type === 'new_post') && n.actor_username) {
        this.$router.push(`/tabs/profile/${n.actor_username}`);
        return;
      }

      if (n.post_id) {
        this.$router.push({ path: '/tabs/feed', query: { post_id: n.post_id } });
      }
    }
  },
  mounted() {
    this.loadNotifications();
    window.addEventListener('notifications-refresh', this.loadNotifications);
  },
  beforeUnmount() {
    window.removeEventListener('notifications-refresh', this.loadNotifications);
  }
};
</script>

<style scoped>
.notif-toolbar {
  --background: #fff;
  --min-height: 54px;
  padding: 0 8px;
}

.notif-header-title {
  font-weight: 800;
  font-size: 19px;
  color: #0b0f1f;
}

.mark-read-pill {
  background: #f3f4f9;
  color: #0b0f1f;
  border: none;
  border-radius: 999px;
  padding: 7px 14px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: background .15s, opacity .15s;
}
.mark-read-pill:hover { background: rgba(218, 165, 32, 0.16); }
.mark-read-pill:disabled { opacity: 0.4; cursor: default; }

.notif-filters {
  display: flex;
  gap: 8px;
  padding: 4px 16px 12px;
  background: #fff;
  border-bottom: 1px solid rgba(15, 20, 40, 0.06);
  overflow-x: auto;
}

.notif-filter-pill {
  border: none;
  border-radius: 999px;
  padding: 6px 14px;
  font-size: 13px;
  font-weight: 700;
  background: #f3f4f9;
  color: #5b6275;
  cursor: pointer;
  white-space: nowrap;
  transition: all .15s;
}
.notif-filter-pill.active {
  background: #0b0f1f;
  color: #f5c542;
}

.notif-content { --background: #fff; }

.loading-container {
  display: flex;
  justify-content: center;
  padding: 36px 0;
}

.empty-state {
  padding: 56px 24px;
  text-align: center;
}
.empty-emoji { font-size: 38px; margin-bottom: 8px; }
.empty-title { font-size: 17px; font-weight: 800; color: #0b0f1f; }
.empty-sub { font-size: 13.5px; color: #6b7280; margin-top: 4px; }

.notif-list { display: flex; flex-direction: column; }

.notif-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 16px;
  border-bottom: 1px solid rgba(15, 20, 40, 0.05);
  cursor: pointer;
  transition: background .15s;
}
.notif-row:hover { background: rgba(15, 20, 40, 0.02); }
.notif-row.unread { background: rgba(218, 165, 32, 0.06); }

.notif-avatar-wrap {
  position: relative;
  width: 44px;
  height: 44px;
  flex-shrink: 0;
}

.notif-avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  object-fit: cover;
  background: #eef0f6;
  border: 1.5px solid rgba(218, 165, 32, 0.22);
}

.notif-type-badge {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #0b0f1f;
  color: #f5c542;
  border: 2px solid #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
}

.notif-body {
  flex: 1;
  min-width: 0;
}

.notif-message-row {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.notif-message {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
  color: #0b0f1f;
}

.notif-time {
  margin-top: 3px;
  font-size: 12px;
  color: #6b7280;
}

.notif-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #daa520;
  flex-shrink: 0;
}
</style>
