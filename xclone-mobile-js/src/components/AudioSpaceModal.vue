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
             <button v-if="isHost && !showPollCreate" class="rooms-create-btn" @click="showPollCreate = true">New poll</button>
             <div v-if="isHost && showPollCreate" class="poll-create">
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
            <button class="ctrl-btn" :class="{ 'active-hand': handRaised }" @click="toggleHand" title="Raise hand">
              <ion-icon :icon="handLeftOutline"></ion-icon>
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
        showNetToast(`🔊 ${d.payload.username || 'Someone'}: ${d.payload.type.toUpperCase()}`);
      }
    } else if (d.kind === 'vibe_sync') {
      if (d.payload) handleRemoteVibeSync(d.payload);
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

const sendChatMessage = async () => {
  if (!chatInput.value.trim() || !props.space || !props.currentUser) return;
  const msg = chatInput.value.trim();
  chatInput.value = '';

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
const soundFxVolume = ref(0.65);
const soundFxEnabled = ref(true);

const playSynthesizedSound = (type, volume = 0.5) => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const masterGain = ctx.createGain();
    masterGain.gain.value = volume;
    masterGain.connect(ctx.destination);
    const now = ctx.currentTime;

    if (type === 'airhorn') {
      const freqs = [466.16, 466.16, 466.16];
      const starts = [0, 0.12, 0.26];
      const lens = [0.09, 0.09, 0.35];
      starts.forEach((st, i) => {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const g = ctx.createGain();
        osc1.type = 'sawtooth';
        osc2.type = 'sawtooth';
        osc1.frequency.setValueAtTime(freqs[i], now + st);
        osc2.frequency.setValueAtTime(freqs[i] * 1.008, now + st);
        g.gain.setValueAtTime(0.3, now + st);
        g.gain.exponentialRampToValueAtTime(0.001, now + st + lens[i]);
        osc1.connect(g); osc2.connect(g);
        g.connect(masterGain);
        osc1.start(now + st); osc2.start(now + st);
        osc1.stop(now + st + lens[i]); osc2.stop(now + st + lens[i]);
      });
    } else if (type === 'applause') {
      const bufferSize = Math.floor(ctx.sampleRate * 1.5);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.8));
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass'; filter.frequency.value = 1200; filter.Q.value = 1.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.4, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      noise.connect(filter); filter.connect(g); g.connect(masterGain);
      noise.start(now);
    } else if (type === 'rimshot') {
      const osc = ctx.createOscillator();
      const oscG = ctx.createGain();
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.12);
      oscG.gain.setValueAtTime(0.5, now);
      oscG.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(oscG); oscG.connect(masterGain);
      osc.start(now); osc.stop(now + 0.12);
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.1));
      const n = ctx.createBufferSource(); n.buffer = buf;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.3, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      n.connect(f); f.connect(g); g.connect(masterGain);
      n.start(now + 0.18);
    } else if (type === 'bruh') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.6);
      g.gain.setValueAtTime(0.6, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(g); g.connect(masterGain);
      osc.start(now); osc.stop(now + 0.65);
    } else if (type === 'crickets') {
      [0, 0.1, 0.35, 0.45].forEach(st => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine'; osc.frequency.value = 4600;
        g.gain.setValueAtTime(0.12, now + st);
        g.gain.exponentialRampToValueAtTime(0.001, now + st + 0.06);
        osc.connect(g); g.connect(masterGain);
        osc.start(now + st); osc.stop(now + st + 0.06);
      });
    } else if (type === 'ding') {
      [1046.5, 2093].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine'; osc.frequency.value = f;
        g.gain.setValueAtTime(0.25 / (idx + 1), now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
        osc.connect(g); g.connect(masterGain);
        osc.start(now); osc.stop(now + 1.2);
      });
    }
    setTimeout(() => { if (ctx.state !== 'closed') ctx.close().catch(() => {}); }, 2500);
  } catch (err) {
    console.warn('SFX synthesis failed', err);
  }
};

const triggerSoundFx = (type) => {
  playSynthesizedSound(type, soundFxVolume.value);
  const me = props.currentUser?.first_name || props.currentUser?.username || 'You';
  meshSend('all', 'sound_fx', { type, username: me });
  showNetToast(`🔊 SFX sent: ${type.toUpperCase()}`);
};

// ── Focus Lounge / Ambient Lo-Fi Radio ─────────────────────────────────────
const showVibeModal = ref(false);
const isVibePlaying = ref(false);
const vibeVolume = ref(0.35);
const broadcastVibeToRoom = ref(false);

const vibeTracks = [
  { id: 'lofi', name: 'Chill Lofi Chords', desc: 'Warm jazz rhodes chords & study vibes', icon: '☕' },
  { id: 'rain', name: 'Cozy Rain & Cafe', desc: 'Soft soothing rain on window', icon: '🌧️' },
  { id: 'space', name: 'Deep Space Drone', desc: '432Hz deep focus alpha waves', icon: '🌌' },
  { id: 'synth', name: 'Sunrise Synthwave', desc: 'Retro chill analog ambient chords', icon: '🌅' }
];
const currentVibe = ref(vibeTracks[0]);

