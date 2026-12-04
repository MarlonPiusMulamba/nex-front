<template>
  <ion-page>
    <ion-header :translucent="true" class="ion-no-border">
      <ion-toolbar class="feed-top-toolbar">
        <ion-buttons slot="start">
          <ion-button @click="goToProfile">
            <img src="/nexgo-logo.png" class="header-logo-img" alt="NexGo" style="border-radius: 0; object-fit: contain; background: transparent; box-shadow: none;" />
          </ion-button>
        </ion-buttons>
        <ion-title class="feed-title">NexGo</ion-title>
        <ion-buttons slot="end">
          <ion-button @click="$router.push('/tabs/notifications')" aria-label="Alerts">
            <ion-icon :icon="notificationsOutline"></ion-icon>
          </ion-button>
          <ion-button @click="showHeaderActionSheet = true" aria-label="Menu">
            <ion-icon :icon="ellipsisVertical"></ion-icon>
            <span v-if="notificationPermission !== 'granted'" class="perm-badge"></span>
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
      
      <ion-toolbar class="feed-tabs">
        <div class="tabs-container">
          <div 
            :class="['feed-tab', { active: activeTab === 'foryou' }]"
            @click="setActiveTab('foryou')">
            <span>For you</span>
            <div class="tab-indicator"></div>
          </div>
          <div 
            :class="['feed-tab', { active: activeTab === 'following' }]"
            @click="setActiveTab('following')">
            <span>Following</span>
            <div class="tab-indicator"></div>
          </div>
          <div 
            class="feed-tab"
            @click="$router.push('/tabs/notices')">
            <span>Notices</span>
            <div class="tab-indicator"></div>
          </div>
        </div>
      </ion-toolbar>

      <!-- Sticky Urgent Notice Ticker -->
      <div v-if="urgentNotice" class="urgent-ticker-banner" @click="openUrgentNotice">
        <div class="ticker-inner">
          <ion-icon :icon="alertCircle" class="ticker-icon"></ion-icon>
          <div class="ticker-text-container">
            <span class="ticker-text">
              <strong>URGENT:</strong> {{ urgentNotice.title }}
            </span>
          </div>
        </div>
        <ion-icon :icon="chevronForwardOutline" class="ticker-arrow"></ion-icon>
      </div>
    </ion-header>

    <ion-content :fullscreen="true" ref="content" :scroll-events="true" @ionScroll="onFeedScroll">
      <ion-refresher slot="fixed" @ionRefresh="refreshFeed($event, true)">
        <ion-refresher-content 
          pulling-icon="chevron-down-circle-outline"
          refreshing-spinner="crescent">
        </ion-refresher-content>
      </ion-refresher>

      <!-- Desktop Inline Quick Composer -->
      <div v-if="userId" class="inline-composer desktop-only">
        <img
          :src="userAvatar ? getImageUrl(userAvatar) : '/nexgo-logo.png'"
          :class="['ic-avatar', { 'ic-avatar--logo': !userAvatar }]"
          alt=""
          @error="e => (e.target.src = defaultAvatar)"
        />
        <div class="ic-main">
          <input
            v-model="quickPostText"
            type="text"
            class="ic-input"
            placeholder="What's the vybe?"
            maxlength="1000"
            @keyup.enter="submitQuickPost"
          />
          <div class="ic-bar">
            <div class="ic-tools">
              <button type="button" class="ic-tool-btn" @click="openFullComposer" title="Add photo or video">
                <ion-icon :icon="image"></ion-icon>
                <span>Media</span>
              </button>
              <button type="button" class="ic-tool-btn" @click="openFullComposer" title="Open full composer">
                <ion-icon :icon="chatbubbles"></ion-icon>
                <span>Poll / Talk</span>
              </button>
            </div>
            <button
              type="button"
              class="ic-post-btn"
              :disabled="!quickPostText.trim() || postingQuick"
              @click="submitQuickPost"
            >
              {{ postingQuick ? 'Posting...' : 'Post' }}
            </button>
          </div>
        </div>
      </div>

      <div v-if="showNewPostsBanner" class="new-posts-banner" @click="viewNewPosts">
        Click to view new posts
      </div>

      <!-- Loading Indicator -->
      <div v-if="isLoading && posts.length === 0" class="skeleton-container">
        <div v-for="i in 3" :key="i" class="skeleton-post">
          <div class="skeleton-header">
            <div class="skeleton-avatar"></div>
            <div class="skeleton-text-container">
              <div class="skeleton-text skeleton-username"></div>
              <div class="skeleton-text skeleton-handle"></div>
            </div>
          </div>
          <div class="skeleton-content">
            <div class="skeleton-text skeleton-line"></div>
            <div class="skeleton-text skeleton-line"></div>
            <div class="skeleton-text skeleton-line-short"></div>
          </div>
        </div>
      </div>

      <!-- Error State -->
      <div v-if="errorMessage && posts.length === 0" class="error-state">
        <ion-icon :icon="alertCircle" class="error-icon"></ion-icon>
        <h2>Connection Issue</h2>
        <p>{{ errorMessage }}</p>
        <ion-button @click="refreshFeed(null, true)" fill="solid">
          <ion-icon :icon="refresh" slot="start"></ion-icon>
          Try Again
        </ion-button>
      </div>

      <!-- Empty State -->
      <div v-if="!isLoading && !errorMessage && posts.length === 0" class="empty-state">
        
        <div v-if="activeTab !== 'following'" class="empty-content">
            <ion-icon :icon="chatbubbles" class="empty-icon"></ion-icon>
            <h2>No posts yet</h2>
            <p>Be the first to post something!</p>
            <ion-button @click="openGlobalPostModal" fill="solid">
              Create Post
            </ion-button>
        </div>

        <div v-else class="following-empty-state">
            <div class="empty-content">
                <ion-icon :icon="people" class="empty-icon"></ion-icon>
                <h2>No posts from people you follow</h2>
                <p>Follow more people to see their posts here!</p>
                
                <ion-button @click="$router.push('/tabs/search')" fill="outline" class="find-people-btn">
                  Find People to Follow
                </ion-button>
            </div>

            <!-- Suggested Users -->
            <div v-if="suggestedUsers.length > 0" class="suggested-users-section">
                <h3 class="suggested-header">Suggested for you</h3>
                <div class="suggested-users-scroll">
                    <div v-for="user in suggestedUsers" :key="user.id" class="suggested-user-card">
                        <div class="card-pfp" @click="openProfile(user)">
                             <img :src="getImageUrl(user.profile_pic)" class="suggested-avatar" />
                        </div>
                        <div class="suggested-info">
                            <div class="suggested-name-row">
                              <span class="suggested-name">{{ user.display_name }}</span>
                              <VerificationBadge :tier="user.verification_tier" />
                            </div>
                            <div class="suggested-username">@{{ user.username }}</div>
                        </div>
                        <ion-button size="small" @click="followUser(user)" :disabled="user.isFollowing" class="follow-btn">
                            {{ user.isFollowing ? 'Following' : 'Follow' }}
                        </ion-button>
                    </div>
                </div>
            </div>
             <div v-else-if="loadingSuggestions" class="loading-suggestions">
                <ion-spinner name="dots"></ion-spinner>
            </div>
        </div>
      </div>

      <!-- Feed Posts -->
      <div class="feed-container" v-if="posts.length > 0">
        <div 
          v-for="post in posts" 
          :key="(post.item_type || 'post') + '_' + post.post_id + '_' + (post.repost_id || '')" 
          class="post-item post-card-container"
          :data-post-id="post.post_id"
        >
          <div class="post-avatar" @click="openProfile(post)">
            <img
              :src="getImageUrl(post.profile_pic)"
              class="avatar-img"
              alt="Profile"
              @error="handleImageError"
            />
          </div>
          
          <div class="post-content-wrapper">
            <div v-if="post.item_type === 'repost'" class="repost-context">
              <ion-icon :icon="repeat" class="repost-icon"></ion-icon>
              <span class="repost-text">Reposted by @{{ truncateUsername(post.reposted_by_username) }}</span>
              <VerificationBadge v-if="post.reposted_by_verification_tier && post.reposted_by_verification_tier !== 'none'" :tier="post.reposted_by_verification_tier" />
            </div>

            <div v-if="post.item_type === 'repost' && (post.quote_text || (post.quote_media && post.quote_media.length))" class="quote-container">
              <div v-if="post.quote_text" class="quote-text" v-html="formatPostContent(post.quote_text)"></div>
              <div v-if="post.quote_media && post.quote_media.length" class="quote-media">
                <div class="media-grid" :class="`count-${Math.min(post.quote_media.length, 4)}`">
                  <div
                    v-for="(item, index) in post.quote_media.slice(0, 4)"
                    :key="index"
                    class="media-item"
                    @click="openMedia(post, item)"
                  >
                    <img
                      v-if="item.type === 'image'"
                      :src="getImageUrl(item.data)"
                      class="media-img"
                      alt="Quote media"
                      @error="handleMediaError"
                    />
                    <VideoPlayer
                      v-else-if="item.type === 'video'"
                      :src="getVideoUrl(item)"
                      :poster="item.thumbnail ? getImageUrl(item.thumbnail) : ''"
                      :feedMode="true"
                      @open-in-feed="openMedia(post, item)"
                      @click.stop
                    />
                  </div>
                </div>
              </div>
            </div>

            <div class="post-header">
              <div class="post-user-info" @click="openProfile(post)">
                <span class="display-name">
                  {{ (post.first_name || post.last_name) ? (post.first_name + ' ' + post.last_name).trim() : post.username }}
                </span>
                <VerificationBadge :tier="post.verification_tier" />
                <span class="handle">@{{ truncateUsername(post.username) }}</span>
                <span class="separator">·</span>
                <span class="timestamp">{{ formatRelativeTime(post.timestamp) }}</span>
              </div>
              <ion-button 
                fill="clear" 
                size="small" 
                class="more-btn"
                @click.stop="openPostMoreOptions(post)">
                <ion-icon :icon="ellipsisHorizontal"></ion-icon>
              </ion-button>
            </div>

            <div 
              class="post-text" 
              v-if="post.content" 
              @click="onPostTextClick($event, post)"
              v-html="formatPostContent(getPostDisplayContent(post.content, post.post_id))">
            </div>
            <div v-if="post.content && post.content.length > 500" class="show-more-toggle" @click.stop="toggleExpandPost(post.post_id)">
              {{ isExpanded(post.post_id) ? 'Show less' : 'Show more' }}
            </div>

            <div 
              class="post-media" 
              v-if="post.media && post.media.length"
            >
              <div 
                class="media-grid" 
                :class="`count-${Math.min(post.media.length, 4)}`"
              >
                <div
                  v-for="(item, index) in post.media.slice(0, 4)"
                  :key="index"
                  class="media-item"
                  @click="openMedia(post, item)"
                >
                  <img
                    v-if="item.type === 'image'"
                    :src="getImageUrl(item.data)"
                    class="media-img"
                    alt="Post media"
                    @error="handleMediaError"
                  />
                  <VideoPlayer
                    v-else-if="item.type === 'video'"
                    :src="getVideoUrl(item)"
                    :poster="item.thumbnail ? getImageUrl(item.thumbnail) : ''"
                    :feedMode="true"
                    @open-in-feed="openMedia(post, item)"
                    @click.stop
                  />
                </div>
              </div>
            </div>


            <!-- Poll Display -->
            <PollDisplay 
              v-if="post.poll" 
              :poll="post.poll" 
              :postId="post.post_id"
              @poll-updated="handlePollUpdate"
            />

            <!-- AMA Card -->
            <AMACard
              v-if="post.ama"
              :ama="post.ama"
              :currentUser="{ id: userId, username: username, profile_pic: userAvatar }"
            />

            <!-- Audio Space Card -->
            <AudioSpaceCard
              v-if="post.audio_space"
              :space="post.audio_space"
              @join-space="handleJoinSpace"
              @view-recording="handleViewRecording"
            />


            <div class="post-actions">
              <ion-button fill="clear" size="small" @click="openComments(post)" class="action-btn">
                <ion-icon :icon="chatbubbleOutline"></ion-icon>
                <span v-if="post.comments">{{ post.comments }}</span>
              </ion-button>
              
              <ion-button
                fill="clear"
                size="small"
                @click="openRepostOptions(post)"
                :class="['action-btn', 'retweet-btn', { 'reposted': post.is_reposted_by_me }]"
              >
                <ion-icon :icon="repeat"></ion-icon>
              </ion-button>
              
              <ion-button 
                fill="clear" 
                size="small" 
                @click="toggleLike(post.post_id, post.liked)" 
                :class="['action-btn', 'like-btn', { 'liked': post.liked }]">
                <ion-icon :icon="post.liked ? heart : heartOutline"></ion-icon>
                <span v-if="post.likes > 0">{{ post.likes }}</span>
              </ion-button>
              
              <ion-button fill="clear" size="small" @click="share(post)" class="action-btn">
                <ion-icon :icon="shareOutline"></ion-icon>
              </ion-button>
            </div>
          </div>
        </div>

        <ion-infinite-scroll
          :disabled="!hasMorePosts || loadingMore"
          threshold="200px"
          @ionInfinite="loadMorePosts">
          <ion-infinite-scroll-content loading-spinner="crescent" loading-text="Loading more posts..."></ion-infinite-scroll-content>
        </ion-infinite-scroll>
      </div>



      <ion-action-sheet
        :is-open="showRepostSheet"
        header="Repost"
        :buttons="repostSheetButtons"
        @didDismiss="showRepostSheet = false"
      ></ion-action-sheet>

      <ion-action-sheet
        :is-open="showUndoRepostSheet"
        header="Repost"
        :buttons="undoRepostSheetButtons"
        @didDismiss="showUndoRepostSheet = false"
      ></ion-action-sheet>
      
      <ion-action-sheet
        :is-open="showPostMoreSheet"
        @didDismiss="showPostMoreSheet = false"
        :buttons="postMoreButtons"
      ></ion-action-sheet>

      <ion-modal :is-open="showQuoteRepostModal" @did-dismiss="closeQuoteRepostModal">
        <ion-header>
          <ion-toolbar>
            <ion-buttons slot="start">
              <ion-button @click="closeQuoteRepostModal" color="medium">Cancel</ion-button>
            </ion-buttons>
            <ion-title>Quote Repost</ion-title>
            <ion-buttons slot="end">
              <ion-button
                @click="submitQuoteRepost"
                :disabled="quotePosting || (!quoteText.trim() && quoteMedia.length === 0)"
                :strong="true"
                color="primary"
              >
                {{ quotePosting ? 'Posting...' : 'Post' }}
              </ion-button>
            </ion-buttons>
          </ion-toolbar>
        </ion-header>
        <ion-content class="ion-padding">
          <ion-textarea
            v-model="quoteText"
            placeholder="Add a comment"
            :auto-grow="true"
            :rows="3"
          ></ion-textarea>

          <div class="media-actions" style="margin-top: 12px;">
            <input
              type="file"
              ref="quoteMediaInput"
              accept="image/*,video/*"
              multiple
              style="display:none"
              @change="onQuoteMediaChange"
            />
            <ion-button fill="outline" size="small" @click="$refs.quoteMediaInput.click()" :disabled="quoteMedia.length >= 4">
              <ion-icon :icon="image" slot="start"></ion-icon>
              Add media
            </ion-button>
          </div>

          <div v-if="quoteMediaPreviews.length" class="quote-preview" style="margin-top: 12px;">
            <div class="media-grid" :class="`count-${Math.min(quoteMediaPreviews.length, 4)}`">
              <div v-for="(m, idx) in quoteMediaPreviews.slice(0,4)" :key="idx" class="media-item">
                <img v-if="m.type==='image'" :src="m.src" class="media-img" alt="Preview" />
                <VideoPlayer v-else-if="m.type==='video'" :src="m.src" :poster="m.thumbnail || ''" />
              </div>
            </div>
          </div>
        </ion-content>
      </ion-modal>



      <!-- Post Detail Modal -->
      <ion-modal :is-open="showPostDetail" @did-dismiss="closePostDetail">
        <ion-header>
          <ion-toolbar>
            <ion-buttons slot="start">
              <ion-button @click="closePostDetail" color="medium">Close</ion-button>
            </ion-buttons>
            <ion-title>Post</ion-title>
            <ion-buttons slot="end">
              <ion-button v-if="detailPost" @click="openComments(detailPost)">
                <ion-icon :icon="chatbubbleOutline" slot="start"></ion-icon>
                <span>{{ detailPost?.comments || 0 }}</span>
              </ion-button>
            </ion-buttons>
          </ion-toolbar>
        </ion-header>
        <ion-content class="ion-padding">
          <div v-if="detailPost" class="detail-post">
            <div class="detail-header" @click="openProfile(detailPost)">
              <img :src="getImageUrl(detailPost.profile_pic)" class="avatar-img" alt="Profile" />
              <div>
                <div class="detail-name">
                  {{ (detailPost.first_name || detailPost.last_name) ? (detailPost.first_name + ' ' + detailPost.last_name).trim() : detailPost.username }}
                  <VerificationBadge :tier="detailPost.verification_tier" />
                </div>
                <div class="detail-handle">@{{ truncateUsername(detailPost.username) }}</div>
              </div>
            </div>
            <div 
              class="detail-text" 
              v-if="detailPost.content"
              @click="onPostTextClick($event, detailPost)"
              v-html="formatPostContent(detailPost.content)">
            </div>
            <div 
              class="post-media" 
              v-if="detailPost.media && detailPost.media.length"
            >
              <div 
                class="media-grid" 
                :class="`count-${Math.min(detailPost.media.length, 4)}`"
              >
                <div
                  v-for="(item, index) in detailPost.media.slice(0, 4)"
                  :key="index"
                  class="media-item"
                  @click="openMedia(detailPost, item)"
                >
                  <img
                    v-if="item.type === 'image'"
                    :src="getImageUrl(item.data)"
                    class="media-img"
                    alt="Post media"
                    @error="handleMediaError"
                  />
                  <VideoPlayer
                    v-else-if="item.type === 'video'"
                    :src="getVideoUrl(item)"
                    :poster="item.thumbnail ? getImageUrl(item.thumbnail) : ''"
                    :feedMode="true"
                    @open-in-feed="openMedia(detailPost, item)"
                    @click.stop
                  />
                </div>
              </div>
            </div>
            <div class="detail-media" v-else-if="detailPost.image">
              <img :src="getImageUrl(detailPost.image)" alt="Post media" />
            </div>

            
            <!-- Poll Display (Detail) -->
            <PollDisplay 
              v-if="detailPost.poll" 
              :poll="detailPost.poll" 
              :postId="detailPost.post_id"
              @poll-updated="handlePollUpdate"
            />
            
            <!-- AMA Card (Detail) -->
             <AMACard
              v-if="detailPost.ama"
              :ama="detailPost.ama"
              :currentUser="{ id: userId, username: username, profile_pic: userAvatar }"
            />

            <!-- Audio Space Card (Detail) -->
            <AudioSpaceCard
              v-if="detailPost.audio_space"
              :space="detailPost.audio_space"
              @join-space="handleJoinSpace"
              @view-recording="handleViewRecording"
            />


            <div class="detail-timestamp">
              {{ formatRelativeTime(detailPost.timestamp) }}
            </div>
            <div class="post-actions">
              <ion-button fill="clear" size="small" @click="openComments(detailPost)" class="action-btn">
                <ion-icon :icon="chatbubbleOutline"></ion-icon>
                <span v-if="detailPost.comments">{{ detailPost.comments }}</span>
              </ion-button>
              <ion-button fill="clear" size="small" @click="retweet(detailPost.post_id)" class="action-btn retweet-btn">
                <ion-icon :icon="repeat"></ion-icon>
              </ion-button>
              <ion-button 
                fill="clear" 
                size="small" 
                @click="toggleLike(detailPost.post_id, detailPost.liked)" 
                :class="['action-btn', 'like-btn', { 'liked': detailPost.liked }]">
                <ion-icon :icon="detailPost.liked ? heart : heartOutline"></ion-icon>
                <span v-if="detailPost.likes > 0">{{ detailPost.likes }}</span>
              </ion-button>
              <ion-button fill="clear" size="small" @click="share(detailPost)" class="action-btn">
                <ion-icon :icon="shareOutline"></ion-icon>
              </ion-button>
            </div>

            <div class="detail-comments">
              <div class="section-title" style="margin: 16px 0 8px; font-size: 16px;">Comments</div>

              <div v-if="loadingDetailComments" class="loading-container" style="padding: 18px 0;">
                <ion-spinner></ion-spinner>
              </div>

              <div v-else>
                <div v-if="detailComments.length === 0" class="empty-state" style="padding: 18px 0;">
                  <p>No comments yet.</p>
                </div>

                <div v-else class="detail-comments-list">
                  <div
                    v-for="c in detailComments"
                    :key="c.id"
                    class="detail-comment-item"
                    :class="{ 'is-reply': !!c.parent_comment_id }"
                    :style="{ paddingLeft: `${Math.min((c.depth || 0) * 16, 64)}px` }"
                  >
                    <div class="detail-comment-avatar">
                      <img :src="getImageUrl(c.profile_pic)" class="avatar-img" alt="Profile" />
                    </div>
                    <div class="detail-comment-body">
                      <div class="detail-comment-meta">
                        <span class="detail-comment-username">@{{ truncateUsername(c.username) }}</span>
                        <VerificationBadge v-if="c.verification_tier" :tier="c.verification_tier" />
                        <span class="separator">·</span>
                        <span class="detail-comment-time">{{ formatRelativeTime(c.created_at || c.timestamp) }}</span>
                      </div>
                      <div v-if="c.parent" class="detail-comment-parent">
                        Replying to <span class="detail-comment-parent-user">@{{ truncateUsername(c.parent.username) }}</span>
                      </div>
                      <div
                        class="detail-comment-text"
                        v-if="c.content"
                        @click="onCommentTextClick($event)"
                        v-html="formatPostContent(getPostDisplayContent(c.content, c.id))"
                      ></div>
                      <div v-if="c.content && c.content.length > 500" class="show-more-toggle" @click.stop="toggleExpandPost(c.id)">
                        {{ isExpanded(c.id) ? 'Show less' : 'Show more' }}
                      </div>
                      <img v-if="c.image" :src="getImageUrl(c.image)" class="detail-comment-image" alt="Comment" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </ion-content>
      </ion-modal>

      <!-- Media Lightbox Modal -->
      <ion-modal :is-open="showMediaModal" @did-dismiss="closeMediaModal" class="full-screen-modal">
        <ion-header class="ion-no-border">
          <ion-toolbar color="dark">
            <ion-buttons slot="start">
              <ion-button @click="closeMediaModal" color="light">
                <ion-icon :icon="arrowBack" slot="start"></ion-icon>
                <span>Back</span>
              </ion-button>
            </ion-buttons>
            <ion-title color="light">View Media</ion-title>
            <ion-buttons slot="end">
              <ion-button @click="mediaZoom = Math.max(1, mediaZoom - 0.5)" color="light">
                <ion-icon :icon="remove" slot="icon-only"></ion-icon>
              </ion-button>
              <ion-button @click="mediaZoom += 0.5" color="light">
                <ion-icon :icon="add" slot="icon-only"></ion-icon>
              </ion-button>
            </ion-buttons>
          </ion-toolbar>
        </ion-header>
        <ion-content class="media-modal" color="dark">
          <div class="media-lightbox">
            <div class="zoom-container" :style="{ transform: `scale(${mediaZoom})` }">
              <template v-if="mediaSrc">
                <VideoPlayer 
                  v-if="isVideo(mediaSrc)" 
                  :src="mediaSrc" 
                  style="width: 100%; max-height: 90vh;" 
                />
                <img v-else :src="mediaSrc" alt="Media" @click="closeMediaModal" />
              </template>
            </div>
          </div>
        </ion-content>
      </ion-modal>

      <!-- Comments Modal -->
      <ion-modal :is-open="showCommentsModal" @did-dismiss="closeComments" class="comments-modal">
        <ion-header class="ion-no-border">
          <ion-toolbar class="comments-toolbar">
            <ion-buttons slot="start">
              <ion-button @click="closeComments" color="dark" aria-label="Close">
                <ion-icon :icon="close" slot="icon-only"></ion-icon>
              </ion-button>
            </ion-buttons>
            <ion-title>Replies</ion-title>
          </ion-toolbar>
        </ion-header>
        <ion-content class="ion-padding comments-content">
          <div v-if="loadingComments" class="loading-container">
            <ion-spinner></ion-spinner>
          </div>
          <div v-else>
            <div v-if="activeCommentPost" class="context-post">
              <div class="post-item">
                <div class="post-avatar" @click="openProfile(activeCommentPost)">
                  <img :src="getImageUrl(activeCommentPost.profile_pic)" class="avatar-img" alt="Profile" />
                </div>
                <div class="post-content-wrapper">
                  <div class="post-header">
                    <div class="post-user-info" @click="openProfile(activeCommentPost)">
                      <span class="username">
                        {{ (activeCommentPost.first_name || activeCommentPost.last_name) ? (activeCommentPost.first_name + ' ' + activeCommentPost.last_name).trim() : activeCommentPost.username }}
                        <VerificationBadge :tier="activeCommentPost.verification_tier" />
                      </span>
                      <span class="handle">@{{ truncateUsername(activeCommentPost.username) }}</span>
                      <span class="separator">·</span>
                      <span class="timestamp">{{ formatRelativeTime(activeCommentPost.timestamp) }}</span>
                    </div>
                  </div>
                  <div 
                    class="post-text" 
                    v-if="activeCommentPost.content"
                    @click="onPostTextClick($event, activeCommentPost)"
                    v-html="formatPostContent(activeCommentPost.content)">
                  </div>
                  <div 
                    class="post-media" 
                    v-if="activeCommentPost.media && activeCommentPost.media.length"
                  >
                    <div 
                      class="media-grid" 
                      :class="`count-${Math.min(activeCommentPost.media.length, 4)}`"
                    >
                      <div
                        v-for="(item, index) in activeCommentPost.media.slice(0, 4)"
                        :key="index"
                        class="media-item"
                        @click="openMedia(activeCommentPost, item)"
                      >
                        <img
                          v-if="item.type === 'image'"
                          :src="getImageUrl(item.data)"
                          class="media-img"
                          alt="Post media"
                          @error="handleMediaError"
                        />
                        <VideoPlayer
                          v-else-if="item.type === 'video'"
                          :src="getVideoUrl(item)"
                          :poster="item.thumbnail ? getImageUrl(item.thumbnail) : ''"
                          :feedMode="true"
                          @open-in-feed="openMedia(activeCommentPost, item)"
                          @click.stop
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div v-if="!loadingComments && comments.length === 0" class="comments-empty">
              <div class="comments-empty-emoji">💬</div>
              <div class="comments-empty-title">No replies yet</div>
              <div class="comments-empty-sub">Be the first to say something.</div>
            </div>
            <div class="comments-list">
              <div 
                v-for="c in comments" 
                :key="c.id" 
                class="comment-card"
                :style="{ marginLeft: (Math.min(c.depth || 0, 3) * 16) + 'px' }">
                <div class="comment-avatar" @click="goToCommentUser(c)">
                  <img :src="getImageUrl(c.profile_pic)" class="avatar-img" alt="Avatar" />
                </div>
                <div class="comment-content-wrapper">
                  <div class="comment-header">
                    <span class="username" @click="goToCommentUser(c)">
                      {{ c.display_name || c.username }}
                      <VerificationBadge :tier="c.verification_tier" />
                    </span>
                    <span class="handle">@{{ truncateUsername(c.username) }}</span>
                    <span class="separator">·</span>
                    <span class="timestamp">{{ formatRelativeTime(c.created_at) }}</span>
                  </div>
                  <div v-if="c.parent" class="parent-preview">
                    <span class="parent-username">@{{ truncateUsername(c.parent.username) }}</span>
                    <span class="parent-snippet">{{ c.parent.content }}</span>
                    <span v-if="c.parent.image" class="parent-media-indicator">· media</span>
                  </div>
                  <div class="comment-text">{{ c.content }}</div>
                  <div class="comment-media" v-if="c.image">
                    <img 
                      v-if="!isVideo(c.image)"
                      :src="getMediaSrc(c.image)"
                      class="comment-img"
                      alt="Comment media"
                      @error="handleMediaError"
                    />
                    <VideoPlayer
                      v-else
                      :src="getMediaSrc(c.image)"
                      :poster="c.thumbnail ? getMediaSrc(c.thumbnail) : ''"
                    />
                  </div>
                  <div class="comment-actions">
                    <ion-button fill="clear" size="small" class="action-btn" @click="replyToComment(c)">
                      <ion-icon :icon="chatbubbleOutline"></ion-icon>
                      <span v-if="c.replies">{{ c.replies }}</span>
                    </ion-button>
                    <ion-button 
                      fill="clear" 
                      size="small" 
                      :class="['action-btn', 'like-btn', { liked: c.liked }]" 
                      @click="toggleCommentLike(c)">
                      <ion-icon :icon="c.liked ? heart : heartOutline"></ion-icon>
                      <span v-if="(c.likes || 0) > 0">{{ c.likes }}</span>
                    </ion-button>
                    <ion-button fill="clear" size="small" class="action-btn retweet-btn" @click="reshareComment(c)">
                      <ion-icon :icon="repeat"></ion-icon>
                    </ion-button>
                    <ion-button fill="clear" size="small" class="action-btn" @click="shareComment(c)">
                      <ion-icon :icon="shareOutline"></ion-icon>
                    </ion-button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </ion-content>
        <ion-footer class="ion-no-border comments-footer">
          <div class="composer">
            <div v-if="activeCommentPost" class="composer-replying">
              Replying to <strong>@{{ truncateUsername(activeCommentPost.username) }}</strong>
            </div>
            <div v-if="commentMediaPreview" class="comment-preview">
              <img v-if="commentMedia && commentMedia.type==='image'" :src="commentMediaPreview" class="comment-preview-img" alt="Preview"/>
              <VideoPlayer v-else-if="commentMedia && commentMedia.type==='video'" :src="commentMediaPreview" :poster="commentMedia.thumbnail || ''" />
              <button type="button" class="composer-remove-media" @click.stop="removeCommentMedia" aria-label="Remove attachment">
                <ion-icon :icon="close"></ion-icon>
              </button>
            </div>
            <div class="composer-row">
              <img :src="userAvatar ? getImageUrl(userAvatar) : '/nexgo-logo.png'" class="composer-avatar" alt="You" />
              <div class="composer-field">
                <ion-textarea
                  v-model="newComment"
                  placeholder="Write your reply…"
                  :auto-grow="true"
                  :rows="1"
                  class="comment-textarea"
                  ref="commentInput"
                ></ion-textarea>
                <input
                  type="file"
                  accept="image/*,video/*"
                  @change="onCommentMediaChange"
                  ref="commentFileInput"
                  style="display: none;"
                />
                <button type="button" class="composer-attach" @click="$refs.commentFileInput.click()" aria-label="Attach photo or video">
                  <ion-icon :icon="image"></ion-icon>
                </button>
              </div>
              <button
                type="button"
                class="composer-send"
                :disabled="(!newComment.trim() && !commentMedia) || postingComment"
                @click="submitComment"
              >
                <ion-spinner v-if="postingComment" name="crescent"></ion-spinner>
                <span v-else>Reply</span>
              </button>
            </div>
          </div>
        </ion-footer>
      </ion-modal>
    </ion-content>

    <ion-modal :is-open="showHeaderActionSheet" @did-dismiss="showHeaderActionSheet = false" class="share-modal">
      <div class="nx-menu-sheet">
        <div class="share-grabber"></div>
        <div class="nx-menu-head">
          <div class="nx-menu-user" @click="menuNav('/tabs/profile')">
            <img :src="userAvatar ? getImageUrl(userAvatar) : '/nexgo-logo.png'" class="nx-menu-avatar" alt="" />
            <div>
              <div class="nx-menu-name">{{ username || 'NexGo User' }}</div>
              <div class="nx-menu-handle">@{{ username || 'user' }} · View profile</div>
            </div>
          </div>
          <button type="button" class="share-x" @click="showHeaderActionSheet = false" aria-label="Close">
            <ion-icon :icon="close"></ion-icon>
          </button>
        </div>

        <div class="nx-menu-grid">
          <button type="button" class="nx-menu-tile" @click="menuNav('/tabs/profile')">
            <span class="nx-tile-ico"><ion-icon :icon="personOutline"></ion-icon></span>
            <span class="nx-tile-lbl">Profile</span>
          </button>
          <button type="button" class="nx-menu-tile" @click="menuNav('/tabs/notifications')">
            <span class="nx-tile-ico"><ion-icon :icon="notificationsOutline"></ion-icon></span>
            <span class="nx-tile-lbl">Alerts</span>
          </button>
          <button type="button" class="nx-menu-tile" @click="menuNav('/tabs/talks')">
            <span class="nx-tile-ico"><ion-icon :icon="videocamOutline"></ion-icon></span>
            <span class="nx-tile-lbl">Talks</span>
          </button>
          <button type="button" class="nx-menu-tile" @click="menuNav('/tabs/fraternity')">
            <span class="nx-tile-ico"><ion-icon :icon="shieldOutline"></ion-icon></span>
            <span class="nx-tile-lbl">Club</span>
          </button>
        </div>

        <div class="nx-menu-list">
          <button type="button" class="nx-menu-row" @click="menuNav('/tabs/notices')">
            <ion-icon :icon="megaphoneOutline" class="nx-row-ico"></ion-icon>
            <span>Notice Boards</span>
            <ion-icon :icon="chevronForwardOutline" class="nx-row-arrow"></ion-icon>
          </button>
          <button type="button" class="nx-menu-row" @click="showHeaderActionSheet = false; refreshFeed(null, true)">
            <ion-icon :icon="refresh" class="nx-row-ico"></ion-icon>
            <span>Refresh Feed</span>
            <ion-icon :icon="chevronForwardOutline" class="nx-row-arrow"></ion-icon>
          </button>
          <button v-if="canInstallNexGo" type="button" class="nx-menu-row" @click="showHeaderActionSheet = false; installPWA('nexfi')">
            <ion-icon :icon="downloadOutline" class="nx-row-ico"></ion-icon>
            <span>Install NexGo App</span>
            <ion-icon :icon="chevronForwardOutline" class="nx-row-arrow"></ion-icon>
          </button>
          <button type="button" class="nx-menu-row nx-menu-row--danger" @click="showHeaderActionSheet = false; logout()">
            <ion-icon :icon="logOut" class="nx-row-ico"></ion-icon>
            <span>Sign Out</span>
            <ion-icon :icon="chevronForwardOutline" class="nx-row-arrow"></ion-icon>
          </button>
        </div>
      </div>
    </ion-modal>

    <ion-modal :is-open="showShareSheet" @did-dismiss="showShareSheet = false" class="share-modal">
      <div class="share-sheet" v-if="sharePostData">
        <div class="share-grabber"></div>
        <div class="share-head">
          <div class="share-title">Share post</div>
          <button type="button" class="share-x" @click="showShareSheet = false" aria-label="Close">
            <ion-icon :icon="close"></ion-icon>
          </button>
        </div>

        <div class="share-preview">
          <img :src="getImageUrl(sharePostData.profile_pic)" class="share-preview-avatar" alt="" @error="handleMediaError" />
          <div class="share-preview-body">
            <div class="share-preview-name">@{{ truncateUsername(sharePostData.username) }}</div>
            <div class="share-preview-text">{{ sharePostData.content || 'Shared a post on NexGo' }}</div>
          </div>
        </div>

        <div class="share-targets">
          <button type="button" class="share-target" @click="shareTo('whatsapp')">
            <span class="share-ico" style="background:#25D366"><ion-icon :icon="logoWhatsapp"></ion-icon></span>
            <span class="share-lbl">WhatsApp</span>
          </button>
          <button type="button" class="share-target" @click="shareTo('telegram')">
            <span class="share-ico" style="background:#229ED9"><ion-icon :icon="paperPlane"></ion-icon></span>
            <span class="share-lbl">Telegram</span>
          </button>
          <button type="button" class="share-target" @click="shareTo('x')">
            <span class="share-ico" style="background:#0f1419"><ion-icon :icon="logoTwitter"></ion-icon></span>
            <span class="share-lbl">X</span>
          </button>
          <button type="button" class="share-target" @click="shareTo('facebook')">
            <span class="share-ico" style="background:#1877F2"><ion-icon :icon="logoFacebook"></ion-icon></span>
            <span class="share-lbl">Facebook</span>
          </button>
          <button type="button" class="share-target" @click="shareTo('email')">
            <span class="share-ico" style="background:#6b7280"><ion-icon :icon="mailOutline"></ion-icon></span>
            <span class="share-lbl">Email</span>
          </button>
          <button v-if="canNativeShare" type="button" class="share-target" @click="shareTo('native')">
            <span class="share-ico" style="background:linear-gradient(135deg,#daa520,#f5c542);color:#1a1405"><ion-icon :icon="shareSocialOutline"></ion-icon></span>
            <span class="share-lbl">More</span>
          </button>
        </div>

        <div class="share-link-row">
          <ion-icon :icon="linkOutline" class="share-link-ico"></ion-icon>
          <span class="share-link-text">{{ shareFrontendUrl }}</span>
          <button type="button" class="share-copy" :class="{ done: shareCopied }" @click="copyShareLink">
            <ion-icon v-if="shareCopied" :icon="checkmarkCircle"></ion-icon>
            <span>{{ shareCopied ? 'Copied' : 'Copy' }}</span>
          </button>
        </div>
      </div>
    </ion-modal>

    <!-- Audio Space Modal -->
    <AudioSpaceModal
      :is-open="showSpaceModal"
      :space="currentSpace"
      :currentUser="{ id: userId, username: username, first_name: '', profile_pic: userAvatar }"
      @close="showSpaceModal = false"
      @minimize="showSpaceModal = false"
      @leave="leaveSpace"
      @switch-space="switchSpaceRoom"
    />

    <!-- Breakout room invite (when the meeting is minimized/closed) -->
    <div v-if="pendingBreakout" class="breakout-pending-banner">
      <div class="breakout-pending-text">
        <strong>You've been assigned to {{ pendingBreakout.room_title }}</strong>
        <span>Breakout rooms are open — join the discussion</span>
      </div>
      <button class="breakout-pending-join" @click="joinPendingBreakout">Join</button>
      <button class="breakout-pending-dismiss" @click="pendingBreakout = null">✕</button>
    </div>

    <!-- Audio Space Recording Modal -->
    <AudioSpaceRecordingModal
      :is-open="showRecordingModal"
      :space="currentRecordingSpace"
      @close="showRecordingModal = false"
    />

  </ion-page>

