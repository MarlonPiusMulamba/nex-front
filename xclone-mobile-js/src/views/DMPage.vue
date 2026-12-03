
<template>
  <ion-page>
    <!-- Main Conversations List View -->
    <ion-header v-if="!selectedChat" class="ion-no-border">
      <ion-toolbar>
        <ion-title>Messages</ion-title>
        <ion-buttons slot="end">
          <ion-button @click="openPendingInvitationsModal">
            <ion-icon :icon="chatbubbles"></ion-icon>
            <ion-badge v-if="pendingInvitations.length > 0" color="danger" style="position: absolute; top: 0; right: 0;">
              {{ pendingInvitations.length }}
            </ion-badge>
          </ion-button>
          <ion-button @click="openSearchModal">
            <ion-icon :icon="search"></ion-icon>
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
      
      <!-- Search Bar -->
      <ion-toolbar>
        <ion-searchbar 
          v-model="searchQuery"
          placeholder="Search conversations"
          @ionInput="filterConversations"
          :animated="true">
        </ion-searchbar>
      </ion-toolbar>
    </ion-header>

    <!-- Chat View Header -->
    <ion-header v-else class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-button @click="closeChat">
            <ion-icon :icon="arrowBack"></ion-icon>
          </ion-button>
        </ion-buttons>
        <ion-title class="chat-header">
          <div class="chat-header-content">
            <img :src="getImageUrl(selectedChat.profile_pic)" class="header-avatar" alt="Avatar" />
            <div class="header-info">
              <div class="header-username-row">
                <span class="header-username">{{ selectedChat.username }}</span>
                <VerificationBadge :tier="selectedChat.verification_tier" />
              </div>
              <div class="header-status-row">
                <div class="header-status">{{ selectedChat.online ? 'Online' : 'Offline' }}</div>
                <div v-if="isLanReachable(selectedChat.user_id)" class="lan-badge">
                  <ion-icon :icon="flash" class="lan-icon"></ion-icon>
                  LAN
                </div>
              </div>
            </div>
          </div>
        </ion-title>
        <ion-buttons slot="end">
          <ion-button @click="startCall('voice')">
            <ion-icon :icon="call"></ion-icon>
          </ion-button>
          <ion-button @click="startCall('video')">
            <ion-icon :icon="videocam"></ion-icon>
          </ion-button>
          <ion-button @click="ghostMode = !ghostMode" :class="{ 'ghost-active': ghostMode }">
            <ion-icon :icon="ghostMode ? eyeOff : eye"></ion-icon>
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content :fullscreen="true">
      <!-- Pull to refresh for conversations -->
      <ion-refresher v-if="!selectedChat" slot="fixed" @ionRefresh="refreshConversations($event)">
        <ion-refresher-content></ion-refresher-content>
      </ion-refresher>

      <!-- Conversations List -->
      <div v-if="!selectedChat" class="conversations-list">
        <!-- Loading State -->
        <div v-if="isLoading" class="loading-container">
          <ion-spinner></ion-spinner>
        </div>

        <!-- Empty State -->
        <div v-else-if="filteredConversations.length === 0" class="empty-state">
          <ion-icon :icon="chatbubbles" class="empty-icon"></ion-icon>
          <h3>No messages yet</h3>
          <p>Start a conversation by searching for users</p>
          <ion-button @click="openSearchModal" fill="solid" class="gold-btn">
            <ion-icon :icon="search" slot="start"></ion-icon>
            Find Users
          </ion-button>
        </div>

        <!-- Conversation Items -->
        <div 
          v-for="conv in filteredConversations" 
          :key="conv.user_id"
          class="conversation-item"
          @click="openChat(conv)">
          <div class="conv-avatar-container">
            <img :src="getImageUrl(conv.profile_pic)" class="conv-avatar" alt="Avatar" />
            <div v-if="conv.online" class="online-indicator"></div>
          </div>
          <div class="conv-content">
            <div class="conv-header">
              <div class="conv-username-row">
                <span class="conv-username">{{ conv.username }}</span>
                <VerificationBadge :tier="conv.verification_tier" />
                <div v-if="isLanReachable(conv.user_id)" class="lan-badge list-badge">
                  <ion-icon :icon="flash" class="lan-icon"></ion-icon>
                  LAN
                </div>
              </div>
              <span class="conv-time">{{ formatTime(conv.last_message_time) }}</span>
            </div>
            <div class="conv-preview">
              <ion-icon 
                v-if="conv.last_message_sent_by_me" 
                :icon="conv.last_message_read ? checkmarkDone : checkmark"
                :class="['read-receipt', { 'read': conv.last_message_read }]">
              </ion-icon>
              <span :class="{ 'unread-text': conv.unread_count > 0 }">
                {{ conv.last_message || 'No messages yet' }}
              </span>
            </div>
          </div>
          <div v-if="conv.unread_count > 0" class="unread-badge">
            {{ conv.unread_count }}
          </div>
        </div>
      </div>

      <!-- Chat Messages View -->
      <div v-else class="chat-container" ref="chatContainer" :class="{ 'ghost-mode-view': ghostMode }">
        <!-- Animated ambient background -->
        <div class="chat-ambient" :class="'ambient-' + currentMoodAtmosphere">
          <div class="ambient-orb orb-1"></div>
          <div class="ambient-orb orb-2"></div>
          <div class="ambient-orb orb-3"></div>
        </div>

        <div v-if="loadingMessages" class="loading-container nexfi-loading">
          <div class="loading-ring"></div>
        </div>
        
        <div v-else class="chat-messages">
          <!-- Date Separator -->
          <div class="date-separator" v-if="messages.length > 0">
            <span>{{ formatChatDate(messages[0]?.timestamp) }}</span>
          </div>

          <!-- Messages -->
          <div
            v-for="msg in messages"
            :key="msg.id"
            :id="'msg-' + msg.id"
            :data-msg-id="msg.id"
            :class="['msg-row', msg.sent_by_me ? 'sent' : 'received']"
            @touchstart="onMsgTouchStart(msg, $event)"
            @touchend="onMsgTouchEnd"
            @contextmenu.prevent="replyToMessage(msg)"
            @dblclick="replyToMessage(msg)">

            <!-- Quick Reply Action Button (WhatsApp Style) -->
            <button 
              class="msg-quick-reply-btn"
              @click.stop="replyToMessage(msg)"
              title="Reply to message"
            >
              <ion-icon :icon="arrowUndoOutline"></ion-icon>
            </button>

            <!-- Mood badge -->
            <div v-if="msg.mood" class="mood-label" :class="'mood-' + msg.mood">
              {{ moodMap[msg.mood]?.icon }} {{ moodMap[msg.mood]?.label }}
            </div>

            <div class="msg-card" :class="[
              msg.sent_by_me ? 'sent-card' : 'received-card',
              msg.mood ? 'mood-card mood-card--' + msg.mood : ''
            ]"
            :style="msg.mood && moodMap[msg.mood] ? { '--msg-glow': moodMap[msg.mood].glow } : {}"
            >
              <!-- Reply Quote (WhatsApp Style) -->
              <div 
                v-if="msg.reply_to_preview || msg.reply_to_text" 
                class="msg-reply-quote"
                @click.stop="scrollToMsg(msg.reply_to_id)"
                title="Click to jump to original message"
              >
                <div class="reply-quote-bar"></div>
                <div class="reply-quote-content">
                  <span class="reply-quote-sender">{{ msg.reply_to_username || 'Quoted Message' }}</span>
                  <span class="reply-quote-text">{{ msg.reply_to_preview || msg.reply_to_text }}</span>
                </div>
              </div>

              <img v-if="msg.image" :src="getImageUrl(msg.image)" class="message-image" alt="Image" />

              <!-- Voice Drop Player -->
              <VoiceDrop
                v-if="msg.voice"
                :msg="msg"
                :isSent="msg.sent_by_me"
                @reply-timestamp="onVoiceTimestampReply"
              />

              <div v-if="msg.text" class="msg-text" v-html="formatPostContent(msg.text)" @click="onPostTextClick($event)"></div>
              <div class="msg-meta">
                <span class="msg-time">{{ formatMessageTime(msg.timestamp) }}</span>
                <span v-if="msg.sent_by_me" class="msg-status-icon" :title="msg.status">
                  <span v-if="msg.status === 'local'" class="status-local">⌧</span>
                  <span v-else-if="msg.status === 'delivered'" class="status-delivered">🤝</span>
                  <span v-else class="msg-read" :class="{ 'seen': msg.read }">{{ msg.read ? '✔✔' : '✔' }}</span>
                </span>
              </div>
            </div>
          </div>

          <!-- Typing indicator -->
          <div v-if="partnerTyping" class="typing-row">
            <div 
              class="typing-card"
              :class="partnerMood ? 'typing-mood typing-mood--' + partnerMood : ''"
              :style="partnerMood && moodMap[partnerMood] ? { '--mood-glow': moodMap[partnerMood].glow } : {}"
            >
              <span class="typing-emoji" v-if="partnerMood && moodMap[partnerMood]">{{ moodMap[partnerMood].icon }}</span>
              <span class="typing-label">
                <template v-if="partnerMood && moodMap[partnerMood]">
                  typing a <em>{{ moodMap[partnerMood].label.toLowerCase() }}</em> message
                </template>
                <template v-else>crafting a thought</template>
              </span>
              <div class="typing-dots" :class="partnerMood ? 'dots-mood-' + partnerMood : ''">
                <span></span><span></span><span></span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- AI Suggestions -->
      <div v-if="selectedChat && aiSuggestions.length > 0" class="ai-suggestions-bar">
        <div 
          v-for="sugg in aiSuggestions" 
          :key="sugg"
          class="ai-suggestion-chip"
          @click="useSuggestion(sugg)">
          {{ sugg }}
        </div>
      </div>

      <!-- Message Input -->
      <div v-if="selectedChat" class="nexfi-input-area">
        <!-- Mood Picker -->
        <transition name="mood-fade">
          <div v-if="showMoodPicker" class="mood-picker">
            <button
              v-for="(mood, key) in moodMap"
              :key="key"
              class="mood-option"
              :class="{ 'selected': selectedMood === key }"
              @click="selectMood(key)">
              {{ mood.icon }}
              <span>{{ mood.label }}</span>
            </button>
          </div>
        </transition>

        <!-- Reply Bar (WhatsApp Style Preview Above Composer) -->
        <transition name="slide-up">
          <div v-if="replyingTo" class="vd-reply-bar">
            <div class="reply-bar-accent"></div>
            <div class="reply-bar-body">
              <span class="reply-bar-label">
                <ion-icon :icon="arrowUndoOutline" class="reply-bar-icon"></ion-icon>
                Replying to <strong class="reply-bar-user">@{{ replyingTo.username }}</strong>
              </span>
              <span class="reply-bar-preview">{{ replyingTo.preview || replyingTo.text }}</span>
            </div>
            <button class="reply-bar-close" @click="clearReply" title="Cancel reply">✕</button>
          </div>
        </transition>

        <!-- Image preview strip -->
        <div v-if="imagePreview" class="image-preview-strip">
          <img :src="imagePreview" class="preview-thumb" />
          <button class="remove-preview" @click="imagePreview = null">✕</button>
        </div>

        <div class="input-bar" v-if="!pendingVoiceNote">
          <button class="input-action-btn" @click="attachImage">
            <ion-icon :icon="add"></ion-icon>
          </button>
          
          <button 
            class="input-action-btn mood-trigger"
            :class="{ 'mood-active': selectedMood }"
            @click="showMoodPicker = !showMoodPicker"
            :title="selectedMood ? moodMap[selectedMood]?.label : 'Set mood'">
            <span v-if="selectedMood">{{ moodMap[selectedMood]?.icon }}</span>
            <span v-else>🎭</span>
          </button>

          <div class="textarea-wrap">
            <ion-textarea
              ref="messageInput"
              v-model="messageText"
              :placeholder="inputPlaceholder"
              :auto-grow="true"
              :rows="1"
              class="nexfi-textarea"
              @ionInput="onTyping">
            </ion-textarea>
          </div>

          <button class="input-action-btn emoji-btn" @click="toggleEmojiPicker">
            <ion-icon :icon="happy"></ion-icon>
          </button>
          <EmojiPicker v-if="showEmojiPicker" @select="addEmoji" class="dm-emoji-picker" />

          <button 
            v-if="messageText.trim() || imagePreview"
            class="send-fab"
            @click="sendMessage"
            :disabled="isSending">
            <ion-spinner v-if="isSending" name="crescent"></ion-spinner>
            <ion-icon v-else :icon="send"></ion-icon>
          </button>
          <button 
            v-else
            class="mic-fab"
            :class="{ 'recording': isRecording }"
            @touchstart.prevent="startRecording"
            @touchend.prevent="stopRecording"
            @mousedown="startRecording"
            @mouseup="stopRecording">
            <ion-icon :icon="mic"></ion-icon>
            <div v-if="isRecording" class="mic-pulse"></div>
          </button>
        </div>

        <!-- Pending Voice Drop Preview -->
        <transition name="slide-up">
          <div v-if="pendingVoiceNote" class="vd-pending-bar">
            <div class="vd-pending-header">
              <span class="vd-pending-label">🎙 Voice Drop</span>
              <span v-if="pendingVoiceNote.transcript" class="vd-pending-transcript">{{ pendingVoiceNote.transcript.slice(0, 60) }}{{ pendingVoiceNote.transcript.length > 60 ? '...' : '' }}</span>
              <span v-if="pendingVoiceNote.mood" class="vd-pending-mood">
                {{ voiceMoodConfig[pendingVoiceNote.mood]?.icon }} {{ voiceMoodConfig[pendingVoiceNote.mood]?.label }}
              </span>
            </div>
            <div class="vd-pending-controls">
              <button class="voice-ctrl-btn delete" @click="deletePendingVoice">
                <ion-icon :icon="trash"></ion-icon>
              </button>
              <div class="voice-preview-bubble">
                <button class="preview-play-btn" @click="togglePendingPlayback">
                  <ion-icon :icon="isPlayingPending ? pause : play"></ion-icon>
                </button>
                <div class="preview-wave">
                  <div
                    v-for="n in 30"
                    :key="n"
                    class="preview-wave-bar"
                    :class="{ 'active': (n/30)*100 < playbackProgress }"
                    :style="{ height: (Math.sin(n * 0.5) * 5 + 12) + 'px' }">
                  </div>
                </div>
                <span class="preview-duration">{{ formatDuration(pendingVoiceNote.duration) }}</span>
              </div>
              <button class="send-fab send-pending" @click="sendVoiceNote" :disabled="isSending">
                <ion-spinner v-if="isSending" name="crescent"></ion-spinner>
                <ion-icon v-else :icon="send"></ion-icon>
              </button>
            </div>
          </div>
        </transition>

        <!-- Energy Ring Recording Overlay -->
        <transition name="ring-fade">
          <div v-if="isRecording" class="vd-ring-overlay">
            <div class="vd-ring-wrap">
              <svg width="200" height="200" class="vd-ring-svg">
                <circle cx="100" cy="100" r="80" fill="none" stroke="rgba(218,165,32,0.08)" stroke-width="2"/>
                <circle
                  cx="100" cy="100"
                  :r="56 + recordingAmplitude * 24"
                  fill="rgba(218,165,32,0.035)"
                  :stroke="recordingAmplitude > 0.6 ? '#ef4444' : '#daa520'"
                  stroke-width="2.5"
                  style="transition:all 0.08s ease;"
                />
                <circle
                  cx="100" cy="100"
                  :r="72 + recordingAmplitude * 28"
                  fill="none"
                  :stroke="recordingAmplitude > 0.6 ? 'rgba(239,68,68,0.25)' : 'rgba(218,165,32,0.18)'"
                  stroke-width="1"
                  style="transition:all 0.12s ease;"
                />
              </svg>
              <div class="vd-ring-center">
                <span class="vd-ring-timer">{{ formatDuration(recordingDuration) }}</span>
                <span class="vd-ring-dot">● REC</span>
              </div>
            </div>
            <p v-if="voiceDropTranscript" class="vd-live-transcript">{{ voiceDropTranscript }}</p>
            <button class="vd-rec-cancel" @click.stop="cancelRecording">✕ Cancel</button>
          </div>
        </transition>
      </div>
    </ion-content>

    <!-- Search Users Modal -->
    <ion-modal :is-open="showSearchModal" @will-present="onSearchModalWillPresent" @did-dismiss="closeSearchModal" class="find-users-modal">
      <div class="fu-wrap">
        <div class="fu-head">
          <div>
            <div class="fu-title">New message</div>
            <div class="fu-sub">Find someone to chat with</div>
          </div>
          <button type="button" class="fu-close" @click="closeSearchModal" aria-label="Close">&#10005;</button>
        </div>

        <div class="fu-search">
          <ion-icon :icon="search" class="fu-search-ico"></ion-icon>
          <input
            type="text"
            class="fu-input"
            v-model="userSearchQuery"
            placeholder="Search by name or @username"
            @input="searchUsers($event)"
            autocomplete="off"
          />
          <button v-if="userSearchQuery" type="button" class="fu-clear" @click="userSearchQuery = ''; searchUsers({ detail: { value: '' }, target: { value: '' } })" aria-label="Clear">&#10005;</button>
        </div>

        <div class="fu-list">
          <div v-if="searchingUsers" class="loading-container">
            <ion-spinner></ion-spinner>
          </div>

          <div v-else-if="searchResults.length === 0" class="fu-empty">
            <div class="fu-empty-emoji">🔎</div>
            <div class="fu-empty-title" v-if="userSearchQuery.trim()">No one found</div>
            <div class="fu-empty-title" v-else>No suggestions yet</div>
            <div class="fu-empty-sub" v-if="userSearchQuery.trim()">Nobody matches “{{ userSearchQuery }}”. Check the spelling and try again.</div>
            <div class="fu-empty-sub" v-else>Start typing a name to find people.</div>
          </div>

          <template v-else>
            <div class="fu-section">{{ userSearchQuery.trim() ? 'Results' : 'Suggested' }}</div>
            <div
              v-for="user in searchResults"
              :key="user.user_id || user.id"
              class="fu-row"
              @click="startNewChat(user)">
              <img :src="getImageUrl(user.profile_pic)" class="fu-avatar" alt="" />
              <div class="fu-info">
                <div class="fu-name">
                  {{ user.full_name || (user.first_name ? (user.first_name + ' ' + (user.last_name || '')).trim() : user.username) }}
                  <VerificationBadge :tier="user.verification_tier" />
                </div>
                <div class="fu-handle">@{{ user.username }}</div>
              </div>
              <span class="fu-go">Message</span>
            </div>
          </template>
        </div>
      </div>
    </ion-modal>

    <!-- Invitation Modal -->
    <ion-modal :is-open="showInvitationModal" @did-dismiss="showInvitationModal = false">
      <ion-header>
        <ion-toolbar>
          <ion-buttons slot="start">
            <ion-button @click="showInvitationModal = false">Cancel</ion-button>
          </ion-buttons>
          <ion-title>Start Conversation</ion-title>
        </ion-toolbar>
      </ion-header>
      <ion-content class="ion-padding">
        <div v-if="invitationTarget" class="invitation-content">
          <img :src="getImageUrl(invitationTarget.profile_pic)" class="invite-avatar" alt="Avatar" />
          <h2>
            {{ invitationTarget.full_name || invitationTarget.username }}
            <VerificationBadge :tier="invitationTarget.verification_tier" />
          </h2>
          <p class="invite-handle">@{{ invitationTarget.username }}</p>
          <p class="invite-message">
            You haven't chatted with this user before. Send an invitation to start a conversation.
          </p>
          <div class="invite-actions">
            <ion-button expand="block" fill="solid" class="gold-btn" @click="sendInvitation" :disabled="sendingInvitation">
              <ion-spinner v-if="sendingInvitation" name="crescent"></ion-spinner>
              <span v-else>Send Invitation</span>
            </ion-button>
          </div>
        </div>
      </ion-content>
    </ion-modal>

    <!-- Pending Invitations Modal -->
    <ion-modal :is-open="showPendingInvitationsModal" @did-dismiss="showPendingInvitationsModal = false">
      <ion-header>
        <ion-toolbar>
          <ion-buttons slot="start">
            <ion-button @click="showPendingInvitationsModal = false">Close</ion-button>
          </ion-buttons>
          <ion-title>Pending Invitations</ion-title>
        </ion-toolbar>
      </ion-header>
      <ion-content>
        <div v-if="loadingPendingInvitations" class="loading-container">
          <ion-spinner></ion-spinner>
        </div>
        <div v-else-if="pendingInvitations.length === 0" class="empty-state">
          <ion-icon :icon="chatbubbles" class="empty-icon"></ion-icon>
          <h3>No pending invitations</h3>
        </div>
        <div v-else class="invitations-list">
          <div 
            v-for="inv in pendingInvitations" 
            :key="inv.id"
            class="invitation-item">
            <img :src="getImageUrl(inv.profile_pic)" class="invite-item-avatar" alt="Avatar" />
            <div class="invite-item-info">
              <div class="invite-item-name">
                {{ inv.full_name || inv.username }}
                <VerificationBadge :tier="inv.verification_tier" />
              </div>
              <div class="invite-item-handle">@{{ inv.username }}</div>
            </div>
            <div class="invite-item-actions">
              <ion-button size="small" fill="solid" color="success" @click="respondToInvitation(inv.id, 'accept')">
                Accept
              </ion-button>
              <ion-button size="small" fill="outline" color="danger" @click="respondToInvitation(inv.id, 'decline')">
                Decline
              </ion-button>
            </div>
          </div>
        </div>
      </ion-content>
    </ion-modal>

    <!-- Hidden file input for images -->
  <input
    type="file"
    ref="fileInput"
    accept="image/*"
    style="display: none"
    @change="onImageSelect"
  />

  <!-- Voice Reflection Toast -->
  <transition name="slide-up">
    <div v-if="showReflection" class="vd-reflection-toast">
      <div class="reflection-prompt">
        <span>🔮 Summarize your Voice Drop in one key idea?</span>
        <div class="reflection-input-row">
          <input
            v-model="reflectionText"
            class="reflection-input"
            placeholder="Key idea..."
            @keydown.enter="sendReflection"
          />
          <button class="reflection-send" @click="sendReflection">→</button>
          <button class="reflection-skip" @click="showReflection = false">skip</button>
        </div>
      </div>
    </div>
  </transition>

  </ion-page>
