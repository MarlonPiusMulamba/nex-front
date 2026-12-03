<template>
  <div
    v-if="loading || slides.length > 0"
    class="trending-media-widget"
    @mouseenter="paused = true"
    @mouseleave="paused = false"
  >
    <div class="tmw-header">
      <div class="tmw-title-wrap">
        <span class="tmw-dot"></span>
        <h3>Trending Highlights</h3>
      </div>
      <span v-if="slides.length > 1" class="tmw-count">
        {{ activeIndex + 1 }} / {{ slides.length }}
      </span>
    </div>

    <div v-if="loading && slides.length === 0" class="tmw-loading">
      <ion-spinner name="crescent"></ion-spinner>
    </div>

    <div v-else class="tmw-viewport" @click="openSlide(slides[activeIndex])">
      <transition name="tmw-fade" mode="out-in">
        <div
          v-if="slides[activeIndex]?.isTextFlyer"
          :key="'txt-' + slides[activeIndex]?.key"
          class="tmw-text-flyer"
        >
          <div class="tmw-flyer-top">
            <span class="tmw-flyer-badge">TRENDING</span>
            <span class="tmw-flyer-handle">@{{ slides[activeIndex].username }}</span>
          </div>
          <div class="tmw-flyer-quote">“{{ slides[activeIndex].fullText }}”</div>
          <div class="tmw-flyer-foot">
            <span v-if="slides[activeIndex].likes > 0">♥ {{ slides[activeIndex].likes }}</span>
            <span v-if="slides[activeIndex].comments > 0">💬 {{ slides[activeIndex].comments }}</span>
            <span class="tmw-flyer-cta">Read post →</span>
          </div>
        </div>

        <div v-else :key="'img-' + slides[activeIndex]?.key" class="tmw-img-wrap">
          <img
            :src="slides[activeIndex]?.src"
            class="tmw-img"
            alt="Trending post highlight"
            @error="onImgError(activeIndex)"
          />
          <div class="tmw-overlay" v-if="slides[activeIndex]?.caption || slides[activeIndex]?.username">
            <span class="tmw-user">@{{ slides[activeIndex].username }}</span>
            <span v-if="slides[activeIndex].caption" class="tmw-caption">
              {{ slides[activeIndex].caption }}
            </span>
          </div>
        </div>
      </transition>
    </div>

    <div v-if="slides.length > 1" class="tmw-dots">
      <button
        v-for="(s, idx) in slides"
        :key="s.key"
        type="button"
        class="tmw-dot-btn"
        :class="{ active: idx === activeIndex }"
        @click.stop="activeIndex = idx"
        :aria-label="'Slide ' + (idx + 1)"
      ></button>
    </div>
  </div>
</template>

<script>
import { IonSpinner } from '@ionic/vue';
import axios from 'axios';
import config from '@/config/index.js';

export default {
  name: 'TrendingMediaWidget',
  components: { IonSpinner },
  data() {
    return {
      slides: [],
      loading: false,
      activeIndex: 0,
      paused: false,
      timer: null,
      API_URL: config.api.baseURL,
      userId: localStorage.getItem('userId') || 0
    };
  },
  methods: {
    resolveMediaUrl(raw) {
      if (!raw || typeof raw !== 'string') return '';
      if (raw.startsWith('http') || raw.startsWith('data:')) return raw;
      const base = String(this.API_URL || '').replace(/\/$/, '');
      const path = raw.startsWith('/') ? raw : '/' + raw;
      return `${base}${path}`;
    },
    async loadTrendingMedia() {
      this.loading = true;
      try {
        const res = await axios.post(`${this.API_URL}/api/feed`, {
          user_id: this.userId || 0,
          mode: 'foryou',
          limit: 60,
          offset: 0
        });
        const posts = res.data?.posts || [];
        const seen = new Set();
        const candidates = [];
        const now = Date.now();

        for (const post of posts) {
          if (!post?.post_id || seen.has(post.post_id)) continue;
          let imgSrc = '';
          if (Array.isArray(post.media)) {
            const imgItem = post.media.find(m => m && m.type === 'image' && m.data);
            if (imgItem) imgSrc = this.resolveMediaUrl(imgItem.data);
          }
          if (!imgSrc && post.image) {
            imgSrc = this.resolveMediaUrl(post.image);
          }

          const cleanText = (post.content || '').replace(/\s+/g, ' ').trim();
          if (!imgSrc && !cleanText) continue;

          seen.add(post.post_id);
          const likes = Number(post.likes) || 0;
          const comments = Number(post.comments) || 0;
          const reposts = Number(post.reposts) || 0;
          const engagement = likes * 2 + comments * 3 + reposts * 4;
          const createdMs = post.timestamp ? new Date(post.timestamp).getTime() : now;
          const ageHours = Number.isFinite(createdMs) ? Math.max(0, (now - createdMs) / 3600000) : 24;
          const hotScore = engagement > 0 ? (engagement + 1) / Math.pow(ageHours + 2, 1.2) : 0;

          candidates.push({
            key: `${post.post_id}`,
            post_id: post.post_id,
            src: imgSrc,
            isTextFlyer: !imgSrc,
            username: post.username || 'nexgo',
            caption: cleanText.slice(0, 70),
            fullText: cleanText.slice(0, 140),
            likes,
            comments,
            engagement,
            hotScore
          });
        }

        // Social-media Hot/Trending ranking across all posts (pics + text flyers equally);
        // fall back to latest 3 posts if fewer than 3 have engagement.
        const trending = candidates
          .filter(c => c.engagement > 0)
          .sort((a, b) => b.hotScore - a.hotScore);

        if (trending.length >= 10) {
          this.slides = trending.slice(0, 10);
        } else if (trending.length > 0) {
          const usedIds = new Set(trending.map(c => c.post_id));
          const latestFill = candidates.filter(c => !usedIds.has(c.post_id));
          this.slides = [...trending, ...latestFill].slice(0, 10);
        } else {
          this.slides = candidates.slice(0, 3);
        }
        this.activeIndex = 0;
        this.startTimer();
      } catch (err) {
        console.error('TrendingMediaWidget load error:', err);
      } finally {
        this.loading = false;
      }
    },
    startTimer() {
      this.stopTimer();
      if (this.slides.length <= 1) return;
      this.timer = setInterval(() => {
        if (!this.paused && this.slides.length > 1) {
          this.activeIndex = (this.activeIndex + 1) % this.slides.length;
        }
      }, 3500);
    },
    stopTimer() {
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    },
    onImgError(idx) {
      this.slides.splice(idx, 1);
      if (this.activeIndex >= this.slides.length) {
        this.activeIndex = 0;
      }
    },
    openSlide(slide) {
      if (!slide?.post_id) return;
      this.$router.push({ path: '/tabs/feed', query: { post: slide.post_id } });
    }
  },
  mounted() {
    this.loadTrendingMedia();
  },
  beforeUnmount() {
    this.stopTimer();
  }
};
</script>