</template>

<script>
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton,
  IonContent, IonFab, IonFabButton, IonIcon, IonModal, IonTextarea, 
  IonRefresher, IonRefresherContent, IonInfiniteScroll, IonInfiniteScrollContent,
  IonActionSheet
} from '@ionic/vue';
import { 
  add, heart, heartOutline, chatbubbleOutline, shareOutline, sunny, moon, 
  ellipsisHorizontal, ellipsisVertical, repeat, refresh, image, close, chatbubbles, logOut,
  alertCircle, remove, arrowBack, notificationsCircleOutline, downloadOutline, phonePortraitOutline,
  chevronForwardOutline, notificationsOutline, personOutline, videocamOutline, shieldOutline, megaphoneOutline, logoWhatsapp, paperPlane, logoTwitter, logoFacebook, mailOutline, linkOutline, shareSocialOutline, checkmarkCircle
} from 'ionicons/icons';
import axios from 'axios';
import VideoPlayer from '@/components/VideoPlayer.vue';
import EmojiPicker from '@/components/EmojiPicker.vue';
import PostComposerModal from '@/components/PostComposerModal.vue'; 
import AMACard from '@/components/AMACard.vue';
import config from '@/config/index.js';
import notificationService from '@/utils/notificationService.js';
import { savePostsOffline, getOfflinePosts, isNetworkOffline } from '@/utils/offlineDb.js';
import PollDisplay from '@/components/PollDisplay.vue';
import AudioSpaceCard from '@/components/AudioSpaceCard.vue';
import AudioSpaceModal from '@/components/AudioSpaceModal.vue';
import AudioSpaceRecordingModal from '@/components/AudioSpaceRecordingModal.vue';
import VerificationBadge from '@/components/VerificationBadge.vue';
import NoticeCarousel from '@/components/NoticeCarousel.vue';