let vibeAudioCtx = null;
let vibeGainNode = null;
let vibeNodes = [];
let vibeInterval = null;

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
  isVibePlaying.value = false;
};

const startProceduralVibe = (trackId) => {
  stopProceduralVibe();
  try {
    vibeAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    vibeGainNode = vibeAudioCtx.createGain();
    vibeGainNode.gain.value = vibeVolume.value;
    vibeGainNode.connect(vibeAudioCtx.destination);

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

const toggleVibePlay = () => {
  if (isVibePlaying.value) stopProceduralVibe();
  else startProceduralVibe(currentVibe.value.id);
  if (broadcastVibeToRoom.value) syncVibeWithRoom();
};

const selectVibeTrack = (track) => {
  currentVibe.value = track;
  if (isVibePlaying.value) startProceduralVibe(track.id);
  if (broadcastVibeToRoom.value) syncVibeWithRoom();
};

const updateVibeVolume = () => {
  if (vibeGainNode && vibeAudioCtx) {
    vibeGainNode.gain.setValueAtTime(vibeVolume.value, vibeAudioCtx.currentTime);
  }
};

const syncVibeWithRoom = () => {
  meshSend('all', 'vibe_sync', {
    trackId: currentVibe.value.id,
    playing: isVibePlaying.value
  });
};

const handleRemoteVibeSync = (payload) => {
  const found = vibeTracks.find(t => t.id === payload.trackId);
  if (found) currentVibe.value = found;
  if (payload.playing && !isVibePlaying.value) {
    startProceduralVibe(payload.trackId);
    showNetToast(`🎧 Focus Lounge started: ${found ? found.name : ''}`);
  } else if (!payload.playing && isVibePlaying.value) {
    stopProceduralVibe();
  }
};

// ── Spin the Wheel / Next Speaker Icebreaker ──────────────────────────────
const showSpeakerRoulette = ref(false);
const rouletteRolling = ref(false);
const rouletteWinnerName = ref('');

const pickRandomSpeaker = () => {
  showSpeakerRoulette.value = true;
  rouletteRolling.value = true;

  const pool = [
    props.currentUser?.first_name || props.currentUser?.username || 'You',
    ...remoteParticipants.value.map(p => p.first_name || p.username || `User ${p.id}`)
  ];
  if (pool.length === 0) pool.push('You');

  let rollCount = 0;
  const maxRolls = 14;
  const rollInterval = setInterval(() => {
    rouletteWinnerName.value = pool[rollCount % pool.length];
    playSynthesizedSound('crickets', 0.05);
    rollCount++;
    if (rollCount >= maxRolls) {
      clearInterval(rollInterval);
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      rouletteWinnerName.value = chosen;
      rouletteRolling.value = false;
      playSynthesizedSound('ding', 0.5);
      meshSend('all', 'random_speaker', { name: chosen });
    }
  }, 100);
};

const handleRemoteSpeakerPick = (payload) => {
  showSpeakerRoulette.value = true;
  rouletteWinnerName.value = payload.name;
  rouletteRolling.value = false;
  playSynthesizedSound('ding', 0.4);
};

// ── "Clip That! ✂️" Quick 30-sec Highlight ────────────────────────────────
const saveClip = () => {
  try {
    if (!recPending.length) {
      showNetToast('Clip capturing: gathering recording data...');
      return;
    }
    const clipParts = recPending.slice(-30);
    const clipBlob = new Blob(clipParts, { type: 'video/webm' });
    const url = URL.createObjectURL(clipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexrooms_clip_${props.space?.id || 'room'}_${Date.now()}.webm`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    playSynthesizedSound('applause', 0.35);
    showNetToast('✂️ 30-Second Clip Downloaded!');
  } catch (err) {
    console.error('Clip saving failed:', err);
    showNetToast('Failed to generate clip');
  }
};

// ── Live Collaborative Notes ──────────────────────────────────────────────
const meetingNotes = ref('');
const notesSynced = ref(false);
const copyStatus = ref('');
let notesTimer = null;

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
  } finally {
    enteringRoom = false;
  }
};

const exitRoom = () => {
  clearControlsIdle();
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
  border-radius: 50%;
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

/* Floating in-call message toast (pops up for 3 seconds) */
.floating-chat-toast {
  position: absolute;
  bottom: 84px;
  left: 24px;
  max-width: min(380px, calc(100vw - 48px));
  background: rgba(18, 23, 33, 0.95);
  border: 1px solid rgba(88, 166, 255, 0.35);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-radius: 12px;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  gap: 12px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.05);
  cursor: pointer;
  z-index: 45;
  transition: transform 0.2s ease, border-color 0.2s ease;
}
.floating-chat-toast:hover {
  border-color: #58a6ff;
  transform: translateY(-2px);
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
.chat-toast-anim-enter-active, .chat-toast-anim-leave-active {
  transition: all 0.28s cubic-bezier(0.16, 1, 0.3, 1);
}
.chat-toast-anim-enter-from, .chat-toast-anim-leave-to {
  opacity: 0;
  transform: translateY(12px) scale(0.96);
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
    grid-template-rows: 1fr 1fr;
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
</style>