<style scoped>
.trending-media-widget {
  background: var(--ion-background-color, #fff);
  border-radius: 16px;
  padding: 14px;
  margin-bottom: 16px;
  border: 1px solid rgba(15, 20, 40, 0.08);
  overflow: hidden;
}

.tmw-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.tmw-title-wrap {
  display: flex;
  align-items: center;
  gap: 7px;
}

.tmw-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #daa520;
}

.tmw-header h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
  color: #0b0f1f;
}

.tmw-count {
  font-size: 11px;
  font-weight: 700;
  color: #0b0f1f;
  background: rgba(218, 165, 32, 0.16);
  padding: 2px 8px;
  border-radius: 999px;
}

.tmw-loading {
  display: flex;
  justify-content: center;
  padding: 36px 0;
}

.tmw-viewport {
  position: relative;
  width: 100%;
  height: 210px;
  border-radius: 12px;
  overflow: hidden;
  cursor: pointer;
  background: #0b0f1f;
}

.tmw-img-wrap {
  position: relative;
  width: 100%;
  height: 100%;
}

.tmw-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.tmw-text-flyer {
  width: 100%;
  height: 100%;
  padding: 16px;
  box-sizing: border-box;
  background: linear-gradient(135deg, #0b0f1f 0%, #1b2442 100%);
  color: #ffffff;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.tmw-flyer-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.tmw-flyer-badge {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.7px;
  padding: 3px 8px;
  border-radius: 999px;
  background: #f5c542;
  color: #0b0f1f;
}

.tmw-flyer-handle {
  font-size: 12px;
  font-weight: 700;
  color: #f5c542;
}

.tmw-flyer-quote {
  font-size: 14.5px;
  font-weight: 700;
  line-height: 1.4;
  color: #ffffff;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.tmw-flyer-foot {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 11.5px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.78);
}

.tmw-flyer-cta {
  margin-left: auto;
  color: #f5c542;
  font-weight: 700;
}

.tmw-overlay {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 22px 10px 8px;
  background: linear-gradient(transparent, rgba(11, 15, 31, 0.82));
  color: #fff;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tmw-user {
  font-size: 11px;
  font-weight: 800;
  color: #f5c542;
}

.tmw-caption {
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tmw-dots {
  display: flex;
  justify-content: center;
  gap: 6px;
  margin-top: 10px;
}

.tmw-dot-btn {
  width: 7px;
  height: 7px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: rgba(11, 15, 31, 0.18);
  cursor: pointer;
  transition: width 0.2s, background 0.2s;
}

.tmw-dot-btn.active {
  width: 18px;
  background: #0b0f1f;
}

.tmw-fade-enter-active,
.tmw-fade-leave-active {
  transition: opacity 0.35s ease;
}

.tmw-fade-enter-from,
.tmw-fade-leave-to {
  opacity: 0;
}
</style>