export default {
  name: 'FeedPage',
  components: {
    IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton,
    IonContent, IonFab, IonFabButton, IonIcon, IonModal, IonTextarea, 
    IonRefresher, IonRefresherContent, IonInfiniteScroll, IonInfiniteScrollContent,
    IonActionSheet, VideoPlayer, PollDisplay, EmojiPicker, PostComposerModal, AMACard,
    AudioSpaceCard, AudioSpaceModal, AudioSpaceRecordingModal, VerificationBadge,
    NoticeCarousel
  },
  data() {
    const API_URL = config.api.baseURL;
    
    return {
      userId: localStorage.getItem('userId'),
      username: localStorage.getItem('username'),
      userAvatar: localStorage.getItem('userAvatar') || '',
      posts: [],
      isLoading: false,
      quickPostText: '',
      postingQuick: false,
      activeTab: 'foryou',
      API_URL: API_URL,
      add, heart, heartOutline, chatbubbleOutline, shareOutline, sunny, moon, 
      ellipsisHorizontal, ellipsisVertical, repeat, refresh, image, close, chatbubbles, logOut,
      alertCircle, remove, arrowBack, notificationsCircleOutline, downloadOutline, phonePortraitOutline,
      chevronForwardOutline, notificationsOutline, personOutline, videocamOutline, shieldOutline, megaphoneOutline, logoWhatsapp, paperPlane, logoTwitter, logoFacebook, mailOutline, linkOutline, shareSocialOutline, checkmarkCircle,
      theme: window.theme || 'light',
      defaultAvatar: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%23cbd5e0"%3E%3Cpath d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/%3E%3C/svg%3E',
      recentNotices: [],
      urgentNotice: null,
      lastFetchTime: 0,
      CACHE_DURATION: 120000,  // 2 minutes cache (matches backend)
      retryCount: 0,
      MAX_RETRIES: 2,  // Reduced to 2 retries
      requestController: null,
      errorMessage: '',
      fastMode: true,  // Enable ultra-fast mode
      showPostDetail: false,
      detailPost: null,
      showMediaModal: false,
      mediaSrc: '',
      // Comments section
      showCommentsModal: false,
      comments: [],
      loadingComments: false,
      postingComment: false,
      newComment: '',
      activeCommentPost: null,
      commentMedia: null,
      commentMediaPreview: '',
      replyToCommentId: null,
      
      // Pagination + new post banner
      pageLimit: 20,
      pageOffset: 0,
      hasMorePosts: true,
      loadingMore: false,
      latestPostId: null,
      showNewPostsBanner: false,
      _newPostsInterval: null,
      _isNearTop: true,
      
      showPostMoreSheet: false,
      postMoreButtons: [],
      activeMorePost: null,

      dwellObserver: null,
      dwellStartTimes: {},

      showRepostSheet: false,
      repostTarget: null,
      showQuoteRepostModal: false,
      quoteText: '',
      quoteMedia: [],
      quoteMediaPreviews: [],
      quotePosting: false,

      showUndoRepostSheet: false,

      // Post detail comments
      detailComments: [],
      loadingDetailComments: false,
      mediaZoom: 1,

      // Audio Space
      showSpaceModal: false,
      currentSpace: null,
      spaceHistory: [],
      pendingBreakout: null,
      showRecordingModal: false,
      currentRecordingSpace: null,

      loadingDetailComments: false,
      mediaZoom: 1,
      notificationPermission: 'default',
      notificationPermission: 'default',
      showHeaderActionSheet: false,
      deferredPrompt: null,
      
      // Share action sheet
      showShareActionSheet: false,
      showShareSheet: false,
      sharePostData: null,
      shareFrontendUrl: '',
      shareBackendUrl: '',
      shareCopied: false,
      shareActionSheetButtons: [],
      expandedPosts: {}, // Track which posts are expanded
      
      // Suggested Users
      suggestedUsers: [],
      loadingSuggestions: false,
      
      // Current user anonymity state
      isAnonymous: false,
      
      // Reactive ticker for dynamic relative time updates
      currentTime: Date.now(),
      _timeTickerInterval: null
    };
  },
  computed: {
    canNativeShare() { return typeof navigator !== 'undefined' && !!navigator.share; },
    canInstallNexGo() {
      return !(window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone);
    },
    headerActionButtons() {
      const buttons = [
        {
          text: 'My Profile',
          icon: personOutline,
          handler: () => {
            this.$router.push('/tabs/profile');
          }
        },
        {
          text: 'Alerts & Notifications',
          icon: notificationsOutline,
          handler: () => {
            this.$router.push('/tabs/notifications');
          }
        },
        {
          text: 'Talks & Spaces',
          icon: videocamOutline,
          handler: () => {
            this.$router.push('/tabs/talks');
          }
        },
        {
          text: 'Fraternity / Club',
          icon: shieldOutline,
          handler: () => {
            this.$router.push('/tabs/fraternity');
          }
        },
        {
          text: 'Notice Boards',
          icon: megaphoneOutline,
          handler: () => {
            this.$router.push('/tabs/notices');
          }
        },
        {
          text: 'Refresh Feed',
          icon: refresh,
          handler: () => {
             this.refreshFeed(null, true);
          }
        },
        {
          text: 'Trigger Test Notification',
          icon: notificationsCircleOutline,
          handler: () => {
             this.triggerTestNotification();
          }
        }
      ];

      // Add Install button if browser supports it or if we are on iOS
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
      const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;

      if (!isStandalone) {
        buttons.push({
          text: 'Install NexGo App',
          icon: isIOS ? phonePortraitOutline : downloadOutline,
          handler: () => {
            this.installPWA('nexfi');
          }
        });
      }

      buttons.push({
        text: 'Cancel',
        role: 'cancel',
        icon: close
      });

      return buttons;
    },
    repostSheetButtons() {
      return [
        {
          text: 'Repost',
          handler: () => this.doRepost()
        },
        {
          text: 'Quote Repost',
          handler: () => this.openQuoteRepost()
        },
        {
          text: 'Cancel',
          role: 'cancel'
        }
      ];
    },
    undoRepostSheetButtons() {
      return [
        {
          text: 'Undo Repost',
          role: 'destructive',
          handler: () => this.undoRepost()
        },
        {
          text: 'Cancel',
          role: 'cancel'
        }
      ];
    },
    canPost() {
      return (this.postContent.trim().length > 0 || this.postMedia.length > 0) && 
             this.postContent.length <= 1000;
    }
  },
  methods: {
    handleNoticesUpdated(notices) {
      this.recentNotices = notices || [];
      const urgent = notices.find(n => n.category === 'Urgent');
      this.urgentNotice = urgent || null;
    },
    openUrgentNotice() {
      if (this.urgentNotice) {
        if (this.$refs.noticeCarousel) {
          this.$refs.noticeCarousel.openNoticeDetail(this.urgentNotice);
        } else {
          this.$router.push(`/tabs/notices/${this.urgentNotice.org_slug}`);
        }
      }
    },
    handleJoinSpace(space) {
        console.log('Joining space:', space);
        if (space.status !== 'live' && space.recording_url) {
          // Open recording player
          this.mediaSrc = this.getImageUrl(space.recording_url);
          this.showMediaModal = true;
          this.mediaZoom = 1;
          return;
        }
        this.currentSpace = space;
        this.showSpaceModal = true;
    },

    handleViewRecording(space) {
        console.log('Viewing recording:', space);
        this.currentRecordingSpace = space;
        this.showRecordingModal = true;
    },

    leaveSpace() {
        this.showSpaceModal = false;
        this.currentSpace = null;
        this.spaceHistory = [];
        this.pendingBreakout = null;
        // Logic to notify backend about leaving
    },

    // BBB-style room switching: main room <-> breakout rooms.
    async switchSpaceRoom(room) {
        if (!room || !room.id) return;
        const last = this.spaceHistory[this.spaceHistory.length - 1];
        if (room.__returnMain && last && String(last.id) === String(room.id)) {
          this.currentSpace = this.spaceHistory.pop();
          return;
        }
        if (this.currentSpace) {
          this.spaceHistory.push(this.currentSpace);
          if (this.spaceHistory.length > 10) this.spaceHistory.shift();
        }
        this.pendingBreakout = null;
        try {
          const res = await axios.get(`${this.API_URL}/api/audio-spaces/${room.id}`, {
            params: { user_id: this.userId }
          });
          if (res.data && res.data.success) {
            this.currentSpace = res.data.space;
          } else {
            this.currentSpace = { id: room.id, title: room.title || 'Breakout room' };
          }
        } catch (e) {
          console.warn('switchSpaceRoom fetch failed, using stub', e);
          this.currentSpace = { id: room.id, title: room.title || 'Breakout room' };
        }
        this.showSpaceModal = true;
    },

    async joinPendingBreakout() {
        const invite = this.pendingBreakout;
        this.pendingBreakout = null;
        if (!invite) return;
        this.spaceHistory = [];
        try {
          const res = await axios.get(`${this.API_URL}/api/audio-spaces/${invite.room_id}`);
          if (res.data && res.data.success && res.data.space) {
            if (res.data.space.parent_space_id) {
              // Fetch the main room too so "return to main" works
              try {
                const main = await axios.get(`${this.API_URL}/api/audio-spaces/${res.data.space.parent_space_id}`);
                if (main.data && main.data.success) this.spaceHistory.push(main.data.space);
              } catch (_) { /* non-fatal */ }
            }
            this.currentSpace = res.data.space;
            this.showSpaceModal = true;
          }
        } catch (e) {
          console.error('joinPendingBreakout failed', e);
        }
    },

    handleBreakoutAssigned(e) {
        // Only surface here when the meeting modal is closed —
        // the modal itself shows the invite when open.
        if (this.showSpaceModal) return;
        const d = (e && e.detail) || {};
        if (!d.room_id) return;
        this.pendingBreakout = {
          room_id: d.room_id,
          room_title: d.room_title || 'Breakout room',
          parent_id: d.parent_id
        };
    },

    handlePollUpdate(event) {
      // event: { postId, options }
      const updatePost = (post) => {
        if (post.post_id === event.postId && post.poll) {
          post.poll.options = event.options;
          post.poll.has_voted = true;
          // You might also want to set user_voted_option_id if returned
        }
      };

      // Update in main list
      const post = this.posts.find(p => p.post_id === event.postId);
      if (post) updatePost(post);

      // Update in detail view if open
      if (this.detailPost && this.detailPost.post_id === event.postId) {
        updatePost(this.detailPost);
      }
    },

    isExpanded(postId) {
      return !!this.expandedPosts[postId];
    },
    toggleExpandPost(postId) {
      this.expandedPosts[postId] = !this.expandedPosts[postId];
    },
    getPostDisplayContent(content, postId) {
      if (!content) return '';
      if (content.length <= 500 || this.isExpanded(postId)) {
        return content;
      }
      return content.substring(0, 500) + '...';
    },
    async setActiveTab(tab) {
      if (this.activeTab === tab) return;
      this.activeTab = tab;

      // Force refresh when switching tabs so 'following' isn't using cached 'for you'
      this.lastFetchTime = 0;
      this.pageOffset = 0;
      this.hasMorePosts = true;
      this.showNewPostsBanner = false;
      await this.refreshFeed(null, true);
    },
    formatPostContent(text) {
      if (!text) return '';

      // Safety check: Detect if content looks like binary/garbage (often from decompression errors)
      // If more than 30% of characters are non-printable/control chars, it's likely garbage.
      const garbageCheck = (str) => {
        if (!str || str.length < 20) return false;
        let nonPrintable = 0;
        for (let i = 0; i < Math.min(str.length, 500); i++) {
          const code = str.charCodeAt(i);
          if ((code < 32 && code !== 10 && code !== 13) || code > 126) {
            nonPrintable++;
          }
        }
        return (nonPrintable / Math.min(str.length, 500)) > 0.3;
      };

      if (garbageCheck(text)) {
        return '<i style="color:var(--ion-color-medium);">[Content unavailable due to formatting error]</i>';
      }

      const escapeHtml = (str) =>
        str
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');

      const urlRegex = /^(https?:\/\/[^\s]+|www\.[^\s]+|[a-z0-9-]+\.[a-z0-9.-]+\.[a-z]{2,}(\/[^\s]*)?)$/i;
      const parts = text.split(/(\s+)/); // keep spaces

      return parts
        .map((part) => {
          if (/\s+/.test(part)) return part; // whitespace

          const escaped = escapeHtml(part);

          // URL
          if (urlRegex.test(part) && !part.startsWith('@') && !part.startsWith('#')) {
            const href = part.startsWith('http') ? part : `https://${part}`;
            const label = part.replace(/^https?:\/\/(www\.)?/i, '');
            const shortLabel = label.length > 34 ? label.slice(0, 34) + '…' : label;
            return `<a href="${href}" class="post-link" target="_blank" rel="noopener noreferrer">${escapeHtml(shortLabel)}</a>`;
          }

          // Hashtag
          if (part.startsWith('#') && part.length > 1) {
            return `<span class="hashtag" data-hashtag="${escaped}" style="color:#daa520;">${escaped}</span>`;
          }

          // Mention
          if (part.startsWith('@') && part.length > 1) {
            const username = escaped.slice(1);
            return `<span class="mention" data-mention="${username}" style="color:#daa520;">${escaped}</span>`;
          }

          return escaped;
        })
        .join('')
        .replace(/(^|[\s>])\*([^*\n<>]+)\*(?=[\s<.,!?:;]|$)/g, '$1<strong>$2</strong>');
    },

    onPostTextClick(event, post) {
      const target = event.target;

      if (target.classList.contains('mention') && target.dataset.mention) {
        const username = target.dataset.mention;
        this.$router.push(`/tabs/profile/${username}`);
        return;
      }

      if (target.classList.contains('hashtag')) {
        const tag = target.dataset.hashtag?.replace('#', '') || '';
        this.$router.push({ path: '/tabs/follow', query: { q: `#${tag}` } });
        return;
      }

      // Default: open full post view
      this.openPostDetail(post);
    },
    openProfile(post) {
      if (!post || !post.username) return;
      this.$router.push(`/tabs/profile/${post.username}`);
    },

    openPostDetail(post) {
      this.detailPost = post;
      this.showPostDetail = true;
      this.loadDetailComments(post?.post_id);
      this.recordPostView(post?.post_id);
    },

    closePostDetail() {
      this.showPostDetail = false;
      this.detailPost = null;
      this.detailComments = [];
      this.loadingDetailComments = false;
    },

    async loadDetailComments(postId) {
      if (!postId) return;
      this.loadingDetailComments = true;
      try {
        const res = await axios.get(`${this.API_URL}/api/comments/${postId}`, {
          params: { limit: 100 }
        });
        const raw = (res.data.comments || []).map(c => ({
          ...c,
          id: String(c.id),
          parent_comment_id: c.parent_comment_id ? String(c.parent_comment_id) : null
        }));
        const byId = new Map(raw.map(c => [c.id, c]));
        const replyCounts = {};
        raw.forEach(c => {
          if (c.parent_comment_id) {
            replyCounts[c.parent_comment_id] = (replyCounts[c.parent_comment_id] || 0) + 1;
          }
        });
        const computeDepth = (c, depth = 0, visited = new Set()) => {
          if (!c || !c.parent_comment_id) return depth;
          if (visited.has(c.id)) return depth;
          visited.add(c.id);
          const parent = byId.get(c.parent_comment_id);
          return computeDepth(parent, Math.min(depth + 1, 8), visited);
        };
        this.detailComments = raw.map(c => {
          const parent = c.parent_comment_id ? byId.get(c.parent_comment_id) : null;
          return {
            ...c,
            liked: !!c.liked,
            likes: c.likes || 0,
            replies: replyCounts[c.id] || 0,
            parent: parent ? { id: String(parent.id), username: parent.username, content: parent.content || '', image: parent.image || '' } : null,
            depth: computeDepth(c)
          };
        });
      } catch (err) {
        console.error('Failed to load detail comments:', err);
        this.detailComments = [];
      } finally {
        this.loadingDetailComments = false;
      }
    },

    onCommentTextClick(event) {
      const target = event.target;
      if (!target?.classList) return;

      if (target.classList.contains('mention') && target.dataset.mention) {
        const username = target.dataset.mention;
        this.$router.push(`/tabs/profile/${username}`);
        return;
      }

      if (target.classList.contains('hashtag')) {
        const tag = target.dataset.hashtag?.replace('#', '') || '';
        this.$router.push({ path: '/tabs/follow', query: { q: `#${tag}` } });
        return;
      }
    },

    openMedia(post, mediaItem) {
      if (mediaItem?.type === 'video') {
         this.$router.push(`/tabs/videos?start_post_id=${post.post_id}`);
         return;
      }
      const src = mediaItem?.data ? this.getImageUrl(mediaItem.data) : (post && post.image ? this.getImageUrl(post.image) : '');
      if (!src) return;
      this.mediaSrc = src;
      this.showMediaModal = true;
      this.mediaZoom = 1;
    },

    closeMediaModal() {
      this.showMediaModal = false;
      this.mediaSrc = '';
      this.mediaZoom = 1;
    },



    truncateUsername(username) {
      if (!username) return '';
      if (username.length <= 14) return username;
      return username.substring(0, 14) + '…';
    },
    async loadMorePosts(ev) {
      if (this.loadingMore || !this.hasMorePosts) {
        if (ev?.target) ev.target.complete();
        return;
      }

      try {
        this.loadingMore = true;
        this.retryCount = 0; // Reset retry count for each loadMore call
        const nextOffset = this.pageOffset + this.pageLimit;
        const result = await this.fetchFeedUltraFast(nextOffset, this.pageLimit);

        const nextPosts = (result?.posts || []).map(p => ({
          ...p,
          liked: !!p.is_liked,   // ✅ Use real value from backend
          likes: p.likes_count ?? p.likes ?? 0,
          comments: p.comments_count || 0
        }));

        if (nextPosts.length === 0) {
          this.hasMorePosts = false;
        } else {
          const existing = new Set(this.posts.map(p => p.post_id));
          const deduped = nextPosts.filter(p => !existing.has(p.post_id));
          if (deduped.length > 0) {
            this.posts = this.posts.concat(deduped);
          }
          // Always advance offset based on what we fetched
          this.pageOffset = nextOffset;
          // Use server's has_more if available, else fall back to batch size check
          if (result?.has_more === false) {
            this.hasMorePosts = false;
          } else if (nextPosts.length < this.pageLimit) {
            this.hasMorePosts = false;
          }
        }
      } catch (err) {
        console.error('Failed to load more posts:', err);
        // Don't set hasMorePosts=false on error — let user try scrolling again
      } finally {
        this.loadingMore = false;
        if (ev?.target) ev.target.complete();
      }
    },

    onFeedScroll(ev) {
      const top = ev?.detail?.scrollTop ?? 0;
      this._isNearTop = top < 200;
      if (this._isNearTop) this.showNewPostsBanner = false;
    },

    async checkForNewPosts() {
      if (!this.latestPostId) return;

      try {
        const result = await this.fetchFeedUltraFast(0, 1);
        const newestId = result?.posts?.[0]?.post_id;
        if (newestId && newestId !== this.latestPostId) {
          if (this._isNearTop) {
            await this.refreshFeed(null, true);
          } else {
            this.showNewPostsBanner = true;
          }
        }
      } catch (_) {}
    },

    async viewNewPosts() {
      this.showNewPostsBanner = false;

      try {
        if (this.$refs.content?.scrollToTop) {
          await this.$refs.content.scrollToTop(250);
        } else if (this.$refs.content?.$el?.scrollToTop) {
          await this.$refs.content.$el.scrollToTop(250);
        }
      } catch (_) {}

      await this.refreshFeed(null, true);
    },


    openProfile(post) {
      if (!post || !post.username) return;
      this.$router.push(`/tabs/profile/${post.username}`);
    },

    openMedia(post, mediaItem) {
      if (mediaItem?.type === 'video') {
         this.$router.push(`/tabs/videos?start_post_id=${post.post_id}`);
         return;
      }
      const src = mediaItem?.data ? this.getImageUrl(mediaItem.data) : (post && post.image ? this.getImageUrl(post.image) : '');
      if (!src) return;
      this.mediaSrc = src;
      this.showMediaModal = true;
    },

    closeMediaModal() {
      this.showMediaModal = false;
      this.mediaSrc = '';
      this.mediaZoom = 1;
    },

    ensureAuthenticated() {
      if (!this.userId) {
        this.$router.push('/login');
        return false;
      }
      return true;
    },

    openGlobalPostModal() {
      if (!this.ensureAuthenticated()) return;
      window.dispatchEvent(new CustomEvent('open-post-modal'));
    },

    goToProfile() {
      if (!this.ensureAuthenticated()) return;
      this.$router.push('/tabs/profile');
    },
    // Only used for resolving /static/ relative paths.
    // Full http/https URLs are left as-is since the file physically lives there.
    _resolveStaticUrl(path) {
      return this._normalizeMediaUrl(path);
    },
    _normalizeMediaUrl(url) {
      if (!url || typeof url !== 'string') return '';
      let cleaned = url.trim();
      while (cleaned.endsWith('?')) {
        cleaned = cleaned.substring(0, cleaned.length - 1);
      }
      if (cleaned.startsWith('data:')) return cleaned;

      // Supabase CDN URLs — return clean URL
      if (cleaned.includes('supabase.co')) return cleaned;

      // Handle legacy domains or local IP URLs containing /static/
      const staticIndex = cleaned.indexOf('/static/');
      if (staticIndex !== -1) {
        const relativePath = cleaned.substring(staticIndex);
        return `${this.API_URL}${relativePath}`;
      }

      if (cleaned.startsWith('static/')) {
        return `${this.API_URL}/${cleaned}`;
      }

      if (cleaned.startsWith('/')) {
        return `${this.API_URL}${cleaned}`;
      }

      if (cleaned.startsWith('http')) return cleaned;

      return cleaned;
    },

    getImageUrl(imageData) {
      if (!imageData || imageData === '') return this.defaultAvatar;
      if (typeof imageData !== 'string') return this.defaultAvatar;
      const normalized = this._normalizeMediaUrl(imageData);
      if (!normalized) return this.defaultAvatar;
      return normalized;
    },

    getVideoUrl(mediaItem) {
      if (!mediaItem) return '';
      const data = mediaItem.data || '';
      if (!data) return '';
      return this._normalizeMediaUrl(data);
    },
    
    handleImageError(event) {
      // Fall back to default avatar on broken images
      event.target.src = this.defaultAvatar;
    },

    handleMediaError(event) {
      // Log the failure to help debug
      const img = event.target;
      const src = img.src || '';
      console.warn('[Media Error] Failed to load:', src.substring(0, 120));
      // Show a subtle placeholder instead of hiding entirely
      img.style.minHeight = '80px';
      img.style.background = 'rgba(255,255,255,0.04)';
      img.style.display = 'block';
      img.removeAttribute('src');
    },

    
    scrollToTop() {
      try {
        if (this.$refs.content && typeof this.$refs.content.scrollToTop === 'function') {
          this.$refs.content.scrollToTop(300);
        } else if (this.$refs.content?.$el && typeof this.$refs.content.$el.scrollToTop === 'function') {
          this.$refs.content.$el.scrollToTop(300);
        }
      } catch (_) {}
    },

    formatRelativeTime(timestamp) {
      try {
        // Normalize timestamp to a timezone-aware Date so local offsets don't skew the
        // relative time (previously showed ~3h for fresh posts).
        const normalizeTimestamp = (value) => {
          if (typeof value === 'number') {
            // Unix timestamp (seconds or ms)
            return value > 1000000000000 ? new Date(value) : new Date(value * 1000);
          }

          if (typeof value === 'string') {
            const trimmed = value.trim();
            const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
            const looksIso = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(trimmed);

            if (looksIso && !hasZone) {
              // Treat naive timestamps from backend as UTC and add Z
              const iso = trimmed.replace(' ', 'T') + 'Z';
              return new Date(iso);
            }

            // ISO or other parseable formats (already include zone info)
            return new Date(trimmed);
          }

          return new Date();
        };

        const postDate = normalizeTimestamp(timestamp);
        // Use reactive currentTime property so Vue re-renders relative times dynamically every 10 seconds
        const now = this.currentTime ? new Date(this.currentTime) : new Date();
        const diffMs = now - postDate;
        
        if (isNaN(diffMs) || diffMs < 0) {
          return 'now';
        }
        
        const diffSec = Math.floor(diffMs / 1000);
        const diffMin = Math.floor(diffSec / 60);
        const diffHr = Math.floor(diffMin / 60);
        const diffDay = Math.floor(diffHr / 24);

        if (diffSec < 10) return 'now';
        if (diffSec < 60) return `${diffSec}s`;
        if (diffMin < 60) return `${diffMin}m`;
        if (diffHr < 24) return `${diffHr}h`;
        if (diffDay < 7) return `${diffDay}d`;
        return postDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      } catch (err) {
        console.error('Timestamp error:', err, timestamp);
        return '';
      }
    },
    
    async refreshFeed(event = null, forceRefresh = false) {
      console.log('⚡ ULTRA-FAST refreshFeed', { userId: this.userId, forceRefresh });

      const now = Date.now();
      
      // Check cache (2 minutes)
      if (!forceRefresh && this.posts.length > 0 && (now - this.lastFetchTime) < this.CACHE_DURATION) {
        console.log('⚡ CACHE HIT: Using cached posts:', this.posts.length);
        if (event) event.target.complete();
        return;
      }

      // Cancel any pending request
      if (this.requestController) {
        this.requestController.abort();
      }

      try {
        this.isLoading = true;
        this.errorMessage = '';
        this.retryCount = 0;

        // Reset paging
        this.pageOffset = 0;
        this.hasMorePosts = true;
        this.showNewPostsBanner = false;
        
        // Try offline first if network is down
        if (isNetworkOffline()) {
          console.log('📡 Device is OFFLINE, loading from IndexedDB...');
          const offlinePosts = await getOfflinePosts();
          if (offlinePosts && offlinePosts.length > 0) {
            this.posts = offlinePosts;
            this.isLoading = false;
            if (event) event.target.complete();
            return;
          } else {
            this.errorMessage = 'You are offline and no cached posts were found.';
            this.isLoading = false;
            if (event) event.target.complete();
            return;
          }
        }

        const result = await this.fetchFeedUltraFast(this.pageOffset, this.pageLimit);
        
        if (result.success && result.posts) {
          this.posts = result.posts.map(p => ({
            ...p,
            liked: !!p.is_liked,   // ✅ Use real value from backend
            likes: p.likes_count ?? p.likes ?? 0,
            comments: p.comments_count || 0
          }));

          // Save to offline DB
          await savePostsOffline(this.posts);

          this.latestPostId = this.posts[0]?.post_id || null;
          if (!result.posts || result.posts.length < this.pageLimit) {
            this.hasMorePosts = false;
          }
          
          this.lastFetchTime = now;
          console.log(`⚡ LOADED ${this.posts.length} posts in ULTRA-FAST mode`);
        } else {
          // Fallback to offline if request failed
          const offlinePosts = await getOfflinePosts();
          if (offlinePosts && offlinePosts.length > 0) {
             console.log('📡 Request failed, falling back to offline data');
             this.posts = offlinePosts;
          } else {
            this.errorMessage = result.error || 'Failed to load feed';
            throw new Error(this.errorMessage);
          }
        }
      } catch (err) {
        console.error('❌ Feed error:', err);
        // Last resort: check offline data again
        const offlinePosts = await getOfflinePosts();
        if (offlinePosts && offlinePosts.length > 0) {
          this.posts = offlinePosts;
        } else {
          this.handleFeedError(err);
        }
      } finally {
        this.isLoading = false;
        if (event) event.target.complete();
      }
    },
    
    async fetchFeedUltraFast(offset = 0, limit = 20) {
      // ULTRA-FAST: Single attempt with aggressive timeout
      const timeout = 30000;  // Increased to 30s for production stability
      
      console.log(`⚡ ULTRA-FAST fetch (timeout: ${timeout}ms)`);
      
      this.requestController = new AbortController();
      
      const timeoutId = setTimeout(() => {
        console.log(`⏱️ Timeout after ${timeout}ms`);
        this.requestController.abort();
      }, timeout);
      
      try {
        const res = await axios.post(
          `${this.API_URL}/api/feed`,
          { 
            user_id: this.userId || 0,
            mode: this.activeTab === 'following' ? 'following' : 'foryou',
            limit: limit,
            offset: offset
          },
          {
            signal: this.requestController.signal,
            headers: {
              'Content-Type': 'application/json'
            },
            timeout: timeout
          }
        );
        
        clearTimeout(timeoutId);
        
        console.log('⚡ Response received:', res.data);
        
        if (res.data && res.data.posts !== undefined) {
             // Check if we need to fetch suggestions (empty following feed)
            if (this.activeTab === 'following' && offset === 0 && res.data.posts.length === 0) {
                this.fetchSuggestedUsers();
            }
          return { success: true, posts: res.data.posts, has_more: res.data.has_more };
        } else {
          return { success: false, error: 'Invalid response' };
        }
      } catch (err) {
        clearTimeout(timeoutId);
        
        console.error('❌ Request failed:', err.message);
        
        // ONE retry only
        if ((err.code === 'ECONNABORTED' || err.name === 'AbortError') && this.retryCount < 1) {
          this.retryCount++;
          console.log(`🔄 Retry 1/1...`);
          await new Promise(resolve => setTimeout(resolve, 1000));
          return await this.fetchFeedUltraFast(offset, limit);
        }
        
        return { success: false, error: err.message };
      }
    },

    async fetchSuggestedUsers() {
      if (!this.userId) return;
      this.loadingSuggestions = true;
      try {
        const res = await axios.get(`${this.API_URL}/api/users/suggested`, {
          params: { user_id: this.userId, limit: 10 }
        });
        if (res.data.success) {
          this.suggestedUsers = res.data.users.map(u => ({ ...u, isFollowing: false }));
        }
      } catch (err) {
        console.error('Failed to fetch suggestions:', err);
      } finally {
        this.loadingSuggestions = false;
      }
    },

    async followUser(user) {
      if (!user || user.isFollowing) return;
      try {
        // Optimistic UI update
        user.isFollowing = true;
        
        await axios.post(`${this.API_URL}/api/users/follow`, {
          follower_id: this.userId,
          following_username: user.username
        });
        
      } catch (err) {
        console.error('Follow error:', err);
        user.isFollowing = false; // Revert
        alert('Failed to follow user');
      }
    },
    
    async checkAnonymity() {
      if (!this.userId) return;
      try {
        const res = await axios.get(`${this.API_URL}/api/profile/${this.userId}`, {
          params: { viewer_id: this.userId }
        });
        if (res.data && res.data.success && res.data.profile) {
          this.isAnonymous = res.data.profile.is_anonymous || false;
        }
      } catch (err) {
        console.error('Failed to check anonymity:', err);
      }
    },
    
    handleFeedError(err) {
      if (err.code === 'ECONNABORTED' || err.name === 'AbortError') {
        this.errorMessage = 'Connection timeout. Backend might be starting up. Please wait 30 seconds and try again.';
      } else if (err.response?.status === 401) {
        this.$router.push('/login');
      } else if (!err.response) {
        this.errorMessage = 'Network error. Check your internet connection.';
      } else {
        this.errorMessage = 'Failed to load feed. Pull down to retry.';
      }
    },
    
    // Renamed from openPostComposer to openPostModal
    // openPostComposer() {
    //   if (!this.ensureAuthenticated()) return;
    //   this.showPostModal = true;
    // },


    
    async recordPostView(postId) {
      if (!postId || !this.userId) return;
      try {
        await axios.post(`${this.API_URL}/api/posts/view`, {
          user_id: this.userId,
          post_id: postId
        });
      } catch (err) {
        console.error('Failed to record post view:', err);
      }
    },
    
    async extractVideoThumbnail(file) {
      return new Promise((resolve, reject) => {
        // Create video element
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.muted = true;
        video.playsInline = true;
        
        const fileUrl = URL.createObjectURL(file);
        video.src = fileUrl;
        
        // Timeout to avoid hanging forever
        const timeoutId = setTimeout(() => {
            URL.revokeObjectURL(fileUrl);
            reject(new Error('Thumbnail generation timed out'));
        }, 5000);

        video.onloadedmetadata = () => {
          // Seek to 10 seconds or middle of video, whichever is smaller
          // Ensure duration is valid
          let seekTime = 10.0;
          if (video.duration && isFinite(video.duration)) {
              seekTime = Math.min(10.0, video.duration / 2);
          }
          video.currentTime = seekTime;
        };
        
        video.onseeked = () => {
          try {
            // Create canvas
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            
            // Set canvas size to video dimensions
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            
            // Draw current video frame to canvas
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            
            // Convert canvas to base64 JPEG (0.7 quality is enough for thumbnails)
            const thumbnail = canvas.toDataURL('image/jpeg', 0.7);
            
            // Clean up
            clearTimeout(timeoutId);
            URL.revokeObjectURL(fileUrl);
            video.remove();
            
            resolve(thumbnail);
          } catch (err) {
            clearTimeout(timeoutId);
            URL.revokeObjectURL(fileUrl);
            video.remove();
            console.error('Thumbnail draw error:', err);
            resolve(null); // Resolve with null instead of rejecting to allow flow to continue
          }
        };
        
        video.onerror = (e) => {
            clearTimeout(timeoutId);
            URL.revokeObjectURL(fileUrl);
            video.remove();
            console.error('Video error during thumbnail generation:', e);
            resolve(null);
        };
      });
    },
    

    
    async toggleLike(postId, liked) {
      if (!this.ensureAuthenticated()) return;
      const post = this.posts.find(p => p.post_id === postId);
      if (!post) return;

      const previousLiked = post.liked;
      const previousLikes = post.likes;

      // Optimistic update
      post.liked = !liked;
      post.likes = (post.likes || 0) + (liked ? -1 : 1);

      // Also sync the detail modal if the same post is open
      if (this.detailPost && this.detailPost.post_id === postId) {
        this.detailPost.liked = post.liked;
        this.detailPost.likes = post.likes;
      }

      try {
        const res = await axios.post(
          `${this.API_URL}/api/like`,
          { post_id: postId, user_id: this.userId },
          { timeout: 5000 }
        );
        
        if (res.data && res.data.success) {
          // Sync with server response
          post.liked = res.data.liked;
          post.likes = res.data.likes;
          
          if (this.detailPost && this.detailPost.post_id === postId) {
            this.detailPost.liked = res.data.liked;
            this.detailPost.likes = res.data.likes;
          }
        }
      } catch (err) {
        // Roll back on failure
        post.liked = previousLiked;
        post.likes = previousLikes;
        if (this.detailPost && this.detailPost.post_id === postId) {
          this.detailPost.liked = previousLiked;
          this.detailPost.likes = previousLikes;
        }
        console.error('❌ Like error:', err.response?.data || err.message);
      }
    },
    
    async deletePost(postId) {
      if (!confirm('Delete this post?')) return;
      
      try {
        const res = await axios.post(
          `${this.API_URL}/api/delete_post`, 
          { 
            post_id: postId, 
            user_id: this.userId 
          },
          { timeout: 5000 }
        );
        
        if (res.data.success) {
          this.posts = this.posts.filter(p => p.post_id !== postId);
        } else {
          alert(res.data.message || 'Failed to delete post');
        }
      } catch (err) {
        console.error('❌ Delete error:', err);
        alert('Failed to delete post');
      }
    },

    openPostMoreOptions(post) {
      this.activeMorePost = post;
      const buttons = [];
      
      if (post.user_id === this.userId) {
        buttons.push({
          text: 'Delete Post',
          role: 'destructive',
          icon: close,
          handler: () => { this.deletePost(post.post_id); }
        });
      } else {
        buttons.push({
          text: 'Not Interested',
          icon: notificationsCircleOutline,
          handler: () => { this.dislikePost(post.post_id); }
        });
        buttons.push({
          text: `Mute @${post.username}`,
          icon: notificationsCircleOutline,
          role: 'destructive',
          handler: () => { this.muteUser(post.user_id, post.username); }
        });
      }
      
      buttons.push({
        text: 'Cancel',
        role: 'cancel'
      });
      
      this.postMoreButtons = buttons;
      this.showPostMoreSheet = true;
    },

    async dislikePost(postId) {
      if (!this.userId) return;
      try {
        await axios.post(`${this.API_URL}/api/posts/dislike`, {
          user_id: this.userId,
          target_type: 'post',
          target_id: postId
        });
        this.posts = this.posts.filter(p => p.post_id !== postId);
        alert('Post hidden. Your feed will be updated.');
      } catch (err) {
        console.error('Dislike error:', err);
      }
    },

    async muteUser(authorId, username) {
      if (!this.userId) return;
      if (!confirm(`Are you sure you want to mute @${username}? You won't see their posts anymore.`)) return;
      try {
        await axios.post(`${this.API_URL}/api/posts/dislike`, {
          user_id: this.userId,
          target_type: 'user',
          target_id: authorId
        });
        this.posts = this.posts.filter(p => p.user_id !== authorId);
        alert(`@${username} muted.`);
      } catch (err) {
        console.error('Mute error:', err);
      }
    },

    setupDwellObserver() {
      if (typeof IntersectionObserver === 'undefined') return;
      
      this.dwellObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          const postId = entry.target.getAttribute('data-post-id');
          if (!postId) return;
          
          if (entry.isIntersecting) {
            this.dwellStartTimes[postId] = Date.now();
          } else {
            if (this.dwellStartTimes[postId]) {
              const duration = (Date.now() - this.dwellStartTimes[postId]) / 1000;
              if (duration >= 2) { // Minimum 2 seconds to be meaningful
                this.sendDwellTime(postId, duration);
              }
              delete this.dwellStartTimes[postId];
            }
          }
        });
      }, { threshold: 0.6 });
      
      this.observePosts();
    },

    observePosts() {
      if (!this.dwellObserver) return;
      const elements = document.querySelectorAll('.post-card-container[data-post-id]');
      elements.forEach(el => this.dwellObserver.observe(el));
    },

    async sendDwellTime(postId, seconds) {
      if (!this.userId || !postId) return;
      try {
        // Send dwell time silently
        axios.post(`${this.API_URL}/api/posts/dwell`, {
          user_id: this.userId,
          post_id: postId,
          seconds: parseFloat(seconds.toFixed(2))
        }).catch(() => {}); // Ignore errors for background tracking
      } catch (err) {
        // Silent
      }
    },
    
    openRepostOptions(post) {
      if (!this.ensureAuthenticated()) return;
      this.repostTarget = post;
      if (post?.is_reposted_by_me) {
        this.showUndoRepostSheet = true;
      } else {
        this.showRepostSheet = true;
      }
    },

    async undoRepost() {
      try {
        if (!this.ensureAuthenticated()) return;
        const post = this.repostTarget;
        if (!post?.post_id) return;
        this.showUndoRepostSheet = false;
        const res = await axios.post(`${this.API_URL}/api/repost/undo`, {
          user_id: this.userId,
          post_id: post.post_id
        });
        if (res.data?.success) {
          await this.refreshFeed(null, true);
        } else {
          alert(res.data?.message || 'Failed to undo repost');
        }
      } catch (e) {
        console.error('Undo repost failed:', e);
        alert('Failed to undo repost. Please try again.');
      }
    },

    async doRepost() {
      try {
        if (!this.ensureAuthenticated()) return;
        const post = this.repostTarget;
        if (!post?.post_id) return;
        this.showRepostSheet = false;
        const res = await axios.post(`${this.API_URL}/api/repost`, {
          user_id: this.userId,
          post_id: post.post_id
        });
        if (res.data?.success) {
          await this.refreshFeed(null, true);
        } else {
          alert(res.data?.message || 'Failed to repost');
        }
      } catch (e) {
        console.error('Repost failed:', e);
        alert('Failed to repost. Please try again.');
      }
    },

    openQuoteRepost() {
      this.showRepostSheet = false;
      this.showQuoteRepostModal = true;
      this.quoteText = '';
      this.quoteMedia = [];
      this.quoteMediaPreviews = [];
    },

    closeQuoteRepostModal() {
      this.showQuoteRepostModal = false;
      this.quoteText = '';
      this.quoteMedia = [];
      this.quoteMediaPreviews = [];
      this.quotePosting = false;
      if (this.$refs.quoteMediaInput) this.$refs.quoteMediaInput.value = '';
    },

    async onQuoteMediaChange(e) {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      const remaining = 4 - this.quoteMedia.length;
      const toAdd = files.slice(0, remaining);

      for (const file of toAdd) {
        const isVideo = file.type.startsWith('video/');
        const maxSize = isVideo ? 150 * 1024 * 1024 : 50 * 1024 * 1024;
        
        if (file.size > maxSize) {
          alert(`${isVideo ? 'Video' : 'Image'} must be less than ${isVideo ? '150' : '50'}MB`);
          continue;
        }
        
        const reader = new FileReader();
        reader.onload = async (ev) => {
          const dataUrl = ev.target.result;
          const type = isVideo ? 'video' : 'image';
          
          // Generate thumbnail for videos
          let thumbnail = null;
          if (isVideo) {
            try {
              thumbnail = await this.extractVideoThumbnail(file);
            } catch (err) {
              console.error('Failed to generate video thumbnail:', err);
            }
          }
          
          this.quoteMedia.push({ type, data: dataUrl, thumbnail });
          this.quoteMediaPreviews.push({ type, src: dataUrl, thumbnail });
        };
        reader.readAsDataURL(file);
      }

      if (this.$refs.quoteMediaInput) this.$refs.quoteMediaInput.value = '';
    },

    async submitQuoteRepost() {
      try {
        if (!this.ensureAuthenticated()) return;
        const post = this.repostTarget;
        if (!post?.post_id) return;

        if (this.quotePosting) return;
        this.quotePosting = true;

        const res = await axios.post(`${this.API_URL}/api/repost`, {
          user_id: this.userId,
          post_id: post.post_id,
          quote_text: this.quoteText,
          quote_media: this.quoteMedia
        });

        if (res.data?.success) {
          this.closeQuoteRepostModal();
          await this.refreshFeed(null, true);
        } else {
          alert(res.data?.message || 'Failed to quote repost');
        }
      } catch (e) {
        console.error('Quote repost failed:', e);
        alert('Failed to quote repost. Please try again.');
      } finally {
        this.quotePosting = false;
      }
    },
    
    openComments(post) {
      if (!this.ensureAuthenticated()) return;
      this.activeCommentPost = post;
      this.replyToCommentId = null;
      this.newComment = '';
      this.commentMedia = null;
      this.commentMediaPreview = '';
      this.showCommentsModal = true;
      this.loadComments(post.post_id);
      this.recordPostView(post.post_id);
    },

    closeComments() {
      this.showCommentsModal = false;
      this.comments = [];
      this.newComment = '';
      this.activeCommentPost = null;
      this.replyToCommentId = null;
      this.commentMedia = null;
      this.commentMediaPreview = '';
      if (this.$refs.commentFileInput) this.$refs.commentFileInput.value = '';
    },

    async loadComments(postId) {
      this.loadingComments = true;
      try {
        const res = await axios.get(`${this.API_URL}/api/comments/${postId}`, {
          params: { limit: 100 }
        });
        const raw = (res.data.comments || []).map(c => ({
          ...c,
          id: String(c.id),
          parent_comment_id: c.parent_comment_id ? String(c.parent_comment_id) : null
        }));
        const byId = new Map(raw.map(c => [c.id, c]));
        const replyCounts = {};
        raw.forEach(c => {
          if (c.parent_comment_id) {
            replyCounts[c.parent_comment_id] = (replyCounts[c.parent_comment_id] || 0) + 1;
          }
        });
        const computeDepth = (c, depth = 0, visited = new Set()) => {
          if (!c || !c.parent_comment_id) return depth;
          if (visited.has(c.id)) return depth; // guard
          visited.add(c.id);
          const parent = byId.get(c.parent_comment_id);
          return computeDepth(parent, Math.min(depth + 1, 8), visited);
        };
        this.comments = raw.map(c => {
          const parent = c.parent_comment_id ? byId.get(c.parent_comment_id) : null;
          return {
            ...c,
            liked: !!c.liked,
            likes: c.likes || 0,
            replies: replyCounts[c.id] || 0,
            parent: parent ? { id: parent.id, username: parent.username, content: parent.content || '', image: parent.image || '' } : null,
            depth: computeDepth(c)
          };
        });
      } catch (err) {
        console.error('Load comments error:', err);
        this.comments = [];
      } finally {
        this.loadingComments = false;
      }
    },

    async submitComment() {
      if (!this.ensureAuthenticated()) return;
      if ((!this.newComment.trim() && !this.commentMedia) || !this.activeCommentPost || this.postingComment) return;

      try {
        this.postingComment = true;
        const postId = this.activeCommentPost.post_id;
        const content = this.newComment.trim();
        const image = this.commentMedia ? this.commentMedia.src : null;

        const res = await axios.post(`${this.API_URL}/api/comments`, {
          user_id: this.userId,
          post_id: postId,
          content,
          image,
          parent_comment_id: this.replyToCommentId
        });

        // Defensive: Handle both res.data.success and res.success
        // Note: axios returns full response, so res.data.success is correct
        // but we add fallback for consistency
        const success = res.data?.success !== undefined ? res.data.success : res.success;
        
        console.log('Comment submission response:', { success, res });

        if (success) {
          // Reload comments or optimistically add
          await this.loadComments(postId);
          this.newComment = '';
          this.replyToCommentId = null;
          this.commentMedia = null;
          this.commentMediaPreview = '';

          // Update comment count on the post
          const post = this.posts.find(p => p.post_id === postId);
          if (post) {
            post.comments = (post.comments || 0) + 1;
          }
        } else {
          const errorMsg = res.data?.message || res.message || 'Failed to add comment';
          alert(errorMsg);
          console.error('Comment submission failed:', errorMsg, res);
        }
      } catch (err) {
        console.error('Submit comment error:', err);
        console.error('Error response:', err.response?.data);
        const errorMsg = err.response?.data?.message || err.message || 'Failed to add comment';
        alert(errorMsg);
      } finally {
        this.postingComment = false;
      }
    },

    goToCommentUser(comment) {
      if (!comment || !comment.username) return;
      this.$router.push(`/tabs/profile/${comment.username}`);
    },
    
    replyToComment(c) {
      if (!c || !c.username) return;
      const mention = `@${c.username} `;
      if (!this.newComment.startsWith(mention)) {
        this.newComment = mention + this.newComment;
      }
      this.replyToCommentId = c.id;
      const ref = this.$refs.commentInput;
      if (ref && typeof ref.setFocus === 'function') {
        ref.setFocus();
      }
    },
    async onCommentMediaChange(e) {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      const file = files[0];
      const isVideo = file.type.startsWith('video/');
      const maxSize = isVideo ? 150 * 1024 * 1024 : 50 * 1024 * 1024;
      
      if (file.size > maxSize) {
        alert(`${isVideo ? 'Video' : 'Image'} must be less than ${isVideo ? '150' : '50'}MB`);
        return;
      }
      
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const dataUrl = ev.target.result;
        
        // Generate thumbnail for videos
        let thumbnail = null;
        if (isVideo) {
          try {
            thumbnail = await this.extractVideoThumbnail(file);
          } catch (err) {
            console.error('Failed to generate video thumbnail:', err);
          }
        }
        
        this.commentMedia = {
          type: isVideo ? 'video' : 'image',
          src: dataUrl,
          thumbnail
        };
        this.commentMediaPreview = dataUrl;
      };
      reader.readAsDataURL(file);
      if (this.$refs.commentFileInput) this.$refs.commentFileInput.value = '';
    },
    removeCommentMedia() {
      this.commentMedia = null;
      this.commentMediaPreview = '';
      if (this.$refs.commentFileInput) this.$refs.commentFileInput.value = '';
    },
    isVideo(media) {
      const v = String(media || '');
      return v.startsWith('data:video') || /\.mp4($|\?)/i.test(v);
    },
    getMediaSrc(media) {
      const v = String(media || '');
      if (v.startsWith('data:') || v.startsWith('http')) return v;
      return this.getImageUrl(v);
    },
    toggleCommentLike(c) {
      if (!c) return;
      const liked = !!c.liked;
      const likes = c.likes || 0;
      c.liked = !liked;
      c.likes = Math.max(0, likes + (liked ? -1 : 1));
    },
    reshareComment(c) {
      console.log('Reshare comment', c?.id);
    },
    async shareComment(c) {
      if (!c) return;
      
      const shareUrl = `${window.location.origin}/tabs/feed?comment=${c.id}`;
      const fullText = `${c.content || 'Check out this comment on NexGo!'}\n\n🔗 ${shareUrl}`;
      const shareData = {
        title: `NexGo - Comment by @${c.username}`,
        text: fullText,
        url: shareUrl
      };

      if (navigator.share) {
        try {
          if (c.image) {
            const mediaUrl = this.getImageUrl(c.image);
            const response = await fetch(mediaUrl);
            const blob = await response.blob();
            const file = new File([blob], 'comment-image.jpg', { type: blob.type });

            if (navigator.canShare && navigator.canShare({ files: [file] })) {
              shareData.files = [file];
            }
          }
          await navigator.share(shareData);
        } catch (err) {
          console.log('❌ Comment share failed/cancelled:', err);
        }
      } else {
        // Fallback for browsers without navigator.share
        try {
          await navigator.clipboard.writeText(shareUrl);
          alert('🔗 Link copied to clipboard!');
        } catch (err) {
          console.error('❌ Failed to copy link:', err);
          alert('Unable to share. Please copy the URL manually.');
        }
      }
    },
    
    share(post) {
      if (!post) return;
      const isNative = window?.location?.protocol === 'capacitor:' || window?.location?.protocol === 'ionic:' || typeof window.Capacitor !== 'undefined';
      const frontendBase = 'https://go.nexfi.org.uk';
      this.sharePostData = post;
      this.shareFrontendUrl = `${frontendBase}/tabs/feed?post=${post.post_id}`;
      this.shareBackendUrl = `${this.API_URL}/share/post/${post.post_id}`;
      this.shareCopied = false;
      this.showShareSheet = true;
    },

    async shareTo(target) {
      const post = this.sharePostData;
      if (!post) return;
      const text = post.content || 'Check out this post on NexGo!';
      const richUrl = this.shareBackendUrl;
      const enc = encodeURIComponent;
      let url = '';
      if (target === 'whatsapp') url = `https://wa.me/?text=${enc(text + '\n\n' + richUrl)}`;
      else if (target === 'telegram') url = `https://t.me/share/url?url=${enc(richUrl)}&text=${enc(text)}`;
      else if (target === 'x') url = `https://twitter.com/intent/tweet?text=${enc(text.slice(0, 220))}&url=${enc(this.shareFrontendUrl)}`;
      else if (target === 'facebook') url = `https://www.facebook.com/sharer/sharer.php?u=${enc(richUrl)}`;
      else if (target === 'email') url = `mailto:?subject=${enc('NexGo - Post by @' + post.username)}&body=${enc(text + '\n\n' + this.shareFrontendUrl)}`;
      else if (target === 'native' && navigator.share) {
        try {
          await navigator.share({ title: `NexGo - Post by @${post.username}`, text, url: this.shareFrontendUrl });
          this.showShareSheet = false;
        } catch (err) {
          if (err?.name !== 'AbortError') console.error('Share failed:', err);
        }
        return;
      }
      if (url) {
        window.open(url, target === 'email' ? '_self' : '_blank', 'noopener');
        this.showShareSheet = false;
      }
    },

    async copyShareLink() {
      try {
        await navigator.clipboard.writeText(this.shareFrontendUrl);
      } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = this.shareFrontendUrl;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (__) {}
        document.body.removeChild(ta);
      }
      this.shareCopied = true;
      setTimeout(() => { this.shareCopied = false; }, 2000);
    },

    toggleTheme() {
      this.$root.toggleTheme?.();
    },

    menuNav(path) {
      this.showHeaderActionSheet = false;
      this.$router.push(path);
    },
    openFullComposer() {
      window.dispatchEvent(new Event('open-post-modal'));
    },
    async submitQuickPost() {
      const text = (this.quickPostText || '').trim();
      if (!text || this.postingQuick || !this.userId) return;
      this.postingQuick = true;
      try {
        const fd = new FormData();
        fd.append('user_id', this.userId);
        fd.append('content', text);
        const res = await axios.post(`${this.API_URL}/api/post`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        if (res.data?.success) {
          this.quickPostText = '';
          this.refreshFeed(null, true);
        }
      } catch (err) {
        console.error('Quick post error:', err);
      } finally {
        this.postingQuick = false;
      }
    },
    
    async logout() {
      if (confirm('Are you sure you want to logout?')) {
        try { await notificationService.handleLogout(); } catch (_) {}
        localStorage.removeItem('userId');
        localStorage.removeItem('username');
        localStorage.removeItem('userAvatar');
        this.$router.push('/login');
      }
    },

    async triggerTestNotification() {
      if (!this.userId) return;
      
      // Mobile & Security Check
      const isSecure = window.isSecureContext;
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
      
      // If permission is denied/default, try to request it first
      if (this.notificationPermission !== 'granted') {
          console.log('🔔 Requesting permission before test...');
          await notificationService.requestWebPermission();
          this.updateNotificationPermission();
          
          if (this.notificationPermission !== 'granted') {
              if (!isSecure && window.location.hostname !== 'localhost') {
                  alert('❌ Security Error: Browser notifications require HTTPS. Please use a secure connection or localhost.');
              } else if (isIOS && !window.navigator.standalone) {
                  alert('📱 iOS Requirement: To see notifications in the tray, you must "Add to Home Screen" (Share button > Add to Home Screen) and open the app from your home screen.');
              } else {
                  alert('Please enable notifications in your browser settings (usually in the site info/lock icon next to the URL) to see alerts in the tray.');
              }
              return;
          }
      }

      console.log('🧪 Triggering test notification for user:', this.userId);
      try {
        const res = await axios.post(`${this.API_URL}/api/test/notification`, {
          user_id: this.userId,
          title: 'Bugema University',
          message: 'Bugema University wishes you a good morning and a joyous Tuesday! ☀️✨',
          push: true
        }, { timeout: 10000 });
        
        if (res.data.success) {
          console.log('✅ Test notification triggered successfully');
        } else {
          console.error('❌ Backend returned success:false:', res.data.error);
          alert(`Server Error: ${res.data.error || 'Unknown error'}`);
        }
      } catch (err) {
        console.error('❌ Test notification Axios error:', err);
        if (err.response) {
          console.error('   Status:', err.response.status);
          console.error('   Data:', err.response.data);
          alert(`Error: ${err.response.status} - ${err.response.data?.error || 'Server error'}`);
        } else if (err.request) {
          console.error('   No response received. Network issue or CORS?');
          alert('Network Error: No response from server. Check CORS or if server is running.');
        } else {
          console.error('   Message:', err.message);
          alert(`Request Error: ${err.message}`);
        }
      }
    },

    updateNotificationPermission() {
      this.notificationPermission = notificationService.getPermissionStatus();
      console.log('🔔 Current notification permission:', this.notificationPermission);
    },

    installPWA(target = 'nexfi') {
      const isBugema = target === 'bugema' || this.$route.path.includes('/bugema');
      const appName = isBugema ? 'Bugema Notice Board' : 'NexGo App';
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

      try {
        const manifestTag = document.getElementById('manifest-link') || document.querySelector('link[rel="manifest"]');
        if (manifestTag) {
          manifestTag.setAttribute('href', isBugema ? '/manifest-bugema.json' : '/manifest.json');
        }
        const favicon = document.getElementById('app-favicon') || document.querySelector("link[rel*='icon']");
        if (favicon) favicon.href = isBugema ? '/bugema-logo.png' : '/nexgo-logo.png';

        const appleIcon = document.getElementById('app-apple-touch-icon') || document.querySelector("link[rel='apple-touch-icon']");
        if (appleIcon) appleIcon.href = isBugema ? '/bugema-logo.png' : '/nexgo-logo.png';

        const appleTitle = document.querySelector("meta[name='apple-mobile-web-app-title']");
        if (appleTitle) appleTitle.setAttribute('content', isBugema ? 'Bugema Notice' : 'NexGo');
      } catch (_) {}
      
      const promptEvent = this.deferredPrompt || window._pwaInstallPrompt;
      if (promptEvent) {
        console.log(`✨ Triggering native PWA install prompt for ${appName}...`);
        promptEvent.prompt();
        promptEvent.userChoice.then((choiceResult) => {
          if (choiceResult.outcome === 'accepted') {
            console.log(`✅ User accepted ${appName} PWA install`);
          } else {
            console.log(`❌ User dismissed ${appName} PWA install`);
          }
          this.deferredPrompt = null;
          window._pwaInstallPrompt = null;
        });
      } else if (isIOS) {
        alert(`📱 To install ${appName} on your iPhone/iPad:\n\n1. Tap the Share button (square with arrow)\n2. Scroll down and tap "Add to Home Screen"\n3. Tap Add at the top right.`);
      } else {
        // Broad fallback for Android/Chrome/Desktop when beforeinstallprompt hasn't fired
        const isSecure = window.isSecureContext;
        if (!isSecure && window.location.hostname !== 'localhost') {
            alert(`🔐 Security Requirement: PWA installation requires a secure HTTPS connection. Please ensure you are using https:// and not an IP address.`);
        } else {
            alert(`ℹ️ Installation Tip for ${appName}:\n\nIf the "Install" button didn't trigger automatically:\n1. Open your browser menu (three dots at the top right).\n2. Look for "Install app" or "Add to Home screen".`);
        }
      }
    },

    async handleDeepLinks() {
      // Space invite deep link (?space=<id>): open the meeting directly
      const spaceId = this.$route.query.space;
      if (spaceId) {
        console.log('🔗 Deep link detected for space:', spaceId);
        try {
          const res = await axios.get(`${this.API_URL}/api/audio-spaces/${spaceId}`, {
            params: { user_id: this.userId }
          });
          if (res.data && res.data.success) {
            this.currentSpace = res.data.space;
            this.showSpaceModal = true;
            return;
          }
        } catch (err) {
          console.error('❌ Failed to fetch deep linked space:', err);
        }
      }
      const postId = this.$route.query.post;
      if (postId) {
        console.log('🔗 Deep link detected for post:', postId);
        
        // 1. Try to find in existing loaded posts
        let targetPost = this.posts.find(p => String(p.post_id) === String(postId));
        
        // 2. If not found, fetch specifically
        if (!targetPost) {
          try {
            // this.isLoading = true; // Optional: avoid full screen loader if possible
            const res = await axios.get(`${this.API_URL}/api/posts/${postId}`, {
              params: { user_id: this.userId }
            });
            if (res.data.success) {
              targetPost = res.data.post;
            }
          } catch (err) {
            console.error('❌ Failed to fetch deep linked post:', err);
          } finally {
            this.isLoading = false;
          }
        }
        
        // 3. Open the modal
        if (targetPost) {
           this.openPostDetail(targetPost);
        }
      }
    },

    onFeedScroll(e) {
      if (e && e.detail) {
        this._isNearTop = e.detail.scrollTop < 100;
      }
    }
  },
  
  async mounted() {
    console.log('⚡ FeedPage mounted - ULTRA-FAST MODE');
    console.log('👤 UserId:', this.userId);
    console.log('🌐 API_URL:', this.API_URL);
    
    // Always load feed, even for guests (userId may be null)
    console.log('⚡ Loading public feed...');
    this.refreshFeed(null, true);

    this.updateNotificationPermission();
    
    // Check for deep links (e.g., share links)
    this.handleDeepLinks();

    // PWA Install Prompt Listener
    if (window._deferredPrompt) {
      this.deferredPrompt = window._deferredPrompt;
      console.log('✨ PWA install prompt already captured globally!');
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      console.log('✨ PWA install prompt captured!');
      // Prevent the mini-infobar from appearing on mobile
      e.preventDefault();
      // Stash the event so it can be triggered later.
      this.deferredPrompt = e;
      window._deferredPrompt = e; // Keep a global reference just in case
    });

    window.addEventListener('appinstalled', () => {
      console.log('🚀 NexGo app was installed!');
      this.deferredPrompt = null;
    });

    // Realtime feed updates via Socket.IO
    try {
      const socket = this.$socket;
      if (socket) {
        this._socketNewPostHandler = async (payload) => {
          try {
            const incomingPostId = payload?.post_id;
            const authorId = payload?.user_id;
            if (incomingPostId && this.latestPostId && String(incomingPostId) === String(this.latestPostId)) {
              return;
            }

            const isMyPost = authorId && String(authorId) === String(this.userId);

            // Auto-refresh and scroll to top if user is near top OR if the user posted it themselves
            if (this._isNearTop !== false || isMyPost) {
              await this.refreshFeed(null, true);
              this.scrollToTop();
            } else {
              this.showNewPostsBanner = true;
            }
          } catch (e) {
            console.error('Socket feed:new_post handler error:', e);
          }
        };

        this._socketSpaceEndedHandler = async (payload) => {
          try {
            const spaceId = payload?.space_id;
            if (spaceId) {
              console.log('📻 Space ended event received:', spaceId);
              // Find the post with this audio space and update its status
              const postWithSpace = this.posts.find(p => p.audio_space && String(p.audio_space.id) === String(spaceId));
              if (postWithSpace && postWithSpace.audio_space) {
                postWithSpace.audio_space.status = 'ended';
                // Force reactivity update
                this.$forceUpdate();
              }
            }
          } catch (e) {
            console.error('Socket space:ended handler error:', e);
          }
        };

        socket.on('feed:new_post', this._socketNewPostHandler);
        socket.on('space:ended', this._socketSpaceEndedHandler);
      }
    } catch (e) {
      console.error('Feed socket setup failed:', e);
    }

    // Start 10-second ticker interval to update relative timestamps dynamically
    this._timeTickerInterval = setInterval(() => {
      this.currentTime = Date.now();
    }, 10000);

    this.setupDwellObserver();
    
    window.addEventListener('themeChanged', (e) => {
      this.theme = e.detail;
    });

    this._globalPostHandler = () => {
      this.openPostModal();
    };
    window.addEventListener('open-post-modal', this._globalPostHandler);

    this._feedRefreshHandler = async () => {
      await this.refreshFeed(null, true);
      this.scrollToTop();
    };
    window.addEventListener('feed-refresh', this._feedRefreshHandler);

    window.addEventListener('space:breakout_assigned', this.handleBreakoutAssigned);
  },
  
  beforeUnmount() {
    if (this.requestController) {
      this.requestController.abort();
    }

    if (this._newPostsInterval) {
      clearInterval(this._newPostsInterval);
      this._newPostsInterval = null;
    }

    if (this._timeTickerInterval) {
      clearInterval(this._timeTickerInterval);
      this._timeTickerInterval = null;
    }

    if (this.dwellObserver) {
      this.dwellObserver.disconnect();
      this.dwellObserver = null;
    }

    try {
      const socket = this.$socket;
      if (socket && this._socketNewPostHandler) {
        socket.off('feed:new_post', this._socketNewPostHandler);
        this._socketNewPostHandler = null;
      }
      if (socket && this._socketSpaceEndedHandler) {
        socket.off('space:ended', this._socketSpaceEndedHandler);
        this._socketSpaceEndedHandler = null;
      }
    } catch (_) {}

    if (this._globalPostHandler) {
      window.removeEventListener('open-post-modal', this._globalPostHandler);
      this._globalPostHandler = null;
    }

    if (this._feedRefreshHandler) {
      window.removeEventListener('feed-refresh', this._feedRefreshHandler);
      this._feedRefreshHandler = null;
    }

    window.removeEventListener('space:breakout_assigned', this.handleBreakoutAssigned);
  }
}
</script>

