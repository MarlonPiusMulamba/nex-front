<template>
  <teleport to="body">
    <ion-modal :is-open="isOpen" @did-dismiss="closeModal" class="audio-space-modal">
    <div class="space-container" @mousemove="pokeControls" @touchstart.passive="pokeControls">
      <!-- Top Header -->
      <div class="meeting-header">
        <div class="header-left">
          <div class="live-indicator">
            <div class="dot"></div>
            <span>LIVE</span>
          </div>
          <h2 class="meeting-title">{{ space?.title || 'NexFi Talk' }}</h2>
          <div class="timer-badge" v-if="formattedTime">{{ formattedTime }}</div>
          <div class="recording-badge" v-if="isRecording || remoteRecording">
            <div class="rec-dot"></div> REC
          </div>
          <!-- Feature 6: Catch Up Header Chip -->
          <button 
            class="catchup-header-chip" 
            @click="openCatchUpModal" 
            title="Catch Me Up! (Quick 20s briefing)"
          >
            <span class="catchup-chip-bolt">⚡</span>
            <span class="catchup-chip-text">Catch Up</span>
          </button>
        </div>
        <div class="header-right">
          <!-- Pending Requests -->
          <ion-button v-if="isHost && pendingRequests.length > 0" fill="clear" @click="showRequests = true" class="badge-btn">
             <ion-icon :icon="notificationsOutline"></ion-icon>
             <span class="badge-count">{{ pendingRequests.length }}</span>
          </ion-button>
          
          <!-- Shared Live Notes -->
          <ion-button fill="clear" @click="toggleSidebar('notes')" :class="{ 'active-btn': activeSidebar === 'notes' }" class="header-tool-extra" title="Live Shared Notes">
            <ion-icon :icon="documentTextOutline"></ion-icon>
            <div v-if="notesSynced" class="notes-synced-dot"></div>
          </ion-button>

          <!-- Sidebar Toggles -->
          <ion-button fill="clear" @click="toggleSidebar('participants')" :class="{ 'active-btn': activeSidebar === 'participants' }">
            <ion-icon :icon="peopleOutline"></ion-icon>
            <span class="btn-label">{{ participantCount }}</span>
            <span v-if="lobbyParticipants.length > 0" class="lobby-count-tag" :title="`${lobbyParticipants.length} getting ready`">+{{ lobbyParticipants.length }}</span>
          </ion-button>
          <ion-button fill="clear" @click="toggleSidebar('chat')" :class="{ 'active-btn': activeSidebar === 'chat' }">
            <ion-icon :icon="chatbubbleOutline"></ion-icon>
            <div v-if="unreadChatCount > 0" class="unread-dot"></div>
          </ion-button>

          <!-- Breakout rooms (BBB-style) -->
          <ion-button v-if="isHost || breakouts.length > 0" fill="clear" @click="showRoomsPanel = !showRoomsPanel" :class="{ 'active-btn': showRoomsPanel }" class="header-tool-extra" title="Breakout rooms">
            <ion-icon :icon="gridOutline"></ion-icon>
            <span v-if="breakouts.length > 0" class="btn-label">{{ breakouts.length }}</span>
          </ion-button>

          <!-- Live polls -->
          <ion-button fill="clear" @click="toggleSidebar('polls')" :class="{ 'active-btn': activeSidebar === 'polls' }" class="header-tool-extra" title="Polls">
            <ion-icon :icon="statsChartOutline"></ion-icon>
            <div v-if="hasOpenPoll && activeSidebar !== 'polls'" class="unread-dot"></div>
          </ion-button>

          <!-- Attendance (host) -->
          <ion-button v-if="isHost" fill="clear" @click="openAttendance" :class="{ 'active-btn': activeSidebar === 'attendance' }" class="header-tool-extra" title="Attendance">
            <ion-icon :icon="timeOutline"></ion-icon>
          </ion-button>

          <!-- Copy shareable invite link (anyone in the room) -->
          <ion-button fill="clear" @click="copyInviteLink" class="header-tool-extra" title="Copy invite link">
            <ion-icon :icon="linkOutline"></ion-icon>
          </ion-button>

          <!-- Mobile More Options button -->
          <ion-button fill="clear" @click="showMobileMoreMenu = !showMobileMoreMenu" class="mobile-more-btn" title="More options">
            <ion-icon :icon="ellipsisVerticalOutline"></ion-icon>
            <div v-if="notesSynced || hasOpenPoll" class="unread-dot"></div>
          </ion-button>
          
          <ion-button fill="clear" @click="minimize" class="icon-only-btn minimize-btn">
            <ion-icon :icon="chevronDownOutline"></ion-icon>
          </ion-button>
        </div>
      </div>

      <!-- Feature 6: Late Joiner Floating Prompt Toast -->
      <transition name="catchup-slide">
        <div v-if="showLateJoinPrompt" class="late-join-banner">
          <div class="late-join-content" @click="openCatchUpModal">
            <span class="late-join-icon">⚡</span>
            <div class="late-join-text">
              <strong>Joined in progress?</strong>
              <span>Tap for a 20-second summary without interrupting the call</span>
            </div>
            <button class="late-join-pill-btn">Catch Up</button>
          </div>
          <button class="late-join-dismiss-btn" @click.stop="dismissLateJoinPrompt" title="Dismiss">✕</button>
        </div>
      </transition>

      <!-- Breakout room strip (when inside a breakout room) -->
      <div v-if="isInBreakout" class="breakout-strip">
        <div class="breakout-strip-left">
          <ion-icon :icon="gridOutline"></ion-icon>
          <span class="breakout-strip-title">{{ space?.title }}</span>
          <span v-if="breakoutLeft" class="breakout-timer">
            <ion-icon :icon="timeOutline"></ion-icon> {{ breakoutLeft }}
          </span>
        </div>
        <button v-if="!isHost && !helpSent" class="breakout-help-btn" @click="askHostForHelp">
          <ion-icon :icon="helpCircleOutline"></ion-icon> Need help?
        </button>
        <span v-if="!isHost && helpSent" class="help-sent">Host notified ✓</span>
        <button class="breakout-return-btn" @click="returnToMain">Return to main room</button>
      </div>

      <!-- Host help-request banner -->
      <div v-if="helpBanner" class="help-banner">
        <ion-icon :icon="helpCircleOutline"></ion-icon>
        <div class="help-banner-text">
          <strong>@{{ helpBanner.username }}</strong> needs help in {{ helpBanner.room_title }}
        </div>
        <button class="invite-join-btn" @click="gotoRoom(helpBanner.room_id, helpBanner.room_title); helpBanner = null;">Jump in</button>
        <button class="invite-later-btn" @click="helpBanner = null">Dismiss</button>
      </div>

      <!-- Breakout invitation -->
      <div v-if="breakoutInvite" class="breakout-invite">
        <div class="breakout-invite-card">
          <div class="breakout-invite-title">You've been assigned to {{ breakoutInvite.room_title }}</div>
          <div class="breakout-invite-sub">The host split this meeting into breakout rooms</div>
          <div class="breakout-invite-actions">
            <button class="invite-join-btn" @click="gotoRoom(breakoutInvite.room_id, breakoutInvite.room_title)">Join room</button>
            <button class="invite-later-btn" @click="breakoutInvite = null">Later</button>
          </div>
        </div>
      </div>

      <!-- Host broadcast toast -->
      <div v-if="broadcastMsg" class="breakout-broadcast">
        <ion-icon :icon="megaphoneOutline"></ion-icon>
        <span>{{ broadcastMsg }}</span>
      </div>

      <!-- Network / quality toast -->
      <div v-if="netToast" class="breakout-broadcast net-toast">
        <ion-icon :icon="wifiOutline"></ion-icon>
        <span>{{ netToast }}</span>
      </div>

      <!-- Breakout rooms panel -->
      <div v-if="showRoomsPanel" class="rooms-panel">
        <div class="rooms-panel-header">
          <h3>Breakout rooms</h3>
          <button @click="showRoomsPanel = false" class="close-sidebar-btn"><ion-icon :icon="closeOutline"></ion-icon></button>
        </div>
        <div class="rooms-panel-body">
          <!-- Host creation form (main room only) -->
          <div v-if="isHost && !isInBreakout" class="rooms-create">
            <div class="rooms-row">
              <label>Rooms</label>
              <div class="stepper">
                <button @click="breakoutCount = Math.max(2, breakoutCount - 1)">−</button>
                <span>{{ breakoutCount }}</span>
                <button @click="breakoutCount = Math.min(8, breakoutCount + 1)">+</button>
              </div>
            </div>
            <div class="rooms-row">
              <label>Duration</label>
              <div class="duration-pills">
                <button v-for="m in [5, 10, 15, 30, 60]" :key="m" :class="{ active: breakoutMinutes === m }" @click="breakoutMinutes = m">{{ m }}m</button>
              </div>
            </div>
            <button class="rooms-create-btn" @click="createBreakouts">
              {{ breakouts.length > 0 ? 'Recreate rooms' : 'Create rooms' }}
            </button>
            <p class="rooms-hint">Everyone in the main room is split automatically. You stay in the main room.</p>
          </div>

          <!-- Room list -->
          <div v-if="breakouts.length === 0" class="rooms-empty">No breakout rooms yet.</div>
          <div v-else v-for="room in breakouts" :key="room.id" class="breakout-room-item">
            <div class="breakout-room-top">
              <span class="breakout-room-name">{{ room.title }}</span>
              <span class="breakout-room-count">{{ membersOf(room.id).length }}</span>
            </div>
            <div class="breakout-room-members">
              <span v-for="m in membersOf(room.id)" :key="m.user_id" class="breakout-member">
                {{ m.first_name || m.username }}
              </span>
              <span v-if="membersOf(room.id).length === 0" class="breakout-member empty">Empty</span>
            </div>
            <button v-if="isHost && String(room.id) !== String(space?.id)" class="room-join-btn" @click="gotoRoom(room.id, room.title)">
              {{ isInBreakout && String(space?.id) === String(room.id) ? 'You are here' : 'Join' }}
            </button>
          </div>

          <!-- Host tools -->
          <div v-if="isHost && breakouts.length > 0" class="rooms-host-tools">
            <div class="broadcast-row">
              <input v-model="broadcastInput" placeholder="Announce to all rooms…" @keyup.enter="broadcastToRooms" />
              <button @click="broadcastToRooms"><ion-icon :icon="sendOutline"></ion-icon></button>
            </div>
            <button class="rooms-end-btn" @click="endAllBreakouts()">End all rooms</button>
          </div>
        </div>
      </div>

      <!-- Main Content Area -->
      <div class="space-main-content">
        <!-- Floating Mini-Lofi Player Pill (Always visible while music is active) -->
        <transition name="lofi-pill-fade">
          <div 
            class="floating-lofi-pill" 
            v-if="isVibePlaying" 
            @click="openVibeBeatsDock"
            title="Study Beats Active — Click to adjust"
          >
            <span class="flp-icon">{{ currentVibe.icon }}</span>
            <div class="flp-info">
              <span class="flp-name">{{ currentVibe.name }}</span>
              <div class="flp-eq"><span></span><span></span><span></span></div>
            </div>
            <span class="flp-vol">{{ Math.round(vibeVolume * 100) }}%</span>
            <button class="flp-toggle" @click.stop="toggleVibePlay" title="Pause">
              <ion-icon :icon="pauseOutline"></ion-icon>
            </button>
          </div>
        </transition>
        <!-- TikTok Live Style Stream Chat Stack (Left Side) -->
        <div class="stream-chat-stack" v-if="!activeSidebar && recentStreamChats.length > 0">
          <div 
            v-for="msg in recentStreamChats" 
            :key="msg.id" 
            class="stream-chat-card"
            :class="{ 'is-me': msg.isMe }"
          >
            <span class="stream-chat-sender">{{ msg.senderName }}:</span>
            <span class="stream-chat-msg">{{ msg.text }}</span>
          </div>
        </div>

        <!-- Flying Danmaku Comments (Across Screen) -->
        <div class="danmaku-stage" v-if="danmakuEnabled && flyingDanmakuList.length > 0">
          <div 
            v-for="d in flyingDanmakuList" 
            :key="d.id" 
            class="danmaku-bullet"
            :class="{ 'is-me': d.isMe }"
            :style="{
              top: (14 + d.track * 15) + '%',
              animationDuration: d.speed + 's'
            }"
          >
            <span class="danmaku-avatar">{{ d.initial }}</span>
            <span class="danmaku-text">{{ d.text }}</span>
          </div>
        </div>

        <!-- TikTok Style Floating Emoji Burst Container (Stickers / Reaction Geyser) -->
        <div class="emoji-burst-container">
          <div 
            v-for="b in activeEmojiBursts" 
            :key="b.id" 
            class="emoji-burst-particle"
            :style="{
              left: b.startX + '%',
              '--drift': b.drift + 'px',
              '--rot': b.rot + 'deg',
              '--burst-dur': b.dur + 's'
            }"
          >
            {{ b.emoji }}
          </div>
        </div>
        <!-- Video Grid -->
        <div class="meeting-viewport" :class="[gridClass, { 'sidebar-open': activeSidebar, 'has-spotlight': !!effectiveSpotlightId }]">
          <!-- Local Participant -->
          <div 
            class="participant-tile local" 
            :class="{ 
              'is-speaking': isSpeaking, 
              'is-presenting': isScreenSharing,
              'is-spotlight': effectiveSpotlightId === 'me',
              'is-top-presenter': topPriorityId === 'me' && !effectiveSpotlightId,
              'is-thumbnail': !!effectiveSpotlightId && effectiveSpotlightId !== 'me'
            }" 
            :style="getTileStyle('me')"
            @click="handleTileClick('me')"
            v-if="stage !== 'prejoin'"
          >
            <div class="video-wrapper">
               <video ref="localVideo" autoplay playsinline muted v-show="isVideoOn && !isScreenSharing"></video>
               <video ref="localScreenVideo" autoplay playsinline muted v-show="isScreenSharing" class="screen-share-video"></video>
               <div class="avatar-fallback" :class="{ 'is-speaking': isSpeaking }" v-if="!isVideoOn && !isScreenSharing">
                 <div class="avatar-pulse-ring" v-if="isSpeaking && hasAvatar(currentUser, 'me')"></div>
                 <div class="avatar-img-wrap">
                   <img v-if="hasAvatar(currentUser, 'me')" :src="getAvatarUrl(currentUser?.profile_pic)" @error="onAvatarError('me')" />
                   <div v-else class="avatar-letter">{{ getUserInitial(currentUser) }}</div>
                   <div class="audio-waves" v-if="isSpeaking">
                     <span></span><span></span><span></span>
                   </div>
                 </div>
               </div>
               
               <!-- Live Soundboard Card Badge -->
               <transition name="sound-badge-pop">
                 <div class="card-soundbite-pill" v-if="activeSoundbites['me']">
                   <span class="cs-emoji">{{ activeSoundbites['me'].emoji }}</span>
                   <span class="cs-label">{{ activeSoundbites['me'].label }}</span>
                   <div class="cs-eq"><span></span><span></span><span></span></div>
                 </div>
               </transition>

               <div v-if="isScreenSharing" class="sharing-label presenter-label">
                 <ion-icon :icon="desktopOutline"></ion-icon> You are presenting
                 <button class="stop-present-pill" @click.stop="stopScreenShare">Stop</button>
               </div>

               <div class="tile-overlays">
                 <div class="participant-label">
                   <ion-icon v-if="isHost" :icon="star" class="role-icon host"></ion-icon>
                   You
                 </div>
                 <div class="tile-badges">
                   <div v-if="handRaised" class="badge hand-badge"><ion-icon :icon="handLeft"></ion-icon></div>
                   <div v-if="isMuted" class="badge mute-badge"><ion-icon :icon="micOff"></ion-icon></div>
                 </div>
               </div>
            </div>
          </div>

          <!-- Remote Participants -->
          <div 
            v-for="p in remoteParticipants" 
            :key="p.id" 
            class="participant-tile"
            :class="{ 
              'is-speaking': p.isSpeaking,
              'is-presenting': isRemoteScreenActive(p.id),
              'is-spotlight': effectiveSpotlightId === String(p.id),
              'is-top-presenter': topPriorityId === String(p.id) && !effectiveSpotlightId,
              'is-thumbnail': !!effectiveSpotlightId && effectiveSpotlightId !== String(p.id)
            }"
            :style="getTileStyle(p.id)"
            @click="handleTileClick(p.id)"
          >
            <div class="video-wrapper">
               <video :ref="el => setRemoteVideo(el, p.id)" autoplay playsinline v-show="p.isVideoOn && !isRemoteScreenActive(p.id)"></video>
               <video :ref="el => setRemoteScreen(el, p.id)" autoplay playsinline muted v-show="isRemoteScreenActive(p.id)" class="screen-share-video"></video>
               <div class="avatar-fallback" :class="{ 'is-speaking': p.isSpeaking }" v-if="!p.isVideoOn && !isRemoteScreenActive(p.id)">
                 <div class="avatar-pulse-ring" v-if="p.isSpeaking && hasAvatar(p, 'p_' + p.id)"></div>
                 <div class="avatar-img-wrap">
                   <img v-if="hasAvatar(p, 'p_' + p.id)" :src="getAvatarUrl(p.profile_pic)" @error="onAvatarError('p_' + p.id)" />
                   <div v-else class="avatar-letter">{{ getUserInitial(p) }}</div>
                   <div class="audio-waves" v-if="p.isSpeaking">
                     <span></span><span></span><span></span>
                   </div>
                 </div>
               </div>
               <!-- Live Soundboard Card Badge -->
               <transition name="sound-badge-pop">
                 <div class="card-soundbite-pill" v-if="activeSoundbites[String(p.id)]">
                   <span class="cs-emoji">{{ activeSoundbites[String(p.id)].emoji }}</span>
                   <span class="cs-label">{{ activeSoundbites[String(p.id)].label }}</span>
                   <div class="cs-eq"><span></span><span></span><span></span></div>
                 </div>
               </transition>

               <div v-if="isRemoteScreenActive(p.id)" class="sharing-label">
                 <ion-icon :icon="desktopOutline"></ion-icon> {{ p.first_name || p.username }}'s screen
               </div>
               
               <div class="tile-overlays">
                 <div class="participant-label">
                   <ion-icon v-if="String(p.id) === String(space?.host_user_id)" :icon="star" class="role-icon host"></ion-icon>
                   {{ p.first_name || p.username }}
                 </div>
                 <div class="tile-badges">
                   <div v-if="p.handRaised" class="badge hand-badge"><ion-icon :icon="handLeft"></ion-icon></div>
                   <div v-if="p.isMuted" class="badge mute-badge"><ion-icon :icon="micOff"></ion-icon></div>
                 </div>
               </div>
               
               <!-- Host Controls Overlay -->
               <div v-if="isHost" class="host-controls-overlay">
                 <button @click.stop="forceMute(p.id)" title="Force Mute" class="hc-btn"><ion-icon :icon="micOff"></ion-icon></button>
                 <button @click.stop="removeParticipant(p.id)" title="Remove" class="hc-btn danger"><ion-icon :icon="closeOutline"></ion-icon></button>
               </div>
            </div>
          </div>

          <!-- Collaborative Screen Graffiti & Ephemeral Laser Pointer Layer -->
          <div 
            class="graffiti-overlay" 
            :class="{ 'is-active': isGraffitiActive }"
            ref="graffitiContainer"
            @pointerdown="handleGraffitiPointerDown"
            @pointermove="handleGraffitiPointerMove"
            @pointerup="handleGraffitiPointerUp"
            @pointerleave="handleGraffitiPointerLeave"
          >
            <!-- Ephemeral Drawing Canvas -->
            <canvas ref="graffitiCanvas" class="graffiti-canvas"></canvas>

            <!-- Live Laser Pointers (Remote + Local) -->
            <div 
              v-for="laser in activeLaserPointers" 
              :key="laser.id"
              class="laser-pointer-dot"
              :style="{ 
                left: (laser.x * 100) + '%', 
                top: (laser.y * 100) + '%',
                '--laser-color': laser.color || '#ff0055'
              }"
            >
              <div class="laser-core"></div>
              <div class="laser-ring"></div>
              <span class="laser-nametag">{{ laser.name }}</span>
            </div>
          </div>

          <!-- Floating Screen Graffiti Toolbar -->
          <transition name="graffiti-toolbar-pop">
            <div class="graffiti-floating-toolbar" v-if="isGraffitiActive">
              <div class="gft-mode-toggle">
                <button 
                  class="gft-btn" 
                  :class="{ active: graffitiTool === 'laser' }"
                  @click="graffitiTool = 'laser'"
                  title="Laser Pointer Mode (Live beam + trail)"
                >
                  <span class="gft-icon">🔴</span>
                  <span class="gft-txt">Laser</span>
                </button>
                <button 
                  class="gft-btn" 
                  :class="{ active: graffitiTool === 'doodle' }"
                  @click="graffitiTool = 'doodle'"
                  title="Neon Graffiti Doodle (Dissolves automatically)"
                >
                  <span class="gft-icon">✏️</span>
                  <span class="gft-txt">Doodle</span>
                </button>
              </div>

              <!-- Color Palette (Neon markers) -->
              <div class="gft-colors" v-if="graffitiTool === 'doodle'">
                <button 
                  v-for="c in graffitiColors" 
                  :key="c.value" 
                  class="gft-color-dot"
                  :class="{ active: activeGraffitiColor === c.value }"
                  :style="{ background: c.value, boxShadow: activeGraffitiColor === c.value ? `0 0 10px ${c.value}` : 'none' }"
                  @click="activeGraffitiColor = c.value"
                  :title="c.name"
                ></button>
              </div>

              <!-- Clear Action -->
              <button class="gft-action-btn" @click="clearGraffitiCanvas(true)" title="Clear all doodles">
                <ion-icon :icon="trashOutline"></ion-icon>
              </button>

              <!-- Close Toolbar -->
              <button class="gft-action-btn close" @click="isGraffitiActive = false" title="Exit Graffiti Mode">
                <ion-icon :icon="closeOutline"></ion-icon>
              </button>
            </div>
          </transition>
        </div>

        <!-- Right Sidebar -->
        <div class="sidebar-panel" v-if="activeSidebar">
          <div class="sidebar-header">
            <h3>{{ activeSidebar === 'participants' ? 'Participants' : activeSidebar === 'polls' ? 'Polls' : activeSidebar === 'attendance' ? 'Attendance' : 'In-call Messages' }}</h3>
            <button @click="activeSidebar = null" class="close-sidebar-btn"><ion-icon :icon="closeOutline"></ion-icon></button>
          </div>
          
          <!-- Participants List -->
          <div class="sidebar-body" v-if="activeSidebar === 'participants'">
             <div v-if="isHost" class="invite-row">
               <input v-model="inviteName" placeholder="@username to invite" class="invite-input" @keyup.enter="inviteMember" />
               <button class="invite-btn" @click="inviteMember" :disabled="inviting || !inviteName.trim()">
                 {{ inviting ? '…' : 'Invite' }}
               </button>
             </div>
             <p v-if="inviteMsg" class="invite-msg">{{ inviteMsg }}</p>
             <div class="sidebar-section-title">
               <span>IN MEETING ({{ participantCount }})</span>
             </div>

             <div class="participant-list-item local-user">
               <img v-if="hasAvatar(currentUser, 'sb_me')" :src="getAvatarUrl(currentUser?.profile_pic)" class="p-avatar" @error="onAvatarError('sb_me')" />
               <div v-else class="p-avatar avatar-letter-sm">{{ getUserInitial(currentUser) }}</div>
               <div class="p-info">
                 <span class="p-name">You ({{ currentUser?.username }})</span>
                 <span class="p-role" v-if="isHost">Host</span>
               </div>
               <div class="p-status">
                 <ion-icon v-if="handRaised" :icon="handLeft" class="text-warning"></ion-icon>
                 <ion-icon :icon="isMuted ? micOff : mic" :class="isMuted ? 'text-danger' : 'text-success'"></ion-icon>
               </div>
             </div>
             
             <div v-for="p in sortedRemoteParticipants" :key="p.id" class="participant-list-item">
               <img v-if="hasAvatar(p, 'sb_' + p.id)" :src="getAvatarUrl(p.profile_pic)" class="p-avatar" @error="onAvatarError('sb_' + p.id)" />
               <div v-else class="p-avatar avatar-letter-sm">{{ getUserInitial(p) }}</div>
               <div class="p-info">
                 <span class="p-name">{{ p.first_name || p.username }}</span>
                 <span class="p-role" v-if="String(p.id) === String(space?.host_user_id)">Host</span>
               </div>
               <div class="p-status">
                 <ion-icon v-if="p.handRaised" :icon="handLeft" class="text-warning"></ion-icon>
                 <ion-icon :icon="p.isMuted ? micOff : mic" :class="p.isMuted ? 'text-danger' : 'text-success'"></ion-icon>
               </div>
               
               <div class="p-actions" v-if="isHost">
                 <ion-button fill="clear" size="small" @click="forceMute(p.id)" :disabled="p.isMuted">
                   <ion-icon :icon="micOff" slot="icon-only"></ion-icon>
                 </ion-button>
                 <ion-button fill="clear" size="small" color="danger" @click="removeParticipant(p.id)">
                   <ion-icon :icon="logOutOutline" slot="icon-only"></ion-icon>
                 </ion-button>
               </div>
             </div>

             <!-- Getting ready / in queue lobby section -->
             <div v-if="lobbyParticipants.length > 0" class="sidebar-lobby-section">
               <div class="sidebar-section-title lobby-title">
                 <span>GETTING READY ({{ lobbyParticipants.length }})</span>
                 <span class="lobby-badge-tag">On set</span>
               </div>
               <div v-for="lp in lobbyParticipants" :key="lp.id" class="participant-list-item lobby-user-item">
                 <div class="p-avatar-wrap">
                   <img v-if="hasAvatar(lp, 'lp_' + lp.id)" :src="getAvatarUrl(lp.profile_pic)" class="p-avatar" @error="onAvatarError('lp_' + lp.id)" />
                   <div v-else class="p-avatar avatar-letter-sm">{{ getUserInitial(lp) }}</div>
                   <span class="lobby-pulse-dot" title="Setting up devices"></span>
                 </div>
                 <div class="p-info">
                   <span class="p-name">{{ lp.first_name || lp.username }}</span>
                   <span class="p-lobby-hint">Checking devices & audio...</span>
                 </div>
                 <div class="p-status">
                   <span class="lobby-status-pill">Readying</span>
                 </div>
               </div>
             </div>
          </div>
          
          <!-- Chat -->
          <div class="sidebar-body chat-body" v-if="activeSidebar === 'chat'">
             <div class="chat-messages" ref="chatContainer">
               <div v-if="chatMessages.length === 0" class="empty-chat">
                 <ion-icon :icon="chatbubblesOutline"></ion-icon>
                 <p>Messages sent here will be seen by everyone in the call.</p>
               </div>
               <div v-for="(msg, idx) in chatMessages" :key="idx" class="chat-message" :class="{'my-message': String(msg.sender?.user_id) === String(currentUser?.id)}">
                 <div class="msg-header">
                   <span class="msg-sender">{{ String(msg.sender?.user_id) === String(currentUser?.id) ? 'You' : (msg.sender?.full_name || msg.sender?.username || 'User') }}</span>
                   <span class="msg-time">{{ formatChatTime(msg.timestamp) }}</span>
                 </div>
                 <div class="msg-bubble">{{ msg.message }}</div>
               </div>
             </div>
             <div class="chat-input-area">
               <input v-model="chatInput" @keyup.enter="sendChatMessage" placeholder="Send a message to everyone..." class="chat-input" />
               <button @click="sendChatMessage" class="send-btn" :disabled="!chatInput.trim()" title="Send message">
                 <ion-icon :icon="sendOutline"></ion-icon>
               </button>
             </div>
          </div>

          <!-- Live polls -->
          <div class="sidebar-body" v-if="activeSidebar === 'polls'">
             <div class="polls-top-bar">
               <button v-if="isHost && !showPollCreate" class="rooms-create-btn" @click="showPollCreate = true">New poll</button>
               <button class="wheel-sidebar-btn" @click="openRouletteModal" title="Spin the Wheel / Speaker Roulette">
                 <ion-icon :icon="diceOutline"></ion-icon>
                 <span>Spin Wheel 🎡</span>
               </button>
             </div>
             <div v-if="isHost && showPollCreate" class="poll-create">
               <!-- Quick Poll Presets -->
               <div class="quick-poll-presets">
                 <span class="preset-label">⚡ Fast Presets:</span>
                 <div class="preset-chips">
                   <button type="button" class="preset-chip" @click="applyPollPreset('yes_no')">👍 Yes / 👎 No</button>
                   <button type="button" class="preset-chip" @click="applyPollPreset('ship_fix')">🚀 Ship / 🛠️ Fix</button>
                   <button type="button" class="preset-chip" @click="applyPollPreset('hot_cold')">🔥 Hot / ❄️ Cold</button>
                   <button type="button" class="preset-chip" @click="applyPollPreset('abc')">A / B / C</button>
                 </div>
               </div>
               <input v-model="pollQuestion" placeholder="Ask something…" class="poll-q-input" />
               <div v-for="(opt, i) in pollOptions" :key="i" class="poll-opt-row">
                 <input v-model="pollOptions[i]" :placeholder="`Option ${i + 1}`" class="poll-opt-input" />
                 <button v-if="pollOptions.length > 2" class="poll-opt-x" @click="pollOptions.splice(i, 1)">✕</button>
               </div>
               <button v-if="pollOptions.length < 6" class="poll-add-opt" @click="pollOptions.push('')">+ Add option</button>
               <div class="poll-create-actions">
                 <button class="rooms-create-btn" @click="createPoll">Start poll</button>
                 <button class="invite-later-btn" @click="showPollCreate = false">Cancel</button>
               </div>
             </div>
             <div v-if="polls.length === 0" class="rooms-empty">No polls yet.</div>
             <div v-for="poll in polls" :key="poll.id" class="poll-card">
               <div class="poll-q">{{ poll.question }}
                 <span v-if="poll.status !== 'open'" class="poll-closed">closed</span>
                 <span v-else class="poll-live-dot">live</span>
               </div>
               <button
                 v-for="o in poll.options" :key="o.id"
                 class="poll-opt" :class="{ mine: poll.my_option_id === o.id }"
                 :disabled="poll.status !== 'open'"
                 @click="votePoll(poll, o.id)"
               >
                 <div class="poll-bar" :style="{ width: pollPct(poll, o) + '%' }"></div>
                 <span class="poll-opt-text">{{ o.option_text }}</span>
                 <span class="poll-opt-pct">{{ pollPct(poll, o) }}%</span>
               </button>
               <div class="poll-foot">
                 <span>{{ poll.total_votes }} vote{{ poll.total_votes === 1 ? '' : 's' }}</span>
                 <button v-if="isHost && poll.status === 'open'" class="poll-end-btn" @click="closePoll(poll)">End poll</button>
               </div>
             </div>
          </div>

          <!-- Attendance register (host) -->
          <div class="sidebar-body" v-if="activeSidebar === 'attendance'">
             <button class="rooms-create-btn" @click="fetchAttendance">
               {{ attendanceLoading ? 'Refreshing…' : 'Refresh' }}
             </button>
             <button class="room-join-btn" @click="downloadAttendanceCsv" :disabled="attendanceRows.length === 0">
               Download CSV
             </button>
             <div v-if="attendanceTotals.length === 0 && !attendanceLoading" class="rooms-empty">No attendance yet.</div>
             <div v-for="t in attendanceTotals" :key="t.user_id" class="attend-row">
               <div class="attend-top">
                 <span class="attend-name">{{ t.name }}</span>
                 <span v-if="t.present" class="attend-present">in room</span>
               </div>
               <div v-if="t.email" class="attend-email">{{ t.email }}</div>
               <div class="attend-sub">{{ t.sessions }} session{{ t.sessions === 1 ? '' : 's' }} · {{ fmtDur(t.seconds) }}</div>
             </div>
          </div>

          <!-- Collaborative Live Notes -->
          <div class="sidebar-body notes-sidebar" v-if="activeSidebar === 'notes'">
            <div class="notes-header">
              <div class="notes-badge">
                <ion-icon :icon="documentTextOutline"></ion-icon>
                <span>LIVE CO-NOTE</span>
              </div>
              <div class="notes-actions">
                <button class="notes-action-btn" @click="copyNotes" title="Copy to clipboard">
                  <ion-icon :icon="copyOutline"></ion-icon> {{ copyStatus || 'Copy' }}
                </button>
                <button class="notes-action-btn danger" @click="clearNotes" title="Clear notes">
                  Clear
                </button>
              </div>
            </div>

            <!-- AI TL;DR Notes Bar -->
            <div class="ai-notes-bar">
              <button 
                class="ai-tldr-btn" 
                :class="{ 'is-loading': isGeneratingTldr }" 
                @click="generateAiTldr" 
                :disabled="isGeneratingTldr"
                title="Summarize meeting notes and discussion with AI"
              >
                <span class="ai-sparkle-icon">✨</span>
                <span>{{ isGeneratingTldr ? 'Summarizing with AI...' : 'Generate AI TL;DR' }}</span>
              </button>
              <button 
                v-if="hasGeneratedTldr" 
                class="ai-post-chat-btn" 
                @click="postTldrToChat"
                title="Post TL;DR summary into In-Call Chat"
              >
                <ion-icon :icon="sendOutline"></ion-icon>
                <span>Post to Chat</span>
              </button>
            </div>

            <textarea
              v-model="meetingNotes"
              @input="onNotesInput"
              class="notes-textarea"
              placeholder="Drop shared notes, action items, meeting links, or decisions here...&#10;&#10;• Key decisions&#10;• @Who does what&#10;• Links & Resources"
            ></textarea>
            <div class="notes-synced-status">
              <span class="sync-dot"></span> {{ notesSynced ? 'Synced with everyone ✓' : 'Real-time collaborative notes' }}
            </div>
          </div>
        </div>
      </div>

      <!-- 3-Second Floating In-call Chat Toast -->
      <transition name="chat-toast-anim">
        <div 
          v-if="floatingChatToast && activeSidebar !== 'chat'" 
          class="floating-chat-toast"
          @click="openChatFromToast"
          role="button"
          tabindex="0"
          title="Click to view In-call messages"
        >
          <div class="fct-avatar">
            <img 
              v-if="hasAvatar(floatingChatToast.sender, 'fct_' + floatingChatToast.sender?.user_id)" 
              :src="getAvatarUrl(floatingChatToast.sender.profile_pic)" 
              @error="onAvatarError('fct_' + floatingChatToast.sender?.user_id)" 
            />
            <span v-else>{{ getUserInitial(floatingChatToast.sender) }}</span>
          </div>
          <div class="fct-body">
            <div class="fct-header">
              <span class="fct-name">{{ floatingChatToast.sender?.full_name || floatingChatToast.sender?.username || 'Attendee' }}</span>
              <span class="fct-tag">In-call message</span>
            </div>
            <div class="fct-msg">{{ floatingChatToast.message }}</div>
          </div>
          <button class="fct-close" @click.stop="dismissFloatingChat" title="Dismiss">
            <ion-icon :icon="closeOutline"></ion-icon>
          </button>
        </div>
      </transition>


      <!-- Live Meme Soundbite Floating Room Toast -->
      <transition name="soundbite-toast-anim">
        <div class="room-soundbite-toast" v-if="latestSoundbite">
          <span class="rst-icon">{{ latestSoundbite.emoji }}</span>
          <span class="rst-text"><strong>{{ latestSoundbite.username }}</strong> dropped <em>{{ latestSoundbite.label }}</em></span>
          <span class="rst-speaker">🔊</span>
        </div>
      </transition>

      <!-- ── Gen Z Vibe & Reactions Dock ── -->
      <transition name="dock-pop">
        <div class="genz-vibe-dock" v-if="showReactionsDock" @click.stop>
          <div class="vibe-dock-header">
            <!-- Tab switcher -->
            <div class="vibe-dock-tabs">
              <button 
                class="vibe-tab-btn" 
                :class="{ active: activeVibeTab === 'vibes' }" 
                @click="activeVibeTab = 'vibes'"
              >
                🔥 Vibes
              </button>
              <button 
                class="vibe-tab-btn" 
                :class="{ active: activeVibeTab === 'soundboard' }" 
                @click="activeVibeTab = 'soundboard'"
              >
                🔊 SFX
                <span v-if="soundboardCooldown > 0" class="tab-cooldown-badge">{{ soundboardCooldown }}s</span>
              </button>
              <button 
                class="vibe-tab-btn" 
                :class="{ active: activeVibeTab === 'beats' }" 
                @click="activeVibeTab = 'beats'"
              >
                ☕ Beats
                <span v-if="isVibePlaying" class="tab-pulse-dot"></span>
              </button>
            </div>
            <div class="vibe-dock-tools">
              <button 
                v-if="activeVibeTab === 'vibes'"
                class="danmaku-toggle-btn" 
                :class="{ active: danmakuEnabled }" 
                @click="danmakuEnabled = !danmakuEnabled"
                :title="danmakuEnabled ? 'Disable flying comments' : 'Enable flying comments'"
              >
                💬 Bullet: {{ danmakuEnabled ? 'ON' : 'OFF' }}
              </button>
              <button class="vibe-dock-close" @click="showReactionsDock = false">✕</button>
            </div>
          </div>

          <!-- TAB 1: Vibes & Live Reactions -->
          <template v-if="activeVibeTab === 'vibes'">
            <!-- Gen Z 1-Tap Slang Pills -->
            <div class="slang-pills-row">
              <button 
                v-for="slang in genZSlangPills" 
                :key="slang" 
                class="slang-pill-btn"
                @click="sendQuickSlang(slang)"
              >
                {{ slang }}
              </button>
            </div>

            <!-- Spam Burst Emojis (TikTok heart style) -->
            <div class="burst-emojis-row">
              <button 
                v-for="em in burstEmojis" 
                :key="em" 
                class="burst-emoji-btn"
                @click="triggerEmojiBurst(em)"
                :title="'Spam ' + em"
              >
                {{ em }}
              </button>
            </div>
          </template>

          <!-- TAB 2: Meme Soundboard with 4s Cooldown -->
          <template v-else-if="activeVibeTab === 'soundboard'">
            <!-- Cooldown notice bar -->
            <div class="soundboard-cooldown-bar" v-if="soundboardCooldown > 0">
              <span class="cooldown-spinner">⏳</span>
              <span>Soundboard cooldown: <strong>{{ soundboardCooldown }}s</strong></span>
            </div>

            <!-- Sound Buttons Grid -->
            <div class="meme-sound-grid">
              <button 
                v-for="snd in memeSoundList" 
                :key="snd.id" 
                class="meme-sound-btn"
                :class="{ 'on-cooldown': soundboardCooldown > 0 }"
                :disabled="soundboardCooldown > 0"
                @click="triggerSoundboard(snd.id)"
                :title="snd.label + ' (' + snd.tag + ')'"
              >
                <span class="ms-emoji">{{ snd.emoji }}</span>
                <span class="ms-label">{{ snd.label }}</span>
                <span class="ms-tag">{{ snd.tag }}</span>
              </button>
            </div>

            <!-- SFX Volume & Mute Controls -->
            <div class="soundboard-footer-controls">
              <div class="sfx-vol-slider-wrap">
                <ion-icon :icon="soundFxVolume > 0 && soundFxEnabled ? volumeHighOutline : micOffOutline"></ion-icon>
                <input 
                  type="range" 
                  min="0" 
                  max="1" 
                  step="0.05" 
                  v-model.number="soundFxVolume" 
                  class="sfx-vol-slider"
                  title="SFX Volume"
                />
                <span class="sfx-vol-val">{{ Math.round(soundFxVolume * 100) }}%</span>
              </div>
              <button 
                class="sfx-mute-toggle" 
                :class="{ muted: !soundFxEnabled }"
                @click="soundFxEnabled = !soundFxEnabled"
                :title="soundFxEnabled ? 'Mute all meme sounds' : 'Unmute meme sounds'"
              >
                {{ soundFxEnabled ? '🔊 SFX On' : '🔇 Muted' }}
              </button>
            </div>
          </template>

          <!-- TAB 3: Integrated Lofi & Study Beats Radio -->
          <template v-else-if="activeVibeTab === 'beats'">
            <!-- Now Playing Hero Card with CapCut Transition FX -->
            <div 
              class="lofi-hero-player" 
              :class="[transitionFxClass, { 'is-transitioning': isTransitioningVibe }]"
            >
              <div class="lhp-avatar">{{ currentVibe.icon }}</div>
              <div class="lhp-details">
                <div class="lhp-title-row">
                  <span class="lhp-title">{{ currentVibe.name }}</span>
                  <div class="lofi-eq-bars" v-if="isVibePlaying">
                    <span></span><span></span><span></span><span></span>
                  </div>
                </div>
                <p class="lhp-desc">{{ currentVibe.desc }}</p>
              </div>
              <button 
                class="lofi-play-btn" 
                :class="{ 'is-playing': isVibePlaying }"
                @click="toggleVibePlay"
                :title="isVibePlaying ? 'Pause ambient beats' : 'Start ambient beats'"
              >
                <ion-icon :icon="isVibePlaying ? pauseOutline : playOutline"></ion-icon>
                <span>{{ isVibePlaying ? 'PAUSE' : 'PLAY' }}</span>
              </button>
            </div>

            <!-- Sound Transitions Bar -->
            <div class="lofi-transitions-bar">
              <div class="ltb-header">
                <span class="ltb-title">✨ Sound Transitions</span>
                <span class="ltb-badge">{{ activeTransitionLabel }}</span>
              </div>
              <div class="ltb-pills">
                <button 
                  v-for="t in transitionOptions" 
                  :key="t.id" 
                  class="ltb-pill"
                  :class="{ 'is-selected': selectedTransition === t.id }"
                  @click="setTransition(t.id)"
                  :title="t.desc"
                >
                  <span class="ltb-icon">{{ t.icon }}</span>
                  <span class="ltb-name">{{ t.name }}</span>
                </button>
              </div>
            </div>

            <!-- Upload Custom Beat Row -->
            <div class="lofi-upload-row">
              <input 
                type="file" 
                ref="customBeatInput" 
                accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac" 
                class="hidden-file-input" 
                @change="handleCustomBeatUpload" 
              />
              <button 
                class="lofi-upload-btn" 
                @click="triggerCustomBeatSelect" 
                :disabled="isUploadingBeat"
                title="Upload MP3, WAV or custom study beats from your device"
              >
                <ion-icon :icon="cloudUploadOutline"></ion-icon>
                <span>{{ isUploadingBeat ? 'Syncing beat with room...' : '+ Upload Custom Beat / MP3' }}</span>
              </button>
            </div>

            <!-- Station Picker Grid -->
            <div class="lofi-stations-grid">
              <button 
                v-for="track in allVibeTracks" 
                :key="track.id" 
                class="lofi-station-btn"
                :class="{ 
                  'is-selected': currentVibe.id === track.id, 
                  'is-active': currentVibe.id === track.id && isVibePlaying,
                  'is-custom': track.isCustom
                }"
                @click="selectVibeTrack(track)"
              >
                <span class="ls-icon">{{ track.icon }}</span>
                <div class="ls-meta">
                  <span class="ls-name">{{ track.name }}</span>
                  <span class="ls-sub">{{ track.desc }}</span>
                </div>
                <span v-if="currentVibe.id === track.id && isVibePlaying" class="ls-badge">PLAYING</span>
                <button 
                  v-if="track.isCustom && !track.isRemote" 
                  class="ls-delete-btn" 
                  @click.stop="removeCustomTrack(track.id)" 
                  title="Remove uploaded track"
                >
                  <ion-icon :icon="trashOutline"></ion-icon>
                </button>
              </button>
            </div>

            <!-- Volume & Room Sync Controls -->
            <div class="lofi-footer-controls">
              <div class="lofi-vol-wrap">
                <ion-icon :icon="vibeVolume > 0 && isVibePlaying ? musicalNotesOutline : micOffOutline"></ion-icon>
                <input 
                  type="range" 
                  min="0" 
                  max="1" 
                  step="0.05" 
                  v-model.number="vibeVolume" 
                  @input="updateVibeVolume"
                  class="lofi-vol-slider"
                  title="Music Volume"
                />
                <span class="lofi-vol-val">{{ Math.round(vibeVolume * 100) }}%</span>
              </div>
              <label class="lofi-broadcast-toggle" title="Broadcast and sync beats with everyone in this room">
                <input type="checkbox" v-model="broadcastVibeToRoom" @change="syncVibeWithRoom" />
                <span>Sync with Room</span>
              </label>
            </div>
          </template>
        </div>
      </transition>

      <!-- Quick Floating Spammer Button (Always accessible to spam 🔥) -->
      <button 
        class="floating-heart-spammer" 
        @click.stop="triggerEmojiBurst('🔥')" 
        title="Spam Fire Reaction (Tap rapidly!)"
      >
        <span class="spammer-icon">🔥</span>
      </button>

      <!-- Controls Bar -->
      <div class="meeting-controls-wrapper" :class="{ 'with-sidebar': !!activeSidebar }">
        <div class="meeting-controls">
          <div class="controls-left">
             <div class="room-status-chip">
               <span class="live-dot-mini"></span>
               <span class="room-chip-title">{{ space?.title || 'NexFi Talk' }}</span>
             </div>
          </div>
          
          <div class="controls-center">
            <button class="ctrl-btn main-btn labeled-btn" :class="{ 'danger': isMuted }" @click="toggleMic" :title="isMuted ? 'Turn on microphone' : 'Turn off microphone'">
              <ion-icon :icon="isMuted ? micOffOutline : micOutline"></ion-icon>
              <span class="ctrl-label">{{ isMuted ? 'Unmute' : 'Mute' }}</span>
            </button>
            <button class="ctrl-btn main-btn" :class="{ 'danger': !isVideoOn }" @click="toggleCamera" :title="isVideoOn ? 'Turn off camera' : 'Turn on camera'">
              <ion-icon :icon="isVideoOn ? videocamOutline : videocamOffOutline"></ion-icon>
            </button>
            <button class="ctrl-btn" :class="{ 'active-share': isScreenSharing }" @click="toggleScreenShare" title="Present now">
              <ion-icon :icon="desktopOutline"></ion-icon>
            </button>
            <button 
              class="ctrl-btn graffiti-ctrl-btn" 
              :class="{ 'active-graffiti': isGraffitiActive }" 
              @click="toggleGraffitiMode" 
              title="Screen Graffiti & Laser Pointer"
            >
              <ion-icon :icon="brushOutline"></ion-icon>
            </button>
            <!-- Clip Highlight Button -->
            <button 
              class="ctrl-btn" 
              @click="openClipModal" 
              title="Clip Highlight"
            >
              <ion-icon :icon="cutOutline"></ion-icon>
            </button>
            <button class="ctrl-btn" :class="{ 'active-hand': handRaised }" @click="toggleHand" title="Raise hand">
              <ion-icon :icon="handLeftOutline"></ion-icon>
            </button>
            <!-- Feature 7: Spin the Wheel / Speaker Roulette -->
            <button 
              class="ctrl-btn wheel-ctrl-btn" 
              @click="openRouletteModal" 
              title="Spin the Wheel / Speaker Roulette"
            >
              <ion-icon :icon="diceOutline"></ion-icon>
            </button>
            <button class="ctrl-btn mobile-hide-ctrl" :class="{ 'active-share': bwMode !== 'auto' }" @click="cycleBwMode" :title="bwLabel">
              <ion-icon :icon="bwMode === 'audio' ? leafOutline : wifiOutline"></ion-icon>
            </button>
            
            <!-- Host Record Button -->
            <button
              v-if="isHost"
              class="ctrl-btn rec-btn"
              :class="{ 'rec-active-btn': isRecording }"
              @click="toggleRecording"
              :title="isRecording ? 'Stop recording' : 'Record meeting'"
            >
              <span class="rec-dot-icon" :class="{ 'pulsing': isRecording }"></span>
              <span class="ctrl-label" v-if="isRecording">REC</span>
            </button>

            <!-- End / Leave Button -->
            <button class="ctrl-btn end-btn labeled-btn" @click="confirmEnd" v-if="isHost" title="End call for everyone">
              <ion-icon :icon="powerOutline"></ion-icon>
              <span class="ctrl-label">End</span>
            </button>
            <button class="ctrl-btn leave-btn labeled-btn" @click="confirmLeave" v-else title="Leave call">
              <ion-icon :icon="logOutOutline"></ion-icon>
              <span class="ctrl-label">Leave</span>
            </button>
          </div>
          
          <div class="controls-right">
             <!-- Meme Soundboard Quick Toggle -->
             <button 
               class="ctrl-btn small-btn soundboard-ctrl-btn" 
               :class="{ 'active-vibe': showReactionsDock && activeVibeTab === 'soundboard' }" 
               @click="openSoundboardDock" 
               title="Live Meme Soundboard"
             >
                <ion-icon :icon="musicalNotesOutline"></ion-icon>
                <span v-if="soundboardCooldown > 0" class="ctrl-cooldown-pill">{{ soundboardCooldown }}s</span>
             </button>
             <!-- Vibe & Reactions Dock Toggle -->
             <button class="ctrl-btn small-btn vibe-btn" :class="{ 'active-vibe': showReactionsDock && activeVibeTab === 'vibes' }" @click="toggleVibesDock" title="Vibes & Live Reactions">
                <ion-icon :icon="happyOutline"></ion-icon>
             </button>
             <!-- Sidebar toggles also available here -->
             <button class="ctrl-btn small-btn" @click="toggleSidebar('participants')" :class="{ 'active-btn': activeSidebar === 'participants' }">
                <ion-icon :icon="peopleOutline"></ion-icon>
             </button>
             <button class="ctrl-btn small-btn" @click="toggleSidebar('chat')" :class="{ 'active-btn': activeSidebar === 'chat' }">
                <ion-icon :icon="chatbubbleOutline"></ion-icon>
             </button>
          </div>
        </div>
      </div>
      
      <!-- Mobile More Options Bottom Sheet -->
      <transition name="sheet-fade">
        <div v-if="showMobileMoreMenu" class="mobile-more-backdrop" @click="showMobileMoreMenu = false">
          <div class="mobile-more-sheet" @click.stop>
            <div class="sheet-handle"></div>
            <div class="sheet-title">More Meeting Options</div>
            <div class="sheet-items-grid">
              <button class="sheet-item-btn" @click="openVibeBeatsDock(); showMobileMoreMenu = false;">
                <div class="sheet-item-icon"><ion-icon :icon="musicalNotesOutline"></ion-icon></div>
                <span>Study Beats & Lofi</span>
              </button>
              <button class="sheet-item-btn" @click="openSoundboardDock(); showMobileMoreMenu = false;">
                <div class="sheet-item-icon"><ion-icon :icon="volumeHighOutline"></ion-icon></div>
                <span>Meme Soundboard</span>
              </button>
              <button class="sheet-item-btn" @click="toggleGraffitiMode(); showMobileMoreMenu = false;">
                <div class="sheet-item-icon"><ion-icon :icon="brushOutline"></ion-icon></div>
                <span>Screen Graffiti & Laser</span>
              </button>
              <button class="sheet-item-btn" @click="openCatchUpModal(); showMobileMoreMenu = false;">
                <div class="sheet-item-icon">⚡</div>
                <span>Catch Me Up</span>
              </button>
              <button class="sheet-item-btn" @click="openClipModal(); showMobileMoreMenu = false;">
                <div class="sheet-item-icon"><ion-icon :icon="cutOutline"></ion-icon></div>
                <span>Clip Highlight</span>
              </button>
              <button class="sheet-item-btn" @click="openRouletteModal(); showMobileMoreMenu = false;">
                <div class="sheet-item-icon"><ion-icon :icon="diceOutline"></ion-icon></div>
                <span>Speaker Roulette & Wheel</span>
              </button>
              <button class="sheet-item-btn" @click="toggleSidebar('notes'); showMobileMoreMenu = false;">
                <div class="sheet-item-icon"><ion-icon :icon="documentTextOutline"></ion-icon></div>
                <span>Shared Notes</span>
              </button>
              <button v-if="isHost || breakouts.length > 0" class="sheet-item-btn" @click="showRoomsPanel = true; showMobileMoreMenu = false;">
                <div class="sheet-item-icon"><ion-icon :icon="gridOutline"></ion-icon></div>
                <span>Breakouts</span>
              </button>
              <button class="sheet-item-btn" @click="toggleSidebar('polls'); showMobileMoreMenu = false;">
                <div class="sheet-item-icon"><ion-icon :icon="statsChartOutline"></ion-icon></div>
                <span>Polls</span>
              </button>
              <button v-if="isHost" class="sheet-item-btn" @click="openAttendance(); showMobileMoreMenu = false;">
                <div class="sheet-item-icon"><ion-icon :icon="timeOutline"></ion-icon></div>
                <span>Attendance</span>
              </button>
              <button class="sheet-item-btn" @click="copyInviteLink(); showMobileMoreMenu = false;">
                <div class="sheet-item-icon"><ion-icon :icon="linkOutline"></ion-icon></div>
                <span>Invite Link</span>
              </button>
              <button class="sheet-item-btn" @click="cycleBwMode(); showMobileMoreMenu = false;">
                <div class="sheet-item-icon"><ion-icon :icon="bwMode === 'audio' ? leafOutline : wifiOutline"></ion-icon></div>
                <span>{{ bwLabel }}</span>
              </button>
            </div>
          </div>
        </div>
      </transition>

      <!-- Locked Talk Requests Overlay -->
      <div v-if="showRequests" class="requests-overlay" @click="showRequests = false">
        <div class="requests-panel" @click.stop>
          <div class="panel-header">
            <h3>Join Requests</h3>
            <ion-button fill="clear" @click="showRequests = false">
              <ion-icon :icon="close"></ion-icon>
            </ion-button>
          </div>
          <div class="requests-list">
            <div v-for="req in pendingRequests" :key="req.id" class="request-item">
              <div class="user-info">
                <img :src="getAvatarUrl(req.profile_pic)" class="req-avatar" />
                <div class="user-names">
                  <span class="full-name">{{ req.first_name }} {{ req.last_name }}</span>
                  <span class="username">@{{ req.username }}</span>
                </div>
              </div>
              <div class="req-actions">
                <button class="req-btn approve" @click="handleRequest(req.id, 'approved')">Admit</button>
                <button class="req-btn deny" @click="handleRequest(req.id, 'denied')">Deny</button>
              </div>
            </div>
            <div v-if="pendingRequests.length === 0" class="no-requests">No pending requests</div>
          </div>
        </div>
      </div>

      <!-- Waiting for Approval Guest State -->
      <div v-if="!isHost && space?.is_locked && !isApproved" class="waiting-overlay">
        <div class="waiting-content">
          <div class="loading-pulse"></div>
          <h3>Asking to join...</h3>
          <p>You'll join the call when someone lets you in.</p>
          <button class="cancel-join-btn" @click="confirmLeave">Return to Home</button>
        </div>
      </div>

      <!-- Pre-join device check -->
      <div v-if="stage === 'prejoin'" class="prejoin-overlay">
        <div class="prejoin-card">
          <div class="prejoin-status-pill">
            <span class="pulse-dot-amber"></span>
            <span>Getting ready • In lobby</span>
          </div>
          <h3>Check your devices</h3>
          <p class="prejoin-sub">{{ space?.title }}</p>
          <div class="prejoin-privacy-notice">
            <ion-icon :icon="shieldCheckmarkOutline"></ion-icon>
            <span>You haven't joined yet • Microphone and camera are private</span>
          </div>
          <div class="prejoin-preview">
            <video ref="prejoinVideo" autoplay playsinline muted v-show="prejoinVideoOn"></video>
            <div v-if="!prejoinVideoOn" class="avatar-fallback">
              <div class="avatar-img-wrap">
                <img 
                  v-if="hasAvatar(currentUser, 'prejoin_me')" 
                  :src="getAvatarUrl(currentUser.profile_pic)" 
                  @error="onAvatarError('prejoin_me')" 
                  alt="" 
                />
                <div v-else class="avatar-letter">
                  {{ getUserInitial(currentUser) }}
                </div>
              </div>
            </div>
          </div>
          <div class="prejoin-mic-row">
            <ion-icon :icon="prejoinMuted ? micOff : mic"></ion-icon>
            <div class="mic-meter"><div class="mic-meter-fill" :style="{ width: micLevel + '%' }"></div></div>
          </div>
          <div class="prejoin-toggles">
            <button :class="{ off: prejoinMuted }" @click="prejoinMuted = !prejoinMuted; applyPrejoinToggles()" title="Microphone">
              <ion-icon :icon="prejoinMuted ? micOff : mic"></ion-icon>
              <span>{{ prejoinMuted ? 'Muted' : 'Mic on' }}</span>
            </button>
            <button :class="{ off: !prejoinVideoOn }" @click="prejoinVideoOn = !prejoinVideoOn; applyPrejoinToggles()" title="Camera">
              <ion-icon :icon="prejoinVideoOn ? videocamOutline : videocamOffOutline"></ion-icon>
              <span>{{ prejoinVideoOn ? 'Camera on' : 'Camera off' }}</span>
            </button>
            <button @click="speakerTest()" title="Test speaker">
              <ion-icon :icon="volumeHighOutline"></ion-icon>
              <span>Test speaker</span>
            </button>
          </div>
          <div class="prejoin-actions">
            <button class="prejoin-join-btn" @click="finishPrejoin(true)">Join now</button>
            <button class="prejoin-cancel-btn" @click="finishPrejoin(false)">Cancel</button>
          </div>
        </div>
      </div>

    </div>
  
      <!-- "Clip That! ✂️" Viral Highlight Modal -->
      <transition name="modal-pop">
        <div v-if="showClipModal" class="clip-modal-backdrop" @click.self="showClipModal = false">
          <div class="clip-modal-card">
            <div class="clip-modal-header">
              <div class="cm-title-wrap">
                <span class="cm-emoji">✂️</span>
                <div>
                  <h4 class="cm-title">Clip That! • Highlight Reel</h4>
                  <p class="cm-sub">Capture & share memorable meeting moments</p>
                </div>
              </div>
              <button class="cm-close-btn" @click="showClipModal = false">
                <ion-icon :icon="closeOutline"></ion-icon>
              </button>
            </div>

            <!-- Video Preview State -->
            <div v-if="capturedClipUrl" class="clip-preview-container">
              <video :src="capturedClipUrl" controls autoplay loop playsinline class="clip-preview-video"></video>
              
              <div class="clip-caption-box">
                <input 
                  type="text" 
                  v-model="clipCaption" 
                  placeholder="Add a viral caption (e.g. Best moment of the call! 🔥)" 
                  class="clip-caption-input"
                />
              </div>

              <div class="clip-actions-row">
                <button class="clip-btn download" @click="downloadCapturedClip" title="Download video to device">
                  <ion-icon :icon="cloudUploadOutline"></ion-icon>
                  <span>Download</span>
                </button>
                <button class="clip-btn share-feed" :disabled="isPostingClip" @click="postClipToFeed" title="Post highlight clip to NexFi Timeline">
                  <ion-icon :icon="sendOutline"></ion-icon>
                  <span>{{ isPostingClip ? 'Sharing...' : 'Share to Feed 🚀' }}</span>
                </button>
                <button class="clip-btn reclip" @click="resetClipState" title="Record new clip">
                  <span>Clip Again</span>
                </button>
              </div>
            </div>

            <!-- Recording / Action State -->
            <div v-else class="clip-record-container">
              <div v-if="isClippingInProgress" class="clip-progress-circle-wrap">
                <div class="clip-countdown-num">{{ clipCountdown }}s</div>
                <p class="clip-recording-txt">Recording live highlight reel...</p>
                <div class="clip-meter-bar">
                  <div class="clip-meter-fill" :style="{ width: ((clipTotalSeconds - clipCountdown) / clipTotalSeconds * 100) + '%' }"></div>
                </div>
                <button class="clip-stop-now-btn" @click="finishClipRecording">Finish Clip Now</button>
              </div>

              <div v-else class="clip-options-grid">
                <button class="clip-opt-btn hero-opt" @click="startLiveClipRecording(15)">
                  <span class="opt-icon">⚡</span>
                  <div class="opt-meta">
                    <span class="opt-title">Record Next 15s Highlight</span>
                    <span class="opt-desc">Live countdown capturing speakers, screen share & audio</span>
                  </div>
                  <span class="opt-badge">HOT</span>
                </button>

                <button class="clip-opt-btn" @click="startLiveClipRecording(30)">
                  <span class="opt-icon">🎬</span>
                  <div class="opt-meta">
                    <span class="opt-title">Record 30s Viral Reel</span>
                    <span class="opt-desc">Longer capture for presentations and detailed demos</span>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      </transition>

      <!-- Feature 6: "Catch Me Up" Late Joiner Modal -->
      <transition name="modal-pop">
        <div v-if="showCatchUpModal" class="catchup-modal-backdrop" @click.self="showCatchUpModal = false">
          <div class="catchup-modal-card">
            <!-- Modal Header -->
            <div class="catchup-modal-header">
              <div class="catchup-title-wrap">
                <span class="catchup-emoji">⚡</span>
                <div>
                  <h4 class="catchup-title">Catch Me Up</h4>
                  <p class="catchup-sub">AI briefing • Catch up in 20s without interrupting the call</p>
                </div>
              </div>
              <button class="catchup-close-btn" @click="showCatchUpModal = false">
                <ion-icon :icon="closeOutline"></ion-icon>
              </button>
            </div>

            <!-- Modal Body -->
            <div class="catchup-modal-body">
              <!-- Loading Skeleton -->
              <div v-if="isFetchingCatchUp" class="catchup-loading">
                <div class="catchup-spinner"></div>
                <div class="catchup-loading-text">
                  <strong>Generating Catch-Up Briefing...</strong>
                  <span>Synthesizing live discussion, decisions, and chat context</span>
                </div>
              </div>

              <!-- Briefing Content -->
              <div v-else-if="catchUpContent" class="catchup-content">
                <div class="catchup-status-meta">
                  <span class="catchup-pill">⏱️ {{ formattedTime || 'In progress' }}</span>
                  <span class="catchup-pill">👥 {{ participantCount }} in room</span>
                  <span class="catchup-pill ai-pill">✨ AI Powered</span>
                </div>
                <div class="catchup-rendered-body" v-html="renderCatchUpMarkdown(catchUpContent)"></div>
              </div>

              <!-- Fallback Empty State -->
              <div v-else class="catchup-empty">
                <span class="catchup-empty-icon">🎧</span>
                <h4>You're Right on Time!</h4>
                <p>The call is just kicking off and no major topics have been logged yet. Unmute or drop a message to say hi!</p>
              </div>
            </div>

            <!-- Modal Footer -->
            <div class="catchup-modal-footer">
              <button class="catchup-notes-link-btn" @click="toggleSidebar('notes'); showCatchUpModal = false;">
                <ion-icon :icon="documentTextOutline"></ion-icon>
                <span>Open Shared Notes</span>
              </button>
              <button class="catchup-confirm-btn" @click="showCatchUpModal = false">
                <span>Got it, I'm ready! 👍</span>
              </button>
            </div>
          </div>
        </div>
      </transition>

      <!-- Feature 7: Spin the Wheel & Speaker Roulette Modal -->
      <transition name="modal-pop">
        <div v-if="showSpeakerRoulette" class="roulette-modal-backdrop" @click.self="showSpeakerRoulette = false">
          <div class="roulette-modal-card">
            <!-- Modal Header -->
            <div class="roulette-modal-header">
              <div class="roulette-title-wrap">
                <span class="roulette-emoji">🎡</span>
                <div>
                  <h4 class="roulette-title">Spin the Wheel</h4>
                  <p class="roulette-sub">Pick the next speaker or break the ice with fun challenges!</p>
                </div>
              </div>
              <button class="roulette-close-btn" @click="showSpeakerRoulette = false">
                <ion-icon :icon="closeOutline"></ion-icon>
              </button>
            </div>

            <!-- Mode Selector Tabs -->
            <div class="roulette-tabs">
              <button 
                class="roulette-tab" 
                :class="{ active: rouletteMode === 'speakers' }" 
                @click="setRouletteMode('speakers')"
                :disabled="isWheelSpinning"
              >
                👥 Speaker Roulette
              </button>
              <button 
                class="roulette-tab" 
                :class="{ active: rouletteMode === 'icebreakers' }" 
                @click="setRouletteMode('icebreakers')"
                :disabled="isWheelSpinning"
              >
                🧊 Icebreakers
              </button>
              <button 
                class="roulette-tab" 
                :class="{ active: rouletteMode === 'custom' }" 
                @click="setRouletteMode('custom')"
                :disabled="isWheelSpinning"
              >
                🎯 Custom
              </button>
            </div>

            <!-- Custom Input Row (if custom mode) -->
            <div v-if="rouletteMode === 'custom'" class="roulette-custom-bar">
              <input 
                v-model="customWheelInput" 
                placeholder="Option 1, Option 2, Option 3..." 
                class="roulette-custom-input"
                :disabled="isWheelSpinning"
                @keyup.enter="updateCustomWheel"
              />
              <button class="roulette-apply-btn" @click="updateCustomWheel" :disabled="isWheelSpinning">Apply</button>
            </div>

            <!-- Wheel Stage -->
            <div class="roulette-stage">
              <div class="roulette-pointer-arrow">▼</div>
              <div class="roulette-wheel-container">
                <canvas ref="rouletteCanvasRef" width="340" height="340" class="roulette-canvas"></canvas>
                <button 
                  class="roulette-center-hub" 
                  :disabled="isWheelSpinning" 
                  @click="spinTheWheel()"
                  title="Spin the Wheel!"
                >
                  <span class="hub-spin-text">{{ isWheelSpinning ? '🌀' : 'SPIN' }}</span>
                </button>
              </div>
            </div>

            <!-- Winner Result Banner -->
            <div v-if="rouletteWinnerResult" class="roulette-winner-banner" :class="{ 'celebrate': hasLandedWinner }">
              <div class="winner-tag">🎉 SELECTED</div>
              <div class="winner-title">{{ rouletteWinnerResult }}</div>
              <div v-if="rouletteMode === 'speakers'" class="winner-hint">Your turn to unmute and take the floor! 🎤</div>
              <div v-else-if="rouletteMode === 'icebreakers'" class="winner-hint">Share your take with the room! 🔥</div>
            </div>

            <!-- Footer Actions -->
            <div class="roulette-modal-footer">
              <div class="roulette-sync-pill">
                <span class="sync-dot"></span> Synced live to all attendees
              </div>
              <button 
                class="roulette-spin-btn" 
                :disabled="isWheelSpinning || currentWheelItems.length < 2" 
                @click="spinTheWheel()"
              >
                {{ isWheelSpinning ? 'Spinning...' : 'Spin Again 🎯' }}
              </button>
            </div>
          </div>
        </div>
      </transition>

      <!-- Saving recording indicator -->
      <div v-if="isSavingRecording" class="saving-rec-overlay">
        <div class="saving-rec-box">
          <span class="rec-dot-icon pulsing"></span>
          <span>Finalizing and saving meeting recording...</span>
        </div>
      </div>

    </ion-modal>
  </teleport>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, onUnmounted, nextTick } from 'vue';
import { IonModal, IonButton, IonIcon } from '@ionic/vue';
import {
  ellipsisVerticalOutline,
  chevronDownOutline, powerOutline, mic, micOff,
  micOutline, micOffOutline, handLeftOutline, handLeft,
  videocamOutline, videocamOffOutline, desktopOutline, logOutOutline, closeOutline,
  notificationsOutline, close, peopleOutline, chatbubbleOutline, chatbubblesOutline,
  sendOutline, happyOutline, star, gridOutline, timeOutline, megaphoneOutline,
  volumeHighOutline, statsChartOutline, wifiOutline, leafOutline,
  helpCircleOutline, linkOutline, documentTextOutline, musicalNotesOutline,
  playOutline, pauseOutline,
  cloudUploadOutline, trashOutline, brushOutline,
  pin, pinOutline, sparklesOutline, diceOutline, cutOutline, copyOutline, shieldCheckmarkOutline
} from 'ionicons/icons';
import axios from 'axios';
import config from '@/config/index.js';
import socketService from '@/utils/socketService.js';

const API_URL = config.api.baseURL;

const props = defineProps({
  isOpen: Boolean,
  space: Object,
  currentUser: Object
});

const emit = defineEmits(['close', 'minimize', 'leave', 'switch-space']);

// Media State
const isMuted = ref(true);
const isVideoOn = ref(false);
const isScreenSharing = ref(false);
const handRaised = ref(false);
const isSpeaking = ref(false);

const localStream = ref(null);
const localVideo = ref(null);
const localScreenVideo = ref(null);
const remoteParticipants = ref([]);

// Audio Analysis for speaking indicator
let audioContext = null;
let analyser = null;
let microphone = null;
let audioCheckInterval = null;

// UI State
const activeSidebar = ref(null); // 'participants', 'chat', null
const showReactions = ref(false);
const activeReactions = ref([]);

// ── Gen Z Feature #1: TikTok / Twitch Live Floating Danmaku & Emoji Burst ──
const danmakuEnabled = ref(true);
const flyingDanmakuList = ref([]);
const activeEmojiBursts = ref([]);
const showReactionsDock = ref(false);
const recentStreamChats = ref([]);
const danmakuTrackIndex = ref(0);

// ── Gen Z Feature #2: Live Meme Soundboard (with Cooldown) ──
const activeVibeTab = ref('vibes'); // 'vibes' | 'soundboard'
const soundboardCooldown = ref(0);
let soundboardCooldownTimer = null;
const activeSoundbites = reactive({}); // userId -> { id, label, emoji, expiresAt }
const latestSoundbite = ref(null);
let soundbiteToastTimer = null;

const memeSoundList = [
  { id: 'vineboom', label: 'Vine Boom', emoji: '💥', tag: 'Bass Drop' },
  { id: 'airhorn', label: 'MLG Airhorn', emoji: '📢', tag: 'Hype' },
  { id: 'bruh', label: 'Bruh...', emoji: '💀', tag: 'Disbelief' },
  { id: 'rimshot', label: 'Ba-Dum Tss', emoji: '🥁', tag: 'Punchline' },
  { id: 'buzzer', label: 'Cringe / Cap', emoji: '❌', tag: 'Wrong' },
  { id: 'applause', label: 'Applause', emoji: '👏', tag: 'Cheers' },
  { id: 'crickets', label: 'Awkward Silence', emoji: '🦗', tag: 'Silence' },
  { id: 'victory', label: 'Victory Chime', emoji: '🏆', tag: 'Level Up' },
  { id: 'drumroll', label: 'Drum Roll', emoji: '🥁', tag: 'Suspense' },
  { id: 'dramatic', label: 'Dun Dun Dun!', emoji: '😱', tag: 'Drama' }
];

const startSoundboardCooldown = (seconds = 4) => {
  if (soundboardCooldownTimer) clearInterval(soundboardCooldownTimer);
  soundboardCooldown.value = seconds;
  soundboardCooldownTimer = setInterval(() => {
    soundboardCooldown.value--;
    if (soundboardCooldown.value <= 0) {
      clearInterval(soundboardCooldownTimer);
      soundboardCooldownTimer = null;
      soundboardCooldown.value = 0;
    }
  }, 1000);
};

const recordActiveSoundbite = (userId, username, soundDef) => {
  const idStr = String(userId);
  activeSoundbites[idStr] = {
    ...soundDef,
    username,
    expiresAt: Date.now() + 2800
  };

  latestSoundbite.value = {
    ...soundDef,
    username
  };
  if (soundbiteToastTimer) clearTimeout(soundbiteToastTimer);
  soundbiteToastTimer = setTimeout(() => {
    latestSoundbite.value = null;
    soundbiteToastTimer = null;
  }, 3200);

  setTimeout(() => {
    if (activeSoundbites[idStr] && Date.now() >= activeSoundbites[idStr].expiresAt) {
      delete activeSoundbites[idStr];
    }
  }, 2900);
};

const triggerSoundboard = (soundId) => {
  if (soundboardCooldown.value > 0) return;
  const soundDef = memeSoundList.find(s => s.id === soundId) || { id: soundId, label: soundId, emoji: '🔊' };

  startSoundboardCooldown(4);
  playSynthesizedSound(soundDef.id, soundFxVolume.value);
  const me = props.currentUser?.first_name || props.currentUser?.username || 'You';
  recordActiveSoundbite('me', me, soundDef);

  meshSend('all', 'sound_fx', {
    type: soundDef.id,
    label: soundDef.label,
    emoji: soundDef.emoji,
    senderId: String(props.currentUser?.id || 'me'),
    username: me
  });
};

const openVibeBeatsDock = () => {
  if (showReactionsDock.value && activeVibeTab.value === 'beats') {
    showReactionsDock.value = false;
  } else {
    activeVibeTab.value = 'beats';
    showReactionsDock.value = true;
  }
};

const openSoundboardDock = () => {
  if (showReactionsDock.value && activeVibeTab.value === 'soundboard') {
    showReactionsDock.value = false;
  } else {
    activeVibeTab.value = 'soundboard';
    showReactionsDock.value = true;
  }
};

const toggleVibesDock = () => {
  if (showReactionsDock.value && activeVibeTab.value === 'vibes') {
    showReactionsDock.value = false;
  } else {
    activeVibeTab.value = 'vibes';
    showReactionsDock.value = true;
  }
};

const genZSlangPills = [
  '🔥 W',
  '💀 NO CAP',
  '🗣️ COOK',
  '⚡ FR FR',
  '🧢 L',
  '🥶 SHEESH',
  '🗿 CHAD',
  '🍿 OOP-'
];

const burstEmojis = ['🔥', '❤️', '💀', '👏', '🎉', '🚀', '💯', '💩'];

const triggerDanmakuComment = (msg) => {
  if (!msg || !msg.message) return;
  const text = String(msg.message).trim();
  if (!text) return;

  const senderName = msg.sender?.full_name || msg.sender?.username || 'Attendee';
  const initial = (senderName || 'A')[0].toUpperCase();
  const id = 'dmk_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);

  // 1. TikTok Live style left stack (always visible even if horizontal danmaku is off)
  const streamMsgId = 'stream_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
  recentStreamChats.value.push({
    id: streamMsgId,
    senderName,
    text,
    isMe: String(msg.sender?.user_id) === String(props.currentUser?.id)
  });
  if (recentStreamChats.value.length > 4) {
    recentStreamChats.value.shift();
  }
  setTimeout(() => {
    recentStreamChats.value = recentStreamChats.value.filter(m => m.id !== streamMsgId);
  }, 4800);

  // 2. Flying horizontal Danmaku bullet
  if (danmakuEnabled.value) {
    const track = danmakuTrackIndex.value % 4;
    danmakuTrackIndex.value++;
    const speed = Math.max(6, Math.min(10, 13 - Math.min(text.length * 0.12, 5)));

    flyingDanmakuList.value.push({
      id,
      text,
      senderName,
      initial,
      track,
      speed
    });
    setTimeout(() => {
      flyingDanmakuList.value = flyingDanmakuList.value.filter(d => d.id !== id);
    }, (speed + 1) * 1000);
  }
};

const spawnLocalEmojiBurst = (emoji) => {
  const count = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < count; i++) {
    setTimeout(() => {
      const id = 'burst_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
      const startX = 65 + Math.random() * 26; // 65% to 91% horizontal width
      const drift = (Math.random() - 0.5) * 80;
      const rot = (Math.random() - 0.5) * 50;
      const dur = 2.4 + Math.random() * 0.8;
      activeEmojiBursts.value.push({
        id,
        emoji,
        startX,
        drift,
        rot,
        dur
      });
      setTimeout(() => {
        activeEmojiBursts.value = activeEmojiBursts.value.filter(b => b.id !== id);
      }, (dur + 0.3) * 1000);
    }, i * 85);
  }
};

const triggerEmojiBurst = (emoji) => {
  spawnLocalEmojiBurst(emoji);
  meshSend('all', 'danmaku_burst', { emoji });
};

const sendQuickSlang = (slang) => {
  chatInput.value = slang;
  sendChatMessage();
  // Burst emoji particle too
  const match = slang.match(/^([\p{Extended_Pictographic}])/u);
  if (match) {
    triggerEmojiBurst(match[1]);
  }
};

const chatMessages = ref([]);
const chatInput = ref('');
const unreadChatCount = ref(0);
const chatContainer = ref(null);

// Timer State
const startTime = ref(null);
const formattedTime = ref('00:00');
let timerInterval = null;
let rosterPollInterval = null;

// Recording
const mediaRecorder = ref(null);
const recordedChunks = [];
const isRecording = ref(false);

// Locked State
const pendingRequests = ref([]);
const showRequests = ref(false);
const isApproved = ref(false);

// Breakout rooms (BBB-style)
const breakouts = ref([]);const breakoutMembers = ref([]);
const showRoomsPanel = ref(false);
const breakoutCount = ref(3);
const breakoutMinutes = ref(15);
const breakoutInvite = ref(null);
const broadcastInput = ref('');
const broadcastMsg = ref(null);
let broadcastTimer = null;
const breakoutLeft = ref('');
let breakoutTick = null;
const roomActive = ref(false);
const leftRoom = ref(false);
let enteringRoom = false;

// Bottom navbar is static and permanently visible across all screens
const controlsVisible = ref(true);
const pokeControls = () => {};
const clearControlsIdle = () => {};

// Live polls
const polls = ref([]);
const showPollCreate = ref(false);
const pollQuestion = ref('');
const pollOptions = ref(['', '']);
const hasOpenPoll = computed(() => polls.value.some(p => p.status === 'open'));

// Breakout help requests
const helpBanner = ref(null);
const helpSent = ref(false);

// Attendance register
const attendanceRows = ref([]);
const attendanceLoading = ref(false);
const attendanceTotals = computed(() => {
  const map = {};
  const now = Date.now();
  attendanceRows.value.forEach(s => {
    const uid = String(s.user_id);
    if (!map[uid]) {
      map[uid] = {
        user_id: uid,
        name: [s.first_name, s.last_name].filter(Boolean).join(' ') || s.username || `User ${uid}`,
        email: s.contact_email || '',
        sessions: 0,
        seconds: 0,
        present: false
      };
    }
    if (s.contact_email && !map[uid].email) map[uid].email = s.contact_email;
    const start = new Date(s.joined_at).getTime();
    const end = s.left_at ? new Date(s.left_at).getTime() : now;
    if (!isNaN(start)) {
      map[uid].sessions++;
      map[uid].seconds += Math.max(0, Math.round(((isNaN(end) ? now : end) - start) / 1000));
      if (!s.left_at) map[uid].present = true;
    }
  });
  return Object.values(map).sort((a, b) => b.seconds - a.seconds);
});

const fmtDur = (totalSeconds) => {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = (h > 0 ? String(m).padStart(2, '0') : String(m));
  return `${h > 0 ? h + ':' : ''}${mm}:${String(sec).padStart(2, '0')}`;
};

const fmtTime = (iso) => {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch (_) {
    return '';
  }
};

// Pre-join device check (mic/camera/speaker test before entering)
const stage = ref('meeting'); // 'prejoin' | 'meeting'
const prejoinDone = ref(false);
const prejoinStream = ref(null);
const prejoinVideo = ref(null);
const prejoinMuted = ref(true);
const prejoinVideoOn = ref(false);
const micLevel = ref(0);
let micMeterInterval = null;
let prejoinResolve = null;

const startMicMeter = () => {
  stopMicMeter();
  try {
    const stream = prejoinStream.value;
    if (!stream || !stream.getAudioTracks().length) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 256;
    src.connect(an);
    const data = new Uint8Array(an.frequencyBinCount);
    prejoinStream.value._meterCtx = ctx;
    micMeterInterval = setInterval(() => {
      try {
        an.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        micLevel.value = Math.min(100, Math.round((sum / data.length) * 2));
      } catch (_) { /* non-fatal */ }
    }, 150);
  } catch (err) {
    console.warn('mic meter failed', err);
  }
};

const stopMicMeter = () => {
  if (micMeterInterval) { clearInterval(micMeterInterval); micMeterInterval = null; }
  try {
    if (prejoinStream.value && prejoinStream.value._meterCtx) {
      prejoinStream.value._meterCtx.close().catch(() => {});
      delete prejoinStream.value._meterCtx;
    }
  } catch (_) { /* non-fatal */ }
  micLevel.value = 0;
};

// Media constraints tuned to prevent uplink bufferbloat and network dropouts.
// 640x360 @ 20-24fps uses ~350-400 kbps vs unconstrained 1080p which pushes 3-5 Mbps.
const VIDEO_CONSTRAINTS = {
  width: { ideal: 640, max: 1280 },
  height: { ideal: 360, max: 720 },
  frameRate: { ideal: 20, max: 24 }
};

const AUDIO_CONSTRAINTS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true
};

const stopPrejoinPreview = () => {
  stopMicMeter();
  if (prejoinStream.value) {
    try { prejoinStream.value.getTracks().forEach(t => t.stop()); } catch (_) { /* non-fatal */ }
    prejoinStream.value = null;
  }
};

const startPrejoinPreview = async () => {
  stopPrejoinPreview();
  try {
    try {
      prejoinStream.value = await navigator.mediaDevices.getUserMedia({
        audio: AUDIO_CONSTRAINTS,
        video: VIDEO_CONSTRAINTS
      });
    } catch (_) {
      // Camera denied/blocked: fall back to audio-only preview
      prejoinVideoOn.value = false;
      prejoinStream.value = await navigator.mediaDevices.getUserMedia({
        audio: AUDIO_CONSTRAINTS,
        video: false
      });
    }
    if (prejoinVideo.value) {
      prejoinVideo.value.srcObject = prejoinStream.value;
      prejoinVideo.value.play().catch(() => {});
    }
    applyPrejoinToggles();
    startMicMeter();
  } catch (e) {
    console.error('prejoin preview failed', e);
  }
};

const applyPrejoinToggles = () => {
  const s = prejoinStream.value;
  if (!s) return;
  s.getAudioTracks().forEach(t => { t.enabled = !prejoinMuted.value; });
  s.getVideoTracks().forEach(t => { t.enabled = prejoinVideoOn.value; });
};

const speakerTest = () => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.2;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
    osc.onended = () => ctx.close().catch(() => {});
  } catch (err) {
    console.warn('speaker test failed', err);
  }
};

const showMobileMoreMenu = ref(false);
const rawLobbyUsers = ref([]);
const avatarErrors = reactive({});

const onAvatarError = (key) => {
  if (key) avatarErrors[key] = true;
};

const hasAvatar = (user, key) => {
  if (!user?.profile_pic) return false;
  const pic = String(user.profile_pic).trim();
  if (!pic || pic === 'null' || pic === 'undefined' || pic === '' || pic === 'None') return false;
  if (key && avatarErrors[key]) return false;
  return true;
};

const getUserInitial = (u) => {
  if (!u) return '?';
  const name = (u.first_name || u.username || '').trim();
  return name ? name.charAt(0).toUpperCase() : '?';
};

// Computed property that excludes anyone who is already an active participant in the meeting!
const lobbyParticipants = computed(() => {
  const myId = String(props.currentUser?.id || '').trim();
  const myUsername = String(props.currentUser?.username || '').trim().toLowerCase();
  
  const activeIds = new Set();
  const activeUsernames = new Set();

  if (myId && myId !== '0' && myId !== 'null' && myId !== 'undefined') {
    activeIds.add(myId);
  }
  if (myUsername) {
    activeUsernames.add(myUsername);
  }

  (remoteParticipants.value || []).forEach(p => {
    if (p) {
      if (p.id != null) activeIds.add(String(p.id).trim());
      if (p.user_id != null) activeIds.add(String(p.user_id).trim());
      if (p.username) activeUsernames.add(String(p.username).trim().toLowerCase());
    }
  });

  if (typeof peerConnections !== 'undefined') {
    Object.keys(peerConnections).forEach(id => {
      if (id) activeIds.add(String(id).trim());
    });
  }

  return (rawLobbyUsers.value || []).filter(u => {
    if (!u) return false;
    const uid = String(u.id ?? u.user_id ?? '').trim();
    const uname = String(u.username || '').trim().toLowerCase();
    
    if (uid && activeIds.has(uid)) return false;
    if (uname && activeUsernames.has(uname)) return false;
    return true;
  });
});

const handleLobbyUpdated = (e) => {
  const data = e?.detail || e;
  if (!data || String(data.space_id) !== String(props.space?.id)) return;
  rawLobbyUsers.value = data.lobby_users || [];
};

const runPrejoin = () => {
  stage.value = 'prejoin';
  startPrejoinPreview();
  if (props.space?.id && props.currentUser) {
    socketService.emit('space:lobby_join', {
      space_id: props.space.id,
      user: {
        id: props.currentUser.id,
        username: props.currentUser.username,
        first_name: props.currentUser.first_name,
        profile_pic: props.currentUser.profile_pic
      }
    });
  }
  return new Promise((resolve) => { prejoinResolve = resolve; });
};

const finishPrejoin = (join) => {
  stopMicMeter();
  if (props.space?.id && props.currentUser?.id) {
    socketService.emit('space:lobby_leave', {
      space_id: props.space.id,
      user_id: props.currentUser.id,
      username: props.currentUser.username
    });
  }
  const done = (val) => {
    stage.value = 'meeting';
    if (prejoinResolve) {
      const r = prejoinResolve;
      prejoinResolve = null;
      r(val);
    }
  };
  if (!join) {
    stopPrejoinPreview();
    done(false);
    return;
  }
  // Carry choices + the already-permitted stream into the meeting
  isMuted.value = prejoinMuted.value;
  isVideoOn.value = prejoinVideoOn.value;
  const s = prejoinStream.value;
  if (s) {
    if (!prejoinVideoOn.value) {
      s.getVideoTracks().forEach(t => { try { t.stop(); } catch (_) { /* non-fatal */ } });
    } else {
      s.getVideoTracks().forEach(t => { t.enabled = true; });
    }
    s.getAudioTracks().forEach(t => { t.enabled = !prejoinMuted.value; });
    localStream.value = s;
    setupAudioAnalysis(s);
    if (localVideo.value) {
      localVideo.value.srcObject = s;
      localVideo.value.play().catch(() => {});
    }
    prejoinStream.value = null;
  }
  prejoinDone.value = true;
  done(true);
};

// Computed
const isHost = computed(() => props.currentUser && props.space && String(props.currentUser.id) === String(props.space.host_user_id));
const isRecordEnabled = computed(() => {
  const v = props.space?.is_record_enabled;
  return v === true || v === 1 || v === '1' || v === 'true';
});
const participantCount = computed(() => {
  if (stage.value === 'prejoin') return 0;
  return 1 + remoteParticipants.value.length;
});
const sortedRemoteParticipants = computed(() => {
   return [...remoteParticipants.value].sort((a, b) => {
      if (a.handRaised && !b.handRaised) return -1;
      if (!a.handRaised && b.handRaised) return 1;
      return 0;
   });
});

// ── Pin / Spotlight & Presenter Priority ──
const pinnedParticipantId = ref(null);

const togglePin = (id) => {
  if (!id) {
    pinnedParticipantId.value = null;
    return;
  }
  const idStr = String(id);
  if (pinnedParticipantId.value === idStr) {
    pinnedParticipantId.value = null;
  } else {
    pinnedParticipantId.value = idStr;
  }
};

const handleTileClick = (id) => {
  togglePin(id);
};

const isRemoteScreenActive = (userId) => {
  if (!userId || !remoteScreenOn.value) return false;
  const uid = String(userId);
  return Boolean(remoteScreenOn.value[uid] || remoteScreenOn.value[Number(uid)]);
};

// Priority ID for top hero position in regular grid
const topPriorityId = computed(() => {
  if (pinnedParticipantId.value) {
    return String(pinnedParticipantId.value);
  }
  if (isScreenSharing.value) {
    return 'me';
  }
  const sharer = remoteParticipants.value.find(p => isRemoteScreenActive(p.id));
  if (sharer) {
    return String(sharer.id);
  }
  if (isSpeaking.value) {
    return 'me';
  }
  const speaker = remoteParticipants.value.find(p => p.isSpeaking);
  if (speaker) {
    return String(speaker.id);
  }
  return 'me';
});

// Effective spotlight participant ID (takes up the whole screen)
const effectiveSpotlightId = computed(() => {
  if (pinnedParticipantId.value) {
    return String(pinnedParticipantId.value);
  }
  if (isScreenSharing.value) {
    return 'me';
  }
  const sharer = remoteParticipants.value.find(p => isRemoteScreenActive(p.id));
  if (sharer) {
    return String(sharer.id);
  }
  return null;
});

const getThumbnailIndex = (id) => {
  if (!effectiveSpotlightId.value) return -1;
  const targetId = String(id);
  if (targetId === String(effectiveSpotlightId.value)) return -1;
  const allIds = ['me', ...remoteParticipants.value.map(p => String(p.id))];
  const nonSpotlightIds = allIds.filter(x => x !== String(effectiveSpotlightId.value));
  return nonSpotlightIds.indexOf(targetId);
};

const getTileStyle = (id) => {
  const idStr = String(id);
  if (effectiveSpotlightId.value) {
    if (effectiveSpotlightId.value === idStr) {
      return { order: -100 };
    }
    const idx = getThumbnailIndex(idStr);
    return {
      '--thumb-index': idx >= 0 ? idx : 0,
      order: 10 + (idx >= 0 ? idx : 0)
    };
  }
  if (topPriorityId.value === idStr) {
    return { order: -10 };
  }
  return { order: 0 };
};

const gridClass = computed(() => {
  const count = participantCount.value;
  if (count <= 1) return 'grid-1';
  if (count === 2) return 'grid-2';
  if (count === 3) return 'grid-3';
  if (count === 4) return 'grid-4';
  if (count <= 6) return 'grid-6';
  return 'grid-many';
});

// Breakout helpers
const isInBreakout = computed(() => !!(props.space && props.space.parent_space_id));
const mainRoomId = computed(() => {
  if (!props.space) return null;
  return props.space.parent_space_id || props.space.id;
});

// Participant video ref management
const remoteVideoRefs = {};
const setRemoteVideo = (el, id) => {
  if (el) {
    remoteVideoRefs[String(id)] = el;
    attachRemoteVideo(id);
  }
};
const remoteScreenRefs = {};
const setRemoteScreen = (el, id) => {
  if (el) {
    remoteScreenRefs[String(id)] = el;
    syncRemoteScreen(id);
  }
};

// ── Mesh WebRTC (v1: full-mesh P2P for 2–6 people) ──────────────────────
// Joiner-offers protocol: newcomer fetches the roster and sends an offer to
// each existing member over the `space:signal` socket relay; members answer.
// ICE trickles peer-to-peer through the same relay.
const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' }
  ]
};
const peerConnections = {};    // userId -> RTCPeerConnection
const remoteMediaStreams = {}; // userId -> MediaStream (camera + mic)
const remoteScreenStreams = {}; // userId -> MediaStream (screen share)
const remoteScreenOn = ref({}); // userId -> true (reactive, drives template)
const pendingIce = {};         // userId -> [candidate, ...]
const peerStreamGroups = {};   // userId -> [streamId,...] (camera vs screen)
let screenStream = null;
let meshStarted = false;
let meshAudioCtx = null;
const remoteWatchers = {};     // userId -> interval id

const meshSend = (toId, kind, payload) => {
  const sock = socketService.socket;
  if (!sock || !props.space || !props.currentUser) return;
  sock.emit('space:signal', {
    space_id: String(props.space.id),
    from_user_id: String(props.currentUser.id),
    to_user_id: String(toId),
    kind,
    payload: payload || {}
  });
};

const allLocalTracks = () => {
  const tracks = localStream.value ? [...localStream.value.getTracks()] : [];
  if (screenStream) {
    screenStream.getVideoTracks().forEach(t => { if (!tracks.includes(t)) tracks.push(t); });
  }
  return tracks.filter(t => t.readyState === 'live');
};

const kindOfTrack = (t) => {
  if (screenStream && screenStream.getVideoTracks().includes(t)) return 'screen';
  return t.kind === 'video' ? 'cam' : 'mic';
};

const applySenderBitrate = async (sender, kind) => {
  if (!sender || !sender.getParameters || !sender.setParameters) return;
  try {
    const params = sender.getParameters();
    if (!params || !params.encodings || params.encodings.length === 0) return;
    const k = kind || sender._nexfiKind || (sender.track ? sender.track.kind : '');
    if (k === 'cam' || (k === 'video' && (!screenStream || !screenStream.getVideoTracks().includes(sender.track)))) {
      // 400 kbps max (smooth 360p-720p 20-24fps). Prevents uplink bufferbloat and dropped connections.
      params.encodings[0].maxBitrate = 400000;
      params.encodings[0].maxFramerate = 24;
      if ('degradationPreference' in params) params.degradationPreference = 'maintain-framerate';
    } else if (k === 'screen') {
      // 1.5 Mbps for sharp readable screen sharing
      params.encodings[0].maxBitrate = 1500000;
      params.encodings[0].maxFramerate = 20;
      if ('degradationPreference' in params) params.degradationPreference = 'maintain-resolution';
    } else if (k === 'mic' || k === 'audio') {
      // 48 kbps Opus audio
      params.encodings[0].maxBitrate = 48000;
    }
    await sender.setParameters(params);
  } catch (_) {
    // Non-fatal if browser parameters are in mid-negotiation
  }
};

const applyAllSendersBitrate = (pc) => {
  if (!pc || !pc.getSenders) return;
  pc.getSenders().forEach(s => {
    applySenderBitrate(s, s._nexfiKind);
  });
};

const attachLocalTracks = async (pc) => {
  for (const t of allLocalTracks()) {
    const kind = kindOfTrack(t);
    const ownerStream = (screenStream && screenStream.getVideoTracks().includes(t))
      ? screenStream
      : (localStream.value || undefined);
    const tagged = pc.getSenders().find(s => s._nexfiKind === kind);
    if (tagged) {
      if (tagged.track !== t) {
        try { await tagged.replaceTrack(t); } catch (_) { /* non-fatal */ }
      }
      const tc = pc.getTransceivers ? pc.getTransceivers().find(x => x.sender === tagged) : null;
      if (tc && tc.direction !== 'sendrecv') {
        try { tc.direction = 'sendrecv'; } catch (_) {}
      }
      applySenderBitrate(tagged, kind);
      continue;
    }
    const byTrack = pc.getSenders().find(s => s.track === t);
    if (byTrack) {
      byTrack._nexfiKind = byTrack._nexfiKind || kind;
      const tc = pc.getTransceivers ? pc.getTransceivers().find(x => x.sender === byTrack) : null;
      if (tc && tc.direction !== 'sendrecv') {
        try { tc.direction = 'sendrecv'; } catch (_) {}
      }
      applySenderBitrate(byTrack, kind);
      continue;
    }
    try {
      const sender = ownerStream ? pc.addTrack(t, ownerStream) : pc.addTrack(t);
      sender._nexfiKind = kind;
      const tc = pc.getTransceivers ? pc.getTransceivers().find(x => x.sender === sender) : null;
      if (tc && tc.direction !== 'sendrecv') {
        try { tc.direction = 'sendrecv'; } catch (_) {}
      }
      applySenderBitrate(sender, kind);
    } catch (_) { /* non-fatal */ }
  }
  applyAllSendersBitrate(pc);
};

// ── Low-bandwidth / data-saver mode ─────────────────────────────────────
// 'auto' watches the connection and drops to audio-only on weak networks.
// Manual modes stick until changed; turning the camera on returns to auto.
const bwMode = ref('auto'); // 'auto' | 'audio' | 'low' | 'hd'
const bwAutoOff = ref(false);
const netToast = ref(null);
let netToastTimer = null;
let bwStatsTimer = null;
let bwPoorStreak = 0;
let bwGoodStreak = 0;
let savedCamTrack = null;

const bwLabel = computed(() => {
  if (bwMode.value === 'audio') return 'Audio-only mode (tap to change)';
  if (bwMode.value === 'low') return 'Low-data video (tap to change)';
  if (bwMode.value === 'hd') return 'HD video (tap to change)';
  return bwAutoOff.value ? 'Auto (degraded to audio)' : 'Auto quality';
});

const showNetToast = (msg) => {
  netToast.value = msg;
  if (netToastTimer) clearTimeout(netToastTimer);
  netToastTimer = setTimeout(() => { netToast.value = null; }, 5000);
};

const camSenders = () => {
  const out = [];
  Object.values(peerConnections).forEach(pc => {
    pc.getSenders().forEach(s => { if (s._nexfiKind === 'cam') out.push(s); });
  });
  return out;
};

const setCamSending = async (on) => {
  const senders = camSenders();
  if (on) {
    const track = (savedCamTrack && savedCamTrack.readyState === 'live')
      ? savedCamTrack
      : (localStream.value ? localStream.value.getVideoTracks()[0] : null);
    for (const s of senders) {
      try { await s.replaceTrack(track); } catch (_) { /* non-fatal */ }
    }
    if (track) savedCamTrack = track;
    syncState({ is_video_on: isVideoOn.value });
  } else {
    for (const s of senders) {
      try {
        if (s.track && s.track.readyState === 'live' && !savedCamTrack) savedCamTrack = s.track;
        await s.replaceTrack(null);
      } catch (_) { /* non-fatal */ }
    }
    syncState({ is_video_on: false });
  }
};

const setCaptureWidth = async (w) => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: w, max: Math.max(w, 640) },
        height: { ideal: Math.round(w * 9 / 16), max: 720 },
        frameRate: { ideal: 20, max: 24 }
      },
      audio: false
    });
    const nt = stream.getVideoTracks()[0];
    if (!nt) return;
    if (localStream.value) {
      localStream.value.getVideoTracks().forEach(t => {
        try { t.stop(); } catch (_) { /* non-fatal */ }
        try { localStream.value.removeTrack(t); } catch (_) { /* non-fatal */ }
      });
      localStream.value.addTrack(nt);
    }
    for (const s of camSenders()) {
      try { await s.replaceTrack(nt); } catch (_) { /* non-fatal */ }
      applySenderBitrate(s, 'cam');
    }
    savedCamTrack = nt;
    if (localVideo.value && localStream.value) {
      localVideo.value.srcObject = localStream.value;
      localVideo.value.play().catch(() => {});
    }
  } catch (err) {
    console.warn('capture width switch failed', err);
  }
};

const applyBwMode = async (mode, silent) => {
  bwMode.value = mode;
  bwAutoOff.value = false;
  bwPoorStreak = 0;
  bwGoodStreak = 0;
  if (mode === 'audio') {
    await setCamSending(false);
    if (!silent) showNetToast('Audio-only mode — others see your avatar, you still see them');
  } else {
    if (mode === 'low') await setCaptureWidth(320);
    else if (mode === 'hd') await setCaptureWidth(1280);
    if (isVideoOn.value) await setCamSending(true);
    else syncState();
    if (!silent) showNetToast(mode === 'low' ? 'Low-data video on' : mode === 'hd' ? 'HD video on' : 'Auto quality on');
  }
};

const cycleBwMode = () => {
  const order = ['auto', 'audio', 'low', 'hd'];
  const next = order[(order.indexOf(bwMode.value) + 1) % order.length];
  applyBwMode(next);
};

const checkBwStats = async () => {
  if (!roomActive.value || bwMode.value !== 'auto' || Object.keys(peerConnections).length === 0) return;
  try {
    const pc = Object.values(peerConnections)[0];
    const stats = await pc.getStats();
    let rtt = null, lost = 0, total = 0;
    stats.forEach(r => {
      if (r.type === 'candidate-pair' && (r.nominated || r.selected)) {
        if (typeof r.currentRoundTripTime === 'number') rtt = r.currentRoundTripTime * 1000;
      }
      if (r.type === 'inbound-rtp' && !r.isRemote) {
        lost += r.packetsLost || 0;
        total += r.packetsReceived || 0;
      }
    });
    const poor = (rtt != null && rtt > 450) || (total > 50 && total > 0 && (lost / total) > 0.05);
    if (poor) {
      bwPoorStreak++;
      bwGoodStreak = 0;
    } else {
      bwGoodStreak++;
      bwPoorStreak = 0;
    }
    if (bwPoorStreak >= 2 && !bwAutoOff.value) {
      bwAutoOff.value = true;
      await setCamSending(false);
      showNetToast('Weak connection — switched you to audio-only');
    } else if (bwAutoOff.value && bwGoodStreak >= 4 && isVideoOn.value) {
      bwAutoOff.value = false;
      bwPoorStreak = 0;
      await setCamSending(true);
      showNetToast('Connection recovered — camera back on');
    }
  } catch (_) { /* non-fatal */ }
};

const startBwWatch = () => {
  stopBwWatch();
  bwPoorStreak = 0;
  bwGoodStreak = 0;
  bwStatsTimer = setInterval(checkBwStats, 5000);
};

const stopBwWatch = () => {
  if (bwStatsTimer) { clearInterval(bwStatsTimer); bwStatsTimer = null; }
};

const createPeer = (userId) => {
  if (peerConnections[userId]) return peerConnections[userId];
  const pc = new RTCPeerConnection(ICE_CONFIG);
  peerConnections[userId] = pc;
  pendingIce[userId] = pendingIce[userId] || [];
  pc.onicecandidate = (e) => {
    if (e.candidate) meshSend(userId, 'ice', { candidate: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate });
  };
  pc.ontrack = (e) => onRemoteTrack(userId, e.track, e.streams && e.streams[0], e.transceiver);
  pc.oniceconnectionstatechange = () => {
    if (pc.iceConnectionState === 'disconnected') {
      try { if (pc.restartIce) pc.restartIce(); } catch (_) {}
    }
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') closePeer(userId);
  };
  return pc;
};

const flushPendingIce = async (userId) => {
  const pc = peerConnections[userId];
  const queue = pendingIce[userId] || [];
  pendingIce[userId] = [];
  for (const cand of queue) {
    try { if (pc && pc.remoteDescription) await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (_) { /* non-fatal */ }
  }
};

const attachRemoteVideo = (userId) => {
  nextTick(() => {
    const uid = String(userId);
    const el = remoteVideoRefs[uid];
    const stream = remoteMediaStreams[uid];
    if (el && stream && el.srcObject !== stream) {
      el.srcObject = stream;
      el.play().catch(() => {});
    }
  });
};

const peerScreenTransceiver = {}; // userId -> RTCRtpTransceiver
const remoteScreenTracks = {};    // userId -> MediaStreamTrack

const findRemoteScreenTrack = (userId) => {
  const uid = String(userId);
  // 1. If remoteScreenTracks already holds a valid, non-ended track, return it immediately
  if (remoteScreenTracks[uid] && remoteScreenTracks[uid].readyState !== 'ended') {
    return remoteScreenTracks[uid];
  }
  const pc = peerConnections[uid];
  if (!pc || !pc.getTransceivers) return null;

  const camTrack = (remoteMediaStreams[uid] && remoteMediaStreams[uid].getVideoTracks().find(t => t.readyState !== 'ended')) || null;
  const videoTcs = pc.getTransceivers().filter(tc =>
    tc.receiver && tc.receiver.track && tc.receiver.track.kind === 'video'
  );
  if (videoTcs.length === 0) return null;

  // 2. Saved transceiver if not ended
  const savedTc = peerScreenTransceiver[uid];
  if (savedTc && savedTc.receiver && savedTc.receiver.track && savedTc.receiver.track.readyState !== 'ended') {
    return savedTc.receiver.track;
  }

  // 3. If camera track is known, find video transceiver that is NOT camera
  if (camTrack) {
    const nonCam = videoTcs.find(tc => tc.receiver.track !== camTrack && tc.receiver.track.readyState !== 'ended');
    if (nonCam) {
      peerScreenTransceiver[uid] = nonCam;
      return nonCam.receiver.track;
    }
  }

  // 4. If camera is not active or video transceivers exist, screen is typically the latest video transceiver
  for (let i = videoTcs.length - 1; i >= 0; i--) {
    const tc = videoTcs[i];
    if (tc.receiver && tc.receiver.track && tc.receiver.track.readyState !== 'ended') {
      peerScreenTransceiver[uid] = tc;
      return tc.receiver.track;
    }
  }

  return null;
};

const syncRemoteScreen = (userId) => {
  const uid = String(userId);
  if (!isRemoteScreenActive(uid)) return;

  const track = findRemoteScreenTrack(uid);
  if (track) {
    remoteScreenTracks[uid] = track;

    track.onended = () => {
      if (!isRemoteScreenActive(uid)) {
        delete remoteScreenTracks[uid];
      }
    };
    track.onunmute = () => {
      if (isRemoteScreenActive(uid)) {
        attachRemoteScreen(uid);
      }
    };

    if (!remoteScreenStreams[uid] || !remoteScreenStreams[uid].getTracks().includes(track)) {
      remoteScreenStreams[uid] = new MediaStream([track]);
    }
    attachRemoteScreen(uid);
  }
};

const attachRemoteScreen = (userId) => {
  nextTick(() => {
    const uid = String(userId);
    const el = remoteScreenRefs[uid];
    const stream = remoteScreenStreams[uid];
    if (el && stream) {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      el.muted = true;
      el.defaultMuted = true;
      el.playsInline = true;
      el.autoplay = true;
      el.onloadedmetadata = () => {
        el.play().catch(() => {});
      };
      el.oncanplay = () => {
        el.play().catch(() => {});
      };
      const playPromise = el.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          setTimeout(() => { if (el) el.play().catch(() => {}); }, 250);
        });
      }
    }
  });
};

const onRemoteTrack = (userId, track, stream, transceiver) => {
  ensureRemoteParticipant(userId);
  const uid = String(userId);
  const sid = (stream && stream.id) || track.id;
  peerStreamGroups[uid] = peerStreamGroups[uid] || [];
  let idx = peerStreamGroups[uid].indexOf(sid);
  if (idx === -1) {
    peerStreamGroups[uid].push(sid);
    idx = peerStreamGroups[uid].length - 1;
  }

  const p = remoteParticipants.value.find(x => String(x.id) === uid);
  const screenSignalActive = isRemoteScreenActive(uid);
  // Screen track if: screen signal active, or second stream group, or camera is off for this user
  const isScreen = track.kind === 'video' && (screenSignalActive || idx > 0 || (p && !p.isVideoOn));

  if (!isScreen) {
    if (!remoteMediaStreams[uid]) remoteMediaStreams[uid] = stream || new MediaStream();
    if (!remoteMediaStreams[uid].getTracks().includes(track)) {
      try { remoteMediaStreams[uid].addTrack(track); } catch (_) { /* non-fatal */ }
    }
    attachRemoteVideo(uid);
    if (track.kind === 'audio') {
      startRemoteAudioWatch(uid);
      // Fold late joiners into an in-progress recording mix
      mixStreamIntoRecording(remoteMediaStreams[uid]);
    }
  } else {
    if (transceiver) peerScreenTransceiver[uid] = transceiver;
    remoteScreenTracks[uid] = track;
    remoteScreenOn.value = { ...remoteScreenOn.value, [uid]: true };
    if (!remoteScreenStreams[uid] || !remoteScreenStreams[uid].getTracks().includes(track)) {
      remoteScreenStreams[uid] = new MediaStream([track]);
    }
    syncRemoteScreen(uid);
    attachRemoteScreen(uid);
  }
};

const startRemoteAudioWatch = (userId) => {  try {
    if (remoteWatchers[userId]) return;
    if (!meshAudioCtx) meshAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (meshAudioCtx.state === 'suspended') meshAudioCtx.resume();
    const stream = remoteMediaStreams[userId];
    if (!stream || !stream.getAudioTracks().length) return;
    const src = meshAudioCtx.createMediaStreamSource(stream);
    const an = meshAudioCtx.createAnalyser();
    an.fftSize = 256;
    src.connect(an);
    const data = new Uint8Array(an.frequencyBinCount);
    remoteWatchers[userId] = setInterval(() => {
      try {
        an.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const speaking = (sum / data.length) > 12;
        const p = remoteParticipants.value.find(x => String(x.id) === String(userId));
        if (p) p.isSpeaking = speaking;
      } catch (_) { /* non-fatal */ }
    }, 300);
  } catch (err) {
    console.warn('remote audio watch failed', userId, err);
  }
};

const stopRemoteAudioWatch = (userId) => {
  if (remoteWatchers[userId]) {
    clearInterval(remoteWatchers[userId]);
    delete remoteWatchers[userId];
  }
};

const handleSpaceSignal = async (e) => {
  const d = (e && e.detail) || {};
  if (!props.space || String(d.space_id) !== String(props.space.id)) return;
  const me = String(props.currentUser?.id);
  const fromId = String(d.from_user_id || '');
  const toId = String(d.to_user_id || 'all');
  if (!fromId || fromId === me) return;
  if (toId !== 'all' && toId !== me) return;
  ensureRemoteParticipant(fromId);
  try {
    if (d.kind === 'offer') {
      refreshRoster();
      const pc = createPeer(fromId);
      await attachLocalTracks(pc);
      if (pc.signalingState !== 'stable') {
        const isPolite = String(props.currentUser?.id || '') < String(fromId);
        if (isPolite) {
          try { await pc.setLocalDescription({ type: 'rollback' }); } catch (_) {}
        } else {
          return; // Ignore colliding offer as the impolite peer
        }
      }
      await pc.setRemoteDescription(new RTCSessionDescription(d.payload.sdp));
      await flushPendingIce(fromId);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      applyAllSendersBitrate(pc);
      meshSend(fromId, 'answer', { sdp: pc.localDescription });
      if (remoteScreenOn.value[fromId]) {
        syncRemoteScreen(fromId);
        setTimeout(() => syncRemoteScreen(fromId), 150);
        setTimeout(() => syncRemoteScreen(fromId), 400);
      }
    } else if (d.kind === 'answer') {
      const pc = peerConnections[fromId];
      if (pc && pc.signalingState !== 'stable') {
        await pc.setRemoteDescription(new RTCSessionDescription(d.payload.sdp));
        await flushPendingIce(fromId);
        applyAllSendersBitrate(pc);
        if (remoteScreenOn.value[fromId]) {
          syncRemoteScreen(fromId);
          setTimeout(() => syncRemoteScreen(fromId), 150);
          setTimeout(() => syncRemoteScreen(fromId), 400);
        }
      }
    } else if (d.kind === 'ice') {
      const cand = d.payload && d.payload.candidate;
      if (!cand) return;
      const pc = peerConnections[fromId];
      if (pc && pc.remoteDescription) {
        try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (_) { /* non-fatal */ }
      } else {
        (pendingIce[fromId] = pendingIce[fromId] || []).push(cand);
      }
    } else if (d.kind === 'bye') {
      closePeer(fromId);
    } else if (d.kind === 'sound_fx') {
      if (soundFxEnabled.value && d.payload?.type) {
        playSynthesizedSound(d.payload.type, soundFxVolume.value);
        const soundDef = memeSoundList.find(s => s.id === d.payload.type) || {
          id: d.payload.type,
          label: d.payload.label || d.payload.type.toUpperCase(),
          emoji: d.payload.emoji || '🔊'
        };
        recordActiveSoundbite(fromId, d.payload.username || 'Attendee', soundDef);
        showNetToast(`🔊 ${d.payload.username || 'Someone'}: ${soundDef.label}`);
      }
    } else if (d.kind === 'vibe_sync') {
      if (d.payload) handleRemoteVibeSync(d.payload);
    } else if (d.kind === 'graffiti_laser') {
      if (d.payload) handleRemoteLaser(fromId, d.payload);
    } else if (d.kind === 'graffiti_stroke') {
      if (d.payload) handleRemoteStroke(d.payload);
    } else if (d.kind === 'graffiti_clear') {
      clearGraffitiCanvas(false);
    } else if (d.kind === 'wheel_spin') {
      if (d.payload) handleRemoteWheelSpin(d.payload);
    } else if (d.kind === 'random_speaker') {
      if (d.payload) handleRemoteSpeakerPick(d.payload);
    } else if (d.kind === 'screen_state') {
      const isSharing = !!(d.payload && d.payload.is_sharing);
      remoteScreenOn.value = { ...remoteScreenOn.value, [fromId]: isSharing };
      if (isSharing) {
        syncRemoteScreen(fromId);
        setTimeout(() => syncRemoteScreen(fromId), 150);
        setTimeout(() => syncRemoteScreen(fromId), 400);
        setTimeout(() => syncRemoteScreen(fromId), 1000);
      } else {
        if (peerStreamGroups[fromId] && peerStreamGroups[fromId].length > 1) {
          peerStreamGroups[fromId] = [peerStreamGroups[fromId][0]];
        }
        if (remoteScreenRefs[fromId]) {
          remoteScreenRefs[fromId].srcObject = null;
        }
        delete remoteScreenStreams[fromId];
        delete remoteScreenTracks[fromId];
      }
    } else if (d.kind === 'notes_update') {
      if (d.payload && d.payload.text !== undefined && d.payload.text !== meetingNotes.value) {
        meetingNotes.value = d.payload.text;
        notesSynced.value = true;
        setTimeout(() => { notesSynced.value = false; }, 2000);
      }
    } else if (d.kind === 'danmaku_burst') {
      if (d.payload && d.payload.emoji) {
        spawnLocalEmojiBurst(d.payload.emoji);
      }
    } else if (d.kind === 'chat_msg') {
      if (d.payload && d.payload.message) {
        const incoming = d.payload;
        const exists = chatMessages.value.some(m => 
          (incoming.id && m.id === incoming.id) ||
          (String(m.sender?.user_id) === String(incoming.sender?.user_id) && 
           m.message === incoming.message &&
           Math.abs(new Date(m.timestamp).getTime() - new Date(incoming.timestamp).getTime()) < 3000)
        );
        if (!exists) {
          chatMessages.value.push(incoming);
          triggerDanmakuComment(incoming);
          if (activeSidebar.value !== 'chat') {
            unreadChatCount.value++;
            showFloatingChatToast(incoming);
          } else {
            scrollToBottom();
          }
          const senderName = incoming.sender?.full_name || incoming.sender?.username || 'Attendee';
          addCompToast('💬', `${senderName}: ${incoming.message || ''}`);
        }
      }
    } else if (d.kind === 'reaction') {
      if (d.payload && d.payload.reaction) {
        handleReaction({ detail: { space_id: props.space.id, reaction: d.payload.reaction, username: d.payload.username } });
      }
    }
  } catch (err) {
    console.error('space signal error', d.kind, err);
  }
};

const ensureRemoteParticipant = (pid, extra = {}) => {
  const idStr = String(pid);
  if (!idStr || idStr === '0' || idStr === 'undefined' || idStr === 'null' || idStr === String(props.currentUser?.id)) return;
  const existing = remoteParticipants.value.find(x => String(x.id) === idStr);
  if (!existing) {
    remoteParticipants.value.push({
      id: idStr,
      username: extra.username || `User ${idStr}`,
      first_name: extra.first_name || extra.username || `User ${idStr}`,
      profile_pic: extra.profile_pic || '',
      isMuted: extra.isMuted ?? true,
      isVideoOn: extra.isVideoOn ?? false,
      handRaised: extra.handRaised ?? false,
      isSpeaking: false
    });
  } else if (extra && Object.keys(extra).length > 0) {
    Object.assign(existing, extra);
  }
};

const upsertParticipants = (parts) => {
  const activeIds = new Set();
  (parts || []).forEach(p => {
    const pid = String(p.user_id ?? p.id);
    if (pid === String(props.currentUser?.id)) return;
    activeIds.add(pid);
    const existing = remoteParticipants.value.find(x => String(x.id) === String(pid));
    const info = {
      id: pid,
      username: p.username || `User ${pid}`,
      first_name: p.first_name || p.username || `User ${pid}`,
      profile_pic: p.profile_pic || '',
      isMuted: p.is_muted ?? p.isMuted ?? true,
      isVideoOn: p.is_video_on ?? p.isVideoOn ?? false,
      handRaised: p.hand_raised ?? p.handRaised ?? false,
      isSpeaking: existing ? existing.isSpeaking : false
    };
    if (existing) {
      existing.username = info.username;
      existing.first_name = info.first_name;
      if (info.profile_pic) existing.profile_pic = info.profile_pic;
    } else {
      remoteParticipants.value.push(info);
    }
  });

  // Prune departed participants if we received a confirmed array,
  // but keep anyone with an active peerConnection to avoid UI flicker
  if (Array.isArray(parts)) {
    remoteParticipants.value = remoteParticipants.value.filter(x => {
      return activeIds.has(String(x.id)) || !!peerConnections[String(x.id)];
    });
  }
};

const refreshRoster = async () => {
  if (!props.space) return;
  try {
    const res = await axios.get(`${API_URL}/api/audio-spaces/${props.space.id}`, {
      params: { user_id: props.currentUser?.id }
    });
    upsertParticipants(res.data?.space?.participants || res.data?.participants || []);
  } catch (err) {
    console.warn('roster refresh failed', err);
  }
};

const ensureLocalAudio = async () => {
  if (!localStream.value) {
    localStream.value = await navigator.mediaDevices.getUserMedia({ audio: AUDIO_CONSTRAINTS, video: false });
    localStream.value.getAudioTracks().forEach(t => { t.enabled = !isMuted.value; });
    setupAudioAnalysis(localStream.value);
    if (compAudioCtx && compDest) mixStreamIntoRecording(localStream.value);
  }
  return localStream.value;
};

const renegotiateAll = async () => {
  for (const [pid, pc] of Object.entries(peerConnections)) {
    try {
      await attachLocalTracks(pc);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      applyAllSendersBitrate(pc);
      meshSend(pid, 'offer', { sdp: pc.localDescription });
    } catch (err) {
      console.warn('renegotiate failed for', pid, err);
    }
  }
};

const joinMesh = async () => {
  if (meshStarted || !props.space || !props.currentUser) return;
  meshStarted = true;
  try {
    await ensureLocalAudio();
    await refreshRoster();
    for (const p of remoteParticipants.value) {
      const pid = String(p.id);
      try {
        const pc = createPeer(pid);
        await attachLocalTracks(pc);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        applyAllSendersBitrate(pc);
        meshSend(pid, 'offer', { sdp: pc.localDescription });
      } catch (err) {
        console.warn('offer to', pid, 'failed', err);
      }
    }
  } catch (err) {
    console.error('joinMesh error', err);
  }
};

const closePeer = (userId) => {
  const pc = peerConnections[userId];
  if (pc) {
    try { pc.close(); } catch (_) { /* non-fatal */ }
    delete peerConnections[userId];
  }
  delete pendingIce[userId];
  delete peerStreamGroups[userId];
  delete peerScreenTransceiver[userId];
  delete remoteScreenTracks[userId];
  stopRemoteAudioWatch(userId);
  const el = remoteVideoRefs[userId];
  if (el) { try { el.srcObject = null; } catch (_) { /* non-fatal */ } }
  const sel = remoteScreenRefs[userId];
  if (sel) { try { sel.srcObject = null; } catch (_) { /* non-fatal */ } }
  if (remoteMediaStreams[userId]) {
    try { remoteMediaStreams[userId].getTracks().forEach(t => { try { t.stop(); } catch (_) { /* non-fatal */ } }); } catch (_) { /* non-fatal */ }
    delete remoteMediaStreams[userId];
  }
  if (remoteScreenStreams[userId]) {
    try { remoteScreenStreams[userId].getTracks().forEach(t => { try { t.stop(); } catch (_) { /* non-fatal */ } }); } catch (_) { /* non-fatal */ }
    delete remoteScreenStreams[userId];
  }
  if (remoteScreenOn.value[userId]) {
    const next = { ...remoteScreenOn.value };
    delete next[userId];
    remoteScreenOn.value = next;
  }
};

const leaveMesh = () => {
  stopBwWatch();
  Object.keys(peerConnections).forEach(pid => {
    try { meshSend(pid, 'bye', {}); } catch (_) { /* non-fatal */ }
  });
  Object.keys(peerConnections).forEach(closePeer);
  if (screenStream) {
    try { screenStream.getTracks().forEach(t => t.stop()); } catch (_) { /* non-fatal */ }
    screenStream = null;
  }
  isScreenSharing.value = false;
  Object.keys(remoteWatchers).forEach(stopRemoteAudioWatch);
  if (meshAudioCtx && meshAudioCtx.state !== 'closed') {
    meshAudioCtx.close().catch(() => {});
    meshAudioCtx = null;
  }
  meshStarted = false;
};

// State update function (patch overrides individual flags for cases like
// bandwidth-forced video-off, without touching the user's own toggles)
const syncState = async (patch) => {
  if (!props.space || !props.currentUser) return;
  try {
    await axios.post(`${API_URL}/api/audio-spaces/${props.space.id}/state`, {
      user_id: props.currentUser.id,
      state: {
        is_muted: patch?.is_muted ?? isMuted.value,
        is_video_on: patch?.is_video_on ?? isVideoOn.value,
        is_screen_sharing: patch?.is_screen_sharing ?? isScreenSharing.value,
        hand_raised: patch?.hand_raised ?? handRaised.value
      }
    });
  } catch (err) {
    console.error('Failed to sync state:', err);
  }
};

// Best-effort membership calls: joining opens an attendance session and
// puts us on the roster; leaving closes the session and frees the slot.
const joinRoomApi = async () => {
  if (!props.space || !props.currentUser) return;
  try {
    await axios.post(`${API_URL}/api/audio-spaces/${props.space.id}/join`, {
      user_id: props.currentUser.id,
      role: isHost.value ? 'host' : 'speaker'
    });
  } catch (err) {
    console.warn('room join api (non-fatal):', err?.response?.data?.message || err.message);
  }
};

const leaveRoomApi = async (roomId) => {
  const rid = roomId || props.space?.id;
  if (!rid || !props.currentUser) return;
  try {
    await axios.post(`${API_URL}/api/audio-spaces/${rid}/leave`, {
      user_id: props.currentUser.id
    });
  } catch (err) {
    console.warn('room leave api (non-fatal):', err?.response?.data?.message || err.message);
  }
};

const setupAudioAnalysis = (stream) => {
  try {
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.5;
    
    // Check if stream has audio tracks
    if (stream.getAudioTracks().length > 0) {
        microphone = audioContext.createMediaStreamSource(stream);
        microphone.connect(analyser);
        
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        audioCheckInterval = setInterval(() => {
          if (isMuted.value) {
            isSpeaking.value = false;
            return;
          }
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
          const average = sum / dataArray.length;
          isSpeaking.value = average > 15; // Threshold for speaking
        }, 200);
    }
  } catch (err) {
    console.error("Audio analysis setup failed:", err);
  }
};

const stopAudioAnalysis = () => {
    if (audioCheckInterval) clearInterval(audioCheckInterval);
    if (microphone) microphone.disconnect();
    if (audioContext && audioContext.state !== 'closed') audioContext.close();
    audioContext = null;
};

// Handlers
const toggleSidebar = (panel) => {
   if (activeSidebar.value === panel) {
      activeSidebar.value = null;
   } else {
      activeSidebar.value = panel;
      if (panel === 'chat') {
         unreadChatCount.value = 0;
         scrollToBottom();
      } else if (panel === 'attendance') {
         fetchAttendance();
      }
   }
};

const openAttendance = () => {
  activeSidebar.value = 'attendance';
  fetchAttendance();
};

const formatChatTime = (isoString) => {
  const d = new Date(isoString);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const scrollToBottom = () => {
   nextTick(() => {
      if (chatContainer.value) {
         chatContainer.value.scrollTop = chatContainer.value.scrollHeight;
      }
   });
};

const sendChatMessage = async (customText) => {
  const isCustom = typeof customText === 'string';
  const msg = isCustom ? customText.trim() : (chatInput.value || '').trim();
  if (!msg || !props.space || !props.currentUser) return;
  if (!isCustom) chatInput.value = '';

  const msgId = 'msg_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
  const timestamp = new Date().toISOString();
  const senderObj = {
    user_id: props.currentUser.id,
    username: props.currentUser.username || 'You',
    full_name: (props.currentUser.first_name || props.currentUser.username || 'You').trim(),
    profile_pic: props.currentUser.profile_pic || ''
  };

  const msgItem = {
    id: msgId,
    space_id: props.space.id,
    sender: senderObj,
    message: msg,
    timestamp: timestamp
  };

  // 1. Instant local display (0ms latency for sender!)
  chatMessages.value.push(msgItem);
  scrollToBottom();
  triggerDanmakuComment(msgItem);

  // 2. Real-time broadcast to all peers via active WebSocket (< 50ms!)
  meshSend('all', 'chat_msg', msgItem);

  // 3. Background server persistence
  axios.post(`${API_URL}/api/audio-spaces/${props.space.id}/chat`, {
    id: msgId,
    user_id: props.currentUser.id,
    message: msg
  }).catch((err) => {
    console.warn('Chat persistence warning (non-fatal):', err);
  });
};

const sendReaction = async (emoji) => {
   showReactions.value = false;
   const me = props.currentUser?.first_name || props.currentUser?.username || 'You';
   // Optimistic local flood
   handleReaction({ detail: { space_id: props.space.id, reaction: emoji, username: me } });
   // Realtime broadcast to peers
   meshSend('all', 'reaction', { reaction: emoji, username: me });
   // Background persistence
   axios.post(`${API_URL}/api/audio-spaces/${props.space.id}/reaction`, {
     user_id: props.currentUser.id,
     reaction: emoji
   }).catch(() => {});
};

const forceMute = async (targetId) => {
   if (!isHost.value) return;
   try {
      await axios.post(`${API_URL}/api/audio-spaces/${props.space.id}/force-mute`, {
         host_id: props.currentUser.id,
         target_user_id: targetId
      });
   } catch (err) {
      console.error('Force mute error:', err);
   }
};

const removeParticipant = async (targetId) => {
   if (!isHost.value) return;
   if (!confirm("Remove this participant from the call?")) return;
   try {
      await axios.post(`${API_URL}/api/audio-spaces/${props.space.id}/remove-participant`, {
         host_id: props.currentUser.id,
         target_user_id: targetId
      });
      remoteParticipants.value = remoteParticipants.value.filter(p => String(p.id) !== String(targetId));
   } catch (err) {
      console.error('Remove error:', err);
   }
};

// Requests
const fetchPendingRequests = async () => {
    if (!isHost.value || !props.space) return;
    try {
        const res = await axios.get(`${API_URL}/api/audio-spaces/${props.space.id}/requests`, {
            params: { host_id: props.currentUser.id }
        });
        if (res.data.success) {
            pendingRequests.value = res.data.requests;
        }
    } catch (err) {
        console.error('Fetch requests error:', err);
    }
};

const handleRequest = async (requestId, status) => {
    try {
        const res = await axios.post(`${API_URL}/api/audio-spaces/${props.space.id}/requests/${requestId}/approve`, {
            host_id: props.currentUser.id,
            status: status
        });
        if (res.data.success) {
            pendingRequests.value = pendingRequests.value.filter(r => r.id !== requestId);
        }
    } catch (err) {
        console.error('Handle request error:', err);
    }
};

const checkMyApproval = async () => {
    if (isHost.value || !props.space || !props.currentUser) return;
    try {
        const res = await axios.get(`${API_URL}/api/audio-spaces/${props.space.id}/request_status`, {
            params: { user_id: props.currentUser.id }
        });
        if (res.data.success && res.data.status === 'approved') {
            isApproved.value = true;
        }
    } catch (err) {
        console.error('Check approval error:', err);
    }
};

// ── Breakout rooms (BBB-style) ──────────────────────────────────────────
const fetchBreakouts = async () => {
  const pid = mainRoomId.value;
  if (!pid) return;
  try {
    const res = await axios.get(`${API_URL}/api/audio-spaces/${pid}/breakouts`);
    if (res.data?.success) {
      breakouts.value = res.data.rooms || [];
      breakoutMembers.value = res.data.members || [];
    }
  } catch (err) {
    console.warn('fetch breakouts failed', err);
  }
};

const membersOf = (roomId) => {
  return breakoutMembers.value.filter(m => String(m.room_id) === String(roomId));
};

const createBreakouts = async () => {
  if (!isHost.value || !props.space) return;
  try {
    const res = await axios.post(`${API_URL}/api/audio-spaces/${props.space.id}/breakouts`, {
      host_id: props.currentUser.id,
      count: breakoutCount.value,
      duration_minutes: breakoutMinutes.value
    });
    if (res.data?.success) {
      showRoomsPanel.value = true;
      await fetchBreakouts();
    } else {
      alert(res.data?.message || 'Could not create breakout rooms');
    }
  } catch (err) {
    console.error('create breakouts error', err);
    alert('Could not create breakout rooms');
  }
};

const endAllBreakouts = async (silent) => {
  const pid = mainRoomId.value;
  if (!pid) return;
  try {
    await axios.post(`${API_URL}/api/audio-spaces/${pid}/breakouts/end`, {
      host_id: props.currentUser.id
    });
    if (!silent) await fetchBreakouts();
  } catch (err) {
    console.error('end breakouts error', err);
  }
};

const broadcastToRooms = async () => {
  const msg = (broadcastInput.value || '').trim();
  if (!msg || !mainRoomId.value) return;
  broadcastInput.value = '';
  try {
    await axios.post(`${API_URL}/api/audio-spaces/${mainRoomId.value}/breakouts/broadcast`, {
      host_id: props.currentUser.id,
      message: msg
    });
  } catch (err) {
    console.error('breakout broadcast error', err);
  }
};

// Ask the parent (FeedPage) to swap this modal into another room.
const gotoRoom = (roomId, roomTitle) => {
  breakoutInvite.value = null;
  showRoomsPanel.value = false;
  // Stop the recorder now so the clip uploads against THIS room,
  // not the one we're about to enter.
  if (mediaRecorder.value && mediaRecorder.value.state !== 'inactive') {
    try { mediaRecorder.value.stop(); } catch (_) { /* non-fatal */ }
  }
  isRecording.value = false;
  emit('switch-space', { id: roomId, title: roomTitle });
};

const returnToMain = () => {
  // Stop the recorder now so the clip uploads against THIS room,
  // not the main room we're about to re-enter.
  if (mediaRecorder.value && mediaRecorder.value.state !== 'inactive') {
    try { mediaRecorder.value.stop(); } catch (_) { /* non-fatal */ }
  }
  isRecording.value = false;
  emit('switch-space', { id: mainRoomId.value, __returnMain: true });
};

const updateBreakoutCountdown = () => {
  const endsAt = props.space?.ends_at;
  if (!endsAt || !isInBreakout.value) {
    breakoutLeft.value = '';
    return;
  }
  const ms = new Date(endsAt).getTime() - Date.now();
  if (ms <= 0) {
    breakoutLeft.value = '00:00';
    if (breakoutTick) { clearInterval(breakoutTick); breakoutTick = null; }
    onBreakoutExpired();
    return;
  }
  const m = Math.floor(ms / 60000).toString().padStart(2, '0');
  const s = Math.floor((ms % 60000) / 1000).toString().padStart(2, '0');
  breakoutLeft.value = `${m}:${s}`;
};

const onBreakoutExpired = async () => {
  // Time's up: host closes everything, everyone heads back to main.
  if (isHost.value) {
    await endAllBreakouts(true);
  }
  returnToMain();
};

const handleBreakoutAssigned = (e) => {
  const d = e.detail || {};
  if (String(d.parent_id) !== String(mainRoomId.value)) return;
  if (isInBreakout.value && String(props.space.id) === String(d.room_id)) {
    breakoutInvite.value = null;
    return;
  }
  breakoutInvite.value = {
    room_id: d.room_id,
    room_title: d.room_title || `Room ${d.room_id}`,
    ends_at: d.ends_at
  };
  fetchBreakouts();
};

const handleBreakoutsChanged = (e) => {
  const d = e.detail || {};
  const pid = d.parent_id != null ? String(d.parent_id) : null;
  if (pid && pid !== String(mainRoomId.value)) return;
  fetchBreakouts();
  if (e.type === 'space:breakouts_ended') {
    breakouts.value = [];
    breakoutMembers.value = [];
    if (isInBreakout.value) {
      // Our room was closed: back to the main room
      returnToMain();
    }
  }
};

const handleBreakoutBroadcast = (e) => {
  const d = e.detail || {};
  if (String(d.parent_id) !== String(mainRoomId.value)) return;
  broadcastMsg.value = d.message || '';
  if (broadcastTimer) clearTimeout(broadcastTimer);
  broadcastTimer = setTimeout(() => { broadcastMsg.value = null; }, 9000);
};

// ── Live polls ────────────────────────────────────────────────────────
const fetchPolls = async () => {
  if (!props.space) return;
  try {
    const res = await axios.get(`${API_URL}/api/audio-spaces/${props.space.id}/polls`, {
      params: { user_id: props.currentUser?.id }
    });
    if (res.data?.success) polls.value = res.data.polls || [];
  } catch (err) {
    console.warn('fetch polls failed', err);
  }
};

const pollPct = (poll, opt) => {
  const total = Math.max(poll.total_votes || 0, 1);
  return Math.round(((opt.vote_count || 0) / total) * 100);
};

const createPoll = async () => {
  const q = (pollQuestion.value || '').trim();
  const opts = pollOptions.value.map(o => (o || '').trim()).filter(Boolean);
  if (!q || opts.length < 2) {
    alert('Add a question and at least 2 options');
    return;
  }
  try {
    const res = await axios.post(`${API_URL}/api/audio-spaces/${props.space.id}/polls`, {
      host_id: props.currentUser.id,
      question: q,
      options: opts
    });
    if (res.data?.success) {
      pollQuestion.value = '';
      pollOptions.value = ['', ''];
      showPollCreate.value = false;
      fetchPolls();
    } else {
      alert(res.data?.message || 'Could not start poll');
    }
  } catch (err) {
    console.error('create poll error', err);
  }
};

const votePoll = async (poll, optionId) => {
  if (!poll || poll.status !== 'open') return;
  try {
    await axios.post(`${API_URL}/api/space-polls/${poll.id}/vote`, {
      user_id: props.currentUser.id,
      option_id: optionId
    });
    // Authoritative results arrive via space:poll_updated
  } catch (err) {
    console.error('vote error', err);
  }
};

const closePoll = async (poll) => {
  try {
    await axios.post(`${API_URL}/api/space-polls/${poll.id}/close`, {
      host_id: props.currentUser.id
    });
  } catch (err) {
    console.error('close poll error', err);
  }
};

const handlePollUpdated = (e) => {
  const d = (e && e.detail) || {};
  if (!props.space || String(d.space_id) !== String(props.space.id) || !d.poll) return;
  const i = polls.value.findIndex(p => String(p.id) === String(d.poll.id));
  if (i >= 0) polls.value[i] = d.poll;
  else polls.value.unshift(d.poll);
};

// ── Breakout help requests ────────────────────────────────────────────
const askHostForHelp = async () => {
  if (!props.space || !props.currentUser) return;
  try {
    await axios.post(`${API_URL}/api/audio-spaces/${props.space.id}/help`, {
      user_id: props.currentUser.id
    });
    helpSent.value = true;
    setTimeout(() => { helpSent.value = false; }, 4000);
  } catch (err) {
    console.error('help request error', err);
  }
};

const handleHelpRequested = (e) => {
  const d = (e && e.detail) || {};
  if (!isHost.value || !props.space) return;
  if (String(d.parent_id) !== String(mainRoomId.value)) return;
  if (String(d.user_id) === String(props.currentUser?.id)) return;
  helpBanner.value = {
    room_id: d.room_id,
    room_title: d.room_title || `Room ${d.room_id}`,
    username: d.username || 'Someone'
  };
};

// ── Attendance register ───────────────────────────────────────────────
const fetchAttendance = async () => {
  if (!props.space || !isHost.value) return;
  attendanceLoading.value = true;
  try {
    const res = await axios.get(`${API_URL}/api/audio-spaces/${props.space.id}/attendance`, {
      params: { user_id: props.currentUser.id }
    });
    if (res.data?.success) attendanceRows.value = res.data.report.sessions || [];
  } catch (err) {
    console.warn('fetch attendance failed', err);
  } finally {
    attendanceLoading.value = false;
  }
};

const downloadAttendanceCsv = () => {
  const rows = [['Name', 'Contact email', 'Sessions', 'Total time', 'Currently present']];
  attendanceTotals.value.forEach(t => {
    rows.push([t.name, t.email, String(t.sessions), fmtDur(t.seconds), t.present ? 'Yes' : 'No']);
  });
  rows.push([]);
  rows.push(['Session detail']);
  rows.push(['Name', 'Contact email', 'Joined', 'Left / still in', 'Duration']);
  attendanceRows.value.forEach(s => {
    const name = [s.first_name, s.last_name].filter(Boolean).join(' ') || s.username || `User ${s.user_id}`;
    const start = new Date(s.joined_at).getTime();
    const end = s.left_at ? new Date(s.left_at).getTime() : Date.now();
    rows.push([name, s.contact_email || '', fmtTime(s.joined_at), s.left_at ? fmtTime(s.left_at) : 'Still in', fmtDur((end - start) / 1000)]);
  });
  const csv = rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `attendance-${props.space?.id || 'room'}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
};

// Shareable invite link (anyone inside the room can invite, BBB-style)
const copyInviteLink = async () => {
  if (!props.space || !props.currentUser) return;
  try {
    const res = await axios.get(`${API_URL}/api/audio-spaces/${props.space.id}/invite`, {
      params: { user_id: props.currentUser.id }
    });
    if (res.data?.success) {
      const url = `${window.location.origin}/talk/${res.data.code}`;
      try {
        await navigator.clipboard.writeText(url);
        showNetToast('Invite link copied — share it anywhere');
      } catch (_) {
        window.prompt('Copy your invite link:', url);
      }
    } else {
      showNetToast(res.data?.message || 'Could not create invite link');
    }
  } catch (err) {
    console.error('invite link error', err);
    showNetToast('Could not create invite link');
  }
};

// Host invite-by-username (locked + unlisted rooms)
const inviteName = ref('');
const inviting = ref(false);
const inviteMsg = ref('');

const inviteMember = async () => {
  const name = (inviteName.value || '').trim();
  if (!name || !props.space || inviting.value) return;
  inviting.value = true;
  inviteMsg.value = '';
  try {
    const res = await axios.post(`${API_URL}/api/audio-spaces/${props.space.id}/invite-user`, {
      host_id: props.currentUser.id,
      username: name
    });
    if (res.data?.success) {
      inviteMsg.value = `Invited @${res.data.username}`;
      inviteName.value = '';
    } else {
      inviteMsg.value = res.data?.message || 'Invite failed';
    }
  } catch (err) {
    inviteMsg.value = err.response?.data?.message || 'Invite failed';
  } finally {
    inviting.value = false;
  }
};
const handleSpaceEnded = (e) => {
  if (String(e.detail.space_id) === String(props.space?.id)) {
    markLeftAndLeave();
  }
};

const compEventToasts = [];
const addCompToast = (icon, text) => {
  compEventToasts.push({
    id: Date.now() + Math.random(),
    icon: icon || 'ℹ️',
    text: String(text).slice(0, 60),
    time: Date.now()
  });
  if (compEventToasts.length > 6) compEventToasts.shift();
};

const handleParticipantJoined = (e) => {
  if (String(e.detail.space_id) === String(props.space?.id)) {
    const newcomerId = String(e.detail.user_id);
    if (newcomerId !== String(props.currentUser?.id)) {
       console.log('Participant joined:', newcomerId);
       ensureRemoteParticipant(newcomerId);
       rawLobbyUsers.value = (rawLobbyUsers.value || []).filter(u => String(u?.id) !== newcomerId);
       const p = remoteParticipants.value.find(x => String(x.id) === newcomerId);
       const name = p ? (p.first_name || p.username || `User ${newcomerId}`) : `User ${newcomerId}`;
       addCompToast('👋', `${name} joined`);
       showNetToast(`👋 ${name} joined the meeting`);
       refreshRoster();
       setTimeout(async () => {
         const pc = peerConnections[newcomerId];
         if (!pc || pc.connectionState === 'new' || pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
           try {
             const peer = createPeer(newcomerId);
             await attachLocalTracks(peer);
             const offer = await peer.createOffer();
             await peer.setLocalDescription(offer);
             meshSend(newcomerId, 'offer', { sdp: peer.localDescription });
           } catch (_) {}
         }
       }, 1500);
    }
  }
};

const handleParticipantLeft = (e) => {
    if (String(e.detail.space_id) === String(props.space?.id)) {
        const leavingId = String(e.detail.user_id);
        const p = remoteParticipants.value.find(x => String(x.id) === leavingId);
        const name = p ? (p.first_name || p.username || `User ${leavingId}`) : `User ${leavingId}`;
        addCompToast('🚪', `${name} left`);
        showNetToast(`🚪 ${name} left the meeting`);
        closePeer(leavingId);
        remoteParticipants.value = remoteParticipants.value.filter(p => String(p.id) !== leavingId);
    }
};

const handleStateUpdated = (e) => {
  if (String(e.detail.space_id) === String(props.space?.id)) {
    const { user_id, state } = e.detail;
    if (String(user_id) === String(props.currentUser?.id)) return;

    const p = remoteParticipants.value.find(p => String(p.id) === String(user_id));
    if (p) {
      if (state.is_muted !== undefined) p.isMuted = state.is_muted;
      if (state.is_video_on !== undefined) {
        p.isVideoOn = state.is_video_on;
        if (state.is_video_on) attachRemoteVideo(user_id);
      }
      if (state.hand_raised !== undefined) {
        if (state.hand_raised && !p.handRaised) {
          addCompToast('✋', `${p.first_name || p.username} raised hand`);
        }
        p.handRaised = state.hand_raised;
      }
      if (state.is_screen_sharing !== undefined) {
        const isSharing = !!state.is_screen_sharing;
        if (isSharing !== !!remoteScreenOn.value[user_id]) {
          if (isSharing) {
            addCompToast('💻', `${p.first_name || p.username} started sharing`);
          } else {
            addCompToast('⏹️', `${p.first_name || p.username} stopped sharing`);
          }
        }
        remoteScreenOn.value = { ...remoteScreenOn.value, [user_id]: isSharing };
        if (isSharing) {
          syncRemoteScreen(user_id);
          setTimeout(() => syncRemoteScreen(user_id), 150);
          setTimeout(() => syncRemoteScreen(user_id), 400);
          setTimeout(() => syncRemoteScreen(user_id), 1000);
        } else {
          if (peerStreamGroups[user_id] && peerStreamGroups[user_id].length > 1) {
            peerStreamGroups[user_id] = [peerStreamGroups[user_id][0]];
          }
          if (remoteScreenRefs[user_id]) {
            remoteScreenRefs[user_id].srcObject = null;
          }
          delete remoteScreenStreams[user_id];
          delete remoteScreenTracks[user_id];
        }
      }
    } else {
       // Participant might be new, fetch details or add placeholder
       remoteParticipants.value.push({
           id: user_id,
           username: `User ${user_id}`,
           first_name: `User`,
           profile_pic: '',
           isMuted: state.is_muted ?? true,
           isVideoOn: state.is_video_on ?? false,
           handRaised: state.hand_raised ?? false,
           isSpeaking: false
       });
       if (state.is_video_on) attachRemoteVideo(user_id);
       if (state.is_screen_sharing) {
         remoteScreenOn.value = { ...remoteScreenOn.value, [user_id]: true };
         attachRemoteScreen(user_id);
       }
    }
  }
};

const handleForceMuted = (e) => {
   if (String(e.detail.space_id) === String(props.space?.id)) {
      if (!isMuted.value) {
         toggleMic(); // Turn off mic
         alert("You have been muted by the host.");
      }
   }
};

const handleRemoved = (e) => {
    if (String(e.detail.space_id) === String(props.space?.id)) {
       alert("You have been removed from the call by the host.");
       markLeftAndLeave();
    }
};

const floatingChatToast = ref(null);
let floatingChatTimer = null;

const dismissFloatingChat = () => {
  if (floatingChatTimer) {
    clearTimeout(floatingChatTimer);
    floatingChatTimer = null;
  }
  floatingChatToast.value = null;
};

const showFloatingChatToast = (msgItem) => {
  dismissFloatingChat();
  floatingChatToast.value = msgItem;
  floatingChatTimer = setTimeout(() => {
    floatingChatToast.value = null;
    floatingChatTimer = null;
  }, 3000);
};

const openChatFromToast = () => {
  dismissFloatingChat();
  activeSidebar.value = 'chat';
};

const handleChatMessage = (e) => {
    const detail = e.detail || e;
    if (detail && String(detail.space_id) === String(props.space?.id)) {
        const exists = chatMessages.value.some(m => 
          (detail.id && m.id === detail.id) ||
          (String(m.sender?.user_id) === String(detail.sender?.user_id) && 
           m.message === detail.message &&
           Math.abs(new Date(m.timestamp).getTime() - new Date(detail.timestamp).getTime()) < 3000)
        );
        if (!exists) {
          chatMessages.value.push(detail);
          const senderName = detail.sender?.full_name || detail.sender?.username || 'Attendee';
          addCompToast('💬', `${senderName}: ${detail.message || ''}`);
          if (activeSidebar.value !== 'chat') {
              unreadChatCount.value++;
              showFloatingChatToast(detail);
          } else {
              scrollToBottom();
          }
        }
    }
};

// ── Gen-Z Reaction Floods (Multi-Particle Stream) ─────────────────────────
const handleReaction = (e) => {
    if (String(e.detail.space_id) === String(props.space?.id)) {
        const baseLeft = Math.floor(Math.random() * 65) + 15;
        const count = 5;
        for (let i = 0; i < count; i++) {
          const id = Date.now() + Math.random() + i;
          const left = Math.min(92, Math.max(8, baseLeft + (Math.random() * 16 - 8)));
          const size = Math.floor(26 + Math.random() * 16);
          setTimeout(() => {
            activeReactions.value.push({
              id,
              createdAt: Date.now(),
              emoji: e.detail.reaction,
              username: e.detail.username,
              left,
              size,
              isLead: i === 0
            });
            setTimeout(() => {
              activeReactions.value = activeReactions.value.filter(r => r.id !== id);
            }, 3500);
          }, i * 110);
        }
    }
};

// ── Gen-Z WebAudio Soundboard Synthesizer ──────────────────────────────────
const soundFxVolume = ref(1.0);
const soundFxEnabled = ref(true);

const playSynthesizedSound = (type, volume = 1.0) => {
  if (!soundFxEnabled.value) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const masterGain = ctx.createGain();
    // High-impact loud gain (maximized for clarity and presence)
    masterGain.gain.value = Math.max(0, Math.min(volume * 1.35, 1.8));

    // Dynamics compressor to maximize loudness without digital clipping
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, ctx.currentTime);
    compressor.knee.setValueAtTime(8, ctx.currentTime);
    compressor.ratio.setValueAtTime(4, ctx.currentTime);
    compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    compressor.release.setValueAtTime(0.25, ctx.currentTime);

    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    // Route to recording mix bus if recording is active
    if (compAudioCtx && compDest) {
      try {
        const recDest = ctx.createMediaStreamDestination();
        compressor.connect(recDest);
        mixStreamIntoRecording(recDest.stream);
      } catch (_) {}
    }

    const now = ctx.currentTime;

    if (type === 'vineboom') {
      // 💥 High-Impact Vine Boom: 110Hz -> 26Hz sub drop + punchy low-passed thump
      const osc = ctx.createOscillator();
      const oscG = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(26, now + 0.65);
      oscG.gain.setValueAtTime(1.4, now);
      oscG.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
      osc.connect(oscG); oscG.connect(masterGain);
      osc.start(now); osc.stop(now + 0.95);

      // Thump noise transient
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.35), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.055));
      const noise = ctx.createBufferSource(); noise.buffer = buf;
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 220;
      const ng = ctx.createGain(); ng.gain.setValueAtTime(1.2, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      noise.connect(filter); filter.connect(ng); ng.connect(masterGain);
      noise.start(now);
    } else if (type === 'airhorn') {
      // 📢 Loud MLG Triple Airhorn blast
      const freqs = [466.16, 466.16, 466.16];
      const starts = [0, 0.11, 0.24];
      const lens = [0.095, 0.095, 0.42];
      starts.forEach((st, i) => {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const g = ctx.createGain();
        osc1.type = 'sawtooth';
        osc2.type = 'sawtooth';
        osc1.frequency.setValueAtTime(freqs[i], now + st);
        osc2.frequency.setValueAtTime(freqs[i] * 1.012, now + st);
        g.gain.setValueAtTime(0.85, now + st);
        g.gain.exponentialRampToValueAtTime(0.001, now + st + lens[i]);
        osc1.connect(g); osc2.connect(g);
        g.connect(masterGain);
        osc1.start(now + st); osc2.start(now + st);
        osc1.stop(now + st + lens[i]); osc2.stop(now + st + lens[i]);
      });
    } else if (type === 'bruh') {
      // 💀 Deep Vocal "Bruh" Formant
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.65);
      g.gain.setValueAtTime(1.3, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(g); g.connect(masterGain);
      osc.start(now); osc.stop(now + 0.75);
    } else if (type === 'rimshot') {
      // 🥁 Ba-Dum-Tss Punchline Rimshot
      const osc = ctx.createOscillator();
      const oscG = ctx.createGain();
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.13);
      oscG.gain.setValueAtTime(0.9, now);
      oscG.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(oscG); oscG.connect(masterGain);
      osc.start(now); osc.stop(now + 0.13);

      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.45), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.11));
      const n = ctx.createBufferSource(); n.buffer = buf;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 5000;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.7, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      n.connect(f); f.connect(g); g.connect(masterGain);
      n.start(now + 0.18);
    } else if (type === 'buzzer') {
      // ❌ Loud Dissonant Cringe Error Buzzer
      [145, 154].forEach(f => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.85, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
        osc.connect(g); g.connect(masterGain);
        osc.start(now); osc.stop(now + 0.6);
      });
    } else if (type === 'applause') {
      // 👏 Cheering Crowd Applause
      const bufferSize = Math.floor(ctx.sampleRate * 1.7);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.95));
      const noise = ctx.createBufferSource(); noise.buffer = buffer;
      const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 1300; filter.Q.value = 1.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.9, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.7);
      noise.connect(filter); filter.connect(g); g.connect(masterGain);
      noise.start(now);
    } else if (type === 'crickets') {
      // 🦗 Awkward Silence Crickets
      [0, 0.09, 0.32, 0.41, 0.75, 0.84].forEach(st => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine'; osc.frequency.value = 4600;
        g.gain.setValueAtTime(0.45, now + st);
        g.gain.exponentialRampToValueAtTime(0.001, now + st + 0.065);
        osc.connect(g); g.connect(masterGain);
        osc.start(now + st); osc.stop(now + st + 0.065);
      });
    } else if (type === 'victory') {
      // 🏆 Triumphant Fanfare (C5 -> E5 -> G5 -> C6)
      const notes = [523.25, 659.25, 783.99, 1046.50];
      notes.forEach((f, idx) => {
        const st = idx * 0.11;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + st);
        g.gain.setValueAtTime(0.85, now + st);
        g.gain.exponentialRampToValueAtTime(0.001, now + st + (idx === 3 ? 0.8 : 0.3));
        osc.connect(g); g.connect(masterGain);
        osc.start(now + st); osc.stop(now + st + (idx === 3 ? 0.8 : 0.3));
      });
    } else if (type === 'drumroll') {
      // 🥁 Suspenseful Snare Drum Roll
      for (let i = 0; i < 22; i++) {
        const st = i * 0.05;
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.045), ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let j = 0; j < d.length; j++) d[j] = (Math.random() * 2 - 1) * Math.exp(-j / (ctx.sampleRate * 0.012));
        const noise = ctx.createBufferSource(); noise.buffer = buf;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.2 + (i / 22) * 0.7, now + st);
        noise.connect(g); g.connect(masterGain);
        noise.start(now + st);
      }
      setTimeout(() => playSynthesizedSound('rimshot', volume), 1120);
    } else if (type === 'dramatic') {
      // 😱 "Dun Dun Dun!" Suspense Chords
      const chords = [
        { freqs: [293.66, 349.23, 440.00], st: 0, dur: 0.35 },
        { freqs: [277.18, 329.63, 392.00], st: 0.4, dur: 0.35 },
        { freqs: [261.63, 311.13, 392.00], st: 0.85, dur: 1.3 }
      ];
      chords.forEach(c => {
        c.freqs.forEach(f => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f, now + c.st);
          g.gain.setValueAtTime(0.55, now + c.st);
          g.gain.exponentialRampToValueAtTime(0.001, now + c.st + c.dur);
          osc.connect(g); g.connect(masterGain);
          osc.start(now + c.st); osc.stop(now + c.st + c.dur);
        });
      });
    } else if (type === 'ding') {
      [1046.5, 2093].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine'; osc.frequency.value = f;
        g.gain.setValueAtTime(0.6 / (idx + 1), now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
        osc.connect(g); g.connect(masterGain);
        osc.start(now); osc.stop(now + 1.2);
      });
    }
    setTimeout(() => { if (ctx.state !== 'closed') ctx.close().catch(() => {}); }, 3200);
  } catch (err) {
    console.warn('SFX synthesis failed', err);
  }
};

const triggerSoundFx = (type) => {
  triggerSoundboard(type);
};

// ── Focus Lounge / Ambient Lo-Fi Radio & Custom Beats ───────────────────────
const showVibeModal = ref(false);
const isVibePlaying = ref(false);
const vibeVolume = ref(0.35);
const broadcastVibeToRoom = ref(false);
const customVibeTracks = ref([]);
const isUploadingBeat = ref(false);
const customBeatInput = ref(null);

// ── Sound Transitions Engine ────────────────────────────────────────────────
const transitionOptions = [
  { id: 'crossfade', name: 'Crossfade', icon: '🎚️', desc: 'Smooth equal-power blend into next beat' },
  { id: 'scratch', name: 'Vinyl Scratch', icon: '💽', desc: 'DJ scratch spin-back into next track' },
  { id: 'sweep', name: 'Underwater', icon: '🌊', desc: 'Low-pass filter dive & resonant whoosh' },
  { id: 'tapestop', name: 'Tape Stop', icon: '⚡', desc: 'Analog tape pitch drop slowdown' },
  { id: 'whoosh', name: 'Whoosh', icon: '💨', desc: 'Fast air riser & 808 sub impact drop' }
];
const selectedTransition = ref('crossfade');
const isTransitioningVibe = ref(false);
const transitionFxClass = ref('');

const activeTransitionLabel = computed(() => {
  const found = transitionOptions.find(t => t.id === selectedTransition.value);
  return found ? found.name : 'Crossfade';
});

const setTransition = (id) => {
  selectedTransition.value = id;
  const found = transitionOptions.find(t => t.id === id);
  if (found) {
    showNetToast(`✨ Sound Transition set to: ${found.icon} ${found.name}`);
  }
};

const playTransitionSound = (transType, volScale = 1.0) => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.value = Math.min(vibeVolume.value * 1.5 * volScale, 0.85);
    master.connect(ctx.destination);

    if (transType === 'scratch') {
      // 💽 DJ Vinyl Scratch Spin-Back
      const bufSize = Math.floor(ctx.sampleRate * 0.45);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufSize) * Math.PI);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1300, now);
      bp.frequency.exponentialRampToValueAtTime(280, now + 0.45);
      bp.Q.value = 3.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.7, now);
      ng.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
      noise.connect(bp); bp.connect(ng); ng.connect(master);
      noise.start(now);

      [
        { startFreq: 260, endFreq: 780, st: 0, dur: 0.08 },
        { startFreq: 740, endFreq: 210, st: 0.09, dur: 0.09 },
        { startFreq: 920, endFreq: 80, st: 0.19, dur: 0.25 }
      ].forEach(pass => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(pass.startFreq, now + pass.st);
        osc.frequency.exponentialRampToValueAtTime(pass.endFreq, now + pass.st + pass.dur);
        g.gain.setValueAtTime(0.75, now + pass.st);
        g.gain.exponentialRampToValueAtTime(0.01, now + pass.st + pass.dur);
        osc.connect(g); g.connect(master);
        osc.start(now + pass.st);
        osc.stop(now + pass.st + pass.dur);
      });
    } else if (transType === 'sweep') {
      // 🌊 Underwater Low-pass Resonant Dive & Whoosh
      const bufSize = Math.floor(ctx.sampleRate * 0.55);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, now);
      filter.frequency.exponentialRampToValueAtTime(130, now + 0.42);
      filter.Q.value = 5.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.85, now);
      g.gain.exponentialRampToValueAtTime(0.01, now + 0.52);
      noise.connect(filter); filter.connect(g); g.connect(master);
      noise.start(now);
    } else if (transType === 'tapestop') {
      // ⚡ Analog Tape Stop / Braking Motor
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.42);
      g.gain.setValueAtTime(0.85, now);
      g.gain.exponentialRampToValueAtTime(0.01, now + 0.42);
      osc.connect(g); g.connect(master);
      osc.start(now);
      osc.stop(now + 0.45);
    } else if (transType === 'whoosh') {
      // 💨 Cinematic Air Whoosh & 808 Sub Drop
      const bufSize = Math.floor(ctx.sampleRate * 0.45);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(260, now);
      filter.frequency.exponentialRampToValueAtTime(3400, now + 0.22);
      filter.frequency.exponentialRampToValueAtTime(280, now + 0.44);
      filter.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.85, now);
      g.gain.exponentialRampToValueAtTime(0.01, now + 0.44);
      noise.connect(filter); filter.connect(g); g.connect(master);
      noise.start(now);

      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(120, now + 0.26);
      sub.frequency.exponentialRampToValueAtTime(45, now + 0.46);
      subG.gain.setValueAtTime(0.9, now + 0.26);
      subG.gain.exponentialRampToValueAtTime(0.01, now + 0.46);
      sub.connect(subG); subG.connect(master);
      sub.start(now + 0.26);
      sub.stop(now + 0.48);
    }
    setTimeout(() => { if (ctx.state !== 'closed') ctx.close().catch(() => {}); }, 1600);
  } catch (err) {
    console.warn('CapCut transition sound error', err);
  }
};

const executeVibeTransition = async (newTrack, transitionType = 'crossfade') => {
  isTransitioningVibe.value = true;
  transitionFxClass.value = `fx-${transitionType}`;
  setTimeout(() => {
    isTransitioningVibe.value = false;
    transitionFxClass.value = '';
  }, 750);

  if (transitionType === 'crossfade') {
    // Fade out old track over 450ms
    if (vibeGainNode && vibeAudioCtx) {
      const now = vibeAudioCtx.currentTime;
      vibeGainNode.gain.setValueAtTime(vibeVolume.value, now);
      vibeGainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    }
    if (vibeAudioEl) {
      let v = vibeVolume.value;
      const step = v / 8;
      const fi = setInterval(() => {
        v -= step;
        if (v <= 0.02) {
          clearInterval(fi);
          if (vibeAudioEl) { vibeAudioEl.pause(); }
        } else if (vibeAudioEl) {
          vibeAudioEl.volume = v;
        }
      }, 55);
    }
    setTimeout(async () => {
      if (newTrack.isCustom) {
        await playCustomAudio(newTrack);
      } else {
        startProceduralVibe(newTrack.id);
      }
    }, 380);
  } else {
    // SFX transition: Vinyl Scratch, Underwater, Tape Stop, Whoosh
    playTransitionSound(transitionType, 1.0);

    // Mute outgoing track quickly
    if (vibeGainNode && vibeAudioCtx) {
      vibeGainNode.gain.setValueAtTime(0.001, vibeAudioCtx.currentTime);
    }
    if (vibeAudioEl) {
      try { vibeAudioEl.pause(); } catch(_) {}
    }

    const dropDelay = transitionType === 'scratch' ? 380 :
                      transitionType === 'sweep' ? 360 :
                      transitionType === 'tapestop' ? 420 : 320;

    setTimeout(async () => {
      if (newTrack.isCustom) {
        await playCustomAudio(newTrack);
      } else {
        startProceduralVibe(newTrack.id);
      }
    }, dropDelay);
  }
};

const vibeTracks = [
  { id: 'lofi', name: 'Chill Lofi Chords', desc: 'Warm jazz rhodes chords & study vibes', icon: '☕' },
  { id: 'rain', name: 'Cozy Rain & Cafe', desc: 'Soft soothing rain on window', icon: '🌧️' },
  { id: 'space', name: 'Deep Space Drone', desc: '432Hz deep focus alpha waves', icon: '🌌' },
  { id: 'synth', name: 'Sunrise Synthwave', desc: 'Retro chill analog ambient chords', icon: '🌅' }
];

const allVibeTracks = computed(() => {
  return [...customVibeTracks.value, ...vibeTracks];
});

const currentVibe = ref(vibeTracks[0]);

let vibeAudioCtx = null;
let vibeGainNode = null;
let vibeNodes = [];
let vibeInterval = null;
let vibeAudioEl = null;

const stopProceduralVibe = () => {
  if (vibeInterval) { clearInterval(vibeInterval); vibeInterval = null; }
  vibeNodes.forEach(n => {
    try { if (n.stop) n.stop(); n.disconnect(); } catch (_) {}
  });
  vibeNodes = [];
  if (vibeAudioCtx && vibeAudioCtx.state !== 'closed') {
    try { vibeAudioCtx.close(); } catch (_) {}
    vibeAudioCtx = null;
  }
  if (vibeAudioEl) {
    try {
      vibeAudioEl.pause();
      vibeAudioEl.currentTime = 0;
    } catch (_) {}
  }
  isVibePlaying.value = false;
};

const playCustomAudio = async (track) => {
  stopProceduralVibe();
  if (!vibeAudioEl) {
    vibeAudioEl = new Audio();
    vibeAudioEl.loop = true;
  }
  const rawSrc = track.remoteUrl || track.url;
  const fullSrc = rawSrc.startsWith('http') || rawSrc.startsWith('blob:') ? rawSrc : `${API_URL}${rawSrc}`;
  vibeAudioEl.src = fullSrc;
  vibeAudioEl.volume = vibeVolume.value;
  try {
    await vibeAudioEl.play();
    isVibePlaying.value = true;
  } catch (err) {
    console.warn('Custom beat audio play error', err);
  }
};

const startProceduralVibe = (trackId) => {
  stopProceduralVibe();
  try {
    vibeAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (vibeAudioCtx.state === 'suspended') {
      vibeAudioCtx.resume().catch(() => {});
    }
    vibeGainNode = vibeAudioCtx.createGain();
    vibeGainNode.gain.value = vibeVolume.value;
    vibeGainNode.connect(vibeAudioCtx.destination);

    // Route ambient music into composite recording if recording is active
    if (compAudioCtx && compDest) {
      try {
        const streamDest = vibeAudioCtx.createMediaStreamDestination();
        vibeGainNode.connect(streamDest);
        mixStreamIntoRecording(streamDest.stream);
      } catch (_) {}
    }

    if (trackId === 'rain') {
      const bufferSize = vibeAudioCtx.sampleRate * 2;
      const buffer = vibeAudioCtx.createBuffer(1, bufferSize, vibeAudioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + (0.02 * white)) / 1.02;
        lastOut = data[i];
        data[i] *= 3.5;
      }
      const noise = vibeAudioCtx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const filter = vibeAudioCtx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 850;
      noise.connect(filter); filter.connect(vibeGainNode);
      noise.start();
      vibeNodes.push(noise, filter);
    } else if (trackId === 'space') {
      const freqs = [108, 216, 432, 648];
      freqs.forEach(f => {
        const osc = vibeAudioCtx.createOscillator();
        const g = vibeAudioCtx.createGain();
        osc.type = 'sine'; osc.frequency.value = f;
        g.gain.value = 0.12 / (f / 100);
        osc.connect(g); g.connect(vibeGainNode);
        osc.start();
        vibeNodes.push(osc, g);
      });
    } else {
      const chords = [
        [311.13, 392.00, 466.16, 587.33], // Ebmaj7
        [261.63, 311.13, 392.00, 466.16], // Cm7
        [349.23, 415.30, 523.25, 622.25], // Fm7
        [233.08, 293.66, 349.23, 415.30]  // Bb7
      ];
      let chordIdx = 0;
      const playChord = () => {
        if (!vibeAudioCtx || vibeAudioCtx.state === 'closed') return;
        const now = vibeAudioCtx.currentTime;
        const currentChord = chords[chordIdx % chords.length];
        chordIdx++;
        currentChord.forEach((f) => {
          const osc = vibeAudioCtx.createOscillator();
          const g = vibeAudioCtx.createGain();
          const filter = vibeAudioCtx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(600, now);
          filter.frequency.exponentialRampToValueAtTime(350, now + 3.8);

          osc.type = trackId === 'synth' ? 'sawtooth' : 'triangle';
          osc.frequency.setValueAtTime(f, now);
          g.gain.setValueAtTime(0.08, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 3.8);

          osc.connect(filter); filter.connect(g); g.connect(vibeGainNode);
          osc.start(now); osc.stop(now + 3.9);
        });
      };
      playChord();
      vibeInterval = setInterval(playChord, 4000);
    }
    isVibePlaying.value = true;
  } catch (err) {
    console.warn('Lofi audio synthesis failed', err);
  }
};

const triggerCustomBeatSelect = () => {
  if (customBeatInput.value) {
    customBeatInput.value.value = '';
    customBeatInput.value.click();
  }
};

const handleCustomBeatUpload = async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  const rawTitle = file.name.replace(/\.[^/.]+$/, '').trim() || 'Custom Beat';
  const localUrl = URL.createObjectURL(file);
  const trackId = `custom_${Date.now()}`;

  const newTrack = {
    id: trackId,
    name: rawTitle,
    desc: 'Uploaded custom beat',
    icon: '🎵',
    isCustom: true,
    isRemote: false,
    url: localUrl,
    remoteUrl: null,
    file: file
  };

  customVibeTracks.value.unshift(newTrack);
  currentVibe.value = newTrack;
  await playCustomAudio(newTrack);
  showNetToast(`🎵 Uploaded: ${rawTitle}`);

  if (broadcastVibeToRoom.value) {
    await uploadAndBroadcastBeat(newTrack);
  }
};

const uploadAndBroadcastBeat = async (track) => {
  if (!track || !track.file || track.remoteUrl) {
    syncVibeWithRoom();
    return;
  }
  try {
    isUploadingBeat.value = true;
    const formData = new FormData();
    formData.append('audio', track.file);
    const spaceId = props.space?.id || 0;
    const res = await axios.post(`${API_URL}/api/audio-spaces/${spaceId}/upload-beat`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    if (res.data?.success && res.data?.url) {
      track.remoteUrl = res.data.url;
      syncVibeWithRoom();
      showNetToast('📡 Beat synced with room participants');
    }
  } catch (err) {
    console.warn('Failed to upload beat to server:', err);
    showNetToast('⚠️ Local audio playing (Room sync failed)');
  } finally {
    isUploadingBeat.value = false;
  }
};

const removeCustomTrack = (id) => {
  if (currentVibe.value?.id === id) {
    stopProceduralVibe();
    currentVibe.value = vibeTracks[0];
  }
  customVibeTracks.value = customVibeTracks.value.filter(t => t.id !== id);
};

const toggleVibePlay = () => {
  if (isVibePlaying.value) {
    stopProceduralVibe();
  } else {
    if (currentVibe.value?.isCustom) {
      playCustomAudio(currentVibe.value);
    } else {
      startProceduralVibe(currentVibe.value.id);
    }
  }
  if (broadcastVibeToRoom.value) syncVibeWithRoom();
};

const selectVibeTrack = async (track) => {
  const isDifferentTrack = currentVibe.value?.id !== track.id;
  currentVibe.value = track;

  if (isVibePlaying.value) {
    if (isDifferentTrack) {
      await executeVibeTransition(track, selectedTransition.value);
    } else {
      stopProceduralVibe();
    }
  } else {
    // Start playing the clicked track with the chosen sound transition
    if (selectedTransition.value !== 'crossfade') {
      playTransitionSound(selectedTransition.value, 1.0);
      isTransitioningVibe.value = true;
      transitionFxClass.value = `fx-${selectedTransition.value}`;
      setTimeout(() => {
        isTransitioningVibe.value = false;
        transitionFxClass.value = '';
      }, 750);

      const dropDelay = selectedTransition.value === 'scratch' ? 380 :
                        selectedTransition.value === 'sweep' ? 360 :
                        selectedTransition.value === 'tapestop' ? 420 : 320;
      setTimeout(async () => {
        if (track.isCustom) {
          await playCustomAudio(track);
        } else {
          startProceduralVibe(track.id);
        }
      }, dropDelay);
    } else {
      if (track.isCustom) {
        await playCustomAudio(track);
      } else {
        startProceduralVibe(track.id);
      }
    }
  }

  if (broadcastVibeToRoom.value) syncVibeWithRoom();
};

const updateVibeVolume = () => {
  if (vibeGainNode && vibeAudioCtx) {
    vibeGainNode.gain.setValueAtTime(vibeVolume.value, vibeAudioCtx.currentTime);
  }
  if (vibeAudioEl) {
    vibeAudioEl.volume = vibeVolume.value;
  }
};

const syncVibeWithRoom = async () => {
  if (!broadcastVibeToRoom.value) return;

  if (currentVibe.value?.isCustom && !currentVibe.value?.remoteUrl && currentVibe.value?.file) {
    await uploadAndBroadcastBeat(currentVibe.value);
    return;
  }

  meshSend('all', 'vibe_sync', {
    trackId: currentVibe.value.id,
    isCustom: !!currentVibe.value.isCustom,
    trackUrl: currentVibe.value.remoteUrl || null,
    name: currentVibe.value.name,
    transition: selectedTransition.value,
    playing: isVibePlaying.value
  });
};

const handleRemoteVibeSync = async (payload) => {
  if (payload.isCustom && payload.trackUrl) {
    let found = customVibeTracks.value.find(t => t.id === payload.trackId || t.remoteUrl === payload.trackUrl);
    if (!found) {
      found = {
        id: payload.trackId,
        name: payload.name || 'Shared Beat',
        desc: 'Shared by room participant',
        icon: '🎵',
        isCustom: true,
        isRemote: true,
        remoteUrl: payload.trackUrl,
        url: payload.trackUrl
      };
      customVibeTracks.value.unshift(found);
    }
    const wasPlaying = isVibePlaying.value;
    currentVibe.value = found;
    if (payload.playing) {
      if (wasPlaying && payload.transition) {
        await executeVibeTransition(found, payload.transition);
      } else if (!wasPlaying) {
        playCustomAudio(found);
      }
      showNetToast(`🎧 Playing shared beat: ${found.name}`);
    } else if (!payload.playing && isVibePlaying.value) {
      stopProceduralVibe();
    }
    return;
  }

  const found = vibeTracks.find(t => t.id === payload.trackId);
  if (found) {
    const wasPlaying = isVibePlaying.value;
    currentVibe.value = found;
    if (payload.playing) {
      if (wasPlaying && payload.transition) {
        await executeVibeTransition(found, payload.transition);
      } else if (!wasPlaying) {
        startProceduralVibe(payload.trackId);
      }
      showNetToast(`🎧 Focus Lounge: ${found.name}`);
    } else if (!payload.playing && isVibePlaying.value) {
      stopProceduralVibe();
    }
  }
};

// ── Screen Graffiti & Ephemeral Laser Pointer ──────────────────────────────
const isGraffitiActive = ref(false);
const graffitiTool = ref('laser'); // 'laser' | 'doodle'
const graffitiContainer = ref(null);
const graffitiCanvas = ref(null);

const graffitiColors = [
  { name: 'Neon Cyan', value: '#00f5d4' },
  { name: 'Hot Pink', value: '#f72585' },
  { name: 'Electric Yellow', value: '#fee440' },
  { name: 'Acid Green', value: '#70e000' }
];
const activeGraffitiColor = ref(graffitiColors[0].value);

const localLaser = ref(null);
const remoteLasers = reactive({});
const doodleStrokes = reactive([]);
let graffitiRaf = null;
let isDrawingDoodle = false;
let currentStrokeId = null;
let lastLaserBroadcast = 0;

const activeLaserPointers = computed(() => {
  const list = Object.values(remoteLasers).filter(l => l.active);
  if (localLaser.value && localLaser.value.active) {
    list.push(localLaser.value);
  }
  return list;
});

const syncCanvasSize = () => {
  const container = graffitiContainer.value;
  const canvas = graffitiCanvas.value;
  if (!container || !canvas) return;
  const rect = container.getBoundingClientRect();
  canvas.width = Math.floor(rect.width) || 300;
  canvas.height = Math.floor(rect.height) || 150;
};

const renderGraffiti = () => {
  const canvas = graffitiCanvas.value;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const now = Date.now();
  const LIFETIME = 3500; // 3.5s dissolve

  for (let i = doodleStrokes.length - 1; i >= 0; i--) {
    const s = doodleStrokes[i];
    const age = now - s.createdAt;
    if (age >= LIFETIME) {
      doodleStrokes.splice(i, 1);
      continue;
    }

    const opacity = Math.max(0, 1 - (age / LIFETIME));
    if (!s.points || s.points.length < 2) continue;

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowBlur = 12;
    ctx.shadowColor = s.color;

    ctx.beginPath();
    ctx.moveTo(s.points[0].x * w, s.points[0].y * h);
    for (let j = 1; j < s.points.length; j++) {
      ctx.lineTo(s.points[j].x * w, s.points[j].y * h);
    }
    ctx.stroke();
    ctx.restore();
  }

  graffitiRaf = requestAnimationFrame(renderGraffiti);
};

const toggleGraffitiMode = () => {
  isGraffitiActive.value = !isGraffitiActive.value;
  if (isGraffitiActive.value) {
    nextTick(() => {
      syncCanvasSize();
      if (!graffitiRaf) renderGraffiti();
    });
    showNetToast(`✏️ Screen Graffiti & Laser turned ON`);
  } else {
    handleGraffitiPointerUp();
    showNetToast(`Screen Graffiti turned OFF`);
  }
};

const clearGraffitiCanvas = (broadcast = true) => {
  doodleStrokes.length = 0;
  if (broadcast) {
    meshSend('all', 'graffiti_clear', {});
    showNetToast('🧹 Doodles cleared');
  }
};

const handleGraffitiPointerDown = (e) => {
  if (!isGraffitiActive.value) return;
  const rect = graffitiContainer.value?.getBoundingClientRect();
  if (!rect || rect.width === 0 || rect.height === 0) return;
  const nx = (e.clientX - rect.left) / rect.width;
  const ny = (e.clientY - rect.top) / rect.height;

  if (graffitiTool.value === 'laser') {
    localLaser.value = {
      id: 'local_laser',
      x: nx,
      y: ny,
      color: activeGraffitiColor.value,
      name: props.currentUser?.username || 'You',
      active: true
    };
    meshSend('all', 'graffiti_laser', {
      x: nx,
      y: ny,
      color: activeGraffitiColor.value,
      name: props.currentUser?.username || 'You',
      active: true
    });
  } else if (graffitiTool.value === 'doodle') {
    isDrawingDoodle = true;
    currentStrokeId = `s_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    doodleStrokes.push({
      id: currentStrokeId,
      color: activeGraffitiColor.value,
      points: [{ x: nx, y: ny }],
      createdAt: Date.now()
    });
    meshSend('all', 'graffiti_stroke', {
      type: 'start',
      strokeId: currentStrokeId,
      color: activeGraffitiColor.value,
      point: { x: nx, y: ny }
    });
  }
};

const handleGraffitiPointerMove = (e) => {
  if (!isGraffitiActive.value) return;
  const rect = graffitiContainer.value?.getBoundingClientRect();
  if (!rect || rect.width === 0 || rect.height === 0) return;
  const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
  const now = Date.now();

  if (graffitiTool.value === 'laser' && localLaser.value?.active) {
    localLaser.value.x = nx;
    localLaser.value.y = ny;
    if (now - lastLaserBroadcast > 40) {
      lastLaserBroadcast = now;
      meshSend('all', 'graffiti_laser', {
        x: nx,
        y: ny,
        color: activeGraffitiColor.value,
        name: props.currentUser?.username || 'You',
        active: true
      });
    }
  } else if (graffitiTool.value === 'doodle' && isDrawingDoodle && currentStrokeId) {
    const stroke = doodleStrokes.find(s => s.id === currentStrokeId);
    if (stroke) {
      stroke.points.push({ x: nx, y: ny });
      if (now - lastLaserBroadcast > 35) {
        lastLaserBroadcast = now;
        meshSend('all', 'graffiti_stroke', {
          type: 'chunk',
          strokeId: currentStrokeId,
          color: activeGraffitiColor.value,
          point: { x: nx, y: ny }
        });
      }
    }
  }
};

const handleGraffitiPointerUp = () => {
  if (graffitiTool.value === 'laser' && localLaser.value?.active) {
    localLaser.value.active = false;
    meshSend('all', 'graffiti_laser', { active: false });
  } else if (graffitiTool.value === 'doodle' && isDrawingDoodle) {
    isDrawingDoodle = false;
    currentStrokeId = null;
  }
};

const handleGraffitiPointerLeave = () => {
  handleGraffitiPointerUp();
};

const handleRemoteLaser = (fromId, payload) => {
  if (!payload.active) {
    if (remoteLasers[fromId]) {
      remoteLasers[fromId].active = false;
      setTimeout(() => { delete remoteLasers[fromId]; }, 350);
    }
  } else {
    remoteLasers[fromId] = {
      id: fromId,
      x: payload.x,
      y: payload.y,
      color: payload.color || '#ff0055',
      name: payload.name || 'Participant',
      active: true,
      lastSeen: Date.now()
    };
  }
};

const handleRemoteStroke = (payload) => {
  if (payload.type === 'start') {
    doodleStrokes.push({
      id: payload.strokeId,
      color: payload.color || '#00f5d4',
      points: [payload.point],
      createdAt: Date.now()
    });
  } else if (payload.type === 'chunk') {
    const found = doodleStrokes.find(s => s.id === payload.strokeId);
    if (found) {
      found.points.push(payload.point);
    } else {
      doodleStrokes.push({
        id: payload.strokeId,
        color: payload.color || '#00f5d4',
        points: [payload.point],
        createdAt: Date.now()
      });
    }
  }
};

// ── Feature 7: Spin the Wheel & Speaker Roulette Engine ───────────────────
const showSpeakerRoulette = ref(false);
const rouletteMode = ref('speakers'); // 'speakers' | 'icebreakers' | 'custom'
const isWheelSpinning = ref(false);
const rouletteWinnerResult = ref('');
const hasLandedWinner = ref(false);
const customWheelInput = ref('Feature Launch, Bug Bash, Design Sprint, Pizza Party');
const customWheelItems = ref(['Feature Launch', 'Bug Bash', 'Design Sprint', 'Pizza Party']);
const rouletteCanvasRef = ref(null);

let wheelCurrentAngle = 0; // in radians
let wheelAnimFrame = null;
let lastTickSector = -1;

const icebreakerPrompts = [
  '📸 Show recent photo',
  '🍕 Pineapple on pizza?',
  '🎵 Song on repeat now',
  '🧢 Rate your outfit (1-10)',
  '💀 Biggest fail this week',
  '☕ Coffee or energy drink?',
  '👑 Room shoutout',
  '🙈 Most unhinged open tab'
];

const wheelColors = [
  '#ec4899', '#8b5cf6', '#3b82f6', '#10b981', 
  '#f59e0b', '#06b6d4', '#f97316', '#6366f1'
];

const currentWheelItems = computed(() => {
  if (rouletteMode.value === 'speakers') {
    const list = [
      props.currentUser?.first_name || props.currentUser?.username || 'You',
      ...remoteParticipants.value.map(p => p.first_name || p.username || `User ${p.id}`)
    ];
    if (list.length === 1) list.push('Guest 1', 'Guest 2');
    return list;
  } else if (rouletteMode.value === 'icebreakers') {
    return icebreakerPrompts;
  } else {
    return customWheelItems.value.length >= 2 ? customWheelItems.value : ['Option A', 'Option B'];
  }
});

const openRouletteModal = () => {
  showSpeakerRoulette.value = true;
  nextTick(() => {
    drawRouletteWheel(wheelCurrentAngle);
  });
};

const setRouletteMode = (mode) => {
  if (isWheelSpinning.value) return;
  rouletteMode.value = mode;
  rouletteWinnerResult.value = '';
  hasLandedWinner.value = false;
  nextTick(() => {
    drawRouletteWheel(wheelCurrentAngle);
  });
};

const updateCustomWheel = () => {
  if (!customWheelInput.value.trim()) return;
  const items = customWheelInput.value.split(',').map(s => s.trim()).filter(Boolean);
  if (items.length >= 2) {
    customWheelItems.value = items;
    nextTick(() => drawRouletteWheel(wheelCurrentAngle));
  }
};

const playSynthesizedTick = () => {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(800 + Math.random() * 200, ctx.currentTime);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.045);
    setTimeout(() => { try { ctx.close(); } catch(_) {} }, 100);
  } catch (_) {}
};

const drawRouletteWheel = (angle) => {
  const canvas = rouletteCanvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  const cx = width / 2;
  const cy = height / 2;
  const radius = cx - 12;

  ctx.clearRect(0, 0, width, height);

  const items = currentWheelItems.value;
  const numSlices = items.length;
  const sliceAngle = (2 * Math.PI) / numSlices;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  for (let i = 0; i < numSlices; i++) {
    const startA = i * sliceAngle;
    const endA = startA + sliceAngle;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, startA, endA);
    ctx.closePath();

    ctx.fillStyle = wheelColors[i % wheelColors.length];
    ctx.fill();

    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0d1117';
    ctx.stroke();

    ctx.save();
    ctx.rotate(startA + sliceAngle / 2);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 4;

    const rawText = items[i];
    const text = rawText.length > 14 ? rawText.substring(0, 13) + '…' : rawText;
    ctx.fillText(text, radius - 16, 4);
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 2 * Math.PI);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#30363d';
  ctx.stroke();

  ctx.restore();
};

const spinTheWheel = (targetIndexOverride = null, durationOverride = null) => {
  if (isWheelSpinning.value) return;
  const items = currentWheelItems.value;
  if (items.length < 2) return;

  isWheelSpinning.value = true;
  rouletteWinnerResult.value = '';
  hasLandedWinner.value = false;

  const numSlices = items.length;
  const sliceAngle = (2 * Math.PI) / numSlices;

  const targetIndex = targetIndexOverride !== null 
    ? targetIndexOverride 
    : Math.floor(Math.random() * numSlices);

  const fullSpins = 5 + Math.floor(Math.random() * 2);
  const targetSectorCenter = (targetIndex + 0.5) * sliceAngle;
  const desiredNormalizedAngle = (3 * Math.PI / 2 - targetSectorCenter) % (2 * Math.PI);
  const startAngle = wheelCurrentAngle % (2 * Math.PI);
  let delta = desiredNormalizedAngle - startAngle;
  while (delta < 0) delta += 2 * Math.PI;
  const totalAngleDelta = fullSpins * 2 * Math.PI + delta;

  const startTime = performance.now();
  const spinDuration = durationOverride || 4200;

  if (targetIndexOverride === null) {
    meshSend('all', 'wheel_spin', {
      mode: rouletteMode.value,
      targetIndex: targetIndex,
      winnerText: items[targetIndex],
      duration: spinDuration,
      spunBy: props.currentUser?.username || 'Attendee'
    });
  }

  const animate = (now) => {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / spinDuration, 1);
    const easeOut = 1 - Math.pow(1 - progress, 3);
    const currentAngle = startAngle + totalAngleDelta * easeOut;
    wheelCurrentAngle = currentAngle;

    const currentSector = Math.floor((currentAngle / sliceAngle)) % numSlices;
    if (currentSector !== lastTickSector) {
      lastTickSector = currentSector;
      playSynthesizedTick();
    }

    drawRouletteWheel(currentAngle);

    if (progress < 1) {
      wheelAnimFrame = requestAnimationFrame(animate);
    } else {
      isWheelSpinning.value = false;
      hasLandedWinner.value = true;
      rouletteWinnerResult.value = items[targetIndex];
      playSynthesizedSound('victory', 0.5);
      triggerConfettiParticles();
    }
  };

  wheelAnimFrame = requestAnimationFrame(animate);
};

const handleRemoteWheelSpin = (payload) => {
  if (!payload) return;
  showSpeakerRoulette.value = true;
  if (payload.mode && ['speakers', 'icebreakers', 'custom'].includes(payload.mode)) {
    rouletteMode.value = payload.mode;
  }
  nextTick(() => {
    drawRouletteWheel(wheelCurrentAngle);
    spinTheWheel(payload.targetIndex, payload.duration || 4200);
  });
};

const pickRandomSpeaker = () => {
  openRouletteModal();
  setRouletteMode('speakers');
  setTimeout(() => spinTheWheel(), 350);
};

const handleRemoteSpeakerPick = (payload) => {
  if (payload && payload.name) {
    showSpeakerRoulette.value = true;
    rouletteWinnerResult.value = payload.name;
    hasLandedWinner.value = true;
    playSynthesizedSound('victory', 0.4);
  }
};

const triggerConfettiParticles = () => {
  const canvas = rouletteCanvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;

  const confetti = Array.from({ length: 45 }, () => ({
    x: cx,
    y: cy,
    vx: (Math.random() - 0.5) * 14,
    vy: (Math.random() - 0.5) * 14 - 3,
    color: wheelColors[Math.floor(Math.random() * wheelColors.length)],
    size: Math.random() * 6 + 4,
    alpha: 1
  }));

  let frameCount = 0;
  const runConfetti = () => {
    drawRouletteWheel(wheelCurrentAngle);
    confetti.forEach(c => {
      c.x += c.vx;
      c.y += c.vy;
      c.vy += 0.35;
      c.alpha -= 0.022;
      if (c.alpha > 0) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, c.alpha);
        ctx.fillStyle = c.color;
        ctx.fillRect(c.x, c.y, c.size, c.size);
        ctx.restore();
      }
    });
    frameCount++;
    if (frameCount < 50) {
      requestAnimationFrame(runConfetti);
    } else {
      drawRouletteWheel(wheelCurrentAngle);
    }
  };
  requestAnimationFrame(runConfetti);
};

const applyPollPreset = (type) => {
  if (type === 'yes_no') {
    pollQuestion.value = 'Quick vote: Do you agree with this approach?';
    pollOptions.value = ['👍 Yes, sounds great!', '👎 No, let’s rethink'];
  } else if (type === 'ship_fix') {
    pollQuestion.value = 'Ready check: Ship to production or polish further?';
    pollOptions.value = ['🚀 Ship it now!', '🛠️ Needs polish & tests'];
  } else if (type === 'hot_cold') {
    pollQuestion.value = 'Vibe check on this idea:';
    pollOptions.value = ['🔥 Absolute fire', '❄️ Not feeling it'];
  } else if (type === 'abc') {
    pollQuestion.value = 'Which option works best for everyone?';
    pollOptions.value = ['Option A', 'Option B', 'Option C'];
  }
};

// ── "Clip That! ✂️" Viral Highlight Engine ────────────────────────────────
const showClipModal = ref(false);
const isClippingInProgress = ref(false);
const clipCountdown = ref(15);
const clipTotalSeconds = ref(15);
const capturedClipBlob = ref(null);
const capturedClipUrl = ref('');
const clipCaption = ref('');
const isPostingClip = ref(false);

let liveClipRecorder = null;
let liveClipChunks = [];
let liveClipTimer = null;

const openClipModal = () => {
  showClipModal.value = true;
  if (!capturedClipUrl.value) {
    clipCaption.value = `Viral moment from "${props.space?.title || 'NexRooms'}" ✂️🔥 #NexRooms`;
  }
};

const getActiveRecordingStream = () => {
  if (localScreenStream.value) return localScreenStream.value;
  for (const p of remoteParticipants.value) {
    if (isRemoteScreenActive(p.id) && remoteScreenStreams[p.id]) {
      return remoteScreenStreams[p.id];
    }
  }
  if (compCanvas) {
    try {
      const vStream = compCanvas.captureStream(25);
      if (compDest && compDest.stream) {
        compDest.stream.getAudioTracks().forEach(t => vStream.addTrack(t));
      }
      return vStream;
    } catch (_) {}
  }
  if (localStream.value) return localStream.value;
  return null;
};

const startLiveClipRecording = (seconds = 15) => {
  const stream = getActiveRecordingStream();
  if (!stream) {
    showNetToast('⚠️ No active video/audio stream available to clip');
    return;
  }

  try {
    liveClipChunks = [];
    clipTotalSeconds.value = seconds;
    clipCountdown.value = seconds;
    isClippingInProgress.value = true;

    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : 'video/webm';

    liveClipRecorder = new MediaRecorder(stream, { mimeType: mime });
    liveClipRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) liveClipChunks.push(e.data);
    };

    liveClipRecorder.onstop = () => {
      if (liveClipChunks.length > 0) {
        capturedClipBlob.value = new Blob(liveClipChunks, { type: 'video/webm' });
        capturedClipUrl.value = URL.createObjectURL(capturedClipBlob.value);
        playSynthesizedSound('applause', 0.4);
        showNetToast('✂️ Clip captured! Ready to preview & share.');
      }
      isClippingInProgress.value = false;
    };

    liveClipRecorder.start(100);

    liveClipTimer = setInterval(() => {
      clipCountdown.value--;
      if (clipCountdown.value <= 0) {
        finishClipRecording();
      }
    }, 1000);
  } catch (err) {
    console.error('Failed to start live clip:', err);
    showNetToast('Could not start clip recording');
    isClippingInProgress.value = false;
  }
};

const finishClipRecording = () => {
  if (liveClipTimer) {
    clearInterval(liveClipTimer);
    liveClipTimer = null;
  }
  if (liveClipRecorder && liveClipRecorder.state !== 'inactive') {
    try { liveClipRecorder.stop(); } catch (_) {}
  }
};

const downloadCapturedClip = () => {
  if (!capturedClipUrl.value) return;
  const a = document.createElement('a');
  a.href = capturedClipUrl.value;
  a.download = `clip_${props.space?.id || 'room'}_${Date.now()}.webm`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  showNetToast('📥 Clip downloaded to your device!');
};

const postClipToFeed = async () => {
  if (!capturedClipBlob.value || !props.currentUser) return;
  try {
    isPostingClip.value = true;
    const fd = new FormData();
    fd.append('user_id', props.currentUser.id);
    fd.append('content', clipCaption.value || `Meeting highlight from ${props.space?.title || 'NexRooms'} ✂️`);
    fd.append('is_anonymous', '0');
    
    const clipFile = new File([capturedClipBlob.value], `highlight_${Date.now()}.webm`, { type: 'video/webm' });
    fd.append('media_files', clipFile);

    const res = await axios.post(`${API_URL}/api/posts`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });

    if (res.data?.success) {
      showNetToast('🚀 Clip posted to your NexFi Timeline!');
      playSynthesizedSound('victory', 0.5);
      showClipModal.value = false;
    } else {
      showNetToast('Clip shared successfully');
      showClipModal.value = false;
    }
  } catch (err) {
    console.warn('Post clip error:', err);
    showNetToast('📥 Clip saved! (Timeline upload failed)');
  } finally {
    isPostingClip.value = false;
  }
};

const resetClipState = () => {
  if (liveClipTimer) clearInterval(liveClipTimer);
  if (liveClipRecorder && liveClipRecorder.state !== 'inactive') {
    try { liveClipRecorder.stop(); } catch (_) {}
  }
  capturedClipBlob.value = null;
  if (capturedClipUrl.value) {
    try { URL.revokeObjectURL(capturedClipUrl.value); } catch(_) {}
    capturedClipUrl.value = '';
  }
  isClippingInProgress.value = false;
  clipCountdown.value = 15;
};

const saveClip = () => {
  openClipModal();
};

// ── Live Collaborative Notes & AI TL;DR ────────────────────────────────────
const meetingNotes = ref('');
const notesSynced = ref(false);
const copyStatus = ref('');
const isGeneratingTldr = ref(false);
const hasGeneratedTldr = ref(false);
const latestTldrText = ref('');
let notesTimer = null;

const generateAiTldr = async () => {
  try {
    isGeneratingTldr.value = true;
    const participantsList = [
      props.currentUser?.username || 'You',
      ...remoteParticipants.value.map(p => p.username || p.first_name || `User ${p.id}`)
    ];
    
    const res = await axios.post(`${API_URL}/api/audio-spaces/${props.space.id}/ai-summary`, {
      notes: meetingNotes.value,
      chat_messages: chatMessages.value,
      title: props.space?.title || 'NexRooms Meeting',
      participants: participantsList
    });

    if (res.data?.success && res.data?.summary) {
      latestTldrText.value = res.data.summary;
      hasGeneratedTldr.value = true;
      
      const divider = meetingNotes.value.trim() ? '\n\n---\n' : '';
      meetingNotes.value = meetingNotes.value + divider + res.data.summary;
      onNotesInput();
      showNetToast('✨ AI TL;DR generated and synced with notes!');
      playSynthesizedSound('victory', 0.35);
    } else {
      showNetToast(res.data?.message || 'Could not generate AI summary');
    }
  } catch (err) {
    console.warn('AI summary error:', err);
    showNetToast(err?.response?.data?.message || 'Failed to generate AI TL;DR');
  } finally {
    isGeneratingTldr.value = false;
  }
};

const postTldrToChat = () => {
  if (!latestTldrText.value) return;
  const msgText = `🤖 AI TL;DR Summary:\n${latestTldrText.value}`;
  sendChatMessage(msgText);
  showNetToast('📢 AI TL;DR posted to In-call Chat');
};

const onNotesInput = () => {
  if (notesTimer) clearTimeout(notesTimer);
  notesTimer = setTimeout(() => {
    meshSend('all', 'notes_update', { text: meetingNotes.value });
  }, 350);
};

const copyNotes = async () => {
  try {
    await navigator.clipboard.writeText(meetingNotes.value);
    copyStatus.value = 'Copied! ✓';
    setTimeout(() => { copyStatus.value = ''; }, 2000);
    showNetToast('📋 Notes copied to clipboard!');
  } catch (_) {
    showNetToast('Could not copy notes');
  }
};

const clearNotes = () => {
  if (confirm('Clear all shared notes for this room?')) {
    meetingNotes.value = '';
    meshSend('all', 'notes_update', { text: '' });
  }
};

// ── Feature 6: "Catch Me Up" for Late Joiners ─────────────────────────────
const showCatchUpModal = ref(false);
const showLateJoinPrompt = ref(false);
const isFetchingCatchUp = ref(false);
const catchUpContent = ref('');
const catchUpPromptDismissed = ref(false);
let lateJoinTimer = null;
let lastCatchUpFetchTime = 0;

const renderCatchUpMarkdown = (text) => {
  if (!text) return '';
  let html = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  html = html.replace(/^### (.*$)/gim, '<h5 class="catchup-h3">$1</h5>');
  html = html.replace(/^## (.*$)/gim, '<h4 class="catchup-h2">$1</h4>');
  html = html.replace(/^\> (.*$)/gim, '<div class="catchup-quote">$1</div>');
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/^- \[ \] (.*$)/gim, '<div class="catchup-todo"><span class="todo-box">☐</span> $1</div>');
  html = html.replace(/^- \[x\] (.*$)/gim, '<div class="catchup-todo done"><span class="todo-box">☑</span> $1</div>');
  html = html.replace(/^[•\-\*] (.*$)/gim, '<div class="catchup-bullet"><span class="bullet-dot">•</span> $1</div>');
  html = html.replace(/\n\n/g, '<div class="catchup-gap"></div>');
  return html;
};

const checkLateJoiner = () => {
  if (isHost.value) return;
  setTimeout(() => {
    if (!props.isOpen || !roomActive.value || catchUpPromptDismissed.value) return;
    const isOngoing = (chatMessages.value.length >= 2) || (meetingNotes.value.length > 25) || (remoteParticipants.value.length >= 1) || (startTime.value && (Date.now() - startTime.value) > 90000);
    if (isOngoing) {
      showLateJoinPrompt.value = true;
      if (lateJoinTimer) clearTimeout(lateJoinTimer);
      lateJoinTimer = setTimeout(() => {
        showLateJoinPrompt.value = false;
      }, 16000);
    }
  }, 2500);
};

const dismissLateJoinPrompt = () => {
  showLateJoinPrompt.value = false;
  catchUpPromptDismissed.value = true;
  if (lateJoinTimer) clearTimeout(lateJoinTimer);
};

const openCatchUpModal = async () => {
  showCatchUpModal.value = true;
  dismissLateJoinPrompt();
  await fetchCatchUpSummary();
};

const fetchCatchUpSummary = async () => {
  if (!props.space?.id) return;
  if (catchUpContent.value && (Date.now() - lastCatchUpFetchTime < 30000)) {
    return;
  }
  isFetchingCatchUp.value = true;
  try {
    const participantsList = [
      props.currentUser?.username || 'You',
      ...remoteParticipants.value.map(p => p.username || p.first_name || `User ${p.id}`)
    ];
    const res = await axios.post(`${API_URL}/api/audio-spaces/${props.space.id}/ai-summary`, {
      notes: meetingNotes.value,
      chat_messages: chatMessages.value,
      title: props.space?.title || 'NexRooms Meeting',
      participants: participantsList,
      mode: 'catch_up'
    });
    if (res.data?.success && res.data?.summary) {
      catchUpContent.value = res.data.summary;
      lastCatchUpFetchTime = Date.now();
    } else {
      catchUpContent.value = `### ⚡ What You Missed • ${props.space?.title || 'NexRooms'}\n> Welcome to the call! You're all caught up with the conversation so far.\n\n### 👥 Active Room\n- 🎧 Current participants: ${participantsList.slice(0, 4).join(', ')}\n- 💬 Jump in whenever you're ready!`;
    }
  } catch (err) {
    console.warn('Catch-Up briefing error:', err);
    catchUpContent.value = `### ⚡ What You Missed • ${props.space?.title || 'NexRooms'}\n> Welcome to the room! You're all caught up with the conversation so far.\n\n### 👥 Active Room\n- 🎧 Current participants: ${props.currentUser?.username || 'You'}\n- 💬 Feel free to unmute or join the chat!`;
  } finally {
    isFetchingCatchUp.value = false;
  }
};

const handleJoinRequest = (e) => {
    if (String(e.detail.space_id) === String(props.space?.id)) {
        fetchPendingRequests();
    }
};

const handleJoinRequestStatus = (e) => {
    if (String(e.detail.space_id) === String(props.space?.id)) {
        if (e.detail.status === 'approved') {
            isApproved.value = true;
            syncState();
            joinRoomApi();
            joinMesh();
        } else if (e.detail.status === 'denied') {
            alert('Your request to join was denied.');
            markLeftAndLeave();
        }
    }
};

const updateTimer = () => {
   if (!startTime.value) return;
   const diff = Math.floor((Date.now() - startTime.value) / 1000);
   const m = Math.floor(diff / 60).toString().padStart(2, '0');
   const s = (diff % 60).toString().padStart(2, '0');
   formattedTime.value = `${m}:${s}`;
};

const enterRoom = async () => {
  if (!props.isOpen || !props.space || !props.currentUser || roomActive.value || enteringRoom) return;
  enteringRoom = true;
  try {
    // 1. Device check before anything room or media-related happens!
    // The user has NOT entered the room yet and is not counted as in the meeting.
    if (!prejoinDone.value) {
      const ok = await runPrejoin();
      if (!ok) {
        enteringRoom = false;
        emit('close');
        return;
      }
    }

    // 2. User clicked "Join now" - now join socket room, presence, mesh & timer!
    socketService.joinRoom(`space_${props.space.id}`, props.currentUser);
    // Personal room + presence: critical for guests (approvals, DMs) whose
    // accounts were never registered at app startup.
    socketService.registerUser(props.currentUser.id);

    startTime.value = new Date(props.space.created_at || Date.now()).getTime();
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(updateTimer, 1000);
    updateTimer();

    // Reset per-room UI
    remoteParticipants.value = [];
    chatMessages.value = [];
    unreadChatCount.value = 0;
    activeReactions.value = [];
    activeSidebar.value = null;
    breakoutInvite.value = null;
    showRoomsPanel.value = false;
    broadcastMsg.value = null;
    polls.value = [];
    showPollCreate.value = false;
    attendanceRows.value = [];
    helpBanner.value = null;
    helpSent.value = false;
    remoteRecording.value = false;
    // Fresh approval per room: a grant for one locked room must never
    // carry over into the next room.
    isApproved.value = false;

    if (props.space?.is_locked) {
    if (isHost.value) {
      fetchPendingRequests();
    } else {
      await checkMyApproval();
    }
  }

  await syncState();
  fetchBreakouts();
  fetchPolls();

  updateBreakoutCountdown();
  if (breakoutTick) clearInterval(breakoutTick);
  breakoutTick = setInterval(updateBreakoutCountdown, 1000);

  const needsApproval = props.space?.is_locked && !isHost.value && !isApproved.value;
  if (!needsApproval) {
    await joinRoomApi();
    await joinMesh();
    startBwWatch();
    if (isHost.value && isRecordEnabled.value) startRecording();
  }
  roomActive.value = true;
  if (rosterPollInterval) clearInterval(rosterPollInterval);
  rosterPollInterval = setInterval(() => {
    if (roomActive.value && props.isOpen && props.space?.id) {
      refreshRoster();
    }
  }, 3000);
  pokeControls();
  checkLateJoiner();
  } finally {
    enteringRoom = false;
  }
};

const exitRoom = () => {
  clearControlsIdle();
  showLateJoinPrompt.value = false;
  showCatchUpModal.value = false;
  catchUpPromptDismissed.value = false;
  catchUpContent.value = '';
  if (lateJoinTimer) clearTimeout(lateJoinTimer);
  if (stage.value === 'prejoin' && props.space?.id && props.currentUser?.id) {
    try {
      socketService.emit('space:lobby_leave', {
        space_id: props.space.id,
        user_id: props.currentUser.id
      });
    } catch (_) {}
  }
  rawLobbyUsers.value = [];
  dismissFloatingChat();
  if (rosterPollInterval) { clearInterval(rosterPollInterval); rosterPollInterval = null; }
  if (props.space?.id) { socketService.leaveRoom(`space_${props.space.id}`); }
  if (prejoinResolve) {
    const r = prejoinResolve;
    prejoinResolve = null;
    stage.value = 'meeting';
    r(false);
  }
  stopPrejoinPreview();
  prejoinDone.value = false;
  stopBwWatch();
  bwMode.value = 'auto';
  bwAutoOff.value = false;
  savedCamTrack = null;
  if (netToastTimer) { clearTimeout(netToastTimer); netToastTimer = null; }
  netToast.value = null;
  if (mediaRecorder.value && mediaRecorder.value.state !== 'inactive') {
    try { mediaRecorder.value.stop(); } catch (_) { /* non-fatal */ }
  }
  isRecording.value = false;
  stopComposite();
  stopProceduralVibe();
  showVibeModal.value = false;
  showSpeakerRoulette.value = false;
  leaveMesh();
  stopTracks();
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  if (breakoutTick) { clearInterval(breakoutTick); breakoutTick = null; }
  if (broadcastTimer) { clearTimeout(broadcastTimer); broadcastTimer = null; }
  roomActive.value = false;
  remoteParticipants.value = [];
  breakouts.value = [];
  breakoutMembers.value = [];
  breakoutInvite.value = null;
  breakoutLeft.value = '';
  broadcastMsg.value = null;
  polls.value = [];
  attendanceRows.value = [];
  helpBanner.value = null;
  remoteRecording.value = false;
  isApproved.value = false;
};

const markLeftAndLeave = () => {
  // Full exit: stop everything, tell the parent to close us.
  const rid = props.space?.id;
  exitRoom();
  leftRoom.value = true;
  if (rid) leaveRoomApi(rid);
  emit('leave');
};

const handleWindowUnload = () => {
  if (stage.value === 'prejoin' && props.space?.id && props.currentUser?.id) {
    try {
      socketService.emit('space:lobby_leave', {
        space_id: props.space.id,
        user_id: props.currentUser.id
      });
    } catch (_) {}
    return;
  }
  if (roomActive.value && props.space?.id && props.currentUser?.id) {
    const rid = String(props.space.parent_space_id || props.space.id);
    const uid = String(props.currentUser.id);
    try {
      meshSend('all', 'bye', {});
    } catch (_) {}
    try {
      const payload = JSON.stringify({ user_id: uid });
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon(`${API_URL}/api/audio-spaces/${rid}/leave`, blob);
    } catch (_) {}
  }
};

const handleSocketReconnected = () => {
  if (roomActive.value && props.space?.id) {
    console.log('🔄 Socket reconnected, re-syncing space roster & WebRTC peers...');
    socketService.joinRoom(`space_${props.space.id}`, props.currentUser);
    refreshRoster();
    renegotiateAll();
  }
};

onMounted(() => {
  window.addEventListener('beforeunload', handleWindowUnload);
  window.addEventListener('pagehide', handleWindowUnload);
  window.addEventListener('space:ended', handleSpaceEnded);
  window.addEventListener('space:participant_joined', handleParticipantJoined);
  window.addEventListener('space:participant_left', handleParticipantLeft);
  window.addEventListener('space:state_updated', handleStateUpdated);
  window.addEventListener('space:signal', handleSpaceSignal);
  window.addEventListener('space:breakout_assigned', handleBreakoutAssigned);
  window.addEventListener('space:breakouts_started', handleBreakoutsChanged);
  window.addEventListener('space:breakouts_updated', handleBreakoutsChanged);
  window.addEventListener('space:breakouts_ended', handleBreakoutsChanged);
  window.addEventListener('space:breakout_broadcast', handleBreakoutBroadcast);
  window.addEventListener('space:poll_updated', handlePollUpdated);
  window.addEventListener('space:help_requested', handleHelpRequested);
  window.addEventListener('space:recording', handleRecordingState);
  window.addEventListener('space:force_muted', handleForceMuted);
  window.addEventListener('space:removed', handleRemoved);
  window.addEventListener('space:chat_message', handleChatMessage);
  window.addEventListener('space:reaction', handleReaction);
  window.addEventListener('join_request', handleJoinRequest);
  window.addEventListener('join_request_status', handleJoinRequestStatus);
  window.addEventListener('socket:reconnected', handleSocketReconnected);
  window.addEventListener('space:lobby_updated', handleLobbyUpdated);

  if (props.isOpen && props.space) {
    enterRoom();
  }
});

let compCanvas = null;
let compCtx2d = null;
let compRaf = 0;
let compDrawTimer = null;
let compAudioCtx = null;
let compDest = null; // live mix bus while recording (late joiners are added as they arrive)
const remoteRecording = ref(false); // someone else (host) is recording this room

// Every live audio track is wired into the recording mix exactly once (tracked
// by track object), so late joiners, replaced mics and re-created streams are
// all picked up by the periodic sync below.
let compMixedTracks = new Set();
let compMixSyncTimer = null;
let compAnalyser = null;
let compLevelTimer = null;
let compPeakSeen = 0;

const mixStreamIntoRecording = (s) => {
  try {
    if (!compAudioCtx || !compDest || !s) return;
    s.getAudioTracks().forEach(track => {
      if (track.readyState !== 'live' || compMixedTracks.has(track)) return;
      // A single-track stream per source: robust against tracks being added
      // to / removed from the parent stream after the source was created.
      const src = compAudioCtx.createMediaStreamSource(new MediaStream([track]));
      const gain = compAudioCtx.createGain();
      gain.gain.value = 1.0;
      src.connect(gain);
      gain.connect(compDest);
      if (compAnalyser) gain.connect(compAnalyser);
      compMixedTracks.add(track);
    });
  } catch (err) { console.warn('mixStreamIntoRecording failed', err); }
};

const syncRecordingMix = () => {
  if (!compAudioCtx || !compDest) return;
  if (compAudioCtx.state === 'suspended') { try { compAudioCtx.resume(); } catch (_) { /* non-fatal */ } }
  mixStreamIntoRecording(localStream.value);
  if (screenStream) mixStreamIntoRecording(screenStream);
  Object.values(remoteMediaStreams).forEach(mixStreamIntoRecording);
  Object.values(remoteScreenStreams).forEach(mixStreamIntoRecording);
};

const startRecordingLevelWatch = () => {
  if (compLevelTimer) clearInterval(compLevelTimer);
  compPeakSeen = 0;
  let ticks = 0;
  let warned = false;
  const buf = compAnalyser ? new Uint8Array(compAnalyser.fftSize) : null;
  compLevelTimer = setInterval(() => {
    if (!compAnalyser || !buf) return;
    compAnalyser.getByteTimeDomainData(buf);
    let peak = 0;
    for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128));
    compPeakSeen = Math.max(compPeakSeen, peak);
    ticks++;
    if (ticks === 10 && compPeakSeen < 2 && !warned) {
      warned = true;
      const ctxState = compAudioCtx ? compAudioCtx.state : 'closed';
      console.warn('[recording] no audio energy captured yet. ctx:', ctxState, 'muted:', isMuted.value, 'tracks mixed:', compMixedTracks.size);
      showNetToast(isMuted.value
        ? '🎙️ Recording is silent — your mic is muted. Unmute so your voice is captured.'
        : 'Recording hears no sound yet — speak, or check your mic input device.');
    }
  }, 1000);
};

const announceRecording = (on) => {
  try {
    const sock = socketService.socket;
    if (sock && props.space && props.currentUser) {
      sock.emit('space:recording', {
        space_id: String(props.space.id),
        from_user_id: String(props.currentUser.id),
        recording: !!on
      });
    }
  } catch (_) { /* non-fatal */ }
};

const handleRecordingState = (e) => {
  const d = (e && e.detail) || {};
  if (!props.space || String(d.space_id) !== String(props.space.id)) return;
  if (String(d.from_user_id) === String(props.currentUser?.id)) return;
  remoteRecording.value = !!d.recording;
};

const stopComposite = () => {
  if (compRaf) { cancelAnimationFrame(compRaf); compRaf = 0; }
  if (compDrawTimer) { clearInterval(compDrawTimer); compDrawTimer = null; }
  if (compMixSyncTimer) { clearInterval(compMixSyncTimer); compMixSyncTimer = null; }
  if (compLevelTimer) { clearInterval(compLevelTimer); compLevelTimer = null; }
  compMixedTracks = new Set();
  compAnalyser = null;
  if (compAudioCtx && compAudioCtx.state !== 'closed') {
    try { compAudioCtx.close(); } catch (_) {}
    compAudioCtx = null;
  }
  compDest = null;
  compCanvas = null;
  compCtx2d = null;
};

// Build one recording stream: grid of every tile (camera + screens,
// labeled placeholders where video is off) plus mixed audio from all peers.
const buildCompositeStream = () => {
  try {
    stopComposite();

    compCanvas = document.createElement('canvas');
    compCanvas.width = 1280;
    compCanvas.height = 720;
    compCtx2d = compCanvas.getContext('2d');

    compAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (compAudioCtx.state === 'suspended') {
      try { compAudioCtx.resume(); } catch (_) {}
    }
    compDest = compAudioCtx.createMediaStreamDestination();

    // Continuous clocking oscillator (gain 0.0001, completely inaudible).
    // CRITICAL: Chrome's MediaRecorder stalls completely (0 chunks emitted) when recording
    // a canvas capture stream combined with an AudioContext destination that has no active
    // sound generator. Unconditionally connecting this oscillator ensures AudioContext
    // produces continuous clock frames, allowing MediaRecorder to record properly even when
    // users are muted or silent!
    try {
      const osc = compAudioCtx.createOscillator();
      const silentGain = compAudioCtx.createGain();
      silentGain.gain.value = 0.0001;
      osc.connect(silentGain);
      silentGain.connect(compDest);
      osc.start();
    } catch (e) {
      console.warn('Silent tone setup failed:', e);
    }

    // Level meter (inaudible, only used to detect a silent recording)
    try {
      compAnalyser = compAudioCtx.createAnalyser();
      compAnalyser.fftSize = 1024;
      const sink = compAudioCtx.createGain();
      sink.gain.value = 0;
      compAnalyser.connect(sink);
      sink.connect(compAudioCtx.destination);
    } catch (_) { compAnalyser = null; }

    mixStreamIntoRecording(localStream.value);
    if (screenStream) mixStreamIntoRecording(screenStream);
    Object.values(remoteMediaStreams).forEach(mixStreamIntoRecording);
    Object.values(remoteScreenStreams).forEach(mixStreamIntoRecording);
    compMixSyncTimer = setInterval(syncRecordingMix, 1500);
    startRecordingLevelWatch();

    const compImgCache = {};
    const getCompAvatarImg = (url) => {
      if (!url) return null;
      if (compImgCache[url]) return compImgCache[url].loaded ? compImgCache[url].img : null;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      compImgCache[url] = { img, loaded: false };
      img.onload = () => { compImgCache[url].loaded = true; };
      img.onerror = () => { compImgCache[url].failed = true; };
      img.src = url;
      return null;
    };

    const drawRoundedRect = (ctx, x, y, w, h, r) => {
      if (w <= 0 || h <= 0) return;
      r = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, w, h, r);
      } else {
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
      }
    };

    const COMP_AVATAR_COLORS = [
      '#2563eb', '#7c3aed', '#059669', '#d97706', '#dc2626', '#0891b2', '#4f46e5'
    ];
    const getCompAvatarColor = (name) => {
      let hash = 0;
      for (let i = 0; i < (name || '').length; i++) hash = (hash * 31 + name.charCodeAt(i)) & 0xffffffff;
      return COMP_AVATAR_COLORS[Math.abs(hash) % COMP_AVATAR_COLORS.length];
    };

    const getCompParticipants = () => {
      const me = {
        id: String(props.currentUser?.id || 'me'),
        name: props.currentUser?.first_name || props.currentUser?.username || 'You',
        isHost: isHost.value,
        isMuted: isMuted.value,
        handRaised: handRaised.value,
        isSpeaking: isSpeaking.value,
        isVideoOn: isVideoOn.value,
        profilePic: props.currentUser?.profile_pic || '',
        videoEl: localVideo.value
      };
      const others = remoteParticipants.value.map(p => ({
        id: String(p.id),
        name: p.first_name || p.username || 'Guest',
        isHost: String(props.space?.host_user_id) === String(p.id),
        isMuted: !!p.isMuted,
        handRaised: !!p.handRaised,
        isSpeaking: !!p.isSpeaking,
        isVideoOn: !!p.isVideoOn,
        profilePic: p.profile_pic || '',
        videoEl: remoteVideoRefs[String(p.id)]
      }));
      return [me, ...others];
    };

    let compLocalScreenEl = null;
    const compRemoteScreenEls = {};

    const getCompActiveScreen = () => {
      // 1. Presenter is local user
      if (isScreenSharing.value) {
        let vEl = localScreenVideo.value;
        if (screenStream && (!vEl || !vEl.videoWidth || vEl.readyState < 2)) {
          if (!compLocalScreenEl) {
            compLocalScreenEl = document.createElement('video');
            compLocalScreenEl.muted = true;
            compLocalScreenEl.autoplay = true;
            compLocalScreenEl.playsInline = true;
          }
          if (compLocalScreenEl.srcObject !== screenStream) {
            compLocalScreenEl.srcObject = screenStream;
            compLocalScreenEl.play().catch(() => {});
          }
          if (compLocalScreenEl.videoWidth && compLocalScreenEl.readyState >= 2) {
            vEl = compLocalScreenEl;
          }
        }
        return {
          presenterName: props.currentUser?.first_name || props.currentUser?.username || 'You',
          videoEl: vEl || localScreenVideo.value || compLocalScreenEl
        };
      }

      // 2. Presenter is a remote participant
      for (const p of remoteParticipants.value) {
        const uid = String(p.id);
        if (remoteScreenOn.value[uid]) {
          let vEl = remoteScreenRefs[uid];
          const stream = remoteScreenStreams[uid];
          if (stream && (!vEl || !vEl.videoWidth || vEl.readyState < 2)) {
            if (!compRemoteScreenEls[uid]) {
              compRemoteScreenEls[uid] = document.createElement('video');
              compRemoteScreenEls[uid].muted = true;
              compRemoteScreenEls[uid].autoplay = true;
              compRemoteScreenEls[uid].playsInline = true;
            }
            const fallbackEl = compRemoteScreenEls[uid];
            if (fallbackEl.srcObject !== stream) {
              fallbackEl.srcObject = stream;
              fallbackEl.play().catch(() => {});
            }
            if (fallbackEl.videoWidth && fallbackEl.readyState >= 2) {
              vEl = fallbackEl;
            }
          }
          return {
            presenterName: p.first_name || p.username || 'Participant',
            videoEl: vEl || remoteScreenRefs[uid] || compRemoteScreenEls[uid]
          };
        }
      }
      return null;
    };

    const drawCompTile = (ctx, p, x, y, w, h, isSidebar = false) => {
      if (w <= 0 || h <= 0) return;
      ctx.save();

      // Card background
      drawRoundedRect(ctx, x, y, w, h, 10);
      ctx.fillStyle = '#11161d';
      ctx.fill();

      let videoDrawn = false;
      if (p.isVideoOn && p.videoEl && p.videoEl.videoWidth && p.videoEl.readyState >= 2) {
        try {
          ctx.save();
          drawRoundedRect(ctx, x, y, w, h, 10);
          ctx.clip();
          const vr = p.videoEl.videoWidth / p.videoEl.videoHeight;
          const cr = w / h;
          let dw, dh;
          if (vr > cr) { dh = h; dw = h * vr; } else { dw = w; dh = w / vr; }
          ctx.drawImage(p.videoEl, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
          ctx.restore();
          videoDrawn = true;
        } catch (_) {}
      }

      if (!videoDrawn) {
        const cx = x + w / 2;
        const cy = y + (isSidebar ? h / 2 - 4 : h / 2 - 6);
        const rad = Math.min(w * 0.22, h * 0.28, isSidebar ? 28 : 46);

        if (p.isSpeaking) {
          ctx.strokeStyle = '#22c55e';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, rad + 4, 0, Math.PI * 2);
          ctx.stroke();
        }

        const img = getCompAvatarImg(p.profilePic);
        if (img) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(img, cx - rad, cy - rad, rad * 2, rad * 2);
          ctx.restore();
        } else {
          ctx.fillStyle = getCompAvatarColor(p.name);
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.font = `bold ${Math.max(14, Math.round(rad * 0.85))}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText((p.name || '?').slice(0, 1).toUpperCase(), cx, cy);
        }
      }

      // Active speaker outline
      if (p.isSpeaking) {
        drawRoundedRect(ctx, x + 1, y + 1, w - 2, h - 2, 10);
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        drawRoundedRect(ctx, x, y, w, h, 10);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Hand raised badge in top-right
      if (p.handRaised) {
        const badgeW = isSidebar ? 32 : 84;
        const badgeH = 22;
        const bx = x + w - badgeW - 8;
        const by = y + 8;
        drawRoundedRect(ctx, bx, by, badgeW, badgeH, 6);
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
        ctx.fillStyle = '#000000';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isSidebar ? '✋' : '✋ Hand', bx + badgeW / 2, by + badgeH / 2);
      }

      // Name pill in bottom-left
      const namePillH = 22;
      const namePillW = Math.min(w - 16, isSidebar ? 180 : 260);
      const nx = x + 8;
      const ny = y + h - namePillH - 8;
      drawRoundedRect(ctx, nx, ny, namePillW, namePillH, 6);
      ctx.fillStyle = 'rgba(13, 17, 23, 0.82)';
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '500 12px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const prefix = p.isHost ? '⭐ ' : '';
      const muteIcon = p.isMuted ? ' 🔇' : (p.isSpeaking ? ' 🔊' : '');
      const maxChars = isSidebar ? 14 : 22;
      const displayName = prefix + (p.name.length > maxChars ? p.name.slice(0, maxChars) + '…' : p.name) + muteIcon;
      ctx.fillText(displayName, nx + 7, ny + namePillH / 2);

      ctx.restore();
    };

    const draw = () => {
      if (!compCanvas || !compCtx2d) return;

      const ctx = compCtx2d;
      const W = compCanvas.width, H = compCanvas.height;

      // Base background
      ctx.fillStyle = '#0a0d14';
      ctx.fillRect(0, 0, W, H);

      // 1. Header Bar
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(0, 0, W, 44);
      ctx.strokeStyle = '#21262d';
      ctx.beginPath();
      ctx.moveTo(0, 44);
      ctx.lineTo(W, 44);
      ctx.stroke();

      // REC Badge
      drawRoundedRect(ctx, 16, 10, 68, 24, 12);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.15)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.4)';
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(28, 22, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('REC', 38, 22);

      // Title & Timer
      ctx.fillStyle = '#e6edf3';
      ctx.font = 'bold 14px sans-serif';
      const titleText = String(props.space?.title || 'NexFi Talk').slice(0, 36);
      ctx.fillText(titleText, 96, 22);

      ctx.fillStyle = '#8b949e';
      ctx.font = '500 13px monospace';
      ctx.fillText(formattedTime.value || '00:00', 106 + ctx.measureText(titleText).width, 22);

      const participants = getCompParticipants();
      ctx.fillStyle = '#8b949e';
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`👥 ${participants.length}`, W - 20, 22);

      // 2. Active Screen Presentation Check
      const activeScreen = getCompActiveScreen();

      if (activeScreen) {
        // Stage Presentation Mode
        const sx = 12, sy = 52, sw = 948, sh = 656;

        drawRoundedRect(ctx, sx, sy, sw, sh, 10);
        ctx.fillStyle = '#05070a';
        ctx.fill();

        let screenDrawn = false;
        const vEl = activeScreen.videoEl;
        if (vEl && vEl.videoWidth && vEl.videoHeight) {
          try {
            ctx.save();
            drawRoundedRect(ctx, sx, sy, sw, sh, 10);
            ctx.clip();
            const vr = vEl.videoWidth / vEl.videoHeight;
            const cr = sw / sh;
            let dw, dh;
            if (vr > cr) { dw = sw; dh = sw / vr; } else { dh = sh; dw = sh * vr; }
            ctx.drawImage(vEl, sx + (sw - dw) / 2, sy + (sh - dh) / 2, dw, dh);
            ctx.restore();
            screenDrawn = true;
          } catch (e) {
            console.warn('draw screen failed', e);
          }
        }

        if (!screenDrawn) {
          ctx.fillStyle = '#8b949e';
          ctx.font = '16px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`💻 Connecting to ${activeScreen.presenterName}'s screen...`, sx + sw / 2, sy + sh / 2);
        }

        drawRoundedRect(ctx, sx, sy, sw, sh, 10);
        ctx.strokeStyle = '#30363d';
        ctx.lineWidth = 1;
        ctx.stroke();

        const badgeText = `💻 ${activeScreen.presenterName}'s screen`;
        ctx.font = 'bold 12px sans-serif';
        const badgeW = Math.min(ctx.measureText(badgeText).width + 24, 280);
        const badgeH = 26;
        drawRoundedRect(ctx, sx + 12, sy + 12, badgeW, badgeH, 6);
        ctx.fillStyle = 'rgba(13, 17, 23, 0.88)';
        ctx.fill();
        ctx.fillStyle = '#58a6ff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, sx + 22, sy + 12 + badgeH / 2);

        // Sidebar filmstrip
        const fx = 972, fy = 52, fw = 296, fh = 656;
        const maxSidebar = 5;
        const visibleParticipants = participants.slice(0, maxSidebar);
        const count = Math.max(1, visibleParticipants.length);
        const gap = 8;
        const totalGaps = (count - 1) * gap;
        const ph = Math.min(150, Math.floor((fh - totalGaps) / count));

        visibleParticipants.forEach((p, idx) => {
          const py = fy + idx * (ph + gap);
          drawCompTile(ctx, p, fx, py, fw, ph, true);
        });

      } else {
        // Dynamic Grid Mode
        const gx = 16, gy = 56, gw = 1248, gh = 648;
        const n = Math.max(participants.length, 1);

        let cols, rows;
        if (n === 1) { cols = 1; rows = 1; }
        else if (n === 2) { cols = 2; rows = 1; }
        else if (n <= 4) { cols = 2; rows = 2; }
        else if (n <= 6) { cols = 3; rows = 2; }
        else { cols = 3; rows = 3; }

        const gap = 12;
        const cw = Math.floor((gw - (cols - 1) * gap) / cols);
        const ch = Math.floor((gh - (rows - 1) * gap) / rows);

        participants.forEach((p, i) => {
          const col = i % cols;
          const row = Math.floor(i / cols);
          if (row >= rows) return;

          let offsetX = 0;
          const itemsInThisRow = Math.min(cols, n - row * cols);
          if (itemsInThisRow < cols) {
            offsetX = Math.floor(((cols - itemsInThisRow) * (cw + gap)) / 2);
          }

          const x = gx + col * (cw + gap) + offsetX;
          const y = gy + row * (ch + gap);
          drawCompTile(ctx, p, x, y, cw, ch, false);
        });
      }

      // 3. Floating Reactions
      if (activeReactions.value && activeReactions.value.length > 0) {
        const now = Date.now();
        activeReactions.value.forEach(r => {
          const age = now - (r.createdAt || r.id);
          if (age < 0 || age > 3500) return;
          const progress = age / 3500;
          const rx = (r.left / 100) * W;
          const ry = H - 80 - (progress * 420);
          const alpha = Math.max(0, 1 - Math.pow(progress, 1.8));

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.font = `${r.size || 34}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(r.emoji, rx, ry);

          if (r.username && r.isLead) {
            ctx.font = 'bold 11px sans-serif';
            const tw = ctx.measureText(r.username).width;
            drawRoundedRect(ctx, rx - tw / 2 - 5, ry + 16, tw + 10, 18, 4);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.fillText(r.username, rx, ry + 25);
          }
          ctx.restore();
        });
      }

      // 4. Activity & Chat Notification Toasts (bottom-left)
      const now = Date.now();
      const activeToasts = compEventToasts.filter(t => now - t.time < 5000);
      if (activeToasts.length > 0) {
        const recent = activeToasts.slice(-3);
        recent.forEach((t, idx) => {
          const age = now - t.time;
          const alpha = age > 4000 ? Math.max(0, (5000 - age) / 1000) : 1;
          const toastY = H - 42 - (recent.length - 1 - idx) * 32;

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.font = '500 12px sans-serif';
          const fullText = `${t.icon}  ${t.text}`;
          const tw = Math.min(ctx.measureText(fullText).width + 24, 460);
          const tx = 20;

          drawRoundedRect(ctx, tx, toastY, tw, 26, 6);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(fullText, tx + 10, toastY + 13);
          ctx.restore();
        });
      }
    };

    let lastDraw = 0;
    const FRAME_INTERVAL = 1000 / 20; // 50ms (20 FPS)

    const tick = () => {
      if (!compCanvas || !compCtx2d) return;
      const now = performance.now();
      if (now - lastDraw < FRAME_INTERVAL - 5) return;
      lastDraw = now;
      try {
        draw();
      } catch (err) {
        console.warn('comp draw error', err);
      }
    };

    const animLoop = () => {
      if (!compCanvas) return;
      compRaf = requestAnimationFrame(animLoop);
      tick();
    };
    compRaf = requestAnimationFrame(animLoop);

    // Continuous interval guarantees frames keep flowing even if user minimizes tab or shares another window
    compDrawTimer = setInterval(() => {
      if (!compCanvas) return;
      tick();
    }, 50);

    const out = compCanvas.captureStream(20);
    compDest.stream.getAudioTracks().forEach(t => out.addTrack(t));
    return out;
  } catch (err) {
    console.warn('composite build failed, falling back to local', err);
    stopComposite();
    return null;
  }
};

// ── Recording: chunks stream to the backend while the meeting runs ──────────
// Every ~5s the recorded data is appended to a file on the server, so closing
// the tab, minimizing, or losing internet only loses the last few seconds.
const isSavingRecording = ref(false);
let recSession = 0;        // unique per Record press -> its own server file
let recSpaceId = null;     // room being recorded (props.space may change later)
let recUserId = null;
let recPending = [];       // blobs not yet acknowledged by the server
let recSentBytes = 0;      // bytes the server has confirmed
let recUploadChain = Promise.resolve();
let recFlushTimer = null;
let recWatchdog = null;
let recGotData = false;
let recUsingFallback = false;
let recWarned = false;

const flushRecording = () => {
  recUploadChain = recUploadChain.then(async () => {
    if (!recPending.length || !recSpaceId) return;
    const parts = recPending.splice(0, recPending.length);
    const blob = new Blob(parts, { type: 'video/webm' });
    const fd = new FormData();
    fd.append('file', blob, 'chunk.webm');
    fd.append('user_id', String(recUserId ?? ''));
    fd.append('session', String(recSession));
    fd.append('offset', String(recSentBytes));
    try {
      const res = await axios.post(`${API_URL}/api/audio-spaces/${recSpaceId}/recording-chunk`, fd, { timeout: 60000 });
      if (res.data?.success) {
        recSentBytes = res.data.size;
      } else {
        recPending.unshift(...parts);
      }
    } catch (err) {
      // Offline / server hiccup: keep the data and retry on the next flush
      const srvSize = err?.response?.data?.size;
      if (err?.response?.status === 409 && typeof srvSize === 'number') recSentBytes = srvSize;
      recPending.unshift(...parts);
      console.warn('Recording chunk upload failed, will retry:', err?.message || err);
    }
  });
  return recUploadChain;
};

const beginRecorder = (recStream) => {
  const candidates = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm'];
  let mimeType = '';
  for (const cand of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(cand)) { mimeType = cand; break; }
  }
  const rec = new MediaRecorder(recStream, mimeType ? { mimeType } : {});
  rec.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) { recGotData = true; recPending.push(ev.data); }
  };
  rec.onerror = (ev) => console.error('MediaRecorder error:', ev?.error || ev);
  rec.onstop = () => {
    if (recFlushTimer) { clearInterval(recFlushTimer); recFlushTimer = null; }
    if (recWatchdog) { clearTimeout(recWatchdog); recWatchdog = null; }
    stopComposite();
    flushRecording();
    if (!recUsingFallback) announceRecording(false);
  };
  mediaRecorder.value = rec;
  rec.start(1000);
  return rec;
};

const startRecording = async () => {
  if (isRecording.value) return;
  if (typeof MediaRecorder === 'undefined') {
    showNetToast('Recording is not supported in this browser');
    return;
  }
  recSpaceId = props.space?.id;
  recUserId = props.currentUser?.id;
  if (!recSpaceId) return;

  recSession = Date.now();
  recPending = [];
  recSentBytes = 0;
  recGotData = false;
  recUsingFallback = false;
  recWarned = false;

  try {
    const composite = buildCompositeStream();
    const recStream = composite || localStream.value;
    if (!recStream) { showNetToast('Recording could not start: no mic/camera stream yet'); return; }
    // Browsers start AudioContexts suspended; a suspended mixer yields an
    // empty (header-only) recording.
    if (compAudioCtx && compAudioCtx.state === 'suspended') {
      try { await compAudioCtx.resume(); } catch (_) { /* non-fatal */ }
    }
    beginRecorder(recStream);
    isRecording.value = true;
    announceRecording(true);
    recFlushTimer = setInterval(flushRecording, 5000);

    // Watchdog: if the mixed stream produced nothing, retry on the raw stream.
    recWatchdog = setTimeout(() => {
      if (recGotData || !isRecording.value) return;
      console.warn('Composite recording produced no data - falling back to raw stream');
      if (localStream.value && composite) {
        recUsingFallback = true;
        try { if (mediaRecorder.value && mediaRecorder.value.state !== 'inactive') mediaRecorder.value.stop(); } catch (_) { /* non-fatal */ }
        try {
          beginRecorder(localStream.value);
          recWatchdog = setTimeout(() => {
            if (!recGotData && !recWarned) {
              recWarned = true;
              showNetToast('Recording is not capturing any data - check mic/camera permission');
            }
          }, 5000);
        } catch (err) {
          console.error('Fallback recording failed:', err);
          isRecording.value = false;
          showNetToast('Recording failed to start');
        }
      } else if (!recWarned) {
        recWarned = true;
        showNetToast('Recording is not capturing any data - check mic/camera permission');
      }
    }, 5000);
  } catch (err) {
    console.error('Failed to start recording:', err);
    stopComposite();
    isRecording.value = false;
    showNetToast('Recording failed to start');
  }
};

// Stop recording and wait (max 20s) until the last chunk reached the server.
const stopAndUploadRecording = () => {
  return new Promise((resolve) => {
    const rec = mediaRecorder.value;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      isRecording.value = false;
      isSavingRecording.value = false;
      resolve();
    };
    const cap = setTimeout(finish, 20000);
    const settle = () => { recUploadChain.then(() => { clearTimeout(cap); finish(); }); };

    if (!rec || rec.state === 'inactive') {
      flushRecording();
      settle();
      return;
    }
    rec.addEventListener('stop', () => settle(), { once: true });
    try {
      if (rec.state === 'recording') { try { rec.requestData(); } catch (_) { /* non-fatal */ } }
      rec.stop();
    } catch (err) {
      console.warn('mediaRecorder stop error:', err);
      flushRecording();
      settle();
    }
  });
};

const toggleRecording = async () => {
  if (isRecording.value) {
    isSavingRecording.value = true;
    await stopAndUploadRecording();
    announceRecording(false);
  } else {
    await startRecording();
  }
};

const stopTracks = () => {
  if (localStream.value) {
    localStream.value.getTracks().forEach(track => track.stop());
    localStream.value = null;
  }
  stopAudioAnalysis();
};

onUnmounted(() => {
  if (graffitiRaf) {
    cancelAnimationFrame(graffitiRaf);
    graffitiRaf = null;
  }
  exitRoom();
  window.removeEventListener('space:ended', handleSpaceEnded);
  window.removeEventListener('space:participant_joined', handleParticipantJoined);
  window.removeEventListener('space:participant_left', handleParticipantLeft);
  window.removeEventListener('space:state_updated', handleStateUpdated);
  window.removeEventListener('space:signal', handleSpaceSignal);
  window.removeEventListener('space:breakout_assigned', handleBreakoutAssigned);
  window.removeEventListener('space:breakouts_started', handleBreakoutsChanged);
  window.removeEventListener('space:breakouts_updated', handleBreakoutsChanged);
  window.removeEventListener('space:breakouts_ended', handleBreakoutsChanged);
  window.removeEventListener('space:breakout_broadcast', handleBreakoutBroadcast);
  window.removeEventListener('space:poll_updated', handlePollUpdated);
  window.removeEventListener('space:help_requested', handleHelpRequested);
  window.removeEventListener('space:recording', handleRecordingState);
  window.removeEventListener('space:force_muted', handleForceMuted);
  window.removeEventListener('space:removed', handleRemoved);
  window.removeEventListener('space:chat_message', handleChatMessage);
  window.removeEventListener('space:reaction', handleReaction);
  window.removeEventListener('join_request', handleJoinRequest);
  window.removeEventListener('join_request_status', handleJoinRequestStatus);
  window.removeEventListener('socket:reconnected', handleSocketReconnected);
  window.removeEventListener('space:lobby_updated', handleLobbyUpdated);
  window.removeEventListener('beforeunload', handleWindowUnload);
  window.removeEventListener('pagehide', handleWindowUnload);
});

watch(() => props.space, async (newSpace, oldSpace) => {
  if (!newSpace || !roomActive.value) {
    if (newSpace) remoteParticipants.value = [];
    return;
  }
  if (oldSpace && String(newSpace.id) === String(oldSpace.id)) return;
  // Room switch (main <-> breakout): keep mic/camera, stop recorder upload
  // for the old room first, drop old peer connections, re-enter fresh.
  if (mediaRecorder.value && mediaRecorder.value.state !== 'inactive') {
    try { mediaRecorder.value.stop(); } catch (_) { /* non-fatal */ }
  }
  isRecording.value = false;
  leaveRoomApi(oldSpace.id);
  leaveMesh();
  roomActive.value = false;
  await enterRoom();
});

watch(() => props.isOpen, (open) => {
  if (open && props.space && !roomActive.value) {
    leftRoom.value = false;
    enterRoom();
  } else if (!open && roomActive.value && leftRoom.value) {
    leftRoom.value = false;
    exitRoom();
  }
});

const getAvatarUrl = (path) => {
  if (!path || path === 'null' || path === 'undefined') return '';
  if (path.startsWith('http') || path.startsWith('data:')) return path;
  return `${API_URL}${path.startsWith('/') ? '' : '/'}${path}`;
};

const closeModal = () => emit('close');
const minimize = () => emit('minimize');
const confirmLeave = async () => {
  if (confirm('Leave this call?')) {
    if (isRecording.value) {
      isSavingRecording.value = true;
      try { await stopAndUploadRecording(); } catch (_) {}
    }
    markLeftAndLeave();
  }
};

const toggleMic = async () => {
    // If we don't have a stream yet, get one
    if (!localStream.value) {
        try {
            localStream.value = await navigator.mediaDevices.getUserMedia({
                video: isVideoOn.value ? VIDEO_CONSTRAINTS : false,
                audio: AUDIO_CONSTRAINTS
            });
            if (localVideo.value) localVideo.value.srcObject = localStream.value;
            setupAudioAnalysis(localStream.value);
            isMuted.value = false;
            await renegotiateAll();
        } catch (e) {
            console.error("Mic error", e);
            alert("Microphone access required.");
            return;
        }
    } else {
        isMuted.value = !isMuted.value;
        localStream.value.getAudioTracks().forEach(t => t.enabled = !isMuted.value);
    }
    syncState();
};

const toggleCamera = async () => {
    try {
      if (!isVideoOn.value) {
        // Manual camera toggle always returns quality control to auto
        bwMode.value = 'auto';
        bwAutoOff.value = false;
        await ensureLocalAudio();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: VIDEO_CONSTRAINTS,
          audio: false
        });
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && localStream.value) {
           // Drop any old (ended) video tracks, publish the fresh one
           localStream.value.getVideoTracks().forEach(t => {
             try { t.stop(); } catch (_) { /* non-fatal */ }
             try { localStream.value.removeTrack(t); } catch (_) { /* non-fatal */ }
           });
           localStream.value.addTrack(videoTrack);
           await renegotiateAll();
        }
        if (localVideo.value) localVideo.value.srcObject = localStream.value;
        isVideoOn.value = true;

        if (props.space?.host_user_id === props.currentUser?.id && !isRecording.value && isRecordEnabled.value) {
            startRecording();
        }
      } else {
        // Disable (don't stop) so re-enabling is instant and peers just see
        // the avatar fallback via the synced state flag.
        if (localStream.value) localStream.value.getVideoTracks().forEach(t => { t.enabled = false; });
        isVideoOn.value = false;
      }
      syncState();
    } catch (err) {
      console.error('Camera error:', err);
      alert('Camera access failed');
    }
};

const toggleScreenShare = async () => {
    try {
      if (!isScreenSharing.value) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
          const isNotSecure = typeof window !== 'undefined' && !window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
          if (isNotSecure) {
            alert('Screen sharing requires a secure context (HTTPS or localhost).\n\nPlease open this meeting via HTTPS or directly on http://localhost:5173/rooms to present.');
          } else {
            alert('Screen sharing is not supported by your current browser.');
          }
          return;
        }

        screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: { cursor: 'always' },
          audio: false
        });

        if (!screenStream || !screenStream.getVideoTracks().length) return;

        isScreenSharing.value = true;
        addCompToast('💻', 'You started presenting');

        // Render preview on presenter's card
        await nextTick();
        if (localScreenVideo.value) {
          localScreenVideo.value.srcObject = screenStream;
          localScreenVideo.value.play().catch(() => {});
        }

        // Notify peers immediately via socket signal AND state
        meshSend('all', 'screen_state', { is_sharing: true });
        syncState({ is_screen_sharing: true });

        // Publish the screen track to every peer
        await renegotiateAll();

        // Broadcast screen state again after SDP renegotiation to ensure peers lock on
        meshSend('all', 'screen_state', { is_sharing: true });

        const screenTrack = screenStream.getVideoTracks()[0];
        screenTrack.onended = () => {
           stopScreenShare();
        };
      } else {
        stopScreenShare();
      }
    } catch (err) {
       if (err.name === 'NotAllowedError') {
         console.log('Screen sharing cancelled by user');
         return;
       }
       console.error('Screen sharing error:', err);
       alert('Screen sharing failed: ' + (err.message || err.name));
    }
};

const stopScreenShare = async () => {
  if (screenStream) {
    const tracks = screenStream.getVideoTracks();
    // Detach from all peer connections so remotes drop the screen tile
    for (const pc of Object.values(peerConnections)) {
      for (const sender of pc.getSenders()) {
        if (sender._nexfiKind === 'screen' || (sender.track && tracks.includes(sender.track))) {
          try { await sender.replaceTrack(null); } catch (_) { /* non-fatal */ }
          const tc = pc.getTransceivers ? pc.getTransceivers().find(t => t.sender === sender) : null;
          if (tc) {
            try { tc.direction = 'inactive'; } catch (_) {}
          }
        }
      }
    }
    try { tracks.forEach(t => t.stop()); } catch (_) { /* non-fatal */ }
    screenStream = null;
  }
  if (localScreenVideo.value) {
    localScreenVideo.value.srcObject = null;
  }
  if (isScreenSharing.value) {
    isScreenSharing.value = false;
    addCompToast('⏹️', 'You stopped presenting');
    meshSend('all', 'screen_state', { is_sharing: false });
    syncState({ is_screen_sharing: false });
    await renegotiateAll();
  }
};

const toggleHand = () => {
    handRaised.value = !handRaised.value;
    if (handRaised.value) {
      addCompToast('✋', 'You raised your hand');
    }
    syncState();
};

const endSpace = async () => {
    if (isRecording.value) {
        isSavingRecording.value = true;
        await stopAndUploadRecording();
    }
    try {
        const res = await axios.post(`${API_URL}/api/audio-spaces/${props.space.id}/end`, {
            user_id: props.currentUser.id
        });
        if (res.data.success) markLeftAndLeave();
        else markLeftAndLeave();
    } catch (err) {
        console.error('End space error:', err);
        markLeftAndLeave();
    } finally {
        isSavingRecording.value = false;
    }
};

const confirmEnd = () => {
    if (confirm('End this meeting for everyone?')) endSpace();
};
</script>

<style scoped>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');

.audio-space-modal {
  --background: #0d1117 !important;
  --height: 100vh !important;
  --width: 100vw !important;
  --max-width: 100vw !important;
  --max-height: 100vh !important;
  --border-radius: 0px !important;
  font-family: 'Inter', sans-serif;
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  right: 0 !important;
  bottom: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  max-width: 100vw !important;
  max-height: 100vh !important;
  margin: 0 !important;
  padding: 0 !important;
  z-index: 99999 !important;
}

.space-container {
  width: 100vw;
  height: 100vh;
  max-width: 100vw;
  max-height: 100vh;
  display: flex;
  flex-direction: column;
  background: #0d1117;
  color: #fff;
  overflow: hidden;
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
}

/* Header */
.meeting-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  background: #161b22;
  border-bottom: 1px solid #30363d;
  z-index: 10;
  height: 60px;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.live-indicator {
  display: flex;
  align-items: center;
  gap: 6px;
  background: rgba(220, 38, 38, 0.15);
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid rgba(220, 38, 38, 0.3);
}

.live-indicator .dot {
  width: 6px; height: 6px; border-radius: 50%;
  background: #ef4444; box-shadow: 0 0 8px #ef4444;
  animation: pulse 1.5s infinite;
}

.live-indicator span { font-size: 11px; font-weight: 700; color: #ef4444; }

.meeting-title { margin: 0; font-size: 16px; font-weight: 600; color: #e6edf3; }

.timer-badge { font-size: 14px; font-weight: 500; color: #8b949e; border-left: 1px solid #30363d; padding-left: 12px; font-variant-numeric: tabular-nums; }

.recording-badge {
  display: flex; align-items: center; gap: 4px;
  font-size: 11px; font-weight: 600; color: #8b949e;
}
.rec-dot { width: 6px; height: 6px; background: #8b949e; border-radius: 50%; }

.header-right { display: flex; align-items: center; gap: 8px; }

.header-right ion-button {
  --color: #8b949e;
  font-size: 20px;
  margin: 0;
  position: relative;
}
.header-right ion-button.active-btn { --color: #58a6ff; background: rgba(88,166,255,0.1); border-radius: 8px; }

.badge-count {
  position: absolute; top: 4px; right: 4px;
  background: #ef4444; color: #fff; font-size: 10px;
  padding: 2px 5px; border-radius: 10px; font-weight: 700;
}
.unread-dot {
  position: absolute; top: 6px; right: 6px;
  width: 8px; height: 8px; border-radius: 50%; background: #58a6ff;
}
.btn-label { font-size: 12px; margin-left: 4px; font-weight: 600; }

/* Main Content */
.space-main-content {
  flex: 1;
  display: flex;
  overflow: hidden;
  position: relative;
  width: 100vw;
  height: calc(100vh - 60px);
  min-height: 0;
  max-width: 100vw;
}

.meeting-viewport {
  flex: 1;
  display: flex;
  padding: 16px 20px 88px;
  gap: 16px;
  width: 100%;
  height: 100%;
  max-width: 100%;
  max-height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  box-sizing: border-box;
  position: relative;
  align-items: center;
  justify-content: center;
  margin: 0 auto;
  transition: padding-right 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}
.meeting-viewport.sidebar-open {
  padding-right: 380px;
}

/* 1 Participant: Hero centered tile */
.meeting-viewport.grid-1 {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  max-width: 100%;
  margin: 0 auto;
}
.meeting-viewport.grid-1 .participant-tile {
  width: 100%;
  max-width: min(960px, calc((100vh - 190px) * (16 / 9)));
  max-height: calc(100vh - 190px);
  aspect-ratio: 16 / 9;
}
.meeting-viewport.grid-1.sidebar-open .participant-tile {
  max-width: min(880px, calc(100vw - 420px), calc((100vh - 190px) * (16 / 9)));
}

/* 2 Participants: Side by side (16:9 widescreen cards) */
.meeting-viewport.grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: 1fr;
  gap: 16px;
  align-items: center;
  justify-items: center;
  width: 100%;
  height: 100%;
  max-width: min(1560px, calc(((100vh - 190px) * (16 / 9) * 2) + 32px));
  margin: auto;
}
.meeting-viewport.grid-2 .participant-tile {
  width: 100%;
  max-width: min(720px, calc((100vh - 190px) * (16 / 9)));
  max-height: calc(100vh - 190px);
  aspect-ratio: 16 / 9;
}
.meeting-viewport.grid-2.sidebar-open .participant-tile {
  max-width: min(640px, calc((100vw - 440px) / 2), calc((100vh - 190px) * (16 / 9)));
}

/* 3 Participants: 2 top, 1 centered bottom */
.meeting-viewport.grid-3 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 16px;
  align-items: center;
  justify-items: center;
  width: 100%;
  height: 100%;
  max-width: min(1560px, calc(((100vh - 210px) / 2 * (16 / 9) * 2) + 32px));
  margin: auto;
}
.meeting-viewport.grid-3 .participant-tile.is-top-presenter {
  grid-column: 1 / -1 !important;
  order: -10 !important;
  max-width: min(880px, calc((100vh - 210px) / 2 * (16 / 9))) !important;
  margin: auto !important;
}
.meeting-viewport.grid-3 .participant-tile {
  width: 100%;
  max-width: min(680px, calc((100vh - 210px) / 2 * (16 / 9)));
  max-height: calc((100vh - 210px) / 2);
  aspect-ratio: 16 / 9;
}

/* 4 Participants: 2x2 */
.meeting-viewport.grid-4 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 16px;
  align-items: center;
  justify-items: center;
  width: 100%;
  height: 100%;
  max-width: min(1560px, calc(((100vh - 210px) / 2 * (16 / 9) * 2) + 32px));
  margin: auto;
}
.meeting-viewport.grid-4 .participant-tile {
  width: 100%;
  max-width: min(680px, calc((100vh - 210px) / 2 * (16 / 9)));
  max-height: calc((100vh - 210px) / 2);
  aspect-ratio: 16 / 9;
}

/* 5 or 6 Participants: 3x2 */
.meeting-viewport.grid-6 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  width: 100%;
  height: 100%;
  max-width: 1680px;
  margin: auto;
}
.meeting-viewport.grid-6 .participant-tile {
  max-height: calc((100vh - 210px) / 2);
}

/* 7+ Participants: auto-fit responsive grid */
.meeting-viewport.grid-many {
  grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
  grid-auto-rows: minmax(180px, 1fr);
  width: 100%;
  height: 100%;
  max-width: 1800px;
  overflow-y: auto;
  align-content: start;


  /* Mobile Spotlight / Pinned Mode */
  .meeting-viewport.has-spotlight {
    padding: 6px 6px 84px 6px !important;
  }
  .meeting-viewport.has-spotlight .participant-tile.is-spotlight {
    top: 6px !important;
    left: 6px !important;
    right: 6px !important;
    bottom: 84px !important;
    width: calc(100% - 12px) !important;
    height: calc(100% - 90px) !important;
    border-radius: 14px !important;
  }
  .meeting-viewport.has-spotlight .participant-tile:not(.is-spotlight) {
    bottom: 90px !important;
    right: calc(10px + var(--thumb-index, 0) * 100px) !important;
    width: 92px !important;
    height: 60px !important;
    max-width: 92px !important;
    max-height: 60px !important;
    border-radius: 10px !important;
    border-width: 1px !important;
  }
  .spotlight-unpin-pill {
    top: 8px;
    left: 8px;
    padding: 4px 10px;
    font-size: 11px;
  }
}


/* ── Spotlight / Pinned Mode (Participant card takes up the whole screen) ── */
.meeting-viewport.has-spotlight {
  position: relative !important;
  display: block !important;
  width: 100% !important;
  height: 100% !important;
  padding: 12px 16px 88px !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
}
.meeting-viewport.has-spotlight.sidebar-open {
  padding-right: 380px !important;
}

/* Spotlighted tile takes up the whole screen */
.meeting-viewport.has-spotlight .participant-tile.is-spotlight {
  position: absolute !important;
  top: 12px !important;
  left: 16px !important;
  right: 16px !important;
  bottom: 88px !important;
  width: calc(100% - 32px) !important;
  height: calc(100% - 100px) !important;
  max-width: 100% !important;
  max-height: 100% !important;
  aspect-ratio: auto !important;
  border-radius: 18px !important;
  z-index: 5 !important;
  border: 2px solid rgba(56, 139, 253, 0.55) !important;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(255, 255, 255, 0.1) !important;
  cursor: pointer !important;
  margin: 0 !important;
}
.meeting-viewport.has-spotlight.sidebar-open .participant-tile.is-spotlight {
  right: 380px !important;
  width: calc(100% - 396px) !important;
}
.meeting-viewport.has-spotlight .participant-tile.is-spotlight .video-wrapper video {
  object-fit: contain !important;
}

/* Non-spotlight participant tiles become floating thumbnails */
.meeting-viewport.has-spotlight .participant-tile:not(.is-spotlight) {
  position: absolute !important;
  bottom: 98px !important;
  right: calc(24px + var(--thumb-index, 0) * 148px) !important;
  width: 136px !important;
  height: 84px !important;
  max-width: 136px !important;
  max-height: 84px !important;
  aspect-ratio: 16 / 9 !important;
  border-radius: 12px !important;
  z-index: 25 !important;
  cursor: pointer !important;
  background: rgba(13, 17, 23, 0.88) !important;
  backdrop-filter: blur(14px) !important;
  border: 1.5px solid rgba(255, 255, 255, 0.18) !important;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65) !important;
  transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.2s ease, box-shadow 0.2s ease !important;
  margin: 0 !important;
  overflow: hidden !important;
}
.meeting-viewport.has-spotlight.sidebar-open .participant-tile:not(.is-spotlight) {
  right: calc(388px + var(--thumb-index, 0) * 148px) !important;
}
.meeting-viewport.has-spotlight .participant-tile:not(.is-spotlight):hover {
  transform: translateY(-4px) scale(1.05) !important;
  border-color: #388bfd !important;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.8), 0 0 0 2px rgba(56, 139, 253, 0.45) !important;
}

/* Spotlight unpin badge & pin button */
.spotlight-unpin-pill {
  position: absolute;
  top: 12px;
  left: 12px;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 7px;
  background: rgba(15, 23, 42, 0.85);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(56, 139, 253, 0.45);
  color: #7dd3fc;
  padding: 5px 12px;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}
.spotlight-unpin-pill:hover {
  background: rgba(220, 38, 38, 0.9);
  border-color: #ef4444;
  color: #fff;
}
.spotlight-unpin-pill .unpin-x-btn {
  background: rgba(255, 255, 255, 0.2);
  border: none;
  color: currentColor;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  cursor: pointer;
  margin-left: 2px;
}
.tile-action-btn.pin-btn {
  background: rgba(13, 17, 23, 0.65);
  border: 1px solid rgba(255, 255, 255, 0.15);
  color: #c9d1d9;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 13px;
  transition: all 0.15s ease;
}
.tile-action-btn.pin-btn:hover,
.tile-action-btn.pin-btn.is-pinned {
  background: #388bfd;
  border-color: #388bfd;
  color: #fff;
}


/* ── Gen Z Feature #1: Danmaku, Stream Chat Stack & Emoji Burst Styles ── */
.danmaku-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  z-index: 45;
}
.danmaku-bullet {
  position: absolute;
  right: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  background: rgba(13, 17, 23, 0.84);
  backdrop-filter: blur(14px);
  border: 1.5px solid rgba(255, 255, 255, 0.18);
  border-radius: 24px;
  padding: 6px 14px 6px 8px;
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  will-change: transform;
  animation: danmakuSlide var(--danmaku-dur, 7s) linear forwards;
}
.danmaku-avatar {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #388bfd;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}
.danmaku-name {
  color: #7dd3fc;
  font-size: 12px;
  font-weight: 700;
}
.danmaku-text {
  color: #f0f6fc;
}

@keyframes danmakuSlide {
  0% { transform: translate3d(100vw, 0, 0); }
  100% { transform: translate3d(-120%, 0, 0); }
}

/* TikTok Live Style Stream Chat Stack */
.stream-chat-stack {
  position: absolute;
  bottom: 96px;
  left: 16px;
  width: min(340px, calc(100% - 32px));
  max-height: 180px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  pointer-events: none;
  z-index: 40;
  overflow: hidden;
}
.stream-chat-card {
  display: flex;
  align-items: baseline;
  gap: 6px;
  background: rgba(13, 17, 23, 0.78);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 12px;
  padding: 6px 12px;
  color: #e6edf3;
  font-size: 13px;
  line-height: 1.35;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
  animation: streamChatIn 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards, streamChatFadeOut 0.5s ease 4.2s forwards;
}
.stream-chat-sender {
  font-weight: 700;
  font-size: 12px;
  color: #58a6ff;
  white-space: nowrap;
}
.stream-chat-card.is-me .stream-chat-sender {
  color: #34d399;
}
.stream-chat-msg {
  color: #f0f6fc;
  word-break: break-word;
}

@keyframes streamChatIn {
  from { opacity: 0; transform: translateY(14px) scale(0.95); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes streamChatFadeOut {
  from { opacity: 1; }
  to { opacity: 0; transform: translateY(-8px); }
}

/* TikTok Style Floating Emoji Burst Container */
.emoji-burst-container {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  z-index: 48;
}
.emoji-burst-particle {
  position: absolute;
  bottom: 84px;
  font-size: 36px;
  line-height: 1;
  user-select: none;
  will-change: transform, opacity;
  animation: emojiFloatUp var(--burst-dur, 2.6s) cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
}

@keyframes emojiFloatUp {
  0% {
    transform: translate3d(0, 0, 0) scale(0.4) rotate(0deg);
    opacity: 0;
  }
  12% {
    transform: translate3d(calc(var(--drift) * 0.2), -40px, 0) scale(1.35) rotate(var(--rot));
    opacity: 1;
  }
  75% {
    opacity: 0.95;
  }
  100% {
    transform: translate3d(var(--drift), -460px, 0) scale(1.1) rotate(calc(var(--rot) * 1.5));
    opacity: 0;
  }
}

/* Gen Z Vibe Dock */
.genz-vibe-dock {
  position: absolute;
  bottom: 88px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(18, 24, 38, 0.94);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(56, 139, 253, 0.45);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(255, 255, 255, 0.1);
  border-radius: 20px;
  padding: 14px 16px;
  z-index: 60;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: min(500px, calc(100vw - 24px));
}
.vibe-dock-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.vibe-dock-title {
  font-size: 13px;
  font-weight: 700;
  color: #e6edf3;
  letter-spacing: 0.5px;
  display: flex;
  align-items: center;
  gap: 6px;
}
.vibe-dock-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}
.danmaku-toggle-btn {
  background: #21262d;
  border: 1px solid #30363d;
  color: #8b949e;
  border-radius: 12px;
  padding: 3px 10px;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s ease;
}
.danmaku-toggle-btn.active {
  background: rgba(56, 139, 253, 0.2);
  border-color: #388bfd;
  color: #58a6ff;
}
.vibe-dock-close {
  background: none;
  border: none;
  color: #8b949e;
  font-size: 16px;
  cursor: pointer;
}
.vibe-dock-close:hover {
  color: #fff;
}

/* Slang Pills Row */
.slang-pills-row {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 2px;
  scrollbar-width: none;
}
.slang-pills-row::-webkit-scrollbar { display: none; }
.slang-pill-btn {
  background: #21283b;
  border: 1px solid #303e5a;
  color: #e6edf3;
  border-radius: 14px;
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.15s ease;
}
.slang-pill-btn:hover {
  background: #388bfd;
  border-color: #58a6ff;
  color: #fff;
  transform: translateY(-2px) scale(1.05);
}
.slang-pill-btn:active {
  transform: scale(0.95);
}

/* Burst Emojis Row */
.burst-emojis-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}
.burst-emoji-btn {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 14px;
  font-size: 24px;
  flex: 1;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.12s cubic-bezier(0.16, 1, 0.3, 1);
}
.burst-emoji-btn:hover {
  background: rgba(255, 255, 255, 0.16);
  transform: scale(1.2) translateY(-3px);
}
.burst-emoji-btn:active {
  transform: scale(0.85);
}

/* Floating Spammer Button */
.floating-heart-spammer {
  position: absolute;
  bottom: 88px;
  right: 18px;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #ff5e62, #ff9966);
  border: 2px solid rgba(255, 255, 255, 0.4);
  box-shadow: 0 8px 24px rgba(255, 94, 98, 0.5), inset 0 2px 4px rgba(255, 255, 255, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  cursor: pointer;
  z-index: 52;
  transition: all 0.12s ease;
}
.floating-heart-spammer:hover {
  transform: scale(1.15) translateY(-2px);
  box-shadow: 0 12px 30px rgba(255, 94, 98, 0.7);
}
.floating-heart-spammer:active {
  transform: scale(0.88);
}
.vibe-btn.active-vibe {
  background: #f59e0b !important;
  color: #fff !important;
  box-shadow: 0 0 16px rgba(245, 158, 11, 0.55);
}

.sidebar-panel {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 360px;
  max-width: 100vw;
  background: #121721;
  border-left: 1px solid #30363d;
  box-shadow: -8px 0 32px rgba(0, 0, 0, 0.45);
  display: flex;
  flex-direction: column;
  z-index: 35;
}

.sidebar-header {
  padding: 16px; border-bottom: 1px solid #30363d;
  display: flex; justify-content: space-between; align-items: center;
}
.sidebar-header h3 { margin: 0; font-size: 15px; font-weight: 600; color: #e6edf3; }
.close-sidebar-btn { background: none; border: none; color: #8b949e; font-size: 20px; cursor: pointer; }

.sidebar-body { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; }

/* Participants List */
.participant-list-item {
  display: flex; align-items: center; padding: 8px; border-radius: 8px; gap: 12px;
}
.participant-list-item:hover { background: rgba(255,255,255,0.05); }
.p-avatar { width: 32px; height: 32px; border-radius: 50%; object-fit: cover; background: #21262d; }
.p-info { flex: 1; display: flex; flex-direction: column; overflow: hidden; }
.p-name { font-size: 14px; font-weight: 500; color: #e6edf3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.p-role { font-size: 11px; color: #8b949e; }
.p-status { display: flex; gap: 8px; font-size: 16px; }
.text-warning { color: #f59e0b; }
.text-danger { color: #f87171; }
.text-success { color: #34d399; }
.p-actions { display: flex; gap: 4px; margin-left: 8px; }

/* Chat */
.chat-body {
  padding: 0;
  display: flex;
  flex-direction: column;
  flex: 1;
  overflow: hidden;
  height: 100%;
  min-height: 0;
}
.chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
}
.empty-chat { text-align: center; color: #8b949e; margin-top: 40px; font-size: 14px; }
.empty-chat ion-icon { font-size: 40px; margin-bottom: 12px; opacity: 0.5; }
.chat-message { display: flex; flex-direction: column; align-items: flex-start; max-width: 90%; }
.chat-message.my-message { align-self: flex-end; align-items: flex-end; }
.msg-header { display: flex; gap: 8px; align-items: baseline; margin-bottom: 4px; }
.msg-sender { font-size: 13px; font-weight: 600; color: #e6edf3; }
.msg-time { font-size: 11px; color: #8b949e; }
.msg-bubble { background: #21262d; padding: 8px 12px; border-radius: 0 12px 12px 12px; font-size: 14px; line-height: 1.4; color: #c9d1d9; word-break: break-word; }
.my-message .msg-bubble { background: #1f6feb; color: #fff; border-radius: 12px 0 12px 12px; }
.chat-input-area {
  flex-shrink: 0;
  padding: 12px 14px calc(14px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid #30363d;
  display: flex;
  align-items: center;
  gap: 10px;
  background: #161b22;
  box-sizing: border-box;
  width: 100%;
}
.chat-input {
  flex: 1;
  background: #0d1117;
  border: 1px solid #30363d;
  border-radius: 20px;
  padding: 10px 16px;
  color: #e6edf3;
  font-size: 14px;
  outline: none;
  min-width: 0;
  transition: border-color 0.2s;
}
.chat-input:focus { border-color: #58a6ff; }
.send-btn {
  background: #1f6feb;
  color: #fff;
  border: none;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition: all 0.2s;
}
.send-btn ion-icon { font-size: 18px; }
.send-btn:disabled { background: #21262d; color: #8b949e; border: 1px solid #30363d; cursor: not-allowed; }
.send-btn:not(:disabled):hover { background: #388bfd; transform: scale(1.05); }

/* Participant Tiles */
.participant-tile {
  background: radial-gradient(135% 120% at 50% 10%, #1c2436 0%, #0d121d 100%);
  border-radius: 18px;
  overflow: hidden;
  position: relative;
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  aspect-ratio: 16 / 9;
  width: 100%;
  max-width: 100%;
  max-height: 100%;
  height: auto;
  min-width: 0;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: 0 10px 32px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  margin: auto;
}
.participant-tile:hover {
  border-color: rgba(255, 255, 255, 0.16);
  box-shadow: 0 14px 40px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.1);
}
.participant-tile.is-speaking {
  border-color: #10b981 !important;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.4), 0 14px 40px rgba(0, 0, 0, 0.6);
}

.video-wrapper { width: 100%; height: 100%; position: relative; display: flex; align-items: center; justify-content: center; }
.video-wrapper video { width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
.video-wrapper video.screen-share-video { object-fit: contain; transform: none; background: #000; }
.sharing-label {
  position: absolute; top: 8px; left: 8px; z-index: 5;
  display: flex; align-items: center; gap: 6px;
  background: rgba(13, 17, 23, 0.75); padding: 4px 10px; border-radius: 6px;
  font-size: 12px; font-weight: 600; color: #7dd3fc; pointer-events: none;
}
.sharing-label.presenter-label {
  pointer-events: auto;
  background: rgba(14, 165, 233, 0.9);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.2);
  box-shadow: 0 4px 12px rgba(14, 165, 233, 0.35);
}
.stop-present-pill {
  background: #ef4444;
  color: #fff;
  border: none;
  border-radius: 12px;
  padding: 3px 10px;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  margin-left: 6px;
  transition: all 0.15s ease;
}
.stop-present-pill:hover {
  background: #dc2626;
  transform: scale(1.04);
}

/* ── Breakout rooms ── */
.breakout-strip {
  display: flex; align-items: center; justify-content: space-between;
  gap: 12px; padding: 8px 16px;
  background: #1a2233; border-bottom: 1px solid #30363d; z-index: 9;
}
.breakout-strip-left { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #c9d1d9; min-width: 0; }
.breakout-strip-left ion-icon { color: #7dd3fc; font-size: 16px; }
.breakout-strip-title { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.breakout-timer { display: flex; align-items: center; gap: 4px; color: #fbbf24; font-variant-numeric: tabular-nums; font-weight: 600; }
.breakout-timer ion-icon { font-size: 14px; }
.breakout-return-btn {
  background: #238636; color: #fff; border: none; border-radius: 6px;
  padding: 7px 14px; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap;
}
.breakout-return-btn:active { transform: scale(0.97); }

.breakout-invite {
  position: absolute; inset: 0; z-index: 60;
  display: flex; align-items: center; justify-content: center;
  background: rgba(0, 0, 0, 0.6); padding: 24px;
}
.breakout-invite-card {
  background: #161b22; border: 1px solid #30363d; border-radius: 12px;
  padding: 24px; max-width: 340px; width: 100%; text-align: center;
}
.breakout-invite-title { font-size: 16px; font-weight: 700; margin-bottom: 6px; }
.breakout-invite-sub { font-size: 13px; color: #8b949e; margin-bottom: 18px; }
.breakout-invite-actions { display: flex; gap: 10px; }
.invite-join-btn {
  flex: 1; background: #238636; color: #fff; border: none; border-radius: 8px;
  padding: 11px; font-size: 14px; font-weight: 700; cursor: pointer;
}
.invite-later-btn {
  flex: 1; background: transparent; color: #c9d1d9; border: 1px solid #30363d;
  border-radius: 8px; padding: 11px; font-size: 14px; font-weight: 600; cursor: pointer;
}

.breakout-broadcast {
  position: absolute; top: 68px; left: 50%; transform: translateX(-50%); z-index: 55;
  display: flex; align-items: center; gap: 8px; max-width: calc(100% - 32px);
  background: rgba(26, 34, 51, 0.97); border: 1px solid #7dd3fc; border-radius: 10px;
  padding: 10px 16px; font-size: 13px; font-weight: 500; color: #e6edf3;
}
.breakout-broadcast ion-icon { color: #7dd3fc; font-size: 18px; flex-shrink: 0; }

.rooms-panel {
  position: absolute; top: 60px; right: 0; bottom: 0; width: 320px; max-width: 88vw; z-index: 40;
  background: #0d1117; border-left: 1px solid #30363d;
  display: flex; flex-direction: column;
}
.rooms-panel-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 16px; border-bottom: 1px solid #21262d;
}
.rooms-panel-header h3 { margin: 0; font-size: 15px; font-weight: 700; }
.rooms-panel-body { flex: 1; overflow-y: auto; padding: 14px 16px; display: flex; flex-direction: column; gap: 12px; }
.rooms-create { background: #161b22; border: 1px solid #30363d; border-radius: 10px; padding: 12px; }
.rooms-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.rooms-row label { font-size: 13px; color: #8b949e; font-weight: 600; }
.stepper { display: flex; align-items: center; gap: 12px; }
.stepper button {
  width: 30px; height: 30px; border-radius: 50%; border: 1px solid #30363d;
  background: #21262d; color: #fff; font-size: 17px; cursor: pointer; line-height: 1;
}
.stepper span { font-size: 16px; font-weight: 700; min-width: 20px; text-align: center; }
.duration-pills { display: flex; gap: 6px; }
.duration-pills button {
  background: #21262d; color: #8b949e; border: 1px solid #30363d; border-radius: 20px;
  padding: 5px 11px; font-size: 12px; font-weight: 600; cursor: pointer;
}
.duration-pills button.active { background: #1f6feb; border-color: #1f6feb; color: #fff; }
.rooms-create-btn {
  width: 100%; background: #1f6feb; color: #fff; border: none; border-radius: 8px;
  padding: 10px; font-size: 14px; font-weight: 700; cursor: pointer; margin-top: 2px;
}
.rooms-hint { font-size: 12px; color: #8b949e; margin: 8px 0 0; line-height: 1.5; }
.rooms-empty { text-align: center; color: #8b949e; font-size: 13px; padding: 18px 0; }
.breakout-room-item { background: #161b22; border: 1px solid #30363d; border-radius: 10px; padding: 12px; }
.breakout-room-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.breakout-room-name { font-size: 14px; font-weight: 700; }
.breakout-room-count {
  background: #21262d; border-radius: 12px; padding: 2px 10px;
  font-size: 12px; font-weight: 700; color: #7dd3fc;
}
.breakout-room-members { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
.breakout-member {
  background: #21262d; border-radius: 12px; padding: 3px 10px; font-size: 12px; color: #c9d1d9;
}
.breakout-member.empty { color: #6e7681; font-style: italic; }
.room-join-btn {
  width: 100%; background: transparent; color: #58a6ff; border: 1px solid #1f6feb;
  border-radius: 8px; padding: 8px; font-size: 13px; font-weight: 700; cursor: pointer;
}
.rooms-host-tools { display: flex; flex-direction: column; gap: 8px; }
.broadcast-row { display: flex; gap: 8px; }
.broadcast-row input {
  flex: 1; background: #0d1117; border: 1px solid #30363d; border-radius: 8px;
  padding: 9px 12px; color: #fff; font-size: 13px; outline: none; min-width: 0;
}
.broadcast-row input:focus { border-color: #1f6feb; }
.broadcast-row button {
  background: #1f6feb; color: #fff; border: none; border-radius: 8px;
  width: 40px; cursor: pointer; font-size: 16px; display: flex; align-items: center; justify-content: center;
}
.rooms-end-btn {
  background: rgba(220, 38, 38, 0.15); color: #f87171; border: 1px solid rgba(220, 38, 38, 0.4);
  border-radius: 8px; padding: 10px; font-size: 13px; font-weight: 700; cursor: pointer;
}

.breakout-help-btn {
  display: flex; align-items: center; gap: 6px;
  background: transparent; color: #7dd3fc; border: 1px solid #7dd3fc;
  border-radius: 6px; padding: 6px 12px; font-size: 12px; font-weight: 700;
  cursor: pointer; white-space: nowrap;
}
.breakout-help-btn ion-icon { font-size: 15px; }
.help-sent { font-size: 12px; color: #22c55e; font-weight: 600; white-space: nowrap; }

.help-banner {
  position: absolute; top: 68px; left: 50%; transform: translateX(-50%); z-index: 56;
  display: flex; align-items: center; gap: 10px; max-width: calc(100% - 32px);
  background: rgba(26, 34, 51, 0.98); border: 1px solid #fbbf24; border-radius: 10px;
  padding: 10px 12px; font-size: 13px; color: #e6edf3;
}
.help-banner ion-icon { color: #fbbf24; font-size: 20px; flex-shrink: 0; }
.help-banner-text { flex: 1; min-width: 0; }
.help-banner .invite-join-btn, .help-banner .invite-later-btn {
  padding: 7px 12px; font-size: 12px; white-space: nowrap;
}

.net-toast { border-color: #22c55e; }
.net-toast ion-icon { color: #22c55e; }

/* ── Pre-join device check ── */
.prejoin-overlay {
  position: absolute; inset: 0; z-index: 70;
  display: flex; align-items: center; justify-content: center;
  background: #0d1117; padding: 20px; overflow-y: auto;
}
.prejoin-card { width: 100%; max-width: 380px; text-align: center; }
.prejoin-card h3 { margin: 0 0 4px; font-size: 18px; font-weight: 700; }
.prejoin-sub { font-size: 13px; color: #8b949e; margin: 0 0 16px; }
.prejoin-preview {
  width: 100%; aspect-ratio: 16/9; border-radius: 12px; overflow: hidden;
  background: #161b22; border: 1px solid #30363d; margin-bottom: 14px;
  display: flex; align-items: center; justify-content: center;
}
.prejoin-preview video { width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
.prejoin-mic-row { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; color: #8b949e; }
.prejoin-mic-row ion-icon { font-size: 18px; }
.mic-meter { flex: 1; height: 8px; border-radius: 4px; background: #21262d; overflow: hidden; }
.mic-meter-fill { height: 100%; background: linear-gradient(90deg, #22c55e, #fbbf24); border-radius: 4px; transition: width 0.12s; }
.prejoin-toggles { display: flex; gap: 8px; margin-bottom: 18px; }
.prejoin-toggles button {
  flex: 1; display: flex; flex-direction: column; align-items: center; gap: 6px;
  background: #161b22; border: 1px solid #22c55e; color: #fff; border-radius: 10px;
  padding: 12px 6px; font-size: 12px; font-weight: 600; cursor: pointer;
}
.prejoin-toggles button.off { border-color: #30363d; color: #8b949e; }
.prejoin-toggles button ion-icon { font-size: 22px; }
.prejoin-actions { display: flex; gap: 10px; }
.prejoin-join-btn {
  flex: 2; background: #238636; color: #fff; border: none; border-radius: 10px;
  padding: 13px; font-size: 15px; font-weight: 700; cursor: pointer;
}
.prejoin-cancel-btn {
  flex: 1; background: transparent; color: #c9d1d9; border: 1px solid #30363d;
  border-radius: 10px; padding: 13px; font-size: 14px; font-weight: 600; cursor: pointer;
}

/* ── Pre-join status & privacy badges ── */
.prejoin-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.35);
  color: #fbbf24;
  font-size: 12px;
  font-weight: 600;
  padding: 4px 12px;
  border-radius: 20px;
  margin-bottom: 8px;
}

.prejoin-privacy-notice {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid #30363d;
  color: #8b949e;
  font-size: 12px;
  padding: 8px 12px;
  border-radius: 8px;
  margin-bottom: 14px;
}
.prejoin-privacy-notice ion-icon {
  font-size: 16px;
  color: #3fb950;
  flex-shrink: 0;
}

.pulse-dot-amber {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #f59e0b;
  box-shadow: 0 0 8px rgba(245, 158, 11, 0.6);
  animation: amberPulse 1.8s infinite;
}
@keyframes amberPulse {
  0% { transform: scale(0.95); opacity: 0.8; }
  50% { transform: scale(1.3); opacity: 1; }
  100% { transform: scale(0.95); opacity: 0.8; }
}

/* ── Fallback Letter Avatars (No circular bg, crisp white on card's dark blue) ── */
.avatar-letter {
  width: auto;
  height: auto;
  aspect-ratio: auto;
  border-radius: 0;
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
  color: #ffffff !important;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: clamp(40px, 9vw, 68px);
  font-weight: 700;
  user-select: none;
  line-height: 1;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.4);
}
.avatar-fallback.is-speaking .avatar-letter {
  border: none !important;
  box-shadow: none !important;
  color: #ffffff !important;
  text-shadow: 0 0 24px rgba(16, 185, 129, 0.75), 0 2px 10px rgba(0, 0, 0, 0.4);
}

.avatar-letter-sm {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #21262d;
  border: 1px solid #30363d;
  color: #f0f6fc;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 700;
  flex-shrink: 0;
  user-select: none;
}

/* ── Header lobby tag ── */
.lobby-count-tag {
  margin-left: 5px;
  font-size: 11px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 10px;
  background: rgba(245, 158, 11, 0.18);
  color: #fbbf24;
  border: 1px solid rgba(245, 158, 11, 0.35);
}

/* ── Sidebar sections: In Meeting vs Getting Ready (Lobby) ── */
.sidebar-section-title {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.5px;
  color: #8b949e;
  padding: 10px 14px 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.sidebar-lobby-section {
  margin-top: 16px;
  padding-top: 10px;
  border-top: 1px solid #21262d;
}
.lobby-badge-tag {
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 6px;
  background: rgba(245, 158, 11, 0.15);
  color: #fbbf24;
  font-weight: 600;
}
.lobby-user-item {
  opacity: 0.88;
}
.p-avatar-wrap {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
}
.lobby-pulse-dot {
  position: absolute;
  bottom: 0;
  right: 0;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #f59e0b;
  border: 2px solid #0d1117;
  animation: amberPulse 1.8s infinite;
}
.p-lobby-hint {
  font-size: 11px;
  color: #8b949e;
  margin-top: 2px;
}
.lobby-status-pill {
  font-size: 10px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 12px;
  background: rgba(245, 158, 11, 0.15);
  border: 1px solid rgba(245, 158, 11, 0.3);
  color: #fbbf24;
}

/* ── Live polls ── */
.poll-create { background: #161b22; border: 1px solid #30363d; border-radius: 10px; padding: 12px; margin-bottom: 4px; }
.poll-q-input, .poll-opt-input {
  width: 100%; background: #0d1117; border: 1px solid #30363d; border-radius: 8px;
  padding: 9px 12px; color: #fff; font-size: 13px; outline: none; margin-bottom: 8px;
}
.poll-q-input:focus, .poll-opt-input:focus { border-color: #1f6feb; }
.poll-opt-row { display: flex; gap: 6px; }
.poll-opt-row .poll-opt-input { flex: 1; }
.poll-opt-x { background: transparent; border: none; color: #f87171; font-size: 15px; cursor: pointer; padding: 0 6px; }
.poll-add-opt { background: transparent; border: none; color: #58a6ff; font-size: 13px; font-weight: 600; cursor: pointer; padding: 4px 0 8px; }
.poll-create-actions { display: flex; gap: 8px; }
.poll-create-actions .rooms-create-btn { flex: 2; }
.poll-create-actions .invite-later-btn { flex: 1; }
.poll-card { background: #161b22; border: 1px solid #30363d; border-radius: 10px; padding: 12px; }
.poll-q { font-size: 14px; font-weight: 700; margin-bottom: 10px; }
.poll-live-dot { color: #22c55e; font-size: 11px; font-weight: 700; text-transform: uppercase; margin-left: 6px; }
.poll-closed { color: #8b949e; font-size: 11px; font-weight: 700; text-transform: uppercase; margin-left: 6px; }
.poll-opt {
  position: relative; display: flex; align-items: center; justify-content: space-between;
  width: 100%; background: #0d1117; border: 1px solid #30363d; color: #fff;
  border-radius: 8px; padding: 9px 12px; font-size: 13px; margin-bottom: 6px;
  cursor: pointer; overflow: hidden; text-align: left;
}
.poll-opt:disabled { cursor: default; }
.poll-opt.mine { border-color: #1f6feb; }
.poll-bar { position: absolute; left: 0; top: 0; bottom: 0; background: rgba(31, 111, 235, 0.28); pointer-events: none; }
.poll-opt-text, .poll-opt-pct { position: relative; z-index: 1; }
.poll-opt-pct { font-weight: 700; color: #7dd3fc; }
.poll-foot { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: #8b949e; margin-top: 4px; }
.poll-end-btn { background: transparent; border: 1px solid #30363d; color: #c9d1d9; border-radius: 6px; padding: 4px 10px; font-size: 12px; cursor: pointer; }

/* ── Attendance ── */
.attend-row { background: #161b22; border: 1px solid #30363d; border-radius: 10px; padding: 10px 12px; }
.attend-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 2px; }
.attend-name { font-size: 14px; font-weight: 700; }
.attend-present { font-size: 11px; font-weight: 700; color: #22c55e; text-transform: uppercase; }
.attend-sub { font-size: 12px; color: #8b949e; }
.attend-email { font-size: 12px; color: #7dd3fc; word-break: break-all; }

/* Host invite-by-username row */
.invite-row { display: flex; gap: 8px; margin-bottom: 4px; }
.invite-input {
  flex: 1; background: #0d1117; border: 1px solid #30363d; border-radius: 8px;
  padding: 8px 10px; color: #fff; font-size: 13px; outline: none; min-width: 0;
}
.invite-input:focus { border-color: #1f6feb; }
.invite-btn {
  background: #238636; color: #fff; border: none; border-radius: 8px;
  padding: 8px 14px; font-size: 13px; font-weight: 700; cursor: pointer; white-space: nowrap;
}
.invite-btn:disabled { opacity: 0.5; }
.invite-msg { font-size: 12px; color: #4ade80; margin: 0 0 4px; }

.avatar-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  position: relative;
}
.avatar-img-wrap {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
  transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.avatar-fallback img {
  width: clamp(72px, 24%, 128px);
  aspect-ratio: 1/1;
  height: auto;
  border-radius: 50%;
  object-fit: cover;
  background: #30363d;
  border: 3px solid transparent;
  transition: all 0.25s ease;
}
.avatar-fallback.is-speaking .avatar-img-wrap {
  transform: scale(1.08);
}
.avatar-fallback.is-speaking img {
  border-color: #10b981;
  box-shadow: 0 0 24px rgba(16, 185, 129, 0.55);
}
.avatar-pulse-ring {
  position: absolute;
  width: clamp(84px, 28%, 148px);
  height: clamp(84px, 28%, 148px);
  border-radius: 50%;
  border: 2px solid rgba(16, 185, 129, 0.65);
  animation: avatarPulse 1.6s cubic-bezier(0.215, 0.61, 0.355, 1) infinite;
  pointer-events: none;
}
@keyframes avatarPulse {
  0% { transform: scale(0.9); opacity: 0.9; }
  50% { transform: scale(1.25); opacity: 0.35; }
  100% { transform: scale(1.4); opacity: 0; }
}
.audio-waves {
  position: absolute;
  bottom: -4px;
  background: rgba(15, 23, 42, 0.9);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(16, 185, 129, 0.4);
  border-radius: 12px;
  padding: 3px 8px;
  display: flex;
  align-items: center;
  gap: 3px;
  box-shadow: 0 4px 12px rgba(0,0,0,0.5);
}
.audio-waves span {
  display: block;
  width: 3px;
  height: 12px;
  background: #10b981;
  border-radius: 2px;
  animation: waveBar 0.8s ease-in-out infinite alternate;
}
.audio-waves span:nth-child(2) { animation-delay: 0.25s; height: 16px; background: #34d399; }
.audio-waves span:nth-child(3) { animation-delay: 0.5s; height: 10px; background: #6ee7b7; }
@keyframes waveBar {
  0% { transform: scaleY(0.3); }
  100% { transform: scaleY(1.3); }
}

.tile-overlays {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 10;
}
.participant-label {
  position: absolute;
  bottom: 12px;
  left: 12px;
  pointer-events: auto;
  background: rgba(15, 23, 42, 0.78);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.12);
  padding: 6px 12px;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 6px;
  color: #f8fafc;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
  max-width: calc(100% - 90px);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.role-icon { font-size: 13px; }
.role-icon.host { color: #f59e0b; }

.tile-badges {
  position: absolute;
  bottom: 12px;
  right: 12px;
  display: flex;
  gap: 6px;
  align-items: center;
  pointer-events: auto;
}
.badge {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4);
}
.hand-badge {
  color: #1e1e1e;
  background: #f59e0b;
  box-shadow: 0 0 14px rgba(245, 158, 11, 0.5);
  animation: floatHand 1.5s ease-in-out infinite alternate;
}
@keyframes floatHand {
  0% { transform: translateY(0); }
  100% { transform: translateY(-4px); }
}
.mute-badge {
  color: #fff;
  background: #ef4444;
  border: 1px solid rgba(255, 255, 255, 0.15);
}

.host-controls-overlay {
  position: absolute; top: 12px; left: 12px; display: none; gap: 8px; z-index: 10;
}
.participant-tile:hover .host-controls-overlay { display: flex; }
.hc-btn { width: 32px; height: 32px; border-radius: 8px; background: rgba(0,0,0,0.7); color: #fff; border: none; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 16px; backdrop-filter: blur(4px); transition: 0.2s; }
.hc-btn:hover { background: #30363d; }
.hc-btn.danger:hover { background: #ef4444; }

/* Reactions */
.floating-reactions { position: absolute; bottom: 0; left: 0; right: 0; height: 200px; pointer-events: none; z-index: 50; overflow: hidden; }
.floating-emoji {
  position: absolute; bottom: 0; font-size: 40px; display: flex; flex-direction: column; align-items: center;
  animation: floatUp 4s ease-out forwards;
}
.reactor-name { font-size: 11px; background: rgba(0,0,0,0.5); padding: 2px 6px; border-radius: 4px; color: #fff; margin-top: 4px; white-space: nowrap; }

@keyframes floatUp {
  0% { transform: translateY(50px) scale(0.5); opacity: 0; }
  10% { transform: translateY(0) scale(1.2); opacity: 1; }
  20% { transform: translateY(-20px) scale(1); opacity: 1; }
  100% { transform: translateY(-300px) scale(1); opacity: 0; }
}

/* Controls Bar */
.meeting-controls-wrapper {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 30;
  display: flex;
  justify-content: center;
  padding: 12px 16px calc(14px + env(safe-area-inset-bottom, 0px));
  background: none;
  border-top: none;
  pointer-events: none;
  transition: right 0.25s cubic-bezier(0.16, 1, 0.3, 1), opacity var(--nx-dur-med, 0.25s) ease, transform var(--nx-dur-med, 0.25s) ease;
}
.meeting-controls-wrapper.with-sidebar {
  right: 360px;
}
.meeting-controls-wrapper > * {
  pointer-events: auto;
}
/* Bottom navbar is static across all screens */
.meeting-controls-wrapper {
  opacity: 1 !important;
  transform: none !important;
  pointer-events: auto !important;
}

/* Floating in-call message toast (TikTok style: floats upwards as it fades) */
.floating-chat-toast {
  position: absolute;
  bottom: 84px;
  left: 20px;
  max-width: min(380px, calc(100vw - 40px));
  background: rgba(15, 20, 32, 0.94);
  border: 1px solid rgba(88, 166, 255, 0.4);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-radius: 14px;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  gap: 12px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.08);
  cursor: pointer;
  z-index: 45;
  animation: tiktokToastDrift 3.5s ease-out forwards;
}
.floating-chat-toast:hover {
  border-color: #58a6ff;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.75), 0 0 16px rgba(88, 166, 255, 0.3);
}

@keyframes tiktokToastDrift {
  0% {
    transform: translateY(0);
  }
  100% {
    transform: translateY(-20px);
  }
}
.fct-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: #21262d;
  border: 1px solid #30363d;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 13px;
  color: #f0f6fc;
  overflow: hidden;
  flex-shrink: 0;
}
.fct-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.fct-body {
  flex: 1;
  min-width: 0;
}
.fct-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 2px;
}
.fct-name {
  font-size: 13px;
  font-weight: 600;
  color: #e6edf3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fct-tag {
  font-size: 10px;
  color: #58a6ff;
  background: rgba(88, 166, 255, 0.12);
  padding: 1px 5px;
  border-radius: 4px;
  font-weight: 500;
}
.fct-msg {
  font-size: 13px;
  color: #c9d1d9;
  line-height: 1.35;
  word-break: break-word;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.fct-close {
  background: transparent;
  border: none;
  color: #8b949e;
  font-size: 18px;
  padding: 4px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  flex-shrink: 0;
}
.fct-close:hover {
  color: #f0f6fc;
  background: rgba(255, 255, 255, 0.1);
}
.chat-toast-anim-enter-active {
  transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
}
.chat-toast-anim-leave-active {
  transition: all 0.75s cubic-bezier(0.22, 1, 0.36, 1);
}
.chat-toast-anim-enter-from {
  opacity: 0;
  transform: translateY(24px) scale(0.92);
}
.chat-toast-anim-leave-to {
  opacity: 0;
  transform: translateY(-70px) scale(0.94);
}

.meeting-controls {
  background: rgba(15, 20, 32, 0.88);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 40px;
  padding: 8px 18px;
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  display: flex;
  justify-content: space-between;
  align-items: center;
  max-width: 980px;
  width: 100%;
  margin: 0 auto;
  gap: 12px;
}
@supports (backdrop-filter: blur(20px)) {
  .meeting-controls {
    backdrop-filter: blur(20px) saturate(1.3);
    -webkit-backdrop-filter: blur(20px) saturate(1.3);
  }
}

.controls-left {
  display: flex;
  gap: 8px;
  align-items: center;
  flex: 0 0 auto;
  min-width: 110px;
}
.controls-right {
  display: flex;
  gap: 8px;
  align-items: center;
  flex: 0 0 auto;
  min-width: 110px;
  justify-content: flex-end;
}
.controls-center {
  display: flex;
  gap: 10px;
  justify-content: center;
  align-items: center;
  flex: 1 1 auto;
  max-width: 100%;
  overflow-x: auto;
  scrollbar-width: none;
  padding: 2px;
}
.controls-center::-webkit-scrollbar { display: none; }
.controls-center .ctrl-btn { flex-shrink: 0; }

.room-status-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 20px;
  max-width: 180px;
}
.live-dot-mini {
  width: 7px;
  height: 7px;
  background: #10b981;
  border-radius: 50%;
  box-shadow: 0 0 8px #10b981;
  flex-shrink: 0;
}
.room-chip-title {
  font-size: 12px;
  font-weight: 600;
  color: #cbd5e1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ctrl-btn {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.07);
  color: #f1f5f9;
  font-size: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.18s cubic-bezier(0.4, 0, 0.2, 1);
}
.ctrl-btn:hover {
  background: rgba(255, 255, 255, 0.15);
  border-color: rgba(255, 255, 255, 0.2);
  transform: translateY(-2px);
}
.ctrl-btn.danger {
  background: #ef4444;
  border-color: #ef4444;
  color: #fff;
  box-shadow: 0 4px 14px rgba(239, 68, 68, 0.4);
}
.ctrl-btn.danger:hover {
  background: #dc2626;
  border-color: #dc2626;
}
.ctrl-btn.active-share {
  background: #38bdf8;
  border-color: #38bdf8;
  color: #0f172a;
  box-shadow: 0 4px 14px rgba(56, 189, 248, 0.4);
}
.ctrl-btn.active-hand {
  background: #f59e0b;
  border-color: #f59e0b;
  color: #000;
  box-shadow: 0 4px 14px rgba(245, 158, 11, 0.4);
}

.end-btn, .leave-btn {
  background: #ef4444 !important;
  border-color: #ef4444 !important;
  color: #fff !important;
  box-shadow: 0 4px 16px rgba(239, 68, 68, 0.45);
}
.end-btn:hover, .leave-btn:hover {
  background: #dc2626 !important;
}

/* Labeled action pills */
.labeled-btn {
  width: auto;
  height: 44px;
  padding: 0 16px 0 12px;
  border-radius: 22px;
  gap: 7px;
  font-size: 19px;
}
.ctrl-label {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.2px;
  white-space: nowrap;
}

/* Collaborative Live Notes Sidebar */
.notes-sidebar {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 14px;
  gap: 12px;
}
.notes-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.notes-badge {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.5px;
  color: #38bdf8;
  background: rgba(56, 189, 248, 0.15);
  padding: 3px 8px;
  border-radius: 6px;
}
.notes-actions {
  display: flex;
  gap: 6px;
}
.notes-action-btn {
  padding: 4px 8px;
  background: #21262d;
  border: 1px solid #30363d;
  color: #c9d1d9;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: 0.15s;
}
.notes-action-btn:hover { background: #30363d; color: #fff; }
.notes-action-btn.danger:hover { background: #da3633; color: #fff; border-color: #da3633; }
.notes-textarea {
  flex: 1;
  width: 100%;
  min-height: 250px;
  background: #0d1117;
  border: 1px solid #30363d;
  border-radius: 12px;
  padding: 12px;
  color: #e6edf3;
  font-size: 13px;
  font-family: inherit;
  line-height: 1.5;
  resize: none;
  outline: none;
  transition: border-color 0.2s;
}
.notes-textarea:focus { border-color: #38bdf8; }
.notes-synced-status {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #8b949e;
}
.notes-synced-status .sync-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #4ade80;
}
.notes-synced-dot {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #38bdf8;
}

/* Overlays */
.requests-overlay, .waiting-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.8); backdrop-filter: blur(10px); z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 20px; }
.requests-panel { background: #161b22; border: 1px solid #30363d; border-radius: 16px; width: 100%; max-width: 400px; max-height: 80vh; display: flex; flex-direction: column; }
.panel-header { padding: 16px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #30363d; }
.panel-header h3 { margin: 0; font-size: 16px; color: #e6edf3; }
.requests-list { padding: 12px; overflow-y: auto; }
.request-item { display: flex; justify-content: space-between; align-items: center; padding: 12px; background: #21262d; border-radius: 8px; margin-bottom: 8px; }
.user-info { display: flex; align-items: center; gap: 12px; }
.req-avatar { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; }
.user-names { display: flex; flex-direction: column; }
.full-name { font-weight: 500; font-size: 14px; color: #e6edf3; }
.username { font-size: 12px; color: #8b949e; }
.req-actions { display: flex; gap: 8px; }
.req-btn { padding: 6px 12px; border-radius: 6px; font-size: 12px; font-weight: 600; cursor: pointer; border: none; }
.req-btn.approve { background: #238636; color: #fff; }
.req-btn.deny { background: transparent; border: 1px solid #8b949e; color: #c9d1d9; }

.waiting-content { text-align: center; }
.loading-pulse { width: 40px; height: 40px; border: 3px solid #58a6ff; border-top-color: transparent; border-radius: 50%; animation: spin 1s linear infinite; margin: 0 auto 20px; }
@keyframes spin { to { transform: rotate(360deg); } }
.waiting-content h3 { color: #e6edf3; font-size: 20px; margin: 0 0 8px; }
.waiting-content p { color: #8b949e; margin-bottom: 24px; }
.cancel-join-btn { background: #21262d; border: 1px solid #30363d; color: #c9d1d9; padding: 8px 16px; border-radius: 8px; font-weight: 500; cursor: pointer; }

@media (max-width: 800px) {
  .space-main-content {
    flex-direction: column;
    height: calc(100vh - 54px);
    width: 100vw;
  }
  .meeting-viewport.sidebar-open { padding-right: 0; }
  
/* ── Spotlight / Pinned Mode (Participant card takes up the whole screen) ── */
.meeting-viewport.has-spotlight {
  position: relative !important;
  display: block !important;
  width: 100% !important;
  height: 100% !important;
  padding: 12px 16px 88px !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
}
.meeting-viewport.has-spotlight.sidebar-open {
  padding-right: 380px !important;
}

/* Spotlighted tile takes up the whole screen */
.meeting-viewport.has-spotlight .participant-tile.is-spotlight {
  position: absolute !important;
  top: 12px !important;
  left: 16px !important;
  right: 16px !important;
  bottom: 88px !important;
  width: calc(100% - 32px) !important;
  height: calc(100% - 100px) !important;
  max-width: 100% !important;
  max-height: 100% !important;
  aspect-ratio: auto !important;
  border-radius: 18px !important;
  z-index: 5 !important;
  border: 2px solid rgba(56, 139, 253, 0.55) !important;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(255, 255, 255, 0.1) !important;
  cursor: pointer !important;
  margin: 0 !important;
}
.meeting-viewport.has-spotlight.sidebar-open .participant-tile.is-spotlight {
  right: 380px !important;
  width: calc(100% - 396px) !important;
}
.meeting-viewport.has-spotlight .participant-tile.is-spotlight .video-wrapper video {
  object-fit: contain !important;
}

/* Non-spotlight participant tiles become floating thumbnails */
.meeting-viewport.has-spotlight .participant-tile:not(.is-spotlight) {
  position: absolute !important;
  bottom: 98px !important;
  right: calc(24px + var(--thumb-index, 0) * 148px) !important;
  width: 136px !important;
  height: 84px !important;
  max-width: 136px !important;
  max-height: 84px !important;
  aspect-ratio: 16 / 9 !important;
  border-radius: 12px !important;
  z-index: 25 !important;
  cursor: pointer !important;
  background: rgba(13, 17, 23, 0.88) !important;
  backdrop-filter: blur(14px) !important;
  border: 1.5px solid rgba(255, 255, 255, 0.18) !important;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65) !important;
  transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.2s ease, box-shadow 0.2s ease !important;
  margin: 0 !important;
  overflow: hidden !important;
}
.meeting-viewport.has-spotlight.sidebar-open .participant-tile:not(.is-spotlight) {
  right: calc(388px + var(--thumb-index, 0) * 148px) !important;
}
.meeting-viewport.has-spotlight .participant-tile:not(.is-spotlight):hover {
  transform: translateY(-4px) scale(1.05) !important;
  border-color: #388bfd !important;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.8), 0 0 0 2px rgba(56, 139, 253, 0.45) !important;
}

/* Spotlight unpin badge & pin button */
.spotlight-unpin-pill {
  position: absolute;
  top: 12px;
  left: 12px;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 7px;
  background: rgba(15, 23, 42, 0.85);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(56, 139, 253, 0.45);
  color: #7dd3fc;
  padding: 5px 12px;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}
.spotlight-unpin-pill:hover {
  background: rgba(220, 38, 38, 0.9);
  border-color: #ef4444;
  color: #fff;
}
.spotlight-unpin-pill .unpin-x-btn {
  background: rgba(255, 255, 255, 0.2);
  border: none;
  color: currentColor;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  cursor: pointer;
  margin-left: 2px;
}
.tile-action-btn.pin-btn {
  background: rgba(13, 17, 23, 0.65);
  border: 1px solid rgba(255, 255, 255, 0.15);
  color: #c9d1d9;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 13px;
  transition: all 0.15s ease;
}
.tile-action-btn.pin-btn:hover,
.tile-action-btn.pin-btn.is-pinned {
  background: #388bfd;
  border-color: #388bfd;
  color: #fff;
}


/* ── Gen Z Feature #1: Danmaku, Stream Chat Stack & Emoji Burst Styles ── */
.danmaku-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  z-index: 45;
}
.danmaku-bullet {
  position: absolute;
  right: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  background: rgba(13, 17, 23, 0.84);
  backdrop-filter: blur(14px);
  border: 1.5px solid rgba(255, 255, 255, 0.18);
  border-radius: 24px;
  padding: 6px 14px 6px 8px;
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  will-change: transform;
  animation: danmakuSlide var(--danmaku-dur, 7s) linear forwards;
}
.danmaku-avatar {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #388bfd;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}
.danmaku-name {
  color: #7dd3fc;
  font-size: 12px;
  font-weight: 700;
}
.danmaku-text {
  color: #f0f6fc;
}

@keyframes danmakuSlide {
  0% { transform: translate3d(100vw, 0, 0); }
  100% { transform: translate3d(-120%, 0, 0); }
}

/* TikTok Live Style Stream Chat Stack */
.stream-chat-stack {
  position: absolute;
  bottom: 96px;
  left: 16px;
  width: min(340px, calc(100% - 32px));
  max-height: 180px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  pointer-events: none;
  z-index: 40;
  overflow: hidden;
}
.stream-chat-card {
  display: flex;
  align-items: baseline;
  gap: 6px;
  background: rgba(13, 17, 23, 0.78);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 12px;
  padding: 6px 12px;
  color: #e6edf3;
  font-size: 13px;
  line-height: 1.35;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
  animation: streamChatIn 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards, streamChatFadeOut 0.5s ease 4.2s forwards;
}
.stream-chat-sender {
  font-weight: 700;
  font-size: 12px;
  color: #58a6ff;
  white-space: nowrap;
}
.stream-chat-card.is-me .stream-chat-sender {
  color: #34d399;
}
.stream-chat-msg {
  color: #f0f6fc;
  word-break: break-word;
}

@keyframes streamChatIn {
  from { opacity: 0; transform: translateY(14px) scale(0.95); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes streamChatFadeOut {
  from { opacity: 1; }
  to { opacity: 0; transform: translateY(-8px); }
}

/* TikTok Style Floating Emoji Burst Container */
.emoji-burst-container {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  z-index: 48;
}
.emoji-burst-particle {
  position: absolute;
  bottom: 84px;
  font-size: 36px;
  line-height: 1;
  user-select: none;
  will-change: transform, opacity;
  animation: emojiFloatUp var(--burst-dur, 2.6s) cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
}

@keyframes emojiFloatUp {
  0% {
    transform: translate3d(0, 0, 0) scale(0.4) rotate(0deg);
    opacity: 0;
  }
  12% {
    transform: translate3d(calc(var(--drift) * 0.2), -40px, 0) scale(1.35) rotate(var(--rot));
    opacity: 1;
  }
  75% {
    opacity: 0.95;
  }
  100% {
    transform: translate3d(var(--drift), -460px, 0) scale(1.1) rotate(calc(var(--rot) * 1.5));
    opacity: 0;
  }
}

/* Gen Z Vibe Dock */
.genz-vibe-dock {
  position: absolute;
  bottom: 88px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(18, 24, 38, 0.94);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(56, 139, 253, 0.45);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(255, 255, 255, 0.1);
  border-radius: 20px;
  padding: 14px 16px;
  z-index: 60;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: min(500px, calc(100vw - 24px));
}
.vibe-dock-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.vibe-dock-title {
  font-size: 13px;
  font-weight: 700;
  color: #e6edf3;
  letter-spacing: 0.5px;
  display: flex;
  align-items: center;
  gap: 6px;
}
.vibe-dock-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}
.danmaku-toggle-btn {
  background: #21262d;
  border: 1px solid #30363d;
  color: #8b949e;
  border-radius: 12px;
  padding: 3px 10px;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s ease;
}
.danmaku-toggle-btn.active {
  background: rgba(56, 139, 253, 0.2);
  border-color: #388bfd;
  color: #58a6ff;
}
.vibe-dock-close {
  background: none;
  border: none;
  color: #8b949e;
  font-size: 16px;
  cursor: pointer;
}
.vibe-dock-close:hover {
  color: #fff;
}

/* Slang Pills Row */
.slang-pills-row {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 2px;
  scrollbar-width: none;
}
.slang-pills-row::-webkit-scrollbar { display: none; }
.slang-pill-btn {
  background: #21283b;
  border: 1px solid #303e5a;
  color: #e6edf3;
  border-radius: 14px;
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.15s ease;
}
.slang-pill-btn:hover {
  background: #388bfd;
  border-color: #58a6ff;
  color: #fff;
  transform: translateY(-2px) scale(1.05);
}
.slang-pill-btn:active {
  transform: scale(0.95);
}

/* Burst Emojis Row */
.burst-emojis-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}
.burst-emoji-btn {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 14px;
  font-size: 24px;
  flex: 1;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.12s cubic-bezier(0.16, 1, 0.3, 1);
}
.burst-emoji-btn:hover {
  background: rgba(255, 255, 255, 0.16);
  transform: scale(1.2) translateY(-3px);
}
.burst-emoji-btn:active {
  transform: scale(0.85);
}

/* Floating Spammer Button */
.floating-heart-spammer {
  position: absolute;
  bottom: 88px;
  right: 18px;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #ff5e62, #ff9966);
  border: 2px solid rgba(255, 255, 255, 0.4);
  box-shadow: 0 8px 24px rgba(255, 94, 98, 0.5), inset 0 2px 4px rgba(255, 255, 255, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  cursor: pointer;
  z-index: 52;
  transition: all 0.12s ease;
}
.floating-heart-spammer:hover {
  transform: scale(1.15) translateY(-2px);
  box-shadow: 0 12px 30px rgba(255, 94, 98, 0.7);
}
.floating-heart-spammer:active {
  transform: scale(0.88);
}
.vibe-btn.active-vibe {
  background: #f59e0b !important;
  color: #fff !important;
  box-shadow: 0 0 16px rgba(245, 158, 11, 0.55);
}

.sidebar-panel {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    width: 100%;
    max-width: 100%;
    border-left: none;
    z-index: 50;
  }
  .meeting-controls-wrapper.with-sidebar {
    right: 0;
  }

  /* ── Mobile More Sheet ────────────────────────────── */
  .mobile-more-btn {
    display: inline-flex !important;
  }
  .header-tool-extra {
    display: none !important;
  }

  /* ── Video Viewport: Fill mobile screen evenly ───────── */
  .meeting-viewport {
    display: grid;
    padding: 8px 8px 84px 8px;
    gap: 8px;
    width: 100%;
    height: 100%;
    max-width: 100%;
    max-height: 100%;
    min-width: 0;
    min-height: 0;
    box-sizing: border-box;
    align-content: stretch;
    justify-content: stretch;
    place-content: stretch;
  }

  /* 1 Participant: Full height portrait hero */
  .meeting-viewport.grid-1 {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    padding: 8px 8px 84px 8px;
  }
  .meeting-viewport.grid-1 .participant-tile {
    width: 100%;
    height: 100%;
    max-width: 100%;
    max-height: 100%;
    aspect-ratio: auto;
    border-radius: 16px;
  }

  /* 2 Participants: Stacked vertically, 50% height each */
  .meeting-viewport.grid-2 {
    display: grid;
    grid-template-columns: 1fr;
    grid-template-rows: 1fr 1fr;
    gap: 8px;
    width: 100%;
    height: 100%;
    padding: 8px 8px 84px 8px;
  }
  .meeting-viewport.grid-2 .participant-tile {
    width: 100%;
    height: 100%;
    max-width: 100%;
    max-height: 100%;
    aspect-ratio: auto;
    border-radius: 14px;
  }

  /* 3 Participants: Presenter/speaker on top row taking full width (1 / -1), other 2 tiles below side-by-side */
  .meeting-viewport.grid-3 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1.15fr 0.85fr;
    gap: 8px;
    width: 100%;
    height: 100%;
    padding: 8px 8px 84px 8px;
  }
  .meeting-viewport.grid-3 .participant-tile {
    width: 100%;
    height: 100%;
    max-width: 100%;
    max-height: 100%;
    aspect-ratio: auto;
    border-radius: 14px;
    grid-column: auto;
    order: 0;
  }
  .meeting-viewport.grid-3 .participant-tile.is-top-presenter {
    grid-column: 1 / -1 !important;
    order: -10 !important;
    width: 100% !important;
    height: 100% !important;
    max-width: 100% !important;
    margin: 0 !important;
  }

  /* 4 Participants: 2x2 equal grid */
  .meeting-viewport.grid-4 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 1fr 1fr;
    gap: 8px;
    width: 100%;
    height: 100%;
    padding: 8px 8px 84px 8px;
  }
  .meeting-viewport.grid-4 .participant-tile {
    width: 100%;
    height: 100%;
    max-width: 100%;
    max-height: 100%;
    aspect-ratio: auto;
    border-radius: 14px;
  }

  /* 5-6 Participants */
  .meeting-viewport.grid-6 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: repeat(3, 1fr);
    gap: 6px;
    width: 100%;
    height: 100%;
    padding: 6px 6px 84px 6px;
  }
  .meeting-viewport.grid-6 .participant-tile {
    width: 100%;
    height: 100%;
    max-width: 100%;
    max-height: 100%;
    aspect-ratio: auto;
    border-radius: 12px;
  }

  /* 7+ Participants */
  .meeting-viewport.grid-many {
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-auto-rows: minmax(130px, 1fr);
    gap: 6px;
    width: 100%;
    height: 100%;
    padding: 6px 6px 84px 6px;
    overflow-y: auto;
  }
  .meeting-viewport.grid-many .participant-tile {
    width: 100%;
    height: 100%;
    min-height: 130px;
    aspect-ratio: auto;
    border-radius: 12px;
  }

  .participant-tile {
    width: 100%;
    height: 100%;
    max-width: 100%;
    max-height: 100%;
    aspect-ratio: auto;
    border-radius: 14px;
    overflow: hidden;
  }

  .video-wrapper {
    width: 100%;
    height: 100%;
  }

  .video-wrapper video {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .video-wrapper video.screen-share-video {
    object-fit: contain;
  }

  /* Disable hover stickiness on touch devices */
  .participant-tile:hover .host-controls-overlay {
    display: none !important;
  }

  /* ── Mobile Controls Bar: Centered, Compact, No Overflow ─ */
  .meeting-controls-wrapper {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 8px 10px calc(10px + env(safe-area-inset-bottom, 0px));
    display: flex;
    justify-content: center;
    width: 100%;
    box-sizing: border-box;
  }

  .meeting-controls {
    width: auto !important;
    max-width: calc(100vw - 16px) !important;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(15, 20, 32, 0.94);
    backdrop-filter: blur(24px);
    -webkit-backdrop-filter: blur(24px);
    border-radius: 40px;
    padding: 6px 12px;
    gap: 8px;
    box-sizing: border-box;
    box-shadow: 0 12px 36px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(255, 255, 255, 0.1);
  }

  .controls-left,
  .controls-right,
  .mobile-hide-ctrl {
    display: none !important;
  }

  .controls-center {
    display: flex;
    gap: 8px;
    justify-content: center;
    align-items: center;
    flex: 0 0 auto;
    max-width: 100%;
    overflow: visible;
    padding: 0;
  }

  .labeled-btn .ctrl-label {
    display: none !important;
  }

  .ctrl-btn {
    width: 44px;
    height: 44px;
    min-width: 44px;
    border-radius: 50%;
    font-size: 20px;
    padding: 0;
    flex-shrink: 0;
  }

  .ctrl-btn.end-btn,
  .ctrl-btn.leave-btn {
    width: 46px;
    height: 44px;
    min-width: 46px;
    border-radius: 24px;
    background: #dc2626 !important;
    color: #fff !important;
    box-shadow: 0 4px 14px rgba(220, 38, 38, 0.45);
  }
}

/* ── Mobile Options Bottom Sheet Styles ───────────────────── */
.mobile-more-btn {
  display: none;
}

.mobile-more-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.65);
  backdrop-filter: blur(4px);
  z-index: 100;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.mobile-more-sheet {
  background: #161b22;
  border-top: 1px solid #30363d;
  border-radius: 20px 20px 0 0;
  width: 100%;
  max-width: 520px;
  padding: 12px 20px calc(24px + env(safe-area-inset-bottom, 0px));
  box-shadow: 0 -10px 40px rgba(0, 0, 0, 0.6);
  animation: slideUpSheet 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes slideUpSheet {
  from { transform: translateY(100%); }
  to { transform: translateY(0); }
}

.sheet-handle {
  width: 36px;
  height: 4px;
  border-radius: 2px;
  background: #484f58;
  margin: 0 auto 12px;
}

.sheet-title {
  font-size: 14px;
  font-weight: 700;
  color: #8b949e;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: 16px;
  text-align: center;
}

.sheet-items-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px 10px;
}

.sheet-item-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  background: #21262d;
  border: 1px solid #30363d;
  border-radius: 12px;
  padding: 12px 8px;
  color: #e6edf3;
  cursor: pointer;
  transition: all 0.2s ease;
}

.sheet-item-btn:active {
  background: #30363d;
  transform: scale(0.96);
}

.sheet-item-icon {
  font-size: 22px;
  color: #58a6ff;
  display: flex;
  align-items: center;
  justify-content: center;
}

.sheet-item-btn span {
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

@media (max-width: 640px) {
  .meeting-header {
    padding: 8px 12px;
    height: 52px;
    min-height: 52px;
    gap: 8px;
  }
  .header-left {
    gap: 8px;
    min-width: 0;
    flex: 1;
    overflow: hidden;
  }
  .meeting-title {
    font-size: 14px;
    font-weight: 700;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
    color: #fff;
  }
  .live-indicator {
    padding: 2px 6px;
    border-radius: 4px;
  }
  .live-indicator span {
    display: inline;
    font-size: 10px;
  }
  .timer-badge {
    font-size: 12px;
    padding-left: 6px;
    white-space: nowrap;
  }
  .recording-badge {
    font-size: 11px;
  }
  .header-right {
    gap: 2px;
    flex-shrink: 0;
  }
  .header-right ion-button {
    font-size: 18px;
    --padding-start: 4px;
    --padding-end: 4px;
  }
  .btn-label {
    font-size: 11px;
    margin-left: 2px;
  }
}

.saving-rec-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  backdrop-filter: blur(6px);
  z-index: 999999;
  display: flex;
  align-items: center;
  justify-content: center;
}
.saving-rec-box {
  background: #161b22;
  border: 1px solid #30363d;
  border-radius: 12px;
  padding: 20px 28px;
  display: flex;
  align-items: center;
  gap: 14px;
  color: #fff;
  font-size: 15px;
  font-weight: 600;
  box-shadow: 0 10px 30px rgba(0,0,0,0.6);
}

/* ── Gen Z Feature #2: Live Meme Soundboard Styles ── */
.soundboard-ctrl-btn {
  position: relative;
}
.ctrl-cooldown-pill {
  position: absolute;
  top: -4px;
  right: -4px;
  background: #f59e0b;
  color: #0d1117;
  font-size: 9px;
  font-weight: 800;
  border-radius: 10px;
  padding: 1px 4px;
  line-height: 1;
}

/* Room Floating Soundbite Toast */
.room-soundbite-toast {
  position: absolute;
  top: 72px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(18, 24, 38, 0.94);
  border: 1px solid rgba(245, 158, 11, 0.5);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-radius: 24px;
  padding: 8px 18px;
  display: flex;
  align-items: center;
  gap: 10px;
  box-shadow: 0 10px 32px rgba(0, 0, 0, 0.65), 0 0 20px rgba(245, 158, 11, 0.3);
  z-index: 55;
  font-size: 13px;
  color: #f0f6fc;
  pointer-events: none;
}
.rst-icon {
  font-size: 18px;
  line-height: 1;
}
.rst-text strong {
  color: #fbbf24;
}
.rst-text em {
  color: #58a6ff;
  font-style: normal;
  font-weight: 700;
}
.rst-speaker {
  font-size: 14px;
  animation: sfxPulse 0.6s infinite alternate;
}
@keyframes sfxPulse {
  from { transform: scale(0.9); }
  to { transform: scale(1.2); }
}

.soundbite-toast-anim-enter-active,
.soundbite-toast-anim-leave-active {
  transition: all 0.32s cubic-bezier(0.16, 1, 0.3, 1);
}
.soundbite-toast-anim-enter-from,
.soundbite-toast-anim-leave-to {
  opacity: 0;
  transform: translate(-50%, -16px) scale(0.94);
}

/* Card Soundbite Pill (Appears over participant's card) */
.card-soundbite-pill {
  position: absolute;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.92), rgba(245, 158, 11, 0.92));
  border: 1px solid rgba(255, 255, 255, 0.4);
  backdrop-filter: blur(8px);
  border-radius: 20px;
  padding: 4px 12px;
  display: flex;
  align-items: center;
  gap: 6px;
  z-index: 25;
  box-shadow: 0 6px 20px rgba(245, 158, 11, 0.55);
  pointer-events: none;
}
.cs-emoji {
  font-size: 14px;
  line-height: 1;
}
.cs-label {
  font-size: 11px;
  font-weight: 800;
  color: #ffffff;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.5);
  white-space: nowrap;
}
.cs-eq {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 12px;
}
.cs-eq span {
  width: 2.5px;
  background: #ffffff;
  border-radius: 1px;
  animation: eqBounce 0.4s ease-in-out infinite alternate;
}
.cs-eq span:nth-child(1) { height: 6px; animation-delay: 0.1s; }
.cs-eq span:nth-child(2) { height: 11px; animation-delay: 0.25s; }
.cs-eq span:nth-child(3) { height: 7px; animation-delay: 0.05s; }

@keyframes eqBounce {
  from { height: 3px; }
  to { height: 12px; }
}

.sound-badge-pop-enter-active,
.sound-badge-pop-leave-active {
  transition: all 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.sound-badge-pop-enter-from,
.sound-badge-pop-leave-to {
  opacity: 0;
  transform: translate(-50%, -10px) scale(0.85);
}

/* Vibe Dock Tabs */
.vibe-dock-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  background: rgba(255, 255, 255, 0.06);
  padding: 3px;
  border-radius: 12px;
}
.vibe-tab-btn {
  background: transparent;
  border: none;
  color: #8b949e;
  font-size: 12px;
  font-weight: 700;
  padding: 5px 12px;
  border-radius: 9px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
  transition: all 0.2s ease;
}
.vibe-tab-btn.active {
  background: #388bfd;
  color: #ffffff;
  box-shadow: 0 2px 10px rgba(56, 139, 253, 0.4);
}
.tab-cooldown-badge {
  background: rgba(245, 158, 11, 0.3);
  color: #fbbf24;
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 6px;
}

/* Soundboard Tab Content */
.soundboard-tab-content {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.soundboard-cooldown-bar {
  background: rgba(245, 158, 11, 0.16);
  border: 1px solid rgba(245, 158, 11, 0.4);
  border-radius: 10px;
  padding: 6px 12px;
  font-size: 11px;
  color: #fbbf24;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-weight: 600;
  animation: pulseBar 1.5s infinite;
}
@keyframes pulseBar {
  0% { opacity: 0.9; }
  50% { opacity: 0.6; }
  100% { opacity: 0.9; }
}

/* Meme Sound Buttons Grid */
.meme-sound-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
  gap: 8px;
  max-height: 220px;
  overflow-y: auto;
  padding: 2px;
}
.meme-sound-grid::-webkit-scrollbar {
  width: 5px;
}
.meme-sound-grid::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 4px;
}

.meme-sound-btn {
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 12px;
  padding: 9px 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  cursor: pointer;
  transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
  text-align: center;
}
.meme-sound-btn:hover:not(:disabled) {
  background: rgba(56, 139, 253, 0.2);
  border-color: #388bfd;
  transform: translateY(-2px);
  box-shadow: 0 4px 14px rgba(56, 139, 253, 0.25);
}
.meme-sound-btn:active:not(:disabled) {
  transform: scale(0.96);
}
.meme-sound-btn.on-cooldown {
  opacity: 0.45;
  cursor: not-allowed;
  filter: grayscale(0.5);
}
.ms-emoji {
  font-size: 20px;
  line-height: 1;
}
.ms-label {
  font-size: 11px;
  font-weight: 700;
  color: #f0f6fc;
  white-space: nowrap;
}
.ms-tag {
  font-size: 9px;
  color: #8b949e;
  text-transform: uppercase;
  letter-spacing: 0.4px;
}

/* Soundboard Footer Controls */
.soundboard-footer-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 6px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}
.sfx-vol-slider-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  color: #8b949e;
  font-size: 13px;
}
.sfx-vol-slider {
  flex: 1;
  accent-color: #388bfd;
  height: 4px;
  cursor: pointer;
}
.sfx-vol-val {
  font-size: 11px;
  color: #c9d1d9;
  font-weight: 600;
  min-width: 30px;
}
.sfx-mute-toggle {
  background: rgba(56, 139, 253, 0.18);
  border: 1px solid rgba(56, 139, 253, 0.35);
  color: #58a6ff;
  border-radius: 8px;
  padding: 4px 10px;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.18s ease;
}
.sfx-mute-toggle.muted {
  background: rgba(239, 68, 68, 0.18);
  border-color: rgba(239, 68, 68, 0.4);
  color: #f87171;
}


/* ── Gen Z Feature #3: Lofi & Study Beats Radio Styles ── */
.tab-pulse-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 8px #10b981;
  animation: pulseDot 1.4s infinite;
}
@keyframes pulseDot {
  0% { transform: scale(0.9); opacity: 0.8; }
  50% { transform: scale(1.3); opacity: 1; }
  100% { transform: scale(0.9); opacity: 0.8; }
}

/* Floating Mini Lofi Pill (Top Viewport) */
.floating-lofi-pill {
  position: absolute;
  top: 14px;
  left: 20px;
  background: rgba(18, 24, 38, 0.92);
  border: 1px solid rgba(16, 185, 129, 0.4);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-radius: 24px;
  padding: 6px 14px;
  display: flex;
  align-items: center;
  gap: 8px;
  z-index: 50;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5), 0 0 16px rgba(16, 185, 129, 0.2);
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}
.floating-lofi-pill:hover {
  transform: translateY(-2px);
  border-color: #10b981;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65), 0 0 20px rgba(16, 185, 129, 0.35);
}
.flp-icon {
  font-size: 16px;
  line-height: 1;
}
.flp-info {
  display: flex;
  align-items: center;
  gap: 6px;
}
.flp-name {
  font-size: 12px;
  font-weight: 700;
  color: #f0f6fc;
}
.flp-eq {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 12px;
}
.flp-eq span {
  width: 2px;
  background: #10b981;
  border-radius: 1px;
  animation: eqBounce 0.4s ease-in-out infinite alternate;
}
.flp-eq span:nth-child(1) { height: 5px; animation-delay: 0.05s; }
.flp-eq span:nth-child(2) { height: 11px; animation-delay: 0.2s; }
.flp-eq span:nth-child(3) { height: 7px; animation-delay: 0.12s; }

.flp-vol {
  font-size: 10px;
  font-weight: 700;
  color: #10b981;
  background: rgba(16, 185, 129, 0.15);
  padding: 1px 6px;
  border-radius: 8px;
}
.flp-toggle {
  background: rgba(255, 255, 255, 0.1);
  border: none;
  color: #e6edf3;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.15s ease;
}
.flp-toggle:hover {
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
}
.lofi-pill-fade-enter-active,
.lofi-pill-fade-leave-active {
  transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}
.lofi-pill-fade-enter-from,
.lofi-pill-fade-leave-to {
  opacity: 0;
  transform: translateY(-12px) scale(0.92);
}

/* Now Playing Hero Card in Dock */
.lofi-hero-player {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.18), rgba(56, 139, 253, 0.12));
  border: 1px solid rgba(16, 185, 129, 0.35);
  border-radius: 14px;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  gap: 12px;
  transition: all 0.25s ease;
  position: relative;
  overflow: hidden;
}
.lofi-hero-player.fx-scratch {
  animation: capcutScratch 0.5s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
  border-color: #a855f7 !important;
  box-shadow: 0 0 24px rgba(168, 85, 247, 0.45);
}
.lofi-hero-player.fx-sweep {
  animation: capcutSweep 0.55s ease-in-out both;
  border-color: #38bdf8 !important;
  box-shadow: 0 0 28px rgba(56, 189, 248, 0.5);
}
.lofi-hero-player.fx-tapestop {
  animation: capcutTapeStop 0.5s ease both;
  border-color: #f59e0b !important;
  box-shadow: 0 0 24px rgba(245, 158, 11, 0.45);
}
.lofi-hero-player.fx-whoosh {
  animation: capcutWhoosh 0.45s cubic-bezier(0.16, 1, 0.3, 1) both;
  border-color: #ec4899 !important;
  box-shadow: 0 0 30px rgba(236, 72, 153, 0.5);
}
.lofi-hero-player.fx-crossfade {
  animation: capcutCrossfade 0.6s ease both;
}

@keyframes capcutScratch {
  0% { transform: scale(1) rotate(0deg); }
  25% { transform: scale(0.94) rotate(-3deg); }
  50% { transform: scale(0.97) rotate(3deg); }
  75% { transform: scale(0.96) rotate(-1.5deg); }
  100% { transform: scale(1) rotate(0deg); }
}

@keyframes capcutSweep {
  0% { transform: scale(1); filter: brightness(1) blur(0px); }
  40% { transform: scale(0.95); filter: brightness(0.7) blur(1.5px); }
  70% { transform: scale(1.03); filter: brightness(1.2) blur(0px); }
  100% { transform: scale(1); filter: brightness(1) blur(0px); }
}

@keyframes capcutTapeStop {
  0% { transform: scale(1) translateX(0); }
  20% { transform: scale(0.97) translateX(-4px); }
  40% { transform: scale(0.97) translateX(4px); }
  60% { transform: scale(0.98) translateX(-2px); }
  100% { transform: scale(1) translateX(0); }
}

@keyframes capcutWhoosh {
  0% { transform: scale(1); opacity: 1; }
  35% { transform: scale(0.92); opacity: 0.8; }
  65% { transform: scale(1.06); opacity: 1; filter: brightness(1.25); }
  100% { transform: scale(1); opacity: 1; filter: brightness(1); }
}

@keyframes capcutCrossfade {
  0% { opacity: 0.6; transform: scale(0.98); }
  100% { opacity: 1; transform: scale(1); }
}

/* CapCut Sound Transitions Bar */
.lofi-transitions-bar {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  padding: 8px 10px;
  margin: 8px 0;
}
.ltb-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}
.ltb-title {
  font-size: 11px;
  font-weight: 700;
  color: #c9d1d9;
  letter-spacing: 0.3px;
}
.ltb-badge {
  font-size: 10px;
  font-weight: 800;
  background: rgba(56, 189, 248, 0.15);
  color: #38bdf8;
  border: 1px solid rgba(56, 189, 248, 0.35);
  padding: 1px 6px;
  border-radius: 8px;
}
.ltb-pills {
  display: flex;
  align-items: center;
  gap: 5px;
  overflow-x: auto;
  scrollbar-width: none;
  padding-bottom: 2px;
}
.ltb-pills::-webkit-scrollbar {
  display: none;
}
.ltb-pill {
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  padding: 4px 8px;
  display: flex;
  align-items: center;
  gap: 4px;
  color: #8b949e;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.18s ease;
  flex-shrink: 0;
}
.ltb-pill:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #f0f6fc;
}
.ltb-pill.is-selected {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.25), rgba(56, 189, 248, 0.25));
  border-color: #38bdf8;
  color: #ffffff;
  box-shadow: 0 0 10px rgba(56, 189, 248, 0.3);
}
.ltb-icon {
  font-size: 13px;
}
.lhp-avatar {
  font-size: 26px;
  background: rgba(0, 0, 0, 0.3);
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.lhp-details {
  flex: 1;
  min-width: 0;
}
.lhp-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.lhp-title {
  font-size: 13px;
  font-weight: 700;
  color: #f0f6fc;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lofi-eq-bars {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 12px;
}
.lofi-eq-bars span {
  width: 2px;
  background: #10b981;
  border-radius: 1px;
  animation: eqBounce 0.4s ease-in-out infinite alternate;
}
.lofi-eq-bars span:nth-child(1) { height: 4px; animation-delay: 0.1s; }
.lofi-eq-bars span:nth-child(2) { height: 11px; animation-delay: 0.25s; }
.lofi-eq-bars span:nth-child(3) { height: 7px; animation-delay: 0.05s; }
.lofi-eq-bars span:nth-child(4) { height: 10px; animation-delay: 0.18s; }

.lhp-desc {
  font-size: 11px;
  color: #8b949e;
  margin: 2px 0 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lofi-play-btn {
  background: #10b981;
  border: none;
  color: #0d1117;
  padding: 8px 14px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
  box-shadow: 0 4px 14px rgba(16, 185, 129, 0.4);
}
.lofi-play-btn:hover {
  transform: scale(1.04);
  box-shadow: 0 6px 18px rgba(16, 185, 129, 0.55);
}
.lofi-play-btn.is-playing {
  background: rgba(239, 68, 68, 0.9);
  color: #fff;
  box-shadow: 0 4px 14px rgba(239, 68, 68, 0.4);
}

/* Ambient Stations Grid & Custom Beat Upload */
.lofi-upload-row {
  margin-bottom: 8px;
}
.lofi-upload-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: rgba(56, 139, 253, 0.12);
  border: 1px dashed rgba(56, 139, 253, 0.45);
  border-radius: 10px;
  padding: 8px 12px;
  color: #58a6ff;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}
.lofi-upload-btn:hover:not(:disabled) {
  background: rgba(56, 139, 253, 0.22);
  border-color: #58a6ff;
  transform: translateY(-1px);
}
.lofi-upload-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.lofi-stations-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
}
.lofi-station-btn {
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 12px;
  padding: 9px 10px;
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  text-align: left;
  transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
  position: relative;
}
.lofi-station-btn:hover {
  background: rgba(56, 139, 253, 0.15);
  border-color: #388bfd;
  transform: translateY(-1px);
}
.lofi-station-btn.is-selected {
  border-color: #10b981;
  background: rgba(16, 185, 129, 0.12);
}
.lofi-station-btn.is-active {
  border-color: #10b981;
  box-shadow: 0 0 12px rgba(16, 185, 129, 0.3);
}
.ls-icon {
  font-size: 20px;
  line-height: 1;
}
.ls-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}
.ls-name {
  font-size: 12px;
  font-weight: 700;
  color: #f0f6fc;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ls-sub {
  font-size: 9px;
  color: #8b949e;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ls-badge {
  font-size: 8px;
  font-weight: 800;
  background: #10b981;
  color: #0d1117;
  padding: 1px 5px;
  border-radius: 6px;
  position: absolute;
  top: 5px;
  right: 5px;
}
.lofi-station-btn.is-custom {
  border-left: 3px solid #a855f7;
}
.ls-delete-btn {
  background: transparent;
  border: none;
  color: #8b949e;
  padding: 2px 4px;
  border-radius: 4px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  position: absolute;
  bottom: 6px;
  right: 6px;
  transition: color 0.15s ease;
}
.ls-delete-btn:hover {
  color: #f85149;
}

/* Lofi Footer Controls */
.lofi-footer-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 6px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}
.lofi-vol-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  color: #8b949e;
  font-size: 13px;
}
.lofi-vol-slider {
  flex: 1;
  accent-color: #10b981;
  height: 4px;
  cursor: pointer;
}
.lofi-vol-val {
  font-size: 11px;
  color: #c9d1d9;
  font-weight: 600;
  min-width: 32px;
}
.lofi-broadcast-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #c9d1d9;
  cursor: pointer;
  user-select: none;
}
.lofi-broadcast-toggle input {
  accent-color: #10b981;
  cursor: pointer;
}

</style>

<style>
ion-modal.audio-space-modal {
  --background: #0d1117 !important;
  --height: 100vh !important;
  --width: 100vw !important;
  --max-width: 100vw !important;
  --max-height: 100vh !important;
  --border-radius: 0px !important;
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  right: 0 !important;
  bottom: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  max-width: 100vw !important;
  max-height: 100vh !important;
  margin: 0 !important;
  padding: 0 !important;
  z-index: 99999 !important;
}

ion-modal.audio-space-modal::part(content) {
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  right: 0 !important;
  bottom: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  max-width: 100vw !important;
  max-height: 100vh !important;
  border-radius: 0 !important;
  margin: 0 !important;
  box-shadow: none !important;
}

/* ── Screen Graffiti & Ephemeral Laser Pointer Styles ─────────────────────── */
.graffiti-overlay {
  position: absolute;
  inset: 0;
  z-index: 45;
  pointer-events: none;
  overflow: hidden;
  user-select: none;
  touch-action: none;
}
.graffiti-overlay.is-active {
  pointer-events: auto;
  cursor: crosshair;
}
.graffiti-canvas {
  width: 100%;
  height: 100%;
  pointer-events: none;
  display: block;
}
.laser-pointer-dot {
  position: absolute;
  transform: translate(-50%, -50%);
  pointer-events: none;
  z-index: 50;
  transition: transform 0.04s linear;
}
.laser-core {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--laser-color, #ff0055);
  box-shadow: 0 0 14px var(--laser-color, #ff0055), 0 0 28px var(--laser-color, #ff0055), inset 0 0 4px #ffffff;
}
.laser-ring {
  position: absolute;
  inset: -8px;
  border-radius: 50%;
  border: 2px solid var(--laser-color, #ff0055);
  animation: laserRipple 1.2s cubic-bezier(0.2, 0.8, 0.4, 1) infinite;
}
@keyframes laserRipple {
  0% { transform: scale(0.6); opacity: 0.9; }
  100% { transform: scale(2.3); opacity: 0; }
}
.laser-nametag {
  position: absolute;
  left: 18px;
  top: -6px;
  background: rgba(13, 17, 23, 0.9);
  backdrop-filter: blur(8px);
  border: 1px solid var(--laser-color, #ff0055);
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 6px;
  white-space: nowrap;
  box-shadow: 0 2px 10px rgba(0,0,0,0.5);
  pointer-events: none;
}
.graffiti-floating-toolbar {
  position: absolute;
  bottom: 96px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 55;
  background: rgba(22, 27, 34, 0.92);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 30px;
  padding: 6px 12px;
  display: flex;
  align-items: center;
  gap: 10px;
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.65);
}
.gft-mode-toggle {
  display: flex;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 20px;
  padding: 2px;
  gap: 2px;
}
.gft-btn {
  background: transparent;
  border: none;
  border-radius: 18px;
  padding: 4px 10px;
  color: #8b949e;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
  transition: all 0.18s ease;
}
.gft-btn.active {
  background: #58a6ff;
  color: #ffffff;
  box-shadow: 0 2px 8px rgba(88, 166, 255, 0.45);
}
.gft-icon {
  font-size: 12px;
}
.gft-txt {
  line-height: 1;
}
.gft-colors {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 6px;
  border-left: 1px solid rgba(255, 255, 255, 0.12);
  border-right: 1px solid rgba(255, 255, 255, 0.12);
}
.gft-color-dot {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  transition: transform 0.15s ease;
}
.gft-color-dot.active {
  transform: scale(1.25);
  border-color: #ffffff;
}
.gft-action-btn {
  background: rgba(255, 255, 255, 0.08);
  border: none;
  border-radius: 50%;
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #c9d1d9;
  cursor: pointer;
  font-size: 14px;
  transition: all 0.15s ease;
}
.gft-action-btn:hover {
  background: rgba(255, 255, 255, 0.2);
  color: #ffffff;
}
.gft-action-btn.close:hover {
  background: rgba(248, 81, 73, 0.35);
  color: #f85149;
}
.ctrl-btn.graffiti-ctrl-btn.active-graffiti {
  background: #ec4899 !important;
  color: #ffffff !important;
  box-shadow: 0 0 16px rgba(236, 72, 153, 0.55);
}
.graffiti-toolbar-pop-enter-active,
.graffiti-toolbar-pop-leave-active {
  transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}
.graffiti-toolbar-pop-enter-from,
.graffiti-toolbar-pop-leave-to {
  opacity: 0;
  transform: translate(-50%, 18px) scale(0.92);
}

/* ── Feature 5: AI TL;DR Notes & "Clip That! ✂️" Styles ──────────────────── */
.ai-notes-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 10px 0;
}
.ai-tldr-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: linear-gradient(135deg, rgba(168, 85, 247, 0.25), rgba(56, 189, 248, 0.25));
  border: 1px solid rgba(168, 85, 247, 0.5);
  border-radius: 10px;
  padding: 8px 12px;
  color: #c084fc;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  box-shadow: 0 2px 10px rgba(168, 85, 247, 0.15);
}
.ai-tldr-btn:hover:not(:disabled) {
  background: linear-gradient(135deg, rgba(168, 85, 247, 0.4), rgba(56, 189, 248, 0.4));
  border-color: #c084fc;
  color: #ffffff;
  transform: translateY(-1px);
  box-shadow: 0 4px 16px rgba(168, 85, 247, 0.35);
}
.ai-tldr-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.ai-tldr-btn.is-loading .ai-sparkle-icon {
  animation: aiSpin 1s linear infinite;
}
@keyframes aiSpin {
  0% { transform: rotate(0deg) scale(1); }
  50% { transform: rotate(180deg) scale(1.2); }
  100% { transform: rotate(360deg) scale(1); }
}
.ai-post-chat-btn {
  display: flex;
  align-items: center;
  gap: 5px;
  background: rgba(16, 185, 129, 0.15);
  border: 1px solid rgba(16, 185, 129, 0.4);
  border-radius: 10px;
  padding: 8px 12px;
  color: #34d399;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.2s ease;
}
.ai-post-chat-btn:hover {
  background: rgba(16, 185, 129, 0.3);
  color: #ffffff;
  border-color: #10b981;
}

/* Clip Modal */
.clip-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100005;
  background: rgba(0, 0, 0, 0.75);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.clip-modal-card {
  width: 100%;
  max-width: 480px;
  background: #161b22;
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 20px;
  padding: 20px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.8);
  animation: modalPop 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}
@keyframes modalPop {
  0% { transform: scale(0.92); opacity: 0; }
  100% { transform: scale(1); opacity: 1; }
}
.clip-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.cm-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
}
.cm-emoji {
  font-size: 26px;
}
.cm-title {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
  color: #f0f6fc;
}
.cm-sub {
  margin: 2px 0 0;
  font-size: 11px;
  color: #8b949e;
}
.cm-close-btn {
  background: rgba(255, 255, 255, 0.08);
  border: none;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  color: #c9d1d9;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 18px;
  transition: all 0.15s ease;
}
.cm-close-btn:hover {
  background: rgba(248, 81, 73, 0.25);
  color: #f85149;
}

/* Clip Options */
.clip-options-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 10px 0;
}
.clip-opt-btn {
  display: flex;
  align-items: center;
  gap: 12px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 14px;
  padding: 14px 16px;
  cursor: pointer;
  text-align: left;
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  position: relative;
}
.clip-opt-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  border-color: #58a6ff;
  transform: translateY(-2px);
}
.clip-opt-btn.hero-opt {
  background: linear-gradient(135deg, rgba(236, 72, 153, 0.15), rgba(245, 158, 11, 0.15));
  border-color: rgba(236, 72, 153, 0.4);
}
.clip-opt-btn.hero-opt:hover {
  border-color: #ec4899;
  box-shadow: 0 4px 20px rgba(236, 72, 153, 0.3);
}
.opt-icon {
  font-size: 24px;
  flex-shrink: 0;
}
.opt-meta {
  flex: 1;
  min-width: 0;
}
.opt-title {
  display: block;
  font-size: 14px;
  font-weight: 700;
  color: #ffffff;
}
.opt-desc {
  display: block;
  font-size: 11px;
  color: #8b949e;
  margin-top: 2px;
}
.opt-badge {
  font-size: 9px;
  font-weight: 800;
  background: #ec4899;
  color: #ffffff;
  padding: 2px 6px;
  border-radius: 8px;
  letter-spacing: 0.5px;
}

/* Clipping In Progress Circle & Meter */
.clip-progress-circle-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 28px 10px;
}
.clip-countdown-num {
  font-size: 52px;
  font-weight: 900;
  color: #ec4899;
  text-shadow: 0 0 24px rgba(236, 72, 153, 0.6);
  line-height: 1;
}
.clip-recording-txt {
  margin: 10px 0 16px;
  font-size: 13px;
  color: #c9d1d9;
  font-weight: 600;
}
.clip-meter-bar {
  width: 80%;
  max-width: 280px;
  height: 6px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 3px;
  overflow: hidden;
  margin-bottom: 20px;
}
.clip-meter-fill {
  height: 100%;
  background: linear-gradient(90deg, #ec4899, #f59e0b);
  border-radius: 3px;
  transition: width 0.3s ease;
}
.clip-stop-now-btn {
  background: rgba(239, 68, 68, 0.2);
  border: 1px solid rgba(239, 68, 68, 0.5);
  color: #f87171;
  padding: 8px 18px;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.15s ease;
}
.clip-stop-now-btn:hover {
  background: #ef4444;
  color: #ffffff;
}

/* Clip Preview & Share Box */
.clip-preview-container {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.clip-preview-video {
  width: 100%;
  max-height: 240px;
  border-radius: 14px;
  background: #000;
  object-fit: contain;
  border: 1px solid rgba(255, 255, 255, 0.12);
}
.clip-caption-box {
  width: 100%;
}
.clip-caption-input {
  width: 100%;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 10px;
  padding: 10px 14px;
  color: #ffffff;
  font-size: 13px;
  outline: none;
}
.clip-caption-input:focus {
  border-color: #58a6ff;
  box-shadow: 0 0 10px rgba(88, 166, 255, 0.3);
}
.clip-actions-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.clip-actions-row .clip-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: none;
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.18s ease;
}
.clip-actions-row .clip-btn.download {
  background: rgba(255, 255, 255, 0.1);
  color: #f0f6fc;
}
.clip-actions-row .clip-btn.download:hover {
  background: rgba(255, 255, 255, 0.2);
}
.clip-actions-row .clip-btn.share-feed {
  background: linear-gradient(135deg, #10b981, #06b6d4);
  color: #ffffff;
  box-shadow: 0 2px 10px rgba(16, 185, 129, 0.4);
}
.clip-actions-row .clip-btn.share-feed:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 4px 16px rgba(16, 185, 129, 0.6);
}
.clip-actions-row .clip-btn.reclip {
  flex: 0 0 auto;
  background: transparent;
  color: #8b949e;
}
.clip-actions-row .clip-btn.reclip:hover {
  color: #f0f6fc;
}

/* ── Feature 6: Catch Me Up Styles ─────────────────────────────────────── */
.catchup-header-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  background: rgba(56, 189, 248, 0.12);
  border: 1px solid rgba(56, 189, 248, 0.35);
  color: #38bdf8;
  border-radius: 9999px;
  padding: 3px 10px;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s ease;
  user-select: none;
}
.catchup-header-chip:hover {
  background: rgba(56, 189, 248, 0.24);
  border-color: #38bdf8;
  transform: translateY(-1px);
  box-shadow: 0 2px 10px rgba(56, 189, 248, 0.3);
}
.catchup-chip-bolt {
  font-size: 11px;
  filter: drop-shadow(0 0 4px #38bdf8);
}
.catchup-chip-text {
  letter-spacing: 0.3px;
}

/* Floating Late Joiner Banner */
.late-join-banner {
  position: absolute;
  top: 56px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10002;
  display: flex;
  align-items: center;
  gap: 10px;
  background: rgba(22, 27, 34, 0.94);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid rgba(56, 189, 248, 0.35);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6), 0 0 16px rgba(56, 189, 248, 0.2);
  border-radius: 14px;
  padding: 8px 14px;
  max-width: 90vw;
  animation: catchUpBannerPulse 3s infinite ease-in-out;
}
@keyframes catchUpBannerPulse {
  0%, 100% { border-color: rgba(56, 189, 248, 0.35); }
  50% { border-color: rgba(56, 189, 248, 0.7); box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6), 0 0 22px rgba(56, 189, 248, 0.35); }
}
.late-join-content {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
}
.late-join-icon {
  font-size: 18px;
  filter: drop-shadow(0 0 6px #38bdf8);
}
.late-join-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.late-join-text strong {
  color: #f0f6fc;
  font-size: 13px;
  font-weight: 700;
}
.late-join-text span {
  color: #8b949e;
  font-size: 11px;
}
.late-join-pill-btn {
  background: linear-gradient(135deg, #0284c7, #38bdf8);
  color: #ffffff;
  border: none;
  border-radius: 20px;
  padding: 5px 12px;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  box-shadow: 0 2px 8px rgba(56, 189, 248, 0.35);
  transition: all 0.2s ease;
}
.late-join-pill-btn:hover {
  transform: scale(1.04);
  box-shadow: 0 3px 12px rgba(56, 189, 248, 0.5);
}
.late-join-dismiss-btn {
  background: transparent;
  border: none;
  color: #6e7681;
  font-size: 14px;
  cursor: pointer;
  padding: 4px;
  border-radius: 6px;
  line-height: 1;
  transition: all 0.15s ease;
}
.late-join-dismiss-btn:hover {
  color: #f0f6fc;
  background: rgba(255, 255, 255, 0.08);
}

/* Catchup Slide Transition */
.catchup-slide-enter-active,
.catchup-slide-leave-active {
  transition: all 0.28s cubic-bezier(0.16, 1, 0.3, 1);
}
.catchup-slide-enter-from,
.catchup-slide-leave-to {
  opacity: 0;
  transform: translate(-50%, -15px);
}

/* Catch Me Up Modal */
.catchup-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100005;
  background: rgba(0, 0, 0, 0.78);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.catchup-modal-card {
  width: 100%;
  max-width: 520px;
  background: #161b22;
  border: 1px solid rgba(56, 189, 248, 0.3);
  border-radius: 18px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.8), 0 0 24px rgba(56, 189, 248, 0.15);
  display: flex;
  flex-direction: column;
  max-height: 85vh;
  overflow: hidden;
  animation: modalPopIn 0.22s cubic-bezier(0.16, 1, 0.3, 1);
}
.catchup-modal-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 18px 20px 14px;
  border-bottom: 1px solid #21262d;
  background: linear-gradient(180deg, rgba(56, 189, 248, 0.06) 0%, transparent 100%);
}
.catchup-title-wrap {
  display: flex;
  align-items: center;
  gap: 12px;
}
.catchup-emoji {
  font-size: 26px;
  filter: drop-shadow(0 0 8px rgba(56, 189, 248, 0.5));
}
.catchup-title {
  margin: 0;
  font-size: 17px;
  font-weight: 800;
  color: #f0f6fc;
}
.catchup-sub {
  margin: 3px 0 0;
  font-size: 12px;
  color: #8b949e;
}
.catchup-close-btn {
  background: transparent;
  border: none;
  color: #8b949e;
  font-size: 22px;
  cursor: pointer;
  padding: 4px;
  line-height: 1;
  border-radius: 8px;
  transition: all 0.15s ease;
}
.catchup-close-btn:hover {
  color: #f0f6fc;
  background: rgba(255, 255, 255, 0.08);
}
.catchup-modal-body {
  padding: 18px 20px;
  overflow-y: auto;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.catchup-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 40px 16px;
  text-align: center;
}
.catchup-spinner {
  width: 38px;
  height: 38px;
  border: 3px solid rgba(56, 189, 248, 0.2);
  border-top-color: #38bdf8;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
.catchup-loading-text strong {
  display: block;
  color: #f0f6fc;
  font-size: 14px;
  margin-bottom: 4px;
}
.catchup-loading-text span {
  color: #8b949e;
  font-size: 12px;
}
.catchup-status-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding-bottom: 12px;
  border-bottom: 1px solid #21262d;
}
.catchup-pill {
  font-size: 11px;
  font-weight: 600;
  color: #8b949e;
  background: rgba(255, 255, 255, 0.05);
  padding: 3px 9px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.07);
}
.catchup-pill.ai-pill {
  color: #38bdf8;
  background: rgba(56, 189, 248, 0.1);
  border-color: rgba(56, 189, 248, 0.25);
}
.catchup-rendered-body {
  font-size: 13px;
  line-height: 1.6;
  color: #e6edf3;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.catchup-rendered-body h4.catchup-h2,
.catchup-rendered-body h5.catchup-h3 {
  margin: 12px 0 4px;
  color: #58a6ff;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.2px;
  display: flex;
  align-items: center;
  gap: 6px;
}
.catchup-rendered-body .catchup-quote {
  background: rgba(56, 189, 248, 0.06);
  border-left: 3px solid #38bdf8;
  padding: 8px 12px;
  border-radius: 0 8px 8px 0;
  color: #c9d1d9;
  font-size: 12px;
  margin-bottom: 6px;
}
.catchup-rendered-body .catchup-bullet {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 3px 0;
}
.catchup-rendered-body .bullet-dot {
  color: #38bdf8;
  font-weight: 900;
}
.catchup-rendered-body .catchup-todo {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 3px 0;
  background: rgba(255, 255, 255, 0.03);
  padding: 4px 8px;
  border-radius: 6px;
}
.catchup-rendered-body .todo-box {
  color: #f59e0b;
}
.catchup-rendered-body .catchup-todo.done .todo-box {
  color: #10b981;
}
.catchup-rendered-body .catchup-gap {
  height: 6px;
}
.catchup-empty {
  text-align: center;
  padding: 30px 16px;
}
.catchup-empty-icon {
  font-size: 36px;
  display: block;
  margin-bottom: 10px;
}
.catchup-empty h4 {
  margin: 0 0 6px;
  font-size: 16px;
  color: #f0f6fc;
}
.catchup-empty p {
  margin: 0;
  font-size: 13px;
  color: #8b949e;
}
.catchup-modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 20px;
  border-top: 1px solid #21262d;
  background: #0d1117;
}
.catchup-notes-link-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  background: transparent;
  border: 1px solid #30363d;
  color: #8b949e;
  border-radius: 10px;
  padding: 9px 14px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.18s ease;
}
.catchup-notes-link-btn:hover {
  background: rgba(255, 255, 255, 0.06);
  color: #f0f6fc;
  border-color: #58a6ff;
}
.catchup-confirm-btn {
  background: linear-gradient(135deg, #0284c7, #38bdf8);
  color: #ffffff;
  border: none;
  border-radius: 10px;
  padding: 9px 18px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 2px 10px rgba(56, 189, 248, 0.35);
  transition: all 0.2s ease;
}
.catchup-confirm-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 16px rgba(56, 189, 248, 0.55);
}

/* ── Feature 7: Gamified Moderation & Wheel Styles ───────────────────────── */
.ctrl-btn.wheel-ctrl-btn:hover {
  border-color: #8b5cf6;
  color: #a78bfa;
}

/* Polls Top Bar & Quick Presets */
.polls-top-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}
.wheel-sidebar-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  background: rgba(139, 92, 246, 0.15);
  border: 1px solid rgba(139, 92, 246, 0.35);
  color: #c4b5fd;
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s ease;
}
.wheel-sidebar-btn:hover {
  background: rgba(139, 92, 246, 0.28);
  border-color: #8b5cf6;
  color: #ffffff;
}

.quick-poll-presets {
  margin-bottom: 12px;
  padding: 10px;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 8px;
  border: 1px solid #30363d;
}
.preset-label {
  display: block;
  font-size: 11px;
  font-weight: 700;
  color: #8b949e;
  margin-bottom: 6px;
}
.preset-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.preset-chip {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid #30363d;
  color: #f0f6fc;
  border-radius: 6px;
  padding: 4px 8px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
}
.preset-chip:hover {
  background: rgba(56, 189, 248, 0.15);
  border-color: #38bdf8;
  color: #38bdf8;
}

/* Roulette Modal */
.roulette-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100005;
  background: rgba(0, 0, 0, 0.78);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.roulette-modal-card {
  width: 100%;
  max-width: 480px;
  background: #161b22;
  border: 1px solid rgba(139, 92, 246, 0.35);
  border-radius: 18px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.8), 0 0 28px rgba(139, 92, 246, 0.2);
  display: flex;
  flex-direction: column;
  max-height: 88vh;
  overflow-y: auto;
  animation: modalPopIn 0.22s cubic-bezier(0.16, 1, 0.3, 1);
}
.roulette-modal-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 16px 20px 12px;
  border-bottom: 1px solid #21262d;
  background: linear-gradient(180deg, rgba(139, 92, 246, 0.08) 0%, transparent 100%);
}
.roulette-title-wrap {
  display: flex;
  align-items: center;
  gap: 12px;
}
.roulette-emoji {
  font-size: 26px;
  filter: drop-shadow(0 0 8px rgba(139, 92, 246, 0.6));
}
.roulette-title {
  margin: 0;
  font-size: 17px;
  font-weight: 800;
  color: #f0f6fc;
}
.roulette-sub {
  margin: 3px 0 0;
  font-size: 12px;
  color: #8b949e;
}
.roulette-close-btn {
  background: transparent;
  border: none;
  color: #8b949e;
  font-size: 22px;
  cursor: pointer;
  padding: 4px;
  line-height: 1;
  border-radius: 8px;
  transition: all 0.15s ease;
}
.roulette-close-btn:hover {
  color: #f0f6fc;
  background: rgba(255, 255, 255, 0.08);
}

/* Tabs */
.roulette-tabs {
  display: flex;
  gap: 6px;
  padding: 12px 20px 0;
  background: #161b22;
}
.roulette-tab {
  flex: 1;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid #30363d;
  color: #8b949e;
  border-radius: 8px;
  padding: 7px 10px;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.18s ease;
  white-space: nowrap;
}
.roulette-tab.active {
  background: rgba(139, 92, 246, 0.2);
  border-color: #8b5cf6;
  color: #c4b5fd;
}
.roulette-tab:hover:not(:disabled) {
  color: #f0f6fc;
}

/* Custom bar */
.roulette-custom-bar {
  display: flex;
  gap: 6px;
  padding: 10px 20px 0;
}
.roulette-custom-input {
  flex: 1;
  background: #0d1117;
  border: 1px solid #30363d;
  color: #f0f6fc;
  border-radius: 8px;
  padding: 7px 10px;
  font-size: 12px;
  outline: none;
}
.roulette-custom-input:focus {
  border-color: #8b5cf6;
}
.roulette-apply-btn {
  background: rgba(139, 92, 246, 0.2);
  border: 1px solid #8b5cf6;
  color: #c4b5fd;
  border-radius: 8px;
  padding: 0 12px;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}

/* Wheel Stage */
.roulette-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 18px 20px 10px;
}
.roulette-pointer-arrow {
  font-size: 22px;
  color: #f59e0b;
  margin-bottom: -10px;
  z-index: 10;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.6));
  animation: pointerBob 1s infinite alternate ease-in-out;
}
@keyframes pointerBob {
  from { transform: translateY(0); }
  to { transform: translateY(-4px); }
}
.roulette-wheel-container {
  position: relative;
  width: 340px;
  height: 340px;
  max-width: 82vw;
  max-height: 82vw;
  display: flex;
  align-items: center;
  justify-content: center;
}
.roulette-canvas {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.6), 0 0 16px rgba(139, 92, 246, 0.25);
}
.roulette-center-hub {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 68px;
  height: 68px;
  border-radius: 50%;
  background: radial-gradient(circle, #30363d 0%, #161b22 100%);
  border: 3px solid #f59e0b;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.8), 0 0 12px rgba(245, 158, 11, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 5;
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}
.roulette-center-hub:hover:not(:disabled) {
  transform: translate(-50%, -50%) scale(1.08);
  box-shadow: 0 4px 18px rgba(245, 158, 11, 0.6);
}
.roulette-center-hub:active:not(:disabled) {
  transform: translate(-50%, -50%) scale(0.95);
}
.hub-spin-text {
  font-size: 13px;
  font-weight: 900;
  color: #f59e0b;
  letter-spacing: 0.5px;
}

/* Winner Banner */
.roulette-winner-banner {
  margin: 10px 20px 0;
  padding: 12px 16px;
  background: rgba(139, 92, 246, 0.12);
  border: 1px solid rgba(139, 92, 246, 0.35);
  border-radius: 12px;
  text-align: center;
  animation: winnerCardPop 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}
.roulette-winner-banner.celebrate {
  box-shadow: 0 0 20px rgba(139, 92, 246, 0.35);
  border-color: #8b5cf6;
}
@keyframes winnerCardPop {
  0% { transform: scale(0.92); opacity: 0; }
  100% { transform: scale(1); opacity: 1; }
}
.winner-tag {
  display: inline-block;
  font-size: 11px;
  font-weight: 800;
  color: #f59e0b;
  letter-spacing: 1px;
  margin-bottom: 4px;
}
.winner-title {
  font-size: 16px;
  font-weight: 800;
  color: #f0f6fc;
}
.winner-hint {
  font-size: 12px;
  color: #8b949e;
  margin-top: 4px;
}

/* Footer */
.roulette-modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 20px;
  border-top: 1px solid #21262d;
  background: #0d1117;
  margin-top: 14px;
}
.roulette-sync-pill {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #8b949e;
}
.roulette-sync-pill .sync-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 6px #10b981;
}
.roulette-spin-btn {
  background: linear-gradient(135deg, #8b5cf6, #ec4899);
  color: #ffffff;
  border: none;
  border-radius: 10px;
  padding: 9px 18px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 2px 10px rgba(139, 92, 246, 0.4);
  transition: all 0.2s ease;
}
.roulette-spin-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 4px 16px rgba(139, 92, 246, 0.6);
}
.roulette-spin-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