</template>


<script>

import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonContent, IonButton,
  IonButtons, IonIcon, IonSearchbar, IonModal, IonTextarea, IonSpinner,
  IonRefresher, IonRefresherContent
} from '@ionic/vue';
import { 
  search, arrowBack, send, mic, add, call, videocam, chatbubbles,
  checkmark, checkmarkDone, happy, flash, eye, eyeOff,
  stop, trash, play, pause, arrowUndoOutline
} from 'ionicons/icons';
import api from '@/utils/api.js';
import config from '@/config/index.js';
import EmojiPicker from '@/components/EmojiPicker.vue';
import VoiceDrop from '@/components/VoiceDrop.vue';
import VerificationBadge from '@/components/VerificationBadge.vue';
import {
  saveConversationsOffline, getOfflineConversations,
  saveMessagesOffline, getOfflineMessages, isNetworkOffline,
  saveLocalMessage
} from '@/utils/offlineDb.js';
import lanService from '@/utils/lanService.js';
import { autoDiscoverAndConnect } from '@/utils/lanSignaling.js';
import { startSyncWatcher } from '@/utils/syncService.js';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
// Removed uuid import as it might be missing
const uuidv4 = () => 'local-' + Math.random().toString(36).substr(2, 9);

export default {
  name: 'DMPage',
  components: {
    VoiceDrop,
    IonPage, IonHeader, IonToolbar, IonTitle, IonContent, IonButton,
    IonButtons, IonIcon, IonSearchbar, IonModal, IonTextarea, IonSpinner,
    IonRefresher, IonRefresherContent,
    EmojiPicker,
    VerificationBadge
  },
  data() {
    return {
      userId: localStorage.getItem('userId') || null,
      conversations: [],
      filteredConversations: [],
      selectedChat: null,
      messages: [],
      messageText: '',
      imagePreview: null,
      searchQuery: '',
      userSearchQuery: '',
      searchResults: [],
      showSearchModal: false,
      isLoading: false,
      loadingMessages: false,
      searchingUsers: false,
      isSending: false,
      showEmojiPicker: false,
      search, arrowBack, send, mic, add, call, videocam, chatbubbles,
      checkmark, checkmarkDone, happy, flash, eye, eyeOff,
      stop, trash, play, pause, arrowUndoOutline,
      defaultAvatar: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%23cbd5e0"%3E%3Cpath d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/%3E%3C/svg%3E',
      _socketNewMessageHandler: null,
      // Voice Recording State
      isRecording: false,
      mediaRecorder: null,
      audioChunks: [],
      recordingDuration: 0,
      recordingTimer: null,
      playingAudioId: null,
      audioElements: {},
      // Mood System
      selectedMood: null,
      showMoodPicker: false,
      moodMap: {
        bold:       { icon: '🔥', label: 'Bold',       glow: '#ff6b35', text: '#ff6b35' },
        deep:       { icon: '🧠', label: 'Deep',       glow: '#6c63ff', text: '#a78bfa' },
        casual:     { icon: '💬', label: 'Casual',     glow: '#00c9a7', text: '#00c9a7' },
        serious:    { icon: '🎯', label: 'Serious',    glow: '#daa520', text: '#daa520' },
        pissed:     { icon: '😤', label: 'Pissed Off', glow: '#ef4444', text: '#f87171' },
        playful:    { icon: '😜', label: 'Playful',    glow: '#ec4899', text: '#f472b6' },
        romantic:   { icon: '💗', label: 'Romantic',   glow: '#fb7185', text: '#fda4af' },
        mysterious: { icon: '🌙', label: 'Mysterious', glow: '#7c3aed', text: '#a78bfa' },
      },
      // Voice Drop
      voiceDropTranscript: '',
      voiceDropMood: null,
      recordingAmplitude: 0,
      amplitudeSamples: [],
      recAnalyserNode: null,
      recAudioCtx: null,
      recAnimFrameId: null,
      speechRec: null,
      voiceMoodConfig: {
        passionate: { icon: '🔥', label: 'Passionate' },
        calm:       { icon: '😌', label: 'Calm' },
        thoughtful: { icon: '🧠', label: 'Thoughtful' },
        urgent:     { icon: '⚡', label: 'Urgent' },
      },
      // Reply threading
      replyingTo: null,
      longPressTimer: null,
      // Voice Reflection
      showReflection: false,
      reflectionText: '',
      // Typing indicator
      partnerTyping: false,
      partnerMood: null,
      typingTimeout: null,
      typingEmitTimeout: null,
      // Pending Voice Note Flow
      pendingVoiceNote: null, // { base64: string, blob: Blob, duration: number, transcript: string, mood: string }
      playbackProgress: 0,
      isPlayingPending: false,
      pendingAudio: null, // Added for pending voice note playback
      currentAtmosphere: 'serious', // Default
      heartbeatTimer: null,
      ghostMode: false,
      lanConnectedPeers: {},
      aiSuggestions: [],
      // Conversation Invitations
      showInvitationModal: false,
      invitationTarget: null,
      sendingInvitation: false,
      showPendingInvitationsModal: false,
      pendingInvitations: [],
      loadingPendingInvitations: false,
      // Polling fallback
      _msgPollInterval: null,
      _convPollInterval: null,
      _seenMessageIds: new Set(),
    };
  },
  computed: {
    currentMoodAtmosphere() {
      // Analyze last 5 messages to determine dominant mood
      const recentMessages = this.messages.slice(-5);
      const moods = recentMessages.map(m => m.mood).filter(Boolean);
      
      if (moods.length === 0) return 'serious';
      
      // Count occurrences
      const counts = moods.reduce((acc, m) => {
        acc[m] = (acc[m] || 0) + 1;
        return acc;
      }, {});
      
      // Return most frequent mood
      return Object.keys(counts).reduce((a, b) => counts[a] > counts[b] ? a : b);
    },
    inputPlaceholder() {
      if (this.selectedMood) {
        const m = this.moodMap[this.selectedMood];
        return `${m.icon}  Drop a ${m.label.toLowerCase()} thought...`;
      }
      return 'Speak freely...';
    }
  },
  methods: {
    getImageUrl(imageData) {
      if (!imageData || imageData === '') return this.defaultAvatar;
      if (typeof imageData !== 'string') return this.defaultAvatar;

      const cleanImg = imageData.trim();
      if (!cleanImg) return this.defaultAvatar;

      if (cleanImg.startsWith('http://') || cleanImg.startsWith('https://')) {
        return cleanImg;
      }
      if (cleanImg.startsWith('data:image/')) {
        return cleanImg;
      }
      if (cleanImg.length > 100 && !cleanImg.includes('/') && !cleanImg.includes('.')) {
        return `data:image/png;base64,${cleanImg}`;
      }

      let relativePath = cleanImg;
      if (!relativePath.startsWith('/')) {
        relativePath = '/' + relativePath;
      }

      const baseURL = (api.defaults?.baseURL || config.api?.baseURL || config.baseURL || '').replace(/\/+$/, '');
      return `${baseURL}${relativePath}`;
    },

    formatTime(timestamp) {
      if (!timestamp) return '';
      const date = new Date(timestamp);
      const now = new Date();
      const diffMs = now - date;
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      if (diffDays === 0) {
        return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
      } else if (diffDays === 1) {
        return 'Yesterday';
      } else if (diffDays < 7) {
        return date.toLocaleDateString('en-US', { weekday: 'short' });
      } else {
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      }
    },

    formatChatDate(timestamp) {
      if (!timestamp) return '';
      const date = new Date(timestamp);
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);

      if (date.toDateString() === today.toDateString()) {
        return 'Today';
      } else if (date.toDateString() === yesterday.toDateString()) {
        return 'Yesterday';
      } else {
        return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
      }
    },

    formatMessageTime(timestamp) {
      if (!timestamp) return '';
      const date = new Date(timestamp);
      return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    },

    filterConversations() {
      if (!this.searchQuery) {
        this.filteredConversations = this.conversations;
        return;
      }
      const query = this.searchQuery.toLowerCase();
      this.filteredConversations = this.conversations.filter(conv =>
        conv.username.toLowerCase().includes(query) ||
        conv.last_message?.toLowerCase().includes(query)
      );
    },

    onSearchModalWillPresent() {
      this.userSearchQuery = '';
      this.searchUsers();
    },

    openSearchModal() {
      this.showSearchModal = true;
      this.userSearchQuery = '';
      this.searchUsers();
    },

    closeSearchModal() {
      this.showSearchModal = false;
      this.userSearchQuery = '';
      this.searchResults = [];
    },

    async searchUsers(event = null) {
      let rawQuery = this.userSearchQuery || '';
      if (event && event.detail && typeof event.detail.value === 'string') {
        rawQuery = event.detail.value;
      } else if (event && event.target && typeof event.target.value === 'string') {
        rawQuery = event.target.value;
      }
      this.userSearchQuery = rawQuery;
      const queryToSend = rawQuery.trim();

      const seq = (this._userSearchSeq = (this._userSearchSeq || 0) + 1);
      try {
        this.searchingUsers = true;
        console.log('📡 Searching users with query:', queryToSend);
        const res = await api.get('/api/search/users', {
          params: { 
            q: queryToSend,
            limit: 30,
            user_id: this.userId
          }
        });
        
        let users = [];
        if (Array.isArray(res)) {
          users = res;
        } else if (res && Array.isArray(res.users)) {
          users = res.users;
        } else if (res && res.data && Array.isArray(res.data.users)) {
          users = res.data.users;
        }

        // Ignore stale responses (an older request finishing after a newer one)
        if (seq !== this._userSearchSeq) return;
        // Filter out current logged in user from results
        this.searchResults = users.filter(u => String(u.user_id || u.id) !== String(this.userId));
        console.log(`✅ Loaded ${this.searchResults.length} search results for "${queryToSend}"`);
      } catch (err) {
        console.error('❌ Search users error:', err);
        if (seq === this._userSearchSeq) this.searchResults = [];
      } finally {
        if (seq === this._userSearchSeq) this.searchingUsers = false;
      }
    },

    async startNewChat(user) {
      console.log('Starting chat with:', user.username);
      this.closeSearchModal();
      
      // Check if conversation already exists in local list
      const existing = this.conversations.find(c => c.user_id === user.user_id);
      if (existing) {
        this.openChat(existing);
        return;
      }
      
      // Check with backend if conversation exists (based on message history)
      try {
        const res = await api.get('/api/conversations/invite/status', {
          params: { 
            user_id_1: this.userId,
            user_id_2: user.user_id
          }
        });
        
        if (res.data.conversation_exists) {
          // Conversation exists, open it directly
          const newConv = {
            user_id: user.user_id,
            username: user.username,
            profile_pic: user.profile_pic,
            last_message: '',
            last_message_time: new Date().toISOString(),
            unread_count: 0,
            online: false,
            last_message_sent_by_me: false,
            last_message_read: false
          };
          this.conversations.unshift(newConv);
          this.filteredConversations = [...this.conversations];
          this.openChat(newConv);
        } else if (res.data.invitation && res.data.invitation.status === 'accepted') {
          // Invitation accepted, open chat
          const newConv = {
            user_id: user.user_id,
            username: user.username,
            profile_pic: user.profile_pic,
            last_message: '',
            last_message_time: new Date().toISOString(),
            unread_count: 0,
            online: false,
            last_message_sent_by_me: false,
            last_message_read: false
          };
          this.conversations.unshift(newConv);
          this.filteredConversations = [...this.conversations];
          this.openChat(newConv);
        } else {
          // No conversation exists, show invitation UI
          this.showInvitationModal = true;
          this.invitationTarget = user;
        }
      } catch (err) {
        console.error('Error checking conversation status:', err);
        // Fallback: create new conversation placeholder
        const newConv = {
          user_id: user.user_id,
          username: user.username,
          profile_pic: user.profile_pic,
          last_message: '',
          last_message_time: new Date().toISOString(),
          unread_count: 0,
          online: false,
          last_message_sent_by_me: false,
          last_message_read: false
        };
        this.conversations.unshift(newConv);
        this.filteredConversations = [...this.conversations];
        this.openChat(newConv);
      }
    },

    openChat(conversation) {
      console.log('Opening chat with:', conversation.username);
      this.selectedChat = conversation;
      this.loadMessages(conversation.user_id);
      this.checkUserOnlineStatus(conversation.user_id);
      
      // Connect to peer via LAN/WebRTC
      if (this.userId && conversation.user_id) {
        lanService.connectToPeer(conversation.user_id);
      }

      // Mark as read
      if (conversation.unread_count > 0) {
        this.markAsRead(conversation.user_id);
        conversation.unread_count = 0;
      }
      
      this.startHeartbeat();
    },

    closeChat() {
      console.log('Closing chat');
      this.selectedChat = null;
      this.messages = [];
      this.messageText = '';
      this.imagePreview = null;
      this.selectedMood = null;
      this.showEmojiPicker = false;
      this.clearReply();
      this.stopHeartbeat();
      
      // Reload conversations to get updated list
      this.loadConversations();
      window.dispatchEvent(new Event('dm-refresh'));
    },

    toggleEmojiPicker() {
      this.showEmojiPicker = !this.showEmojiPicker;
    },

    addEmoji(emoji) {
      this.messageText += emoji;
    },

    async loadMessages(otherUserId, silent = false) {
      if (!otherUserId) return;
      
      try {
        if (!silent) console.log('📡 Loading messages for chat:', otherUserId);

        // 1. Instant Cache-First Load from IndexedDB (0ms instant UI display)
        const cachedMessages = await getOfflineMessages(this.userId, otherUserId);
        if (cachedMessages && cachedMessages.length > 0 && !silent) {
          this.messages = cachedMessages;
          this.loadingMessages = false;
          this.$nextTick(() => this.scrollToBottom());
        } else if (!silent) {
          this.loadingMessages = true;
        }
        
        if (isNetworkOffline()) {
          this.loadingMessages = false;
          return;
        }

        // 2. Background sync fresh messages from server
        const res = await api.get(`/api/messages/${otherUserId}`, {
          params: { user_id: this.userId },
          timeout: 10000
        });
        
        const serverMessages = (res.messages || []).map(m => ({
          ...m,
          status: m.status || 'synced'
        }));

        if (silent) {
          // Silent poll: only append NEW messages (avoid flicker)
          const currentIds = new Set(this.messages.map(m => String(m.id)));
          const newMsgs = serverMessages.filter(m => !currentIds.has(String(m.id)) && !String(m.id).startsWith('local-'));
          if (newMsgs.length > 0) {
            this.messages.push(...newMsgs);
            this.$nextTick(() => this.scrollToBottom());
            await saveMessagesOffline(this.messages);
          }
        } else {
          this.messages = serverMessages;
          console.log(`✅ Loaded ${this.messages.length} messages`);
          if (this.messages.length > 0) {
            await saveMessagesOffline(this.messages);
          }
          this.$nextTick(() => this.scrollToBottom());
        }

        // Build seen IDs set for deduplication
        this._seenMessageIds = new Set(this.messages.map(m => String(m.id)));

      } catch (err) {
        console.error('❌ Load messages error:', err);
        if (!silent) {
          const cachedMessages = await getOfflineMessages(this.userId, otherUserId);
          if (cachedMessages && cachedMessages.length > 0) this.messages = cachedMessages;
        }
      } finally {
        this.loadingMessages = false;
      }
    },

    async sendMessage() {
      if ((!this.messageText.trim() && !this.imagePreview) || this.isSending) return;

      const messageTextToSend = this.messageText.trim();
      const imageToSend = this.imagePreview;
      const moodToSend = this.selectedMood;
      const localId = `local-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      const timestamp = new Date().toISOString();
      const replyToId       = this.replyingTo?.msg?.id || this.replyingTo?.id || null;
      const replyToPreview  = this.replyingTo?.preview || this.replyingTo?.text || null;
      const replyToUsername = this.replyingTo?.username || (this.replyingTo?.msg?.sent_by_me ? 'You' : (this.selectedChat?.username || 'User'));

      // Clear reply state
      this.clearReply();

      try {
        this.isSending = true;

        // Construct the local message object
        const newMessage = {
          id: localId,
          from_user_id: this.userId,
          to_user_id: this.selectedChat.user_id,
          text: messageTextToSend,
          image: imageToSend || '',
          mood: moodToSend || null,
          reply_to_id: replyToId,
          reply_to_text: replyToPreview,
          reply_to_preview: replyToPreview,
          reply_to_username: replyToUsername,
          timestamp: timestamp,
          read: false,
          sent_by_me: true,
          status: 'local'
        };

        // 1. Optimistic UI update
        this.messages.push(newMessage);
        this.messageText = '';
        this.imagePreview = null;
        this.selectedMood = null;
        this.$nextTick(() => this.scrollToBottom());

        // 2. Persistent Local Storage (Skip if Ghost Mode)
        if (!this.ghostMode) {
           await saveLocalMessage(newMessage);
        }

        // 3. Duo-Path Dispatch (LAN + Server)
        
        // Path A: LAN (Fastest)
        let sentViaLan = false;
        if (lanService.isPeerReachable(this.selectedChat.user_id)) {
          console.log('[LAN] Dispatching via LAN DataChannel');
          sentViaLan = lanService.sendMessage(this.selectedChat.user_id, newMessage);
          if (sentViaLan && !this.ghostMode) {
            newMessage.status = 'delivered';
            await saveLocalMessage(newMessage);
          }
        }

        // Path B: Server (Persistence/Cloud) - SKIP if Ghost Mode
        if (!isNetworkOffline() && !this.ghostMode) {
          try {
            const res = await api.post('/api/messages/send', {
              ...newMessage,
              local_id: localId // For deduplication on server/receiver
            });

            if (res.success || res.message_id) {
              newMessage.status = 'synced';
              newMessage.server_id = res.message_id || res.id;
              await saveLocalMessage(newMessage);
            }
          } catch (apiErr) {
            console.warn('[DM] Server dispatch failed, relying on LAN/Background Sync', apiErr);
          }
        }

        window.dispatchEvent(new Event('dm-refresh'));
        
        // Update conversation preview
        const conv = this.conversations.find(c => String(c.user_id) === String(this.selectedChat.user_id));
        if (conv) {
          conv.last_message = messageTextToSend || '📸 Photo';
          conv.last_message_time = timestamp;
          conv.last_message_sent_by_me = true;
          conv.last_message_read = false;
        }

      } catch (err) {
        console.error('Send message error:', err);
      } finally {
        this.isSending = false;
      }
    },

    async startRecording() {
      if (this.isRecording || this.pendingVoiceNote) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.mediaRecorder = new MediaRecorder(stream);
        this.audioChunks   = [];
        this.amplitudeSamples = [];
        this.voiceDropTranscript = '';
        this.voiceDropMood = null;

        // ── Web Audio Analyser (energy ring) ──────────────────
        try {
          const ACtx = window.AudioContext || window.webkitAudioContext;
          if (ACtx) {
            this.recAudioCtx  = new ACtx();
            const src         = this.recAudioCtx.createMediaStreamSource(stream);
            this.recAnalyserNode = this.recAudioCtx.createAnalyser();
            this.recAnalyserNode.fftSize = 256;
            src.connect(this.recAnalyserNode);
            this._animateRing();
          }
        } catch (_) {}

        // ── SpeechRecognition (transcription) ─────────────────
        try {
          const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
          if (SR) {
            this.speechRec = new SR();
            this.speechRec.continuous     = true;
            this.speechRec.interimResults = true;
            this.speechRec.onresult = (e) => {
              this.voiceDropTranscript = Array.from(e.results)
                .map(r => r[0].transcript).join(' ');
            };
            this.speechRec.start();
          }
        } catch (_) {}

        this.mediaRecorder.ondataavailable = (event) => {
          this.audioChunks.push(event.data);
        };

        this.mediaRecorder.onstop = async () => {
          if (this.audioChunks.length === 0) return;
          const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
          const duration  = this.recordingDuration;
          const transcript = this.voiceDropTranscript || '';
          const mood       = this.detectVoiceMood(this.amplitudeSamples);

          const reader = new FileReader();
          reader.onloadend = () => {
            this.pendingVoiceNote = {
              base64:     reader.result,
              blob:       audioBlob,
              duration,
              transcript,
              mood,
            };
          };
          reader.readAsDataURL(audioBlob);
          stream.getTracks().forEach(t => t.stop());
        };

        this.mediaRecorder.start();
        this.isRecording = true;
        this.recordingDuration = 0;
        this.recordingTimer = setInterval(() => { this.recordingDuration++; }, 1000);
      } catch (err) {
        console.error('Error starting recording:', err);
        alert('Could not access microphone. Please ensure permissions are granted.');
      }
    },

    stopRecording() {
      if (!this.isRecording) return;
      this.isRecording = false;
      clearInterval(this.recordingTimer);
      // Stop speech recognition
      try { if (this.speechRec) { this.speechRec.stop(); this.speechRec = null; } } catch (_) {}
      // Stop amplitude animation
      if (this.recAnimFrameId) { cancelAnimationFrame(this.recAnimFrameId); this.recAnimFrameId = null; }
      if (this.recAudioCtx)   { try { this.recAudioCtx.close(); } catch (_) {} this.recAudioCtx = null; }
      this.recordingAmplitude = 0;
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
    },

    cancelRecording() {
      if (!this.isRecording) return;
      
      this.isRecording = false;
      clearInterval(this.recordingTimer);
      
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.onstop = null; // Prevent sending on cancel
        this.mediaRecorder.stop();
        // Stop tracks
        this.mediaRecorder.stream.getTracks().forEach(track => track.stop());
      }
      
      // Stop speech recognition
      try { if (this.speechRec) { this.speechRec.stop(); this.speechRec = null; } } catch (_) {}
      // Stop amplitude animation
      if (this.recAnimFrameId) { cancelAnimationFrame(this.recAnimFrameId); this.recAnimFrameId = null; }
      if (this.recAudioCtx)   { try { this.recAudioCtx.close(); } catch (_) {} this.recAudioCtx = null; }
      this.recordingAmplitude = 0;

      this.audioChunks = [];
      this.voiceDropTranscript = '';
      this.voiceDropMood = null;
      console.log('🎙️ Recording cancelled');
    },

    async sendVoiceNote() {
      if (!this.pendingVoiceNote || this.isSending) return;

      const base64Audio  = this.pendingVoiceNote.base64;
      const transcript   = this.pendingVoiceNote.transcript || '';
      const voiceMood    = this.pendingVoiceNote.mood || null;
      const moodToSend   = this.selectedMood;
      const replyToId    = this.replyingTo?.msg?.id || null;
      const replyToPrev  = this.replyingTo?.preview || null;
      const localId      = `local-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      const timestamp    = new Date().toISOString();

      this.clearReply();

      try {
        this.isSending = true;

        const newMessage = {
          id: localId,
          from_user_id: this.userId,
          to_user_id: this.selectedChat.user_id,
          text: '',
          voice: base64Audio,
          voice_mood: voiceMood,
          transcript,
          mood: moodToSend,
          reply_to_id: replyToId,
          reply_to_preview: replyToPrev,
          duration: this.pendingVoiceNote.duration,
          timestamp,
          read: false,
          sent_by_me: true,
          status: 'local'
        };

        this.messages.push(newMessage);
        this.pendingVoiceNote = null;
        this.selectedMood     = null;
        this.$nextTick(() => this.scrollToBottom());
        await saveLocalMessage(newMessage);

        // LAN Dispatch
        if (lanService.isPeerReachable(this.selectedChat.user_id)) {
          const ok = lanService.sendMessage(this.selectedChat.user_id, {
            local_id: localId,
            from_user_id: this.userId,
            to_user_id: this.selectedChat.user_id,
            text: '',
            voice: base64Audio,
            voice_mood: voiceMood,
            transcript,
            mood: moodToSend,
            reply_to_id: replyToId,
            reply_to_preview: replyToPrev,
            timestamp
          });
          if (ok) { newMessage.status = 'delivered'; await saveLocalMessage(newMessage); }
        }

        // API Dispatch
        if (!isNetworkOffline()) {
          try {
            const res = await api.post('/api/messages/send', {
              from_user_id: this.userId,
              to_user_id: this.selectedChat.user_id,
              text: '',
              voice: base64Audio,
              voice_mood: voiceMood,
              transcript,
              mood: moodToSend,
              reply_to_id: replyToId,
              reply_to_preview: replyToPrev,
              local_id: localId
            });
            if (res.success) {
              newMessage.status = 'synced';
              newMessage.server_id = res.message_id;
              await saveLocalMessage(newMessage);
            }
          } catch (e) { console.warn('[Sync] Voice API failed'); }
        }

        window.dispatchEvent(new Event('dm-refresh'));

        // Voice Reflection Mode prompt
        setTimeout(() => { this.showReflection = true; }, 800);

      } catch (err) {
        console.error('Error sending voice drop:', err);
      } finally {
        this.isSending = false;
      }
    },

    deletePendingVoice() {
      this.pendingVoiceNote = null;
      this.isPlayingPending = false;
    },

    formatDuration(seconds) {
      const mins = Math.floor(seconds / 60);
      const secs = seconds % 60;
      return `${mins}:${secs.toString().padStart(2, '0')}`;
    },

    toggleVoicePlayback(msg) {
      if (this.playingAudioId === msg.id) {
        this.audioElements[msg.id].pause();
        this.playingAudioId = null;
        return;
      }
      
      // Stop current playback if any
      if (this.playingAudioId && this.audioElements[this.playingAudioId]) {
        this.audioElements[this.playingAudioId].pause();
      }
      if (this.isPlayingPending && this.pendingAudio) {
        this.pendingAudio.pause();
        this.isPlayingPending = false;
      }

      if (!this.audioElements[msg.id]) {
        this.audioElements[msg.id] = new Audio(this.getImageUrl(msg.voice));
        this.audioElements[msg.id].onended = () => {
          this.playingAudioId = null;
        };
        this.audioElements[msg.id].ontimeupdate = () => {
          this.$forceUpdate();
        };
      }
      
      this.playingAudioId = msg.id;
      this.audioElements[msg.id].play();
    },

    togglePendingPlayback() {
      if (this.isPlayingPending && this.pendingAudio) {
        this.pendingAudio.pause();
        this.isPlayingPending = false;
        return;
      }
      
      // Stop others
      if (this.playingAudioId && this.audioElements[this.playingAudioId]) {
        this.audioElements[this.playingAudioId].pause();
        this.playingAudioId = null;
      }

      if (!this.pendingAudio) {
        this.pendingAudio = new Audio(this.pendingVoiceNote.base64);
        this.pendingAudio.onended = () => {
          this.isPlayingPending = false;
          this.playbackProgress = 0;
        };
        this.pendingAudio.ontimeupdate = () => {
          this.playbackProgress = (this.pendingAudio.currentTime / this.pendingAudio.duration) * 100;
        };
      }
      
      this.isPlayingPending = true;
      this.pendingAudio.play();
    },

    getAudioProgress(msgId) {
      const audio = this.audioElements[msgId];
      if (!audio || !audio.duration) return 0;
      return (audio.currentTime / audio.duration) * 100;
    },

    getAudioDuration(msgId) {
      const audio = this.audioElements[msgId];
      if (!audio || isNaN(audio.duration)) return 0;
      return Math.ceil(audio.duration);
    },

    // ── Voice Drop helpers ─────────────────────────────────────
    _animateRing() {
      if (!this.recAnalyserNode) return;
      const d = new Uint8Array(this.recAnalyserNode.frequencyBinCount);
      this.recAnalyserNode.getByteFrequencyData(d);
      const avg = d.reduce((a, b) => a + b, 0) / d.length;
      this.recordingAmplitude = avg / 255; // 0-1
      this.amplitudeSamples.push(avg);
      this.recAnimFrameId = requestAnimationFrame(() => this._animateRing());
    },

    detectVoiceMood(samples) {
      if (!samples || !samples.length) return null;
      const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
      const variance = samples.reduce((s, n) => s + (n - avg) ** 2, 0) / samples.length;
      if (avg > 170)                         return 'passionate';
      if (avg > 120 && variance > 900)       return 'urgent';
      if (avg < 90  && variance < 400)       return 'calm';
      return 'thoughtful';
    },

    replyToMessage(msg) {
      if (!msg) return;
      const isMe = msg.sent_by_me || String(msg.from_user_id) === String(this.userId);
      const username = isMe ? 'You' : (this.selectedChat?.username || 'User');
      let preview = msg.text || '';
      if (!preview && msg.image) preview = '📸 Photo';
      if (!preview && msg.voice) preview = msg.transcript ? `🎤 ${msg.transcript.slice(0, 60)}` : '🎤 Voice Drop';
      if (preview.length > 80) preview = preview.slice(0, 80) + '...';

      this.replyingTo = {
        id: msg.id,
        username,
        preview,
        text: preview,
        msg
      };

      // Focus message input box automatically
      this.$nextTick(() => {
        const inputEl = this.$refs.messageInput;
        if (inputEl) {
          if (inputEl.$el) {
            const nativeInput = inputEl.$el.querySelector('input, textarea');
            if (nativeInput) nativeInput.focus();
          } else if (typeof inputEl.focus === 'function') {
            inputEl.focus();
          }
        }
      });
    },

    onVoiceTimestampReply({ msg, seconds, excerpt }) {
      this.replyToMessage(msg);
      if (this.replyingTo && seconds != null) {
        this.replyingTo.timestampSec = seconds;
        this.replyingTo.preview = excerpt || this.replyingTo.preview;
      }
    },

    clearReply() {
      this.replyingTo = null;
    },

    fmtRepSec(s) {
      const m = Math.floor(s / 60);
      return `${m}:${Math.floor(s % 60).toString().padStart(2, '0')}`;
    },

    onMsgTouchStart(msg, e) {
      this.longPressTimer = setTimeout(() => { this.replyToMessage(msg); }, 450);
    },

    onMsgTouchEnd() {
      if (this.longPressTimer) { clearTimeout(this.longPressTimer); this.longPressTimer = null; }
    },

    scrollToMsg(id) {
      if (!id) return;
      const el = document.getElementById(`msg-${id}`) || document.querySelector(`[data-msg-id="${id}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('msg-highlight');
        setTimeout(() => el.classList.remove('msg-highlight'), 1800);
      }
    },

    async sendReflection() {
      const text = (this.reflectionText || '').trim();
      if (!text) { this.showReflection = false; return; }
      this.reflectionText  = '';
      this.showReflection  = false;
      this.messageText     = text;
      await this.sendMessage();
    },

    // ── End Voice Drop helpers ─────────────────────────────────

    selectMood(key) {
      this.selectedMood = this.selectedMood === key ? null : key;
      this.showMoodPicker = false;
      // Broadcast mood change immediately so partner sees the state
      if (!this.selectedChat) return;
      try {
        const socket = this.$socket;
        if (socket) {
          socket.emit('dm:typing', {
            from_user_id: this.userId,
            to_user_id: this.selectedChat.user_id,
            mood: this.selectedMood
          });
          if (this.typingEmitTimeout) clearTimeout(this.typingEmitTimeout);
          this.typingEmitTimeout = setTimeout(() => {
            socket.emit('dm:stop_typing', {
              from_user_id: this.userId,
              to_user_id: this.selectedChat.user_id
            });
          }, 8000); // give partner 8s to see mood state
        }
      } catch (_) {}
    },

    onTyping() {
      // Emit typing event via socket (include active mood)
      if (!this.selectedChat) return;
      try {
        const socket = this.$socket;
        if (socket) {
          if (this.typingEmitTimeout) clearTimeout(this.typingEmitTimeout);
          socket.emit('dm:typing', {
            from_user_id: this.userId,
            to_user_id: this.selectedChat.user_id,
            mood: this.selectedMood || null
          });
          // Stop typing after 3s of silence
          this.typingEmitTimeout = setTimeout(() => {
            socket.emit('dm:stop_typing', {
              from_user_id: this.userId,
              to_user_id: this.selectedChat.user_id
            });
          }, 3000);
        }
      } catch (_) {}
    },

    async markAsRead(otherUserId) {
      try {
        await api.post('/api/messages/mark_read', {
          user_id: this.userId,
          other_user_id: otherUserId
        });
        console.log('✅ Messages marked as read');
        window.dispatchEvent(new Event('dm-refresh'));
      } catch (err) {
        console.error('❌ Mark read error:', err);
      }
    },

    attachImage() {
      this.$refs.fileInput.click();
    },

    onImageSelect(e) {
      const file = e.target.files[0];
      if (!file) return;
      
      if (file.size > 50 * 1024 * 1024) {
        alert('Image must be less than 50MB');
        return;
      }
      
      const reader = new FileReader();
      reader.onload = (ev) => {
        // Send full dataUrl for better backend detection
        this.imagePreview = ev.target.result;
      };
      reader.readAsDataURL(file);
    },

    scrollToBottom() {
      if (this.$refs.chatContainer) {
        setTimeout(() => {
          this.$refs.chatContainer.scrollTop = this.$refs.chatContainer.scrollHeight;
        }, 100);
      }
    },

    async loadConversations() {
      try {
        console.log('📡 Loading conversations for user:', this.userId);
        
        // 1. Instant Cache-First Load from IndexedDB
        const cachedConv = await getOfflineConversations();
        if (cachedConv && cachedConv.length > 0) {
          this.conversations = cachedConv;
          this.filteredConversations = [...this.conversations];
          this.isLoading = false;
        } else {
          this.isLoading = true;
        }

        if (isNetworkOffline()) {
          this.isLoading = false;
          return;
        }

        // 2. Fetch fresh conversations from server
        const res = await api.get('/api/conversations', {
          params: { user_id: this.userId }
        });
        
        this.conversations = res.conversations || [];
        this.filteredConversations = [...this.conversations];
        console.log(`✅ Loaded ${this.conversations.length} conversations`);

        if (this.conversations.length > 0) {
          await saveConversationsOffline(this.conversations);
        }

        // 3. Update online status asynchronously in the background
        const allIds = this.conversations.map(c => c.user_id);
        if (allIds.length > 0) {
          api.post('/api/users/online-status', { user_ids: allIds }).then(statusRes => {
            if (statusRes && statusRes.success && statusRes.statuses) {
              this.conversations.forEach(c => {
                const s = statusRes.statuses[String(c.user_id)];
                if (s) c.online = s.online;
              });
            }
          }).catch(() => {});
        }

        window.dispatchEvent(new Event('dm-refresh'));
      } catch (err) {
        console.error('❌ Load conversations error:', err);
        const cachedConv = await getOfflineConversations();
        if (cachedConv && cachedConv.length > 0) {
          this.conversations = cachedConv;
          this.filteredConversations = [...this.conversations];
        }
      } finally {
        this.isLoading = false;
      }
    },

    async refreshConversations(event) {
      await this.loadConversations();
      if (event) event.target.complete();
    },

    closeSearchModal() {
      this.showSearchModal = false;
      this.userSearchQuery = '';
      this.searchResults = [];
    },

    async startCall(media) {
      if (!this.selectedChat) return;
      window.dispatchEvent(new CustomEvent('start-call', {
        detail: {
          media,
          user: {
            user_id: this.selectedChat.user_id,
            username: this.selectedChat.username,
            profile_pic: this.selectedChat.profile_pic,
            full_name: (this.selectedChat.first_name || this.selectedChat.last_name) ? (this.selectedChat.first_name + ' ' + this.selectedChat.last_name).trim() : this.selectedChat.username
          }
        }
      }));
    },

    formatPostContent(text) {
      if (!text) return '';

      const escapeHtml = (str) =>
        str
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');

      const urlRegex = /^(https?:\/\/[\S]+|www\.[\S]+|[a-z0-9-]+\.[a-z0-9.-]+\.[a-z]{2,}(\/[\S]*)?)$/i;
      const parts = text.split(/(\s+)/);

      return parts
        .map((part) => {
          if (/\s+/.test(part)) return part;

          const escaped = escapeHtml(part);

          if (urlRegex.test(part) && !part.startsWith('@') && !part.startsWith('#')) {
            const href = part.startsWith('http') ? part : `https://${part}`;
            return `<a href="${href}" class="post-link" target="_blank" rel="noopener noreferrer">${escaped}</a>`;
          }

          if (part.startsWith('#') && part.length > 1) {
            return `<span class="hashtag" data-hashtag="${escaped}" style="color:#daa520;">${escaped}</span>`;
          }

          if (part.startsWith('@') && part.length > 1) {
            const username = escaped.slice(1);
            return `<span class="mention" data-mention="${username}" style="color:#daa520;">${escaped}</span>`;
          }

          return escaped;
        })
        .join('');
    },

    onPostTextClick(event) {
      const target = event.target;

      if (target.classList.contains('mention') && target.dataset.mention) {
        const username = target.dataset.mention;
        this.closeChat();
        this.$router.push(`/tabs/profile/${username}`);
        return;
      }

      if (target.classList.contains('hashtag')) {
        const tag = target.dataset.hashtag?.replace('#', '') || '';
        this.closeChat();
        this.$router.push({ path: '/tabs/follow', query: { q: `#${tag}` } });
        return;
      }
    },

    // AV Calling moved to global CallOverlay.vue

    autoOpenFromQuery() {
      const q = this.$route && this.$route.query ? this.$route.query : {};
      const qUserId = q.userId ? String(q.userId) : null;
      const qUsername = q.username || null;
      if (!qUserId && !qUsername) return;
      let conv = null;
      if (qUserId) {
        conv = this.conversations.find(c => String(c.user_id) === qUserId);
      }
      if (!conv && qUsername) {
        conv = this.conversations.find(c => c.username === qUsername);
      }
      if (!conv && (qUserId || qUsername)) {
        const user_id = qUserId ? Number(qUserId) : null;
        conv = {
          user_id: user_id,
          username: qUsername || 'User',
          profile_pic: '',
          last_message: '',
          last_message_time: new Date().toISOString(),
          unread_count: 0,
          online: false,
          last_message_sent_by_me: false,
          last_message_read: false
        };
        this.conversations.unshift(conv);
        this.filteredConversations = [...this.conversations];
      }
      if (conv) this.openChat(conv);
    },

    updateUserStatus(userId, isOnline) {
      const uid = String(userId);
      const conv = this.conversations.find(c => String(c.user_id) === uid);
      if (conv) conv.online = isOnline;
      if (this.selectedChat && String(this.selectedChat.user_id) === uid) {
        this.selectedChat.online = isOnline;
      }
    },

    async checkUserOnlineStatus(userId) {
      try {
        const res = await api.post('/api/users/online-status', { user_ids: [userId] });
        if (res.success && res.statuses) {
          const status = res.statuses[String(userId)];
          if (status) {
            this.updateUserStatus(userId, status.online);
          }
        }
      } catch (err) {
        console.error('Check online status failed:', err);
      }
    },

    isLanReachable(userId) {
      return !!this.lanConnectedPeers[userId] || lanService.isPeerReachable(userId);
    },

    startHeartbeat() {
      if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = setInterval(() => {
        if (this.selectedChat && lanService.isPeerReachable(this.selectedChat.user_id)) {
          lanService.sendHeartbeat(this.selectedChat.user_id, !!this.messageText.trim());
        }
      }, 4000);
    },

    stopHeartbeat() {
      if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    },

    async triggerHeartbeatHaptic(isTyping) {
      try {
        if (isTyping) {
          // Double pulse for typing
          await Haptics.impact({ style: ImpactStyle.Light });
          setTimeout(() => Haptics.impact({ style: ImpactStyle.Light }), 150);
        } else {
          // Single subtle pulse
          await Haptics.impact({ style: ImpactStyle.Light });
        }
      } catch (_) {}
    },

    async fetchAiSuggestions() {
      if (!this.selectedChat || this.ghostMode || isNetworkOffline()) return;
      try {
        const res = await api.post('/api/ai/suggest-replies', {
          user_id: this.userId,
          other_user_id: this.selectedChat.user_id,
          recent_messages: this.messages.slice(-5)
        });
        if (res.success) {
          this.aiSuggestions = res.suggestions;
        }
      } catch (_) {
        this.aiSuggestions = [];
      }
    },

    useSuggestion(text) {
      this.messageText = text;
      this.aiSuggestions = [];
      this.sendMessage();
    },

    sendReflection() {
      console.log('Sending reflection:', this.reflectionText);
      this.showReflection = false;
      this.reflectionText = '';
    },

    cancelRecording() {
      console.log('Recording cancelled');
      this.isRecording = false;
      this.stopRecording();
    },

    onVoiceTimestampReply(data) {
      console.log('Voice timestamp reply:', data);
      this.replyingTo = {
        msg: data.msg,
        preview: `Voice at ${this.formatDuration(data.timestamp)}`,
        timestampSec: data.timestamp
      };
    },

    fmtRepSec(s) {
      return this.formatDuration(s);
    },

    onMsgTouchStart(msg, e) {
      this.longPressTimer = setTimeout(() => {
        this.replyToMessage(msg);
      }, 600);
    },

    onMsgTouchEnd() {
      if (this.longPressTimer) clearTimeout(this.longPressTimer);
    },

    // Conversation Invitation Methods
    async sendInvitation() {
      if (!this.invitationTarget || !this.userId) return;
      
      try {
        this.sendingInvitation = true;
        const res = await api.post('/api/conversations/invite', {
          from_user_id: this.userId,
          to_user_id: this.invitationTarget.user_id
        });
        
        if (res.data.success) {
          this.showInvitationModal = false;
          this.invitationTarget = null;
          alert('Invitation sent successfully!');
        } else {
          alert(res.data.message || 'Failed to send invitation');
        }
      } catch (err) {
        console.error('Send invitation error:', err);
        alert('Failed to send invitation');
      } finally {
        this.sendingInvitation = false;
      }
    },

    async respondToInvitation(invitationId, action) {
      if (!this.userId) return;
      
      try {
        const res = await api.post(`/api/conversations/invite/${invitationId}/respond`, {
          to_user_id: this.userId,
          action: action
        });
        
        if (res.data.success) {
          this.pendingInvitations = this.pendingInvitations.filter(inv => inv.id !== invitationId);
          
          if (action === 'accept') {
            const fromUserId = res.data.from_user_id;
            const inv = this.pendingInvitations.find(i => i.id === invitationId);
            if (inv) {
              const newConv = {
                user_id: inv.from_user_id,
                username: inv.username,
                profile_pic: inv.profile_pic,
                last_message: '',
                last_message_time: new Date().toISOString(),
                unread_count: 0,
                online: false,
                last_message_sent_by_me: false,
                last_message_read: false
              };
              this.conversations.unshift(newConv);
              this.filteredConversations = [...this.conversations];
              this.openChat(newConv);
            }
            alert('Invitation accepted! You can now chat.');
          } else {
            alert('Invitation declined.');
          }
          
          if (this.pendingInvitations.length === 0) {
            this.showPendingInvitationsModal = false;
          }
        } else {
          alert(res.data.message || 'Failed to respond to invitation');
        }
      } catch (err) {
        console.error('Respond to invitation error:', err);
        alert('Failed to respond to invitation');
      }
    },

    async loadPendingInvitations() {
      if (!this.userId) return;
      
      try {
        this.loadingPendingInvitations = true;
        const res = await api.get('/api/conversations/invitations/pending', {
          params: { user_id: this.userId }
        });
        
        if (res.data.invitations) {
          this.pendingInvitations = res.data.invitations;
        }
      } catch (err) {
        console.error('Load pending invitations error:', err);
      } finally {
        this.loadingPendingInvitations = false;
      }
    },

    openPendingInvitationsModal() {
      this.showPendingInvitationsModal = true;
      this.loadPendingInvitations();
    }
  },

  mounted() {
    if (!this.userId) {
      console.error('❌ No userId found in localStorage!');
      this.$router.push('/login');
      return;
    }
    console.log('✅ DMPage mounted, userId:', this.userId);
    console.log('✅ User type:', typeof this.userId);

    // Realtime DM updates via Socket.IO
    try {
      const socket = this.$socketService?.socket;
      if (socket) {
        // Explicitly register for presence and join personal room
        socket.emit('user:register', { user_id: this.userId });
        socket.emit('join', { user_id: this.userId });

        this._socketNewMessageHandler = async (payload) => {
          try {
            if (!payload) return;
            const toId = payload.to_user_id != null ? String(payload.to_user_id) : null;
            const fromId = payload.from_user_id != null ? String(payload.from_user_id) : null;
            if (!toId || toId !== String(this.userId)) return;

            // If currently chatting with sender, inject message directly (no full reload)
            if (this.selectedChat && String(this.selectedChat.user_id) === fromId) {
              const msgId = payload.message_id ? String(payload.message_id) : null;
              // Dedup: don't inject if we already have this message
              if (msgId && this._seenMessageIds.has(msgId)) return;
              // Optimistic append via socket payload
              if (payload.text || payload.image || payload.voice) {
                const newMsg = {
                  id: msgId || `socket-${Date.now()}`,
                  text: payload.text || '',
                  image: payload.image || '',
                  voice: payload.voice ? true : '',
                  mood: payload.mood || '',
                  reply_to_id: payload.reply_to_id || null,
                  reply_to_text: payload.reply_to_text || '',
                  reply_to_preview: payload.reply_to_preview || '',
                  reply_to_username: payload.reply_to_username || '',
                  timestamp: new Date().toISOString(),
                  read: false,
                  sent_by_me: false,
                  status: 'synced'
                };
                if (msgId) this._seenMessageIds.add(msgId);
                this.messages.push(newMsg);
                this.$nextTick(() => this.scrollToBottom());
              } else {
                // Fallback: reload messages silently
                await this.loadMessages(this.selectedChat.user_id, true);
              }
              // Mark as read since we're in the chat
              this.markAsRead(fromId);
            } else {
              // Otherwise refresh conversations/unread badge.
              await this.loadConversations();
              window.dispatchEvent(new Event('dm-refresh'));
            }
          } catch (e) {
            console.error('Socket dm:new_message handler error:', e);
          }
        };

        socket.on('dm:new_message', this._socketNewMessageHandler);

        socket.on('user:online', (data) => {
          if (data && data.user_id) this.updateUserStatus(data.user_id, true);
        });
        socket.on('user:offline', (data) => {
          if (data && data.user_id) this.updateUserStatus(data.user_id, false);
        });

        // Typing indicators
        socket.on('dm:typing', (data) => {
          if (!data) return;
          const fromId = String(data.from_user_id);
          if (this.selectedChat && String(this.selectedChat.user_id) === fromId) {
            this.partnerTyping = true;
            this.partnerMood = data.mood || null;
            if (this.typingTimeout) clearTimeout(this.typingTimeout);
            this.typingTimeout = setTimeout(() => {
              this.partnerTyping = false;
              this.partnerMood = null;
            }, 4000);
          }
        });
        socket.on('dm:stop_typing', (data) => {
          if (!data) return;
          const fromId = String(data.from_user_id);
          if (this.selectedChat && String(this.selectedChat.user_id) === fromId) {
            this.partnerTyping = false;
            this.partnerMood = null;
          }
        });
      }
    } catch (e) {
      console.error('Socket setup failed:', e);
    }

    // ── Polling Fallback (works even if socket fails) ─────────────────────────
    // Poll conversations list every 15s to catch missed messages
    this._convPollInterval = setInterval(async () => {
      if (!this.selectedChat && !isNetworkOffline()) {
        try { await this.loadConversations(); } catch (_) {}
      }
    }, 15000);

    // Poll active chat messages every 5s for real-time feel
    this._msgPollInterval = setInterval(async () => {
      if (this.selectedChat && !isNetworkOffline()) {
        try { await this.loadMessages(this.selectedChat.user_id, true); } catch (_) {}
      }
    }, 5000);

    this.loadConversations().then(() => {
      this.autoOpenFromQuery();
    });

    // Load pending invitations
    this.loadPendingInvitations();

    // Initialise P2P LAN Service Handlers
    if (this.userId) {
      lanService.onMessage((msg) => {
        // If currently in chat with sender, push message
        if (this.selectedChat && String(this.selectedChat.user_id) === String(msg.from_user_id)) {
          this.messages.push(msg);
          this.$nextTick(() => this.scrollToBottom());
        } else {
          // Otherwise update conversation list
          this.loadConversations();
        }
      });

      lanService.onHeartbeat((peerId, isTyping) => {
        if (this.selectedChat && String(this.selectedChat.user_id) === String(peerId)) {
          this.triggerHeartbeatHaptic(isTyping);
        }
      });

      lanService.onStatusChange((peerId, status) => {
        this.lanConnectedPeers[String(peerId)] = (status === 'open');
      });

      // Populate currently connected peers from lanService
      lanService.peers.forEach((p, id) => {
        if (p.state === 'open') {
          this.lanConnectedPeers[String(id)] = true;
        }
      });
    }

    // Start Internet Sync Watcher
    startSyncWatcher((syncedCount) => {
      console.log(`[Sync] Triggered refresh after ${syncedCount} items.`);
      if (this.selectedChat) {
        this.loadMessages(this.selectedChat.user_id);
      } else {
        this.loadConversations();
      }
    });
  },
  ionViewDidEnter() {
    console.log('✅ DMPage ionViewDidEnter');
    this.autoOpenFromQuery();
  },
  watch: {
    '$route.query': {
      handler(newQuery) {
        if (newQuery && (newQuery.userId || newQuery.username)) {
          console.log('📡 Route query changed, auto-opening chat...', newQuery);
          this.autoOpenFromQuery();
        }
      },
      deep: true
    },
    messages: {
      handler() {
        this.fetchAiSuggestions();
      },
      deep: false
    }
  },
  beforeUnmount() {
    try {
      const socket = this.$socket;
      if (socket && this._socketNewMessageHandler) {
        socket.off('dm:new_message', this._socketNewMessageHandler);
        this._socketNewMessageHandler = null;
      }
    } catch (_) {}

    // Clear polling intervals
    if (this._convPollInterval) { clearInterval(this._convPollInterval); this._convPollInterval = null; }
    if (this._msgPollInterval) { clearInterval(this._msgPollInterval); this._msgPollInterval = null; }
  }
};
</script>