<style scoped>
/* Header */
ion-header {
  --background: var(--ion-background-color, #fff);
}

ion-header ion-toolbar {
  --background: color-mix(in srgb, var(--ion-background-color, #fff) 82%, transparent);
}

@supports (backdrop-filter: blur(18px)) {
  ion-header {
    backdrop-filter: blur(18px) saturate(1.3);
    -webkit-backdrop-filter: blur(18px) saturate(1.3);
  }
}

ion-toolbar {
  --background: var(--ion-background-color, #fff);
  --border-width: 0;
  --min-height: 40px;
}

.feed-title {
  font-family: var(--nx-font, 'Inter', sans-serif);
  font-weight: 800;
  font-size: 22px;
  letter-spacing: -0.5px;
  text-align: center;
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: -1; /* Place behind buttons */
}

.new-posts-banner {
  position: sticky;
  top: 0;
  z-index: 50;
  width: fit-content;
  margin: 10px auto;
  padding: 10px 14px;
  background: #daa520;
  color: #000;
  border-radius: 999px;
  font-weight: 700;
  font-size: 14px;
  cursor: pointer;
  box-shadow: 0 8px 18px rgba(218, 165, 32, 0.35);
}

.breakout-pending-banner {
  position: fixed;
  bottom: 86px;
  left: 12px;
  right: 12px;
  z-index: 9999;
  display: flex;
  align-items: center;
  gap: 10px;
  background: #1a2233;
  border: 1px solid #1f6feb;
  border-radius: 12px;
  padding: 12px 14px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
}
.breakout-pending-text { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.breakout-pending-text strong { font-size: 14px; color: #fff; }
.breakout-pending-text span { font-size: 12px; color: #8b949e; }
.breakout-pending-join {
  background: #238636; color: #fff; border: none; border-radius: 8px;
  padding: 9px 18px; font-size: 14px; font-weight: 700; cursor: pointer; white-space: nowrap;
}
.breakout-pending-dismiss {
  background: transparent; border: none; color: #8b949e;
  font-size: 16px; cursor: pointer; padding: 6px;
}

.gold-fab {
  --border-radius: 18px;
  --background: linear-gradient(135deg, #0b0f1f 0%, #1b2442 100%);
  --background-activated: #151c35;
  --background-hover: #1b2442;
  --color: #f5c542;
  --box-shadow: 0 10px 26px rgba(11, 15, 31, 0.32);
}

.perm-badge {
  position: absolute;
  top: 6px;
  right: 6px;
  background: #daa520;
  border-radius: 50%;
  width: 8px;
  height: 8px;
  border: 1.5px solid #fff;
}

.header-logo-img {
  width: 28px;
  height: 28px;
  border-radius: 0;
  object-fit: contain;
  background: transparent;
  padding: 0;
  box-shadow: none;
}

/* Feed Tabs */
.feed-tabs {
  --background: var(--ion-background-color, #fff);
  --border-width: 0;
  padding: 0;
}

.tabs-container {
  display: flex;
  width: 100%;
  border-bottom: 1px solid var(--ion-border-color, #eff3f4);
}

.feed-tab {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 8px 0;
  cursor: pointer;
  position: relative;
  transition: background-color 0.2s;
}

.feed-tab:hover {
  background-color: var(--ion-color-light, rgba(0, 0, 0, 0.03));
}

.feed-tab span {
  font-size: 15px;
  font-weight: 500;
  color: var(--ion-color-medium, #536471);
  transition: color 0.2s;
}

.feed-tab.active span {
  font-weight: 700;
  color: var(--ion-text-color, #0f1419);
}

.tab-indicator {
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 44px;
  height: 3.5px;
  background: linear-gradient(90deg, #daa520, #f5c542);
  border-radius: 999px;
  opacity: 0;
  transition: opacity 0.2s;
}

.feed-tab.active .tab-indicator {
  opacity: 1;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.spin {
  animation: spin 1s linear infinite;
}

.show-more-toggle {
  color: #daa520;
  font-size: 14px;
  cursor: pointer;
  margin-top: 4px;
  font-weight: 500;
}

.show-more-toggle:hover {
  text-decoration: underline;
}

/* Feed Container */
.feed-container {
  max-width: 600px;
  margin: 0 auto;
}

/* Post Item */
.post-item {
  display: flex;
  padding: 15px 16px;
  border-bottom: 1px solid rgba(15, 20, 40, 0.06);
  transition: background-color var(--nx-dur-fast, 0.15s) ease;
}

.post-item:hover {
  background-color: var(--ion-color-light, rgba(0, 0, 0, 0.03));
}

.post-avatar {
  margin-right: 12px;
  flex-shrink: 0;
}

.avatar-img {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  object-fit: cover;
  border: 1.5px solid rgba(218, 165, 32, 0.22);
  box-shadow: 0 2px 8px rgba(15, 20, 40, 0.06);
}

.post-content-wrapper {
  flex: 1;
  min-width: 0;
}

/* Post Header */
.post-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 4px;
}

.post-user-info {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1;
  min-width: 0;
  cursor: pointer;
}

.post-user-info .display-name {
  font-weight: 700;
  letter-spacing: -0.1px;
  color: var(--ion-text-color, #0f1419);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 150px;
  font-size: 15px;
}

.handle, .separator, .timestamp {
  color: var(--ion-color-medium, #536471);
  font-size: 15px;
}

.more-btn {
  --padding-start: 8px;
  --padding-end: 8px;
  margin: -8px -8px 0 0;
  color: var(--ion-color-medium, #536471);
}

/* Post Content */
.post-text {
  font-size: 15px;
  line-height: 20px;
  color: var(--ion-text-color, #0f1419);
  white-space: pre-wrap;
  word-wrap: break-word;
  margin-bottom: 8px;
}

.post-text .post-link {
  color: #daa520;
  text-decoration: none;
}

.post-text .post-link:hover {
  text-decoration: underline;
}

.post-text .hashtag,
.post-text .mention {
  color: #daa520;
  cursor: pointer;
}

.detail-text .post-link {
  color: #daa520;
  text-decoration: none;
}

.detail-text .post-link:hover {
  text-decoration: underline;
}

.detail-text .hashtag,
.detail-text .mention {
  color: #daa520;
  cursor: pointer;
}

.mention-suggestions {
  margin-top: 8px;
  border: 1px solid var(--ion-border-color, #e5e7eb);
  border-radius: 12px;
  background: var(--ion-background-color, #fff);
  box-shadow: 0 8px 24px rgba(0,0,0,0.08);
  max-height: 240px;
  overflow-y: auto;
}

.mention-item {
  display: flex;
  align-items: center;
  padding: 8px 12px;
  gap: 10px;
  cursor: pointer;
}

.mention-item:hover {
  background: var(--ion-color-light, #f3f4f6);
}

.mention-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  object-fit: cover;
}

.mention-name {
  font-weight: 700;
  font-size: 14px;
}

.mention-handle {
  font-size: 12px;
  color: var(--ion-color-medium);
}

.post-media {
  margin: 8px 0;
  border-radius: 16px;
  overflow: hidden;
  border: none;
  background: transparent;
}

.media-img {
  width: auto !important;
  max-width: 100% !important;
  height: auto !important;
  max-height: 400px !important;
  object-fit: contain !important;
  display: block !important;
  border-radius: 16px;
}

.media-grid {
  display: grid;
  gap: 2px;
}

.media-grid.count-1 {
  grid-template-columns: 1fr;
  width: 100%;
  background: transparent;
}

.media-grid.count-1 .media-item {
  width: 100%;
  min-height: 0 !important;
  max-height: 400px;
  display: flex;
  align-items: flex-start;
  justify-content: flex-start;
}

.media-grid.count-1 .media-item img {
  width: auto !important;
  max-width: 100% !important;
  height: auto !important;
  max-height: 400px !important;
  object-fit: contain !important;
  display: block !important;
  margin: 0 !important;
  border-radius: 16px;
  border: 1px solid rgba(15, 20, 40, 0.08);
}

.media-grid.count-2 {
  grid-template-columns: 1fr 1fr;
  height: 280px;
}

.media-grid.count-3,
.media-grid.count-4 {
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  height: 320px;
}

.media-grid:not(.count-1) .media-item {
  position: relative;
  overflow: hidden;
  height: 100%;
}

.media-grid:not(.count-1) .media-item img {
  width: 100% !important;
  height: 100% !important;
  max-height: none !important;
  object-fit: cover !important;
  display: block !important;
}

/* VideoPlayer fills the media-item cell */
.media-item :deep(.video-container) {
  width: 100%;
  height: 100%;
  min-height: 160px;
  border-radius: 0;
  border: none;
  aspect-ratio: unset;
  max-height: none;
}

/* Single video: taller and nicer ratio */
.media-grid.count-1 .media-item :deep(.video-container) {
  min-height: 200px;
  max-height: 480px;
}

.media-item video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.detail-post {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.detail-header {
  display: flex;
  gap: 10px;
  align-items: center;
  cursor: pointer;
}

.detail-name {
  font-weight: 700;
}

.detail-handle {
  color: var(--ion-color-medium);
  font-size: 14px;
}

.detail-text {
  font-size: 16px;
  line-height: 22px;
}

.detail-text .post-link {
  color: #daa520;
  text-decoration: none;
}

.detail-text .post-link:hover {
  text-decoration: underline;
}

.detail-text .hashtag,
.detail-text .mention {
  color: #daa520;
  cursor: pointer;
}

.detail-media img {
  width: 100%;
  border-radius: 16px;
  object-fit: contain;
  background: #000;
}

.detail-timestamp {
  color: var(--ion-color-medium);
  font-size: 14px;
}

.media-modal {
  --background: #000;
}

.media-lightbox {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #000;
  overflow: auto;
}

.zoom-container {
  transition: transform 0.2s ease-out;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 100%;
  min-height: 100%;
}

.media-lightbox img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

/* Full screen modal for media */
.full-screen-modal {
  --width: 100%;
  --height: 100%;
}

/* Post Actions */
.post-actions {
  display: flex;
  justify-content: space-between;
  max-width: 425px;
  margin-top: 4px;
}

.repost-context {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  color: var(--ion-color-medium, #6b7280);
  font-size: 12px;
}

.repost-icon {
  font-size: 14px;
}

.quote-container {
  border: 1px solid var(--ion-border-color, #e5e7eb);
  border-radius: 12px;
  padding: 10px;
  margin-bottom: 10px;
  background: var(--ion-color-light, #f3f4f6);
}

.quote-text {
  color: var(--ion-text-color, #111827);
  font-size: 14px;
  line-height: 1.35;
  margin-bottom: 8px;
}

.detail-comments {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--ion-border-color, #e5e7eb);
}

.detail-comment-item {
  display: flex;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--ion-border-color, #eff3f4);
}

.detail-comment-item.is-reply {
  position: relative;
}

.detail-comment-item.is-reply::before {
  content: '';
  position: absolute;
  left: 18px;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--ion-border-color, #e5e7eb);
  border-radius: 999px;
}

.detail-comment-avatar {
  width: 36px;
  flex: 0 0 36px;
}

.detail-comment-avatar .avatar-img {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  object-fit: cover;
}

.detail-comment-body {
  flex: 1;
  min-width: 0;
}

.detail-comment-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--ion-color-medium, #536471);
}

.detail-comment-username {
  font-weight: 700;
  color: var(--ion-text-color, #0f1419);
}

.detail-comment-text {
  margin-top: 6px;
  font-size: 14px;
  line-height: 1.35;
  color: var(--ion-text-color, #0f1419);
  white-space: pre-wrap;
}

.detail-comment-text :deep(.hashtag),
.detail-comment-text :deep(.mention) {
  color: #daa520 !important;
}

.detail-comment-parent {
  margin-top: 6px;
  font-size: 12px;
  color: var(--ion-color-medium, #536471);
}

.detail-comment-parent-user {
  color: #daa520;
  font-weight: 700;
}

.detail-comment-image {
  margin-top: 8px;
  width: 100%;
  border-radius: 12px;
}

.action-btn {
  --padding-start: 0;
  --padding-end: 0;
  margin: 0;
  color: var(--ion-color-medium, #536471);
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 4px;
}

.retweet-btn.reposted {
  color: #22c55e;
}

.action-btn ion-icon {
  font-size: 18px;
}

.action-btn:hover {
  color: var(--ion-color-primary, #daa520);
}

.like-btn:hover {
  color: #f59e0b;
}

.like-btn.liked {
  color: #f59e0b !important;
  --color: #f59e0b !important;
}

/* Make the icon itself gold — pierces Ionic shadow DOM */
.like-btn.liked ion-icon {
  color: #f59e0b !important;
  filter: drop-shadow(0 0 4px rgba(245, 158, 11, 0.6));
  transform: scale(1.15);
  transition: transform 0.15s cubic-bezier(0.34, 1.56, 0.64, 1);
}

/* Pop animation when tapping Like */
@keyframes likePop {
  0%   { transform: scale(1); }
  40%  { transform: scale(1.4); }
  70%  { transform: scale(0.9); }
  100% { transform: scale(1.15); }
}

.like-btn.liked ion-icon {
  animation: likePop 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
}

.retweet-btn:hover {
  color: #00ba7c;
}

/* Compose Modal */
.compose-container {
  display: flex;
  gap: 12px;
}

.compose-avatar {
  flex-shrink: 0;
}

.compose-input {
  flex: 1;
}

.composer-textarea {
  --padding-start: 0;
  --padding-end: 0;
  font-size: 18px;
  --placeholder-color: #536471;
  color: var(--ion-text-color, #0f1419);
}

.anonymous-indicator {
  display: flex;
  align-items: center;
  gap: 6px;
  background: #f1f5f9;
  color: #475569;
  padding: 8px 12px;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 600;
  margin-top: 8px;
  border: 1px solid #e2e8f0;
}

.anonymous-indicator ion-icon {
  font-size: 16px;
}

.preview-container {
  position: relative;
  margin: 12px 0;
  border-radius: 16px;
  overflow: hidden;
  border: 1px solid var(--ion-border-color, #eff3f4);
}

.preview-img {
  width: 100%;
  max-height: 400px;
  object-fit: cover;
  display: block;
}

.preview-grid {
  display: grid;
  gap: 4px;
  margin: 12px 0;
}

.preview-item {
  position: relative;
  overflow: hidden;
}

.preview-item.count-1 {
  grid-column: 1 / -1;
}

.preview-item img,
.preview-item video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.remove-img-btn {
  position: absolute;
  top: 8px;
  right: 8px;
  --background: rgba(0, 0, 0, 0.75);
  --border-radius: 50%;
  --color: white;
  width: 32px;
  height: 32px;
}

.compose-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 12px;
  border-top: 1px solid var(--ion-border-color, #eff3f4);
  margin-top: 12px;
}

.char-count {
  font-size: 13px;
  color: var(--ion-color-medium, #536471);
}

.char-count.over-limit {
  color: #f4212e;
}

/* Error State */
.error-state {
  text-align: center;
  padding: 60px 20px;
  color: var(--ion-color-medium, #536471);
}

.error-icon {
  font-size: 64px;
  color: var(--ion-color-danger, #eb445a);
  margin-bottom: 16px;
}

.error-state h2 {
  font-size: 24px;
  font-weight: 700;
  color: var(--ion-text-color, #0f1419);
  margin: 16px 0;
}

.error-state p {
  font-size: 15px;
  margin-bottom: 20px;
}

/* Empty State */
.empty-state {
  text-align: center;
  padding: 60px 20px;
  color: var(--ion-color-medium, #536471);
}

.empty-icon {
  font-size: 64px;
  color: var(--ion-color-medium, #536471);
  margin-bottom: 16px;
}

.empty-state h2 {
  font-size: 31px;
  font-weight: 800;
  color: var(--ion-text-color, #0f1419);
  margin: 16px 0;
}

/* Skeleton Loading */
.skeleton-container {
  max-width: 600px;
  margin: 0 auto;
}

.skeleton-post {
  padding: 12px 16px;
  border-bottom: 1px solid var(--ion-border-color, #eff3f4);
}

.skeleton-header {
  display: flex;
  gap: 12px;
  margin-bottom: 12px;
}

.skeleton-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%);
  background-size: 200% 100%;
  animation: loading 1.5s infinite;
}

.skeleton-text-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.skeleton-text {
  height: 12px;
  background: linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%);
  background-size: 200% 100%;
  animation: loading 1.5s infinite;
  border-radius: 4px;
}

.skeleton-username {
  width: 120px;
}

.skeleton-handle {
  width: 80px;
}

.skeleton-content {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-left: 52px;
}

.skeleton-line {
  width: 100%;
}

.skeleton-line-short {
  width: 60%;
}

@keyframes loading {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

/* Comments */
.comments-list {
  max-width: 600px;
  margin: 0 auto;
}

.comment-card {
  display: flex;
  padding: 12px 16px;
  border-bottom: 1px solid var(--ion-border-color, #eff3f4);
  transition: background-color 0.2s;
}

.comment-card:hover {
  background-color: var(--ion-color-light, rgba(0, 0, 0, 0.03));
}

.comment-avatar {
  margin-right: 12px;
  flex-shrink: 0;
}

.comment-content-wrapper {
  flex: 1;
  min-width: 0;
}

.comment-header {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  margin-bottom: 4px;
}

.comment-text {
  font-size: 15px;
  line-height: 20px;
  color: var(--ion-text-color, #0f1419);
  white-space: pre-wrap;
  word-wrap: break-word;
  margin-bottom: 8px;
}

.comment-actions {
  display: flex;
  justify-content: space-between;
  max-width: 425px;
  margin-top: 4px;
}

/* Comment input row */
.comment-input-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
}

.comment-textarea {
  --padding-start: 0;
  --padding-top: 0;
  font-size: 16px;
  width: 100%;
}

/* Dark mode support */
@media (prefers-color-scheme: dark) {
  .skeleton-avatar, .skeleton-text {
    background: linear-gradient(90deg, #2a2a2a 25%, #3a3a3a 50%, #2a2a2a 75%);
    background-size: 200% 100%;
  }
}

/* Suggested Users */
.empty-content {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-bottom: 30px;
}

.following-empty-state {
    width: 100%;
    padding: 20px 0;
}

.find-people-btn {
    margin-top: 15px;
    --border-radius: 999px;
}

.suggested-users-section {
    margin-top: 20px;
    width: 100%;
    text-align: left;
    padding-left: 20px;
}

.suggested-header {
    font-size: 18px;
    font-weight: 700;
    margin-bottom: 15px;
    color: var(--ion-text-color);
}

.suggested-users-scroll {
    display: flex;
    overflow-x: auto;
    gap: 15px;
    padding-bottom: 20px;
    padding-right: 20px;
    scrollbar-width: none;
}

.suggested-users-scroll::-webkit-scrollbar {
    display: none;
}

.suggested-user-card {
  flex: 0 0 140px;
  background: var(--ion-background-color, #fff);
  border: 1px solid var(--ion-border-color, #eff3f4);
  border-radius: 12px;
  padding: 12px 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
}

.suggested-name-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 100%;
}

.suggested-name {
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 80px;
}

.card-pfp {
    position: relative;
    width: 60px;
    height: 60px;
    margin-bottom: 8px;
}

.suggested-avatar {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    object-fit: cover;
    border: 2px solid var(--ion-background-color);
}

.suggested-name {
    font-weight: 700;
    font-size: 14px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 120px;
}

.suggested-username {
    font-size: 12px;
    color: var(--ion-color-medium);
    margin-bottom: 10px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 120px;
}

.follow-btn {
    --border-radius: 999px;
    height: 30px;
    font-size: 12px;
    width: 100%;
}

/* Sticky Urgent Notice Ticker */
.urgent-ticker-banner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: rgba(239, 68, 68, 0.08);
  border-bottom: 1px solid rgba(239, 68, 68, 0.15);
  padding: 10px 16px;
  cursor: pointer;
  animation: urgentPulse 3s infinite ease-in-out;
}

@keyframes urgentPulse {
  0% { background-color: rgba(239, 68, 68, 0.08); }
  50% { background-color: rgba(239, 68, 68, 0.14); }
  100% { background-color: rgba(239, 68, 68, 0.08); }
}

.ticker-inner {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.ticker-icon {
  font-size: 1.25rem;
  color: #ef4444;
  animation: flashIcon 1s infinite alternate ease-in-out;
  flex-shrink: 0;
}

@keyframes flashIcon {
  from { opacity: 0.6; transform: scale(0.95); }
  to { opacity: 1; transform: scale(1.05); }
}

.ticker-text-container {
  min-width: 0;
  flex: 1;
}

.ticker-text {
  font-size: 0.82rem;
  font-weight: 700;
  color: #b91c1c;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: block;
}

.ticker-arrow {
  font-size: 1.2rem;
  color: #ef4444;
  opacity: 0.8;
  flex-shrink: 0;
  margin-left: 8px;
}

/* ── Comments / Replies modal (friendly redesign) ── */
.comments-toolbar { --background: #fff; --min-height: 52px; border-bottom: 1px solid rgba(15,20,40,0.06); }
.comments-toolbar ion-title { font-weight: 800; font-size: 17px; text-align: center; padding: 0 56px; }
.comments-content { --background: #fff; }

.comments-content .context-post { margin-bottom: 4px; padding-bottom: 10px; border-bottom: 1px solid rgba(15,20,40,0.07); }

.comments-empty { text-align: center; padding: 36px 16px 28px; }
.comments-empty-emoji { font-size: 38px; margin-bottom: 6px; }
.comments-empty-title { font-size: 17px; font-weight: 800; color: #0b0f1f; }
.comments-empty-sub { font-size: 14px; color: #6b7280; margin-top: 4px; }

.comments-content .comment-card {
  padding: 12px 0;
  border-bottom: 1px solid rgba(15,20,40,0.05);
}
.comments-content .comment-text { font-size: 15px; line-height: 1.4; }

.comments-footer { background: #fff; box-shadow: 0 -6px 20px rgba(15,20,40,0.06); }
.composer { padding: 10px 14px calc(10px + env(safe-area-inset-bottom)); background: #fff; }
.composer-replying { font-size: 13px; color: #6b7280; margin: 0 0 8px 46px; }
.composer-replying strong { color: #b8860b; font-weight: 700; }
.composer-row { display: flex; align-items: flex-end; gap: 10px; }
.composer-avatar { width: 36px; height: 36px; border-radius: 50%; object-fit: cover; flex-shrink: 0; margin-bottom: 4px; background: #f1f2f6; }
.composer-field {
  flex: 1; min-width: 0; display: flex; align-items: flex-end; gap: 4px;
  background: #f3f4f9; border: 1.5px solid transparent; border-radius: 22px;
  padding: 6px 8px 6px 14px; transition: border-color .15s, background .15s;
}
.composer-field:focus-within { background: #fff; border-color: #daa520; }
.composer-field .comment-textarea { --padding-top: 6px; --padding-bottom: 6px; --padding-start: 0; --padding-end: 0; min-height: 32px; max-height: 120px; font-size: 15px; }
.composer-attach {
  background: none; border: none; width: 34px; height: 34px; border-radius: 50%; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center; color: #b8860b; font-size: 20px; cursor: pointer;
}
.composer-attach:hover { background: rgba(218,165,32,0.15); }
.composer-send {
  flex-shrink: 0; height: 40px; min-width: 76px; padding: 0 18px; border: none; border-radius: 20px; margin-bottom: 2px;
  background: linear-gradient(135deg, #daa520, #f5c542); color: #1a1405; font-weight: 800; font-size: 14px; cursor: pointer;
  box-shadow: 0 4px 12px rgba(218,165,32,0.35); transition: transform .12s, opacity .15s;
}
.composer-send:active { transform: scale(0.96); }
.composer-send:disabled { opacity: 0.45; box-shadow: none; cursor: default; }
.composer-send ion-spinner { width: 18px; height: 18px; color: #1a1405; }
.comments-footer .comment-preview { position: relative; display: inline-block; margin: 0 0 8px 46px; border-radius: 14px; overflow: hidden; }
.comments-footer .comment-preview-img { max-height: 110px; border-radius: 14px; display: block; }
.composer-remove-media {
  position: absolute; top: 6px; right: 6px; width: 24px; height: 24px; border-radius: 50%; border: none;
  background: rgba(0,0,0,0.65); color: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer;
}

/* ── Share sheet ── */
.share-sheet { padding: 8px 20px calc(20px + env(safe-area-inset-bottom)); background: #fff; }
.share-grabber { width: 40px; height: 4px; border-radius: 4px; background: #d9dce5; margin: 4px auto 10px; }
.share-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
.share-title { font-size: 18px; font-weight: 800; color: #0b0f1f; }
.share-x { width: 34px; height: 34px; border-radius: 50%; border: none; background: #f3f4f9; color: #0b0f1f; font-size: 18px; display: flex; align-items: center; justify-content: center; cursor: pointer; }
.share-x:hover { background: #e8eaf2; }
.share-preview { display: flex; gap: 10px; align-items: center; background: #f7f8fc; border: 1px solid rgba(15,20,40,0.06); border-radius: 16px; padding: 10px 12px; margin-bottom: 18px; }
.share-preview-avatar { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; flex-shrink: 0; background: #e5e7ef; }
.share-preview-body { min-width: 0; }
.share-preview-name { font-weight: 800; font-size: 14px; color: #0b0f1f; }
.share-preview-text { font-size: 13px; color: #5b6275; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.share-targets { display: grid; grid-template-columns: repeat(auto-fit, minmax(72px, 1fr)); gap: 14px 8px; margin-bottom: 20px; }
.share-target { background: none; border: none; display: flex; flex-direction: column; align-items: center; gap: 7px; cursor: pointer; padding: 0; }
.share-ico { width: 54px; height: 54px; border-radius: 18px; color: #fff; font-size: 26px; display: flex; align-items: center; justify-content: center; box-shadow: 0 6px 14px rgba(15,20,40,0.14); transition: transform .15s; }
.share-target:hover .share-ico { transform: translateY(-3px) scale(1.04); }
.share-target:active .share-ico { transform: scale(0.94); }
.share-lbl { font-size: 12px; font-weight: 600; color: #3b4254; }
.share-link-row { display: flex; align-items: center; gap: 10px; background: #f3f4f9; border-radius: 16px; padding: 8px 8px 8px 14px; }
.share-link-ico { font-size: 18px; color: #6b7280; flex-shrink: 0; }
.share-link-text { flex: 1; min-width: 0; font-size: 13px; color: #5b6275; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.share-copy { flex-shrink: 0; display: flex; align-items: center; gap: 5px; height: 36px; padding: 0 16px; border: none; border-radius: 12px; background: #0b0f1f; color: #fff; font-weight: 700; font-size: 13px; cursor: pointer; transition: background .2s; }
.share-copy.done { background: #16a34a; }

/* ── NexGo Quick Menu Sheet ── */
.nx-menu-sheet { padding: 8px 18px calc(20px + env(safe-area-inset-bottom)); background: #fff; }
.nx-menu-head { display: flex; align-items: center; justify-content: space-between; margin: 6px 0 16px; }
.nx-menu-user { display: flex; align-items: center; gap: 11px; cursor: pointer; min-width: 0; }
.nx-menu-avatar { width: 42px; height: 42px; border-radius: 50%; object-fit: cover; border: 1.5px solid rgba(218,165,32,0.3); background: #f3f4f9; flex-shrink: 0; }
.nx-menu-name { font-size: 15px; font-weight: 800; color: #0b0f1f; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.nx-menu-handle { font-size: 12.5px; color: #6b7280; }
.nx-menu-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
.nx-menu-tile {
  display: flex; flex-direction: column; align-items: center; gap: 6px;
  padding: 12px 6px; border: none; border-radius: 16px; background: #f3f4f9; cursor: pointer;
  transition: transform .15s, background .15s;
}
.nx-menu-tile:hover { background: rgba(218,165,32,0.14); transform: translateY(-2px); }
.nx-tile-ico {
  width: 38px; height: 38px; border-radius: 12px; background: #0b0f1f; color: #f5c542;
  font-size: 19px; display: flex; align-items: center; justify-content: center;
}
.nx-tile-lbl { font-size: 12px; font-weight: 700; color: #0b0f1f; }
.nx-menu-list { background: #f7f8fc; border-radius: 16px; overflow: hidden; border: 1px solid rgba(15,20,40,0.05); }
.nx-menu-row {
  width: 100%; display: flex; align-items: center; gap: 12px; padding: 13px 14px;
  background: transparent; border: none; border-bottom: 1px solid rgba(15,20,40,0.05);
  font-size: 14.5px; font-weight: 600; color: #0b0f1f; cursor: pointer; text-align: left;
}
.nx-menu-row:last-child { border-bottom: none; }
.nx-menu-row:hover { background: rgba(218,165,32,0.08); }
.nx-row-ico { font-size: 19px; color: #b8860b; flex-shrink: 0; }
.nx-menu-row span { flex: 1; }
.nx-row-arrow { font-size: 16px; color: #9ca3af; }
.nx-menu-row--danger, .nx-menu-row--danger .nx-row-ico { color: #dc2626; }

/* ── Desktop Inline Quick Composer & Link Pills ── */
.inline-composer {
  display: flex;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid rgba(15, 20, 40, 0.06);
  background: #fff;
}
.ic-avatar {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
  border: 1.5px solid rgba(218, 165, 32, 0.25);
  background: #f3f4f9;
}
.ic-avatar--logo {
  border-radius: 0;
  border: none;
  background: #ffffff;
  object-fit: contain;
}
.ic-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.ic-input {
  width: 100%;
  border: none;
  outline: none;
  background: transparent;
  font-size: 16px;
  color: #0b0f1f;
  padding: 6px 0;
}
.ic-input::placeholder { color: #8a90a2; }
.ic-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ic-tools { display: flex; gap: 6px; }
.ic-tool-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border: none;
  border-radius: 999px;
  background: #f3f4f9;
  color: #0b0f1f;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.ic-tool-btn ion-icon { font-size: 15px; color: #b8860b; }
.ic-tool-btn:hover { background: rgba(218, 165, 32, 0.14); }
.ic-post-btn {
  border: none;
  border-radius: 999px;
  padding: 7px 18px;
  background: linear-gradient(135deg, #daa520, #f5c542);
  color: #1a1405;
  font-size: 13.5px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 3px 10px rgba(218, 165, 32, 0.28);
}
.ic-post-btn:disabled { opacity: 0.42; box-shadow: none; cursor: default; }
.post-text :deep(.post-link),
.quote-text :deep(.post-link) {
  display: inline;
  background: transparent;
  color: #b8860b;
  padding: 0;
  font-weight: 600;
  text-decoration: none;
}
.post-text :deep(.post-link):hover,
.quote-text :deep(.post-link):hover {
  background: transparent;
  text-decoration: underline;
}

/* ── Mobile Full-Width Post Cards (reclaim left avatar gutter) ── */
@media (max-width: 767px) {
  .post-item {
    display: grid !important;
    grid-template-columns: 40px 1fr;
    column-gap: 10px;
    row-gap: 6px;
    padding: 14px 14px !important;
  }
  .post-item > .post-avatar {
    grid-column: 1;
    grid-row: 1;
    margin-right: 0 !important;
  }
  .post-item > .post-avatar .avatar-img {
    width: 40px !important;
    height: 40px !important;
  }
  .post-item > .post-content-wrapper {
    display: contents !important;
  }
  .post-item > .post-content-wrapper > .post-header {
    grid-column: 2;
    grid-row: 1;
    align-self: center;
    margin-bottom: 0 !important;
  }
  .post-item > .post-content-wrapper > *:not(.post-header) {
    grid-column: 1 / -1;
  }
  .post-item > .post-content-wrapper > .repost-context {
    grid-row: 2;
    margin-top: 0;
    margin-bottom: 2px;
  }
  .post-item .post-actions {
    max-width: 100% !important;
  }
}
</style>