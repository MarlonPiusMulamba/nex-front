<template>
  <ion-page>
    <ion-content class="join-content">
      <div class="join-shell">
        <div class="join-card">
          <img src="/logo.png" alt="NexFi" class="join-logo" />
          <h1>Join NexFi</h1>
          <p class="join-lead">
            Your account{{ username ? ` @${username}` : '' }} currently works on the Notice Board only.
            Become a NexFi member to post, follow people, message and be found by others.
          </p>
          <ul class="join-perks">
            <li>Post updates and share media</li>
            <li>Follow friends and send direct messages</li>
            <li>Appear in NexFi search and suggestions</li>
          </ul>
          <p v-if="error" class="join-error">{{ error }}</p>
          <button class="join-btn" :disabled="busy" @click="join">
            {{ busy ? 'Joining…' : 'Join NexFi' }}
          </button>
          <button class="join-skip" @click="skip">Not now, back to Notice Board</button>
        </div>
      </div>
    </ion-content>
  </ion-page>
</template>

<script>
import { IonPage, IonContent } from '@ionic/vue';
import axios from 'axios';
import config from '@/config';

export default {
  name: 'JoinNexFiPage',
  components: { IonPage, IonContent },
  data() {
    return {
      busy: false,
      error: '',
      username: localStorage.getItem('username') || ''
    };
  },
  methods: {
    async join() {
      const userId = localStorage.getItem('userId');
      if (!userId) return this.$router.replace('/login');
      this.busy = true;
      this.error = '';
      try {
        const base = (config.api && config.api.baseURL) || config.API_URL || '';
        const res = await axios.post(`${base}/api/users/${userId}/nexfi-membership`);
        if (res.data && res.data.success) {
          localStorage.setItem('nexfiMember', '1');
          this.$router.replace('/tabs/feed');
        } else {
          this.error = (res.data && res.data.message) || 'Could not join NexFi. Try again.';
        }
      } catch (e) {
        this.error = e.response?.data?.message || 'Could not join NexFi. Try again.';
      } finally {
        this.busy = false;
      }
    },
    skip() {
      this.$router.replace('/notices/bugema');
    }
  }
};
</script>

<style scoped>
.join-content { --background: #f4f5f7; }
.join-shell { min-height: 100%; display: flex; align-items: center; justify-content: center; padding: 20px 16px; }
.join-card { width: 100%; max-width: 420px; background: #fff; border-radius: 16px; padding: 28px 22px; text-align: center; box-shadow: 0 8px 30px rgba(0,0,0,0.08); }
.join-logo { width: 56px; height: 56px; border-radius: 14px; margin-bottom: 10px; }
h1 { margin: 0 0 8px; font-size: 22px; color: #111827; }
.join-lead { color: #4b5563; font-size: 14px; line-height: 1.5; margin: 0 0 14px; }
.join-perks { list-style: none; padding: 0; margin: 0 0 18px; text-align: left; color: #374151; font-size: 13px; }
.join-perks li { padding: 6px 0 6px 22px; position: relative; }
.join-perks li::before { content: '✓'; position: absolute; left: 0; color: #1208a1; font-weight: 700; }
.join-error { color: #dc2626; font-size: 13px; margin: 0 0 10px; }
.join-btn { width: 100%; border: none; border-radius: 10px; padding: 12px; font-size: 15px; font-weight: 700; color: #fff; background: #1208a1; cursor: pointer; }
.join-btn:disabled { opacity: 0.6; }
.join-skip { margin-top: 10px; background: transparent; border: none; color: #6b7280; font-size: 13px; cursor: pointer; }
</style>