<style scoped>
/* ================================================
   NEXFI DM — Premium Chat Design System
   Deep black · Gold · Floating cards · Mood glow
   ================================================ */

/* ── Conversation List ────────────────────────────────── */
.gold-btn {
  --background: linear-gradient(135deg, #daa520 0%, #ffd700 100%);
  --background-activated: #b8860b;
  --color: #000;
  --box-shadow: 0 4px 14px rgba(218,165,32,0.4);
  font-weight: 700;
}

.conversations-list { max-width: 600px; margin: 0 auto; }

.conversation-item {
  display: flex;
  align-items: center;
  padding: 14px 16px;
  border-bottom: 1px solid rgba(255,255,255,0.05);
  cursor: pointer;
  transition: background 0.18s;
}
.conversation-item:hover { background: rgba(218,165,32,0.06); }

.conv-avatar-container { position: relative; margin-right: 12px; flex-shrink: 0; }
.conv-avatar { width: 50px; height: 50px; border-radius: 50%; object-fit: cover; border: 1.5px solid rgba(218,165,32,0.3); }
.online-indicator {
  position: absolute; bottom: 2px; right: 2px;
  width: 11px; height: 11px;
  background: #10b981; border: 2px solid var(--ion-background-color,#111); border-radius: 50%;
}

.conv-content { flex: 1; min-width: 0; }
.conv-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 3px; }
.conv-username-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.conv-username { font-weight: 600; font-size: 15px; }
.conv-time { font-size: 11px; color: var(--ion-color-medium, #6b7280); }
.conv-preview {
  display: flex; align-items: center; gap: 4px;
  font-size: 13px; color: var(--ion-color-medium, #6b7280);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.read-receipt { font-size: 14px; color: #6b7280; flex-shrink: 0; }
.read-receipt.read { color: #daa520; }
.unread-text { font-weight: 700; color: var(--ion-text-color,#fff); }
.unread-badge {
  background: linear-gradient(135deg,#daa520,#ffd700);
  color: #000; font-size: 11px; font-weight: 700;
  padding: 2px 8px; border-radius: 12px; min-width: 20px; text-align: center;
}

/* ── Chat Area ────────────────────────────────────────── */
.chat-header-content { display: flex; align-items: center; gap: 10px; }
.header-avatar { width: 36px; height: 36px; border-radius: 50%; object-fit: cover; border: 1.5px solid rgba(218,165,32,0.4); }
.header-info { display: flex; flex-direction: column; }
.header-username-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.header-username { font-size: 15px; font-weight: 700; line-height: 1.2; }
.header-status-row { display: flex; align-items: center; gap: 6px; }
.header-status { font-size: 11px; color: #10b981; line-height: 1.3; }

.lan-badge {
  background: rgba(218,165,32,0.15);
  color: #daa520;
  font-size: 9px;
  font-weight: 800;
  padding: 1px 5px;
  border-radius: 4px;
  display: flex;
  align-items: center;
  gap: 2px;
  border: 1px solid rgba(218,165,32,0.3);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.lan-badge.list-badge {
  padding: 0px 4px;
  font-size: 8px;
  margin-left: 2px;
}

.lan-icon {
  font-size: 10px;
  animation: lanPulse 2s infinite;
}

@keyframes lanPulse {
  0% { transform: scale(1); opacity: 0.7; }
  50% { transform: scale(1.2); opacity: 1; }
  100% { transform: scale(1); opacity: 0.7; }
}

.chat-container {
  position: relative;
  height: calc(100vh - 180px);
  overflow-y: auto;
  padding-bottom: 12px;
}

/* â”€â”€ Ambient Orbs â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.chat-ambient {
  position: fixed; inset: 0; pointer-events: none; z-index: 0; overflow: hidden;
}
.ambient-orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(60px);
  opacity: 0.12;
  animation: orbFloat 12s ease-in-out infinite;
}
.orb-1 { width: 260px; height: 260px; background: #daa520; top: 10%; left: -60px; animation-delay: 0s; }
.orb-2 { width: 200px; height: 200px; background: #6c63ff; bottom: 15%; right: -40px; animation-delay: 4s; }
.orb-3 { width: 180px; height: 180px; background: #00c9a7; top: 50%; left: 30%; animation-delay: 8s; }

@keyframes orbFloat {
  0%,100% { transform: translateY(0) scale(1); }
  50%      { transform: translateY(-30px) scale(1.08); }
}

/* Atmosphere Themes */
.ambient-bold .orb-1 { background: #ff6b35; opacity: 0.2; }
.ambient-bold .orb-2 { background: #daa520; opacity: 0.15; }
.ambient-bold .orb-3 { background: #ef4444; opacity: 0.1; }

.ambient-deep .orb-1 { background: #6c63ff; opacity: 0.2; }
.ambient-deep .orb-2 { background: #7c3aed; opacity: 0.15; }
.ambient-deep .orb-3 { background: #1e1b4b; opacity: 0.1; }

.ambient-playful .orb-1 { background: #ec4899; opacity: 0.2; }
.ambient-playful .orb-2 { background: #00c9a7; opacity: 0.15; }
.ambient-playful .orb-3 { background: #fb7185; opacity: 0.1; }

.ambient-romantic .orb-1 { background: #fb7185; opacity: 0.25; }
.ambient-romantic .orb-2 { background: #fda4af; opacity: 0.2; }
.ambient-romantic .orb-3 { background: #ec4899; opacity: 0.1; }

.ambient-pissed .orb-1 { background: #ef4444; opacity: 0.25; animation-duration: 4s; }
.ambient-pissed .orb-2 { background: #000; opacity: 0.3; animation-duration: 3s; }
.ambient-pissed .orb-3 { background: #f87171; opacity: 0.15; }

.ambient-mysterious .orb-1 { background: #2e1065; opacity: 0.3; }
.ambient-mysterious .orb-2 { background: #000; opacity: 0.4; }
.ambient-mysterious .orb-3 { background: #7c3aed; opacity: 0.1; }

/* â”€â”€ Messages â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.ghost-active { color: #888 !important; opacity: 0.6; }

.ghost-mode-view {
  filter: grayscale(0.8) contrast(1.2);
  background: rgba(0,0,0,0.95);
}
.ghost-mode-view::after {
  content: "GHOST MODE ACTIVE";
  position: fixed; top: 100px; left: 50%; transform: translateX(-50%);
  font-size: 10px; color: rgba(255,255,255,0.2); letter-spacing: 0.4em;
  pointer-events: none;
}

.date-separator { text-align: center; margin: 14px 0; }
.date-separator span {
  background: rgba(218,165,32,0.12);
  border: 1px solid rgba(218,165,32,0.2);
  padding: 3px 12px; border-radius: 20px;
  font-size: 11px; color: rgba(218,165,32,0.8); letter-spacing: 0.05em;
}

/* â”€â”€ Floating Message Cards â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.msg-row {
  display: flex;
  flex-direction: column;
  margin-bottom: 10px;
}
.msg-row.sent  { align-items: flex-end; }
.msg-row.received { align-items: flex-start; }

.mood-label {
  font-size: 10px; letter-spacing: 0.06em;
  font-weight: 700; text-transform: uppercase;
  margin-bottom: 3px; padding: 0 6px; opacity: 0.75;
}
.mood-label.mood-bold       { color: #ff6b35; }
.mood-label.mood-deep       { color: #a78bfa; }
.mood-label.mood-casual     { color: #00c9a7; }
.mood-label.mood-serious    { color: #daa520; }
.mood-label.mood-pissed     { color: #f87171; }
.mood-label.mood-playful    { color: #f472b6; }
.mood-label.mood-romantic   { color: #fda4af; }
.mood-label.mood-mysterious { color: #a78bfa; }

.msg-row.sent  .mood-label { text-align: right; }
.msg-row.received .mood-label { text-align: left; }

.msg-card {
  max-width: 78%;
  padding: 10px 14px;
  border-radius: 18px;
  word-wrap: break-word;
  backdrop-filter: blur(8px);
  box-shadow: 0 4px 20px rgba(0,0,0,0.3);
  transition: transform 0.15s ease, box-shadow 0.15s ease;
  position: relative;
}
.msg-card:active { transform: scale(0.98); }

.sent-card {
  background: linear-gradient(135deg, #daa520 0%, #f0c040 100%);
  color: #1a1000;
  border-bottom-right-radius: 4px;
}
.received-card {
  background: rgba(255,255,255,0.07);
  border: 1px solid rgba(255,255,255,0.1);
  color: var(--ion-text-color, #f0f0f0);
  border-bottom-left-radius: 4px;
}

/* ── Mood card glows (animated) ───────────────────────── */
@keyframes glowPulse-bold       { 0%,100%{box-shadow:0 0 10px 2px rgba(255,107,53,0.35),0 4px 20px rgba(255,107,53,0.2)} 50%{box-shadow:0 0 20px 6px rgba(255,107,53,0.6),0 6px 28px rgba(255,107,53,0.35)} }
@keyframes glowPulse-deep       { 0%,100%{box-shadow:0 0 10px 2px rgba(108,99,255,0.35),0 4px 20px rgba(108,99,255,0.2)} 50%{box-shadow:0 0 22px 7px rgba(108,99,255,0.6),0 6px 28px rgba(108,99,255,0.4)} }
@keyframes glowPulse-casual     { 0%,100%{box-shadow:0 0 10px 2px rgba(0,201,167,0.3),0 4px 20px rgba(0,201,167,0.15)} 50%{box-shadow:0 0 20px 6px rgba(0,201,167,0.55),0 6px 28px rgba(0,201,167,0.3)} }
@keyframes glowPulse-serious    { 0%,100%{box-shadow:0 0 10px 2px rgba(218,165,32,0.35),0 4px 20px rgba(218,165,32,0.2)} 50%{box-shadow:0 0 22px 7px rgba(218,165,32,0.6),0 6px 28px rgba(218,165,32,0.35)} }
@keyframes glowPulse-pissed     { 0%,100%{box-shadow:0 0 12px 3px rgba(239,68,68,0.4),0 4px 20px rgba(239,68,68,0.25)} 50%{box-shadow:0 0 26px 9px rgba(239,68,68,0.75),0 8px 32px rgba(239,68,68,0.5)} }
@keyframes glowPulse-playful    { 0%,100%{box-shadow:0 0 10px 2px rgba(236,72,153,0.35),0 4px 20px rgba(236,72,153,0.2)} 50%{box-shadow:0 0 22px 7px rgba(236,72,153,0.65),0 6px 28px rgba(236,72,153,0.4)} }
@keyframes glowPulse-romantic   { 0%,100%{box-shadow:0 0 12px 3px rgba(251,113,133,0.4),0 4px 20px rgba(251,113,133,0.2)} 50%{box-shadow:0 0 24px 8px rgba(251,113,133,0.7),0 7px 30px rgba(251,113,133,0.4)} }
@keyframes glowPulse-mysterious { 0%,100%{box-shadow:0 0 12px 3px rgba(124,58,237,0.4),0 4px 20px rgba(124,58,237,0.2)} 50%{box-shadow:0 0 26px 9px rgba(124,58,237,0.7),0 8px 32px rgba(124,58,237,0.45)} }

.mood-card--bold       { border:1px solid rgba(255,107,53,0.4); animation: glowPulse-bold       2.4s ease-in-out infinite; }
.mood-card--deep       { border:1px solid rgba(108,99,255,0.4); animation: glowPulse-deep       2.6s ease-in-out infinite; }
.mood-card--casual     { border:1px solid rgba(0,201,167,0.35); animation: glowPulse-casual     2.8s ease-in-out infinite; }
.mood-card--serious    { border:1px solid rgba(218,165,32,0.4); animation: glowPulse-serious    2.5s ease-in-out infinite; }
.mood-card--pissed     { border:1px solid rgba(239,68,68,0.5);  animation: glowPulse-pissed     1.8s ease-in-out infinite; }
.mood-card--playful    { border:1px solid rgba(236,72,153,0.4); animation: glowPulse-playful    2.2s ease-in-out infinite; }
.mood-card--romantic   { border:1px solid rgba(251,113,133,0.45);animation: glowPulse-romantic   2.4s ease-in-out infinite; }
.mood-card--mysterious { border:1px solid rgba(124,58,237,0.45);animation: glowPulse-mysterious 3.0s ease-in-out infinite; }

.message-image {
  width: 100%; max-width: 280px; border-radius: 12px; margin-bottom: 6px; display: block;
}

.msg-text { font-size: 15px; line-height: 1.5; word-wrap: break-word; }
.msg-text :deep(.post-link)  { color: #1a1000; text-decoration: underline dotted; }
.received-card .msg-text :deep(.post-link) { color: #daa520; }
.msg-text :deep(.hashtag),
.msg-text :deep(.mention)    { color: inherit; font-weight: 700; cursor: pointer; opacity: 0.85; }

.msg-meta {
  display: flex; align-items: center; gap: 5px;
  margin-top: 5px; justify-content: flex-end;
}
.msg-time  { font-size: 10px; opacity: 0.55; }
.msg-read  { font-size: 11px; opacity: 0.5; }
.msg-read.seen { opacity: 1; color: #1a1000; }
.received-card .msg-read.seen { color: #daa520; }

/* â”€â”€ Voice Player â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.voice-player {
  display: flex; align-items: center; gap: 10px;
  min-width: 180px; padding: 4px 0; margin-bottom: 6px;
}
.voice-play-btn {
  width: 32px; height: 32px; border-radius: 50%;
  background: rgba(0,0,0,0.25);
  border: none; cursor: pointer; color: inherit;
  display: flex; align-items: center; justify-content: center;
  font-size: 13px; flex-shrink: 0;
  transition: background 0.2s;
}
.voice-play-btn:hover { background: rgba(0,0,0,0.45); }
.voice-waveform {
  flex: 1; display: flex; align-items: center; gap: 2px;
}
.wave-bar {
  width: 3px; border-radius: 2px;
  background: rgba(255,255,255,0.25);
  transition: background 0.2s;
}
.sent-card .wave-bar { background: rgba(0,0,0,0.2); }
.wave-bar.active { background: rgba(0,0,0,0.7); }
.received-card .wave-bar.active { background: #daa520; }
.voice-duration { font-size: 11px; opacity: 0.6; flex-shrink: 0; }

/* ── Typing Indicator ───────────────────────────────────── */
.typing-row { display: flex; align-items: flex-start; margin-top: 6px; }
.typing-card {
  display: flex; align-items: center; gap: 8px;
  padding: 8px 14px;
  background: rgba(255,255,255,0.06);
  border: 1px solid rgba(255,255,255,0.08);
  border-radius: 18px; border-bottom-left-radius: 4px;
  backdrop-filter: blur(8px);
  transition: border-color 0.4s, box-shadow 0.4s;
}
/* Mood-tinted typing cards */
.typing-mood { border-color: rgba(var(--mood-glow-rgb, 218,165,32), 0.4); }
.typing-mood--pissed     { border-color:rgba(239,68,68,0.5);   box-shadow:0 0 14px rgba(239,68,68,0.3); }
.typing-mood--playful    { border-color:rgba(236,72,153,0.45); box-shadow:0 0 14px rgba(236,72,153,0.25); }
.typing-mood--romantic   { border-color:rgba(251,113,133,0.45);box-shadow:0 0 14px rgba(251,113,133,0.25); }
.typing-mood--mysterious { border-color:rgba(124,58,237,0.45); box-shadow:0 0 14px rgba(124,58,237,0.3); }
.typing-mood--bold       { border-color:rgba(255,107,53,0.45); box-shadow:0 0 14px rgba(255,107,53,0.25); }
.typing-mood--deep       { border-color:rgba(108,99,255,0.45); box-shadow:0 0 14px rgba(108,99,255,0.25); }
.typing-mood--casual     { border-color:rgba(0,201,167,0.4);   box-shadow:0 0 14px rgba(0,201,167,0.2); }
.typing-mood--serious    { border-color:rgba(218,165,32,0.45); box-shadow:0 0 14px rgba(218,165,32,0.25); }

.typing-emoji { font-size: 16px; line-height: 1; flex-shrink: 0; }
.typing-label {
  font-size: 11px; color: rgba(255,255,255,0.5);
  font-style: italic; letter-spacing: 0.03em;
}
.typing-label em { font-style: normal; font-weight: 700; color: rgba(255,255,255,0.75); }

.typing-dots { display: flex; gap: 4px; }
.typing-dots span {
  width: 5px; height: 5px; border-radius: 50%;
  background: #daa520;
  animation: dotBounce 1.2s ease-in-out infinite;
}
.typing-dots span:nth-child(2) { animation-delay: 0.15s; }
.typing-dots span:nth-child(3) { animation-delay: 0.3s; }
/* Mood-tinted dots */
.dots-mood-pissed     span { background: #f87171; }
.dots-mood-playful    span { background: #f472b6; }
.dots-mood-romantic   span { background: #fda4af; }
.dots-mood-mysterious span { background: #a78bfa; }
.dots-mood-bold       span { background: #ff6b35; }
.dots-mood-deep       span { background: #818cf8; }
.dots-mood-casual     span { background: #00c9a7; }
.dots-mood-serious    span { background: #daa520; }

@keyframes dotBounce {
  0%,80%,100% { transform: translateY(0); opacity: 0.5; }
  40%          { transform: translateY(-5px); opacity: 1; }
}

/* â”€â”€ Loading Ring â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.nexfi-loading { display: flex; justify-content: center; padding: 60px; }
.loading-ring {
  width: 38px; height: 38px; border-radius: 50%;
  border: 3px solid rgba(218,165,32,0.15);
  border-top-color: #daa520;
  animation: spin 0.9s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }

/* â”€â”€ Input Area â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.nexfi-input-area {
  position: sticky; bottom: 0; z-index: 100;
  padding: 8px 12px 10px;
  background: rgba(10,10,10,0.9);
  backdrop-filter: blur(20px);
  border-top: 1px solid rgba(218,165,32,0.15);
}

/* Image preview */
.image-preview-strip {
  display: flex; align-items: center; gap: 10px;
  padding: 6px 4px 8px;
}
.preview-thumb {
  width: 56px; height: 56px; object-fit: cover; border-radius: 10px;
  border: 1.5px solid rgba(218,165,32,0.4);
}
.remove-preview {
  background: rgba(255,255,255,0.1); border: none; color: #fff;
  width: 22px; height: 22px; border-radius: 50%;
  cursor: pointer; font-size: 12px; display: flex; align-items: center; justify-content: center;
}

/* Main input row */
.input-bar {
  display: flex; align-items: center; gap: 8px;
  position: relative;
}

.input-action-btn {
  width: 36px; height: 36px; border-radius: 50%;
  background: rgba(255,255,255,0.07);
  border: 1px solid rgba(255,255,255,0.08);
  color: rgba(255,255,255,0.6);
  display: flex; align-items: center; justify-content: center;
  cursor: pointer; font-size: 18px; flex-shrink: 0;
  transition: background 0.2s, color 0.2s;
}
.input-action-btn:hover { background: rgba(218,165,32,0.15); color: #daa520; }
.mood-trigger.mood-active { background: rgba(218,165,32,0.2); border-color: rgba(218,165,32,0.4); }
.emoji-btn { position: relative; }

.dm-emoji-picker {
  position: absolute; bottom: 52px; right: 0;
  z-index: 2000;
}

.ai-suggestions-bar {
  display: flex;
  gap: 8px;
  padding: 8px 12px;
  overflow-x: auto;
  scrollbar-width: none;
  background: rgba(10,10,10,0.5);
  backdrop-filter: blur(5px);
  border-top: 1px solid rgba(255,255,255,0.05);
}
.ai-suggestions-bar::-webkit-scrollbar { display: none; }

.ai-suggestion-chip {
  background: rgba(255,255,255,0.1);
  border: 1px solid rgba(255,255,255,0.15);
  color: #fff;
  padding: 6px 14px;
  border-radius: 18px;
  font-size: 13px;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.2s;
}
.ai-suggestion-chip:active {
  background: #daa520;
  color: #000;
  transform: scale(0.95);
}

.textarea-wrap {
  flex: 1;
  background: rgba(255,255,255,0.06);
  border: 1px solid rgba(255,255,255,0.1);
  border-radius: 20px;
  padding: 2px 12px;
  min-height: 40px;
  display: flex; align-items: center;
  transition: border-color 0.2s;
}
.textarea-wrap:focus-within { border-color: rgba(218,165,32,0.45); }

.nexfi-textarea {
  --padding-start: 0;
  --padding-end: 0;
  --padding-top: 4px;
  --padding-bottom: 4px;
  --color: var(--ion-text-color,#f0f0f0);
  --placeholder-color: rgba(255,255,255,0.3);
  font-size: 14.5px;
  max-height: 100px;
}

.send-fab, .mic-fab {
  width: 40px; height: 40px; border-radius: 50%;
  background: linear-gradient(135deg,#daa520,#f0c040);
  border: none; cursor: pointer; color: #1a1000;
  display: flex; align-items: center; justify-content: center;
  font-size: 18px; flex-shrink: 0;
  box-shadow: 0 3px 12px rgba(218,165,32,0.4);
  transition: transform 0.15s, box-shadow 0.15s;
  position: relative;
}
.send-fab:hover, .mic-fab:hover { transform: scale(1.08); box-shadow: 0 5px 18px rgba(218,165,32,0.55); }
.mic-fab.recording { background: linear-gradient(135deg,#eb445a,#ff6b6b); box-shadow: 0 3px 14px rgba(235,68,90,0.5); }
.mic-pulse {
  position: absolute; inset: 0; border-radius: 50%;
  background: rgba(235,68,90,0.35);
  animation: micPulse 1.4s ease-out infinite;
}
@keyframes micPulse {
  0% { transform: scale(1); opacity: 0.7; }
  100%{ transform: scale(1.8); opacity: 0; }
}

/* â”€â”€ Mood Picker â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.mood-picker {
  display: flex; gap: 8px; flex-wrap: wrap;
  padding: 10px 4px 6px;
}
.mood-option {
  display: flex; flex-direction: column; align-items: center; gap: 2px;
  padding: 8px 12px; border-radius: 14px;
  background: rgba(255,255,255,0.06);
  border: 1px solid rgba(255,255,255,0.1);
  cursor: pointer; color: rgba(255,255,255,0.65);
  font-size: 18px; transition: all 0.18s;
}
.mood-option span { font-size: 9px; text-transform: uppercase; letter-spacing: 0.05em; }
.mood-option:hover  { background: rgba(218,165,32,0.15); border-color: rgba(218,165,32,0.35); color: #daa520; }
.mood-option.selected { background: rgba(218,165,32,0.2); border-color: #daa520; color: #daa520; }

/* mood transitions */
.mood-fade-enter-active, .mood-fade-leave-active { transition: all 0.22s ease; }
.mood-fade-enter-from, .mood-fade-leave-to { opacity: 0; transform: translateY(8px); }

/* â”€â”€ Recording Bar â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€  */
.recording-bar {
  display: flex; align-items: center; gap: 12px;
  padding: 10px 14px;
  background: rgba(235,68,90,0.1);
  border: 1px solid rgba(235,68,90,0.25);
  border-radius: 16px;
  margin-top: 8px;
}
.rec-cancel {
  background: none; border: none; color: rgba(255,255,255,0.55);
  cursor: pointer; font-size: 12px; white-space: nowrap;
  padding: 0;
}
.rec-status { display: flex; align-items: center; gap: 8px; flex: 1; justify-content: center; }
.rec-dot {
  width: 8px; height: 8px; border-radius: 50%; background: #eb445a;
  animation: blink 1s infinite;
}
.rec-timer { font-size: 14px; font-weight: 700; color: #eb445a; }
.rec-wave { display: flex; align-items: center; gap: 3px; }
.rec-wave-bar {
  width: 3px; border-radius: 2px;
  background: rgba(235,68,90,0.65);
  animation: waveAnim 0.7s ease-in-out infinite alternate;
}
.rec-wave-bar:nth-child(odd)  { height: 8px; }
.rec-wave-bar:nth-child(even) { height: 16px; }
@keyframes waveAnim {
  from { transform: scaleY(0.5); }
  to   { transform: scaleY(1.4); }
}

/* slide-up transition */
.slide-up-enter-active, .slide-up-leave-active { transition: all 0.22s ease; }
.slide-up-enter-from, .slide-up-leave-to { opacity: 0; transform: translateY(10px); }

/* â”€â”€ Search Modal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.search-result-item {
  display: flex; align-items: center;
  padding: 12px 16px;
  border-bottom: 1px solid rgba(255,255,255,0.05); cursor: pointer;
  transition: background 0.15s;
}
.search-result-item:hover { background: rgba(218,165,32,0.06); }
.result-avatar { width: 46px; height: 46px; border-radius: 50%; margin-right: 12px; object-fit: cover; border: 1.5px solid rgba(218,165,32,0.2); }
.result-info { flex: 1; }
.result-username { font-weight: 700; font-size: 15px; }
.result-handle { font-size: 13px; color: var(--ion-color-medium,#6b7280); }

/* â”€â”€ Empty States â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.empty-state { text-align: center; padding: 70px 20px; }
.empty-icon { font-size: 60px; color: rgba(218,165,32,0.4); margin-bottom: 14px; }
.empty-state h3 { font-size: 20px; font-weight: 700; margin: 10px 0; }
.empty-state p { color: var(--ion-color-medium,#6b7280); margin-bottom: 20px; }
.empty-search { padding: 40px 20px; text-align: center; color: var(--ion-color-medium,#6b7280); }
.loading-container { display: flex; justify-content: center; padding: 40px; }

@keyframes blink {
  0%,100% { opacity: 1; }
  50%      { opacity: 0.3; }
}
/* msg status icons */
.msg-status-icon {
  font-size: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-left: 2px;
}
.status-local {
  color: #eb445a; /* Red for not synced */
  font-weight: bold;
}
.status-delivered {
  color: #10b981; /* Green for delivered via LAN */
  animation: subtlePulse 2s infinite;
}
@keyframes subtlePulse {
  0% { opacity: 0.6; }
  50% { opacity: 1; }
  100% { opacity: 0.6; }
}
/* Pending Voice Note UI */
.pending-voice-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  background: var(--ion-color-light, #f4f5f8);
  border-top: 1px solid var(--ion-border-color, #eff3f4);
  animation: slideUp 0.3s ease-out;
}

.voice-preview-bubble {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 10px;
  background: white;
  padding: 8px 16px;
  border-radius: 20px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.05);
}

.preview-play-btn {
  background: var(--ion-color-primary, #daa520);
  color: white;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.preview-wave {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 2px;
  height: 24px;
}

.preview-wave-bar {
  flex: 1;
  background: #e0e0e0;
  border-radius: 1px;
  transition: all 0.2s;
}

.preview-wave-bar.active {
  background: var(--ion-color-primary, #daa520);
}

.preview-duration {
  font-size: 13px;
  color: var(--ion-color-medium, #666);
  font-family: monospace;
}

.voice-ctrl-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.2s;
}

.voice-ctrl-btn:active {
  transform: scale(0.9);
}

.voice-ctrl-btn.delete {
  background: #fee;
  color: #eb445a;
}

.voice-ctrl-btn.send {
  background: var(--ion-color-primary, #daa520);
  color: white;
}

.send-pending {
  margin: 0;
}

@keyframes slideUp {
  from { transform: translateY(100%); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}

/* ── Energy Ring Recording Overlay ──────────────────────────── */
.vd-ring-overlay {
  position: absolute; bottom: 0; left: 0; right: 0;
  background: rgba(10,10,14,0.96);
  backdrop-filter: blur(20px);
  display: flex; flex-direction: column; align-items: center;
  padding: 28px 20px 22px;
  z-index: 50;
  border-top: 1px solid rgba(218,165,32,0.12);
}
.vd-ring-wrap {
  position: relative;
  display: flex; align-items: center; justify-content: center;
}
.vd-ring-svg { overflow: visible; }
.vd-ring-center {
  position: absolute; top: 50%; left: 50%;
  transform: translate(-50%, -50%);
  display: flex; flex-direction: column; align-items: center; gap: 4px;
  pointer-events: none;
}
.vd-ring-timer {
  font-size: 22px; font-weight: 800;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.05em;
  color: #fff;
}
.vd-ring-dot {
  font-size: 10px; color: #ef4444;
  animation: recBlink 1.2s ease-in-out infinite;
  letter-spacing: 0.1em;
}
@keyframes recBlink { 0%,100%{opacity:1} 50%{opacity:0.3} }
.vd-live-transcript {
  font-size: 12px; font-style: italic;
  color: rgba(255,255,255,0.45);
  text-align: center; margin: 10px 0 0;
  max-width: 280px; max-height: 40px;
  overflow: hidden; text-overflow: ellipsis;
}
.vd-rec-cancel {
  margin-top: 16px;
  background: none; border: 1px solid rgba(255,255,255,0.15);
  color: rgba(255,255,255,0.55); border-radius: 20px;
  padding: 6px 22px; font-size: 13px; cursor: pointer;
  transition: all 0.2s;
}
.vd-rec-cancel:hover { border-color: rgba(239,68,68,0.5); color: #f87171; }

/* ── Ring fade transition ─────────────────────────────────── */
.ring-fade-enter-active, .ring-fade-leave-active { transition: opacity 0.25s ease, transform 0.25s ease; }
.ring-fade-enter-from, .ring-fade-leave-to { opacity: 0; transform: translateY(20px); }

/* ── Pending Voice Drop Bar ───────────────────────────────── */
.vd-pending-bar {
  background: rgba(218,165,32,0.06);
  border: 1px solid rgba(218,165,32,0.18);
  border-radius: 16px 16px 0 0;
  padding: 10px 14px 8px;
  margin: 0 8px;
}
.vd-pending-header {
  display: flex; align-items: center; gap: 8px;
  margin-bottom: 8px;
}
.vd-pending-label {
  font-size: 11px; font-weight: 700;
  color: #daa520; letter-spacing: 0.05em;
}
.vd-pending-transcript {
  font-size: 11px; font-style: italic;
  color: rgba(255,255,255,0.45); flex: 1;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.vd-pending-mood {
  font-size: 11px; color: rgba(255,255,255,0.6);
}
.vd-pending-controls {
  display: flex; align-items: center; gap: 8px;
}

/* ── Reply Bar (above input - WhatsApp Style) ──────────────── */
.vd-reply-bar {
  display: flex; align-items: center; gap: 10px;
  padding: 8px 14px;
  background: rgba(20, 26, 34, 0.95);
  border-top: 1px solid rgba(218, 165, 32, 0.25);
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  animation: slideUp 0.18s ease;
}
.reply-bar-accent {
  width: 3px; flex-shrink: 0;
  height: 38px; border-radius: 2px;
  background: #daa520;
}
.reply-bar-body {
  flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0;
}
.reply-bar-label {
  font-size: 11px; font-weight: 700;
  color: #daa520; display: flex; align-items: center; gap: 5px;
}
.reply-bar-icon {
  font-size: 12px;
}
.reply-bar-user {
  color: #fff; font-weight: 700;
}
.reply-bar-preview {
  font-size: 12px; color: rgba(255,255,255,0.7);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.reply-bar-close {
  background: rgba(255, 255, 255, 0.08); border: none;
  color: rgba(255,255,255,0.6); font-size: 14px;
  border-radius: 50%; width: 26px; height: 26px;
  display: flex; align-items: center; justify-content: center;
  cursor: pointer; flex-shrink: 0;
  transition: all 0.2s ease;
}
.reply-bar-close:hover { background: rgba(239, 68, 68, 0.2); color: #ef4444; }

/* ── Reply Quote (inside message card - WhatsApp Style) ─────── */
.msg-row {
  position: relative;
  transition: background 0.3s ease;
  border-radius: 12px;
}
.msg-row.msg-highlight {
  animation: msgPulseGlow 1.8s ease;
}
@keyframes msgPulseGlow {
  0% { background: rgba(218, 165, 32, 0.35); }
  50% { background: rgba(218, 165, 32, 0.2); }
  100% { background: transparent; }
}

.msg-quick-reply-btn {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  opacity: 0;
  pointer-events: none;
  background: rgba(30, 41, 59, 0.9);
  border: 1px solid rgba(218, 165, 32, 0.3);
  color: #daa520;
  border-radius: 50%;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  cursor: pointer;
  transition: all 0.2s ease;
  z-index: 10;
}
.msg-row.received .msg-quick-reply-btn {
  right: -38px;
}
.msg-row.sent .msg-quick-reply-btn {
  left: -38px;
}
.msg-row:hover .msg-quick-reply-btn,
.msg-row:active .msg-quick-reply-btn {
  opacity: 1;
  pointer-events: auto;
}

.msg-reply-quote {
  display: flex; align-items: stretch; gap: 8px;
  margin-bottom: 8px;
  padding: 6px 10px;
  background: rgba(0, 0, 0, 0.25);
  border-radius: 8px;
  cursor: pointer;
  border-left: 3px solid #daa520;
  transition: background 0.15s ease;
}
.msg-card.sent-card .msg-reply-quote {
  background: rgba(0, 0, 0, 0.2);
  border-left-color: #ffd700;
}
.msg-reply-quote:hover { background: rgba(218, 165, 32, 0.15); }
.reply-quote-content {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.reply-quote-sender {
  font-size: 11px;
  font-weight: 700;
  color: #daa520;
  margin-bottom: 2px;
}
.reply-quote-text {
  font-size: 11px; color: rgba(255,255,255,0.75);
  line-height: 1.3;
  overflow: hidden; display: -webkit-box;
  -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}

/* ── Voice Reflection Toast ───────────────────────────────── */
.vd-reflection-toast {
  position: fixed; bottom: 80px; left: 50%; transform: translateX(-50%);
  background: rgba(18,18,24,0.95);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(218,165,32,0.25);
  border-radius: 20px;
  padding: 14px 18px;
  min-width: 280px; max-width: 340px;
  z-index: 200;
  box-shadow: 0 8px 32px rgba(0,0,0,0.5), 0 0 24px rgba(218,165,32,0.1);
  animation: slideUp 0.3s ease;
}
.reflection-prompt > span {
  display: block; font-size: 13px; margin-bottom: 10px;
  color: rgba(255,255,255,0.75);
}
.reflection-input-row {
  display: flex; gap: 8px; align-items: center;
}
.reflection-input {
  flex: 1; background: rgba(255,255,255,0.06);
  border: 1px solid rgba(218,165,32,0.25); border-radius: 12px;
  padding: 8px 12px; color: #fff; font-size: 13px;
  outline: none;
}
.reflection-input::placeholder { color: rgba(255,255,255,0.3); }
.reflection-send {
  background: rgba(218,165,32,0.2); border: 1px solid rgba(218,165,32,0.4);
  color: #daa520; border-radius: 50%; width: 34px; height: 34px;
  display: flex; align-items: center; justify-content: center;
  font-size: 16px; cursor: pointer; transition: all 0.2s; flex-shrink: 0;
}
.reflection-send:hover { background: rgba(218,165,32,0.35); transform: scale(1.05); }
.reflection-skip {
  background: none; border: none; color: rgba(255,255,255,0.3);
  font-size: 12px; cursor: pointer; padding: 0 4px;
  text-decoration: underline;
}

/* ── Invitation Modal Styles ───────────────────────────────── */
.invitation-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 20px;
}
.invite-avatar {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  object-fit: cover;
  margin-bottom: 16px;
  border: 3px solid rgba(218,165,32,0.3);
}
.invite-handle {
  color: rgba(255,255,255,0.5);
  font-size: 14px;
  margin-bottom: 8px;
}
.invite-message {
  color: rgba(255,255,255,0.7);
  font-size: 14px;
  margin-bottom: 24px;
  line-height: 1.5;
}
.invite-actions {
  width: 100%;
  max-width: 280px;
}

/* ── Pending Invitations Modal Styles ───────────────────────── */
.invitations-list {
  padding: 16px;
}
.invitation-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: rgba(255,255,255,0.03);
  border: 1px solid rgba(255,255,255,0.08);
  border-radius: 12px;
  margin-bottom: 12px;
}
.invite-item-avatar {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  object-fit: cover;
}
.invite-item-info {
  flex: 1;
  min-width: 0;
}
.invite-item-name {
  font-weight: 600;
  color: #fff;
  font-size: 14px;
}
.invite-item-handle {
  color: rgba(255,255,255,0.5);
  font-size: 12px;
}
.invite-item-actions {
  display: flex;
  gap: 8px;
}

/* ── Find users modal ── */
.fu-wrap { display: flex; flex-direction: column; height: 100%; background: #fff; }
.fu-head { display: flex; align-items: flex-start; justify-content: space-between; padding: 18px 20px 6px; }
.fu-title { font-size: 20px; font-weight: 800; color: #0b0f1f; }
.fu-sub { font-size: 13px; color: #6b7280; margin-top: 2px; }
.fu-close { width: 34px; height: 34px; border-radius: 50%; border: none; background: #f3f4f9; color: #0b0f1f; font-size: 14px; cursor: pointer; }
.fu-close:hover { background: #e8eaf2; }
.fu-search { position: relative; margin: 12px 20px 8px; display: flex; align-items: center; background: #f3f4f9; border: 1.5px solid transparent; border-radius: 16px; padding: 0 12px; transition: border-color .15s, background .15s; }
.fu-search:focus-within { background: #fff; border-color: #daa520; }
.fu-search-ico { font-size: 18px; color: #6b7280; flex-shrink: 0; }
.fu-input { flex: 1; min-width: 0; border: none; outline: none; background: transparent; height: 46px; padding: 0 10px; font-size: 15px; color: #0b0f1f; }
.fu-clear { border: none; background: #d9dce5; color: #fff; width: 20px; height: 20px; border-radius: 50%; font-size: 10px; cursor: pointer; flex-shrink: 0; }
.fu-list { flex: 1; overflow-y: auto; padding: 0 10px 14px; }
.fu-section { font-size: 12px; font-weight: 800; letter-spacing: .6px; text-transform: uppercase; color: #8a90a2; padding: 10px 12px 6px; }
.fu-row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 16px; cursor: pointer; transition: background .15s; }
.fu-row:hover { background: rgba(218,165,32,0.10); }
.fu-avatar { width: 48px; height: 48px; border-radius: 50%; object-fit: cover; background: #eef0f6; flex-shrink: 0; }
.fu-info { flex: 1; min-width: 0; }
.fu-name { font-weight: 700; font-size: 15px; color: #0b0f1f; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fu-handle { font-size: 13px; color: #6b7280; margin-top: 1px; }
.fu-go { font-size: 12px; font-weight: 800; color: #8a6508; background: rgba(218,165,32,0.16); padding: 6px 12px; border-radius: 999px; opacity: 0; transform: translateX(-4px); transition: all .15s; }
.fu-row:hover .fu-go { opacity: 1; transform: none; }
.fu-empty { text-align: center; padding: 50px 24px; }
.fu-empty-emoji { font-size: 40px; margin-bottom: 8px; }
.fu-empty-title { font-weight: 800; font-size: 17px; color: #0b0f1f; }
.fu-empty-sub { font-size: 14px; color: #6b7280; margin-top: 6px; }
</style>