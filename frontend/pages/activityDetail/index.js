// pages/activityDetail/index.js
const app = getApp()
const request = require('../../utils/request.js')

// 敏感词列表
let sensitiveWords = []

Page({
  data: {
    activity: null,
    comments: [],
    participants: [],
    newComment: '',
    isJoined: false,
    isCreator: false,
    currentUserId: null,
    isLoading: false,
    activityId: null,
    sensitiveWordsLoaded: false,
    replyingTo: null,
    showReplyDetail: false,
    currentComment: null,
    currentReplies: [],
    totalComments: 0,
  },

  onLoad(options) {
    const activityId = options.id
    console.log('页面加载，活动ID:', activityId)
    console.log('当前baseURL:', app.globalData.baseURL)
    
    this.getCurrentUserInfo().then(currentUserId => {
      this.setData({ 
        currentUserId,
        activityId: activityId
      })
      
      if (activityId) {
        console.log('开始加载活动数据，用户ID:', currentUserId)
        this.loadSensitiveWords().then(() => {
          this.loadAllData(activityId)
        })
      }
    }).catch(err => {
      console.error('获取用户信息失败:', err)
      this.setData({ activityId: activityId })
      if (activityId) {
        this.loadSensitiveWords().then(() => {
          this.loadAllData(activityId)
        })
      }
    })
  },

  // 统一的头像处理函数 - 修复版本
  processUserInfo(userInfo) {
    if (!userInfo) return userInfo
    
    const processed = {...userInfo}
    
    console.log('🔄 处理用户信息:', {
      原始数据: userInfo,
      头像字段: userInfo.avatar,
      头像类型: typeof userInfo.avatar
    })
    
    // 处理头像路径
    if (processed.avatar) {
      // 如果是临时路径，设置为默认头像
      if (processed.avatar.startsWith('tmp/') || processed.avatar.startsWith('http://tmp/')) {
        console.log('🔄 检测到临时头像路径，使用默认头像:', processed.avatar)
        processed.avatar = '/images/default-avatar.png'
      }
      // 如果是相对路径，添加baseURL
      else if (processed.avatar.startsWith('/avatars/') || processed.avatar.startsWith('avatars/')) {
        const baseURL = app.globalData.baseURL
        console.log('🔄 处理相对路径头像:', {
          相对路径: processed.avatar,
          baseURL: baseURL
        })
        if (baseURL) {
          let avatarPath = processed.avatar
          if (avatarPath.startsWith('/')) {
            avatarPath = avatarPath.substring(1)
          }
          const fullUrl = baseURL.replace(/\/$/, '') + '/' + avatarPath
          console.log('🔄 转换相对路径头像:', processed.avatar, '->', fullUrl)
          processed.avatar = fullUrl
        } else {
          console.warn('⚠️ baseURL未设置，使用默认头像')
          processed.avatar = '/images/default-avatar.png'
        }
      }
      // 如果已经是完整URL，保持不变
      else if (processed.avatar.startsWith('http')) {
        console.log('🔄 已经是完整URL，保持不变:', processed.avatar)
        // 已经是完整URL，不做处理
      }
      // 其他情况使用默认头像
      else {
        console.warn('⚠️ 未知头像路径格式，使用默认头像:', processed.avatar)
        processed.avatar = '/images/default-avatar.png'
      }
    } else {
      console.warn('⚠️ 头像URL为空，使用默认头像')
      processed.avatar = '/images/default-avatar.png'
    }
    
    console.log('✅ 最终头像URL:', processed.avatar)
    return processed
  },

  // 专门处理活动创建者信息的方法
  processCreatorInfo(activityData) {
    if (!activityData) return activityData
    
    const processed = {...activityData}
    
    // 确保 creator_info 存在
    if (!processed.creator_info) {
      processed.creator_info = {}
    }
    
    console.log('🔄 处理创建者信息:', {
      原始创建者信息: processed.creator_info,
      创建者ID: processed.creator_id
    })
    
    // 如果创建者信息中没有头像，尝试从其他字段获取或使用默认值
    if (!processed.creator_info.avatar) {
      console.log('🔄 创建者信息中没有头像，使用默认头像')
      processed.creator_info.avatar = '/images/default-avatar.png'
      processed.creator_info.nickname = processed.creator_info.nickname || '未知用户'
      processed.creator_info.level = processed.creator_info.level || 'beginner'
    } else {
      // 如果有头像，使用统一的处理函数
      processed.creator_info = this.processUserInfo(processed.creator_info)
    }
    
    // 设置显示等级
    processed.creator_info.displayLevel = this.getLevelText(processed.creator_info.level)
    
    console.log('✅ 处理后的创建者信息:', processed.creator_info)
    return processed
  },

  // 加载活动详情 - 完全重写版本
  loadActivityDetail(activityId) {
    wx.showLoading({ title: '加载中...' })
    
    console.log('🚀 开始加载活动详情，活动ID:', activityId)
    
    request({
      url: `/activities/${activityId}`,
      method: 'GET'
    }).then(res => {
      wx.hideLoading()
      console.log('📥 活动详情原始响应:', res)
      
      if (res.code === 200 && res.data) {
        const currentUserId = this.data.currentUserId
        const isCreator = currentUserId && res.data.creator_id === currentUserId
        
        console.log('🔍 原始活动数据结构:', {
          活动数据: res.data,
          创建者ID: res.data.creator_id,
          创建者信息: res.data.creator_info,
          当前用户ID: currentUserId,
          是否是创建者: isCreator
        })
        
        // 深度处理活动数据，确保创建者信息完整
        const processedActivity = this.processActivityData(res.data)
        
        console.log('✅ 处理后的活动数据:', processedActivity)
        
        this.setData({
          activity: processedActivity,
          isCreator: isCreator
        })
        
        // 如果创建者信息仍然不完整，尝试单独加载创建者信息
        if (processedActivity.creator_id && (!processedActivity.creator_info || !processedActivity.creator_info.avatar || processedActivity.creator_info.avatar === '/images/default-avatar.png')) {
          console.log('🔄 创建者信息不完整，尝试单独加载用户信息')
          this.loadCreatorDetail(processedActivity.creator_id)
        }
        
      } else {
        console.error('❌ 活动详情响应异常:', res)
        wx.showToast({
          title: '加载活动详情失败',
          icon: 'none'
        })
      }
    }).catch(err => {
      wx.hideLoading()
      console.error('❌ 加载活动详情失败:', err)
      wx.showToast({
        title: '网络错误，请重试',
        icon: 'none'
      })
    })
  },

  // 处理活动数据的完整方法
  processActivityData(activityData) {
    if (!activityData) return null
    
    const processed = {...activityData}
    
    // 确保 creator_info 存在
    if (!processed.creator_info) {
      processed.creator_info = {
        id: processed.creator_id,
        nickname: '未知用户',
        avatar: '/images/default-avatar.png',
        level: 'beginner'
      }
    }
    
    // 处理创建者信息
    processed.creator_info = this.processUserInfo(processed.creator_info)
    processed.creator_info.displayLevel = this.getLevelText(processed.creator_info.level)
    
    // 格式化活动时间
    processed.activity_time = this.formatActivityTime(processed.activity_time)
    
    // 确保其他必要字段
    processed.title = processed.title || '未知活动'
    processed.description = processed.description || '暂无描述'
    processed.location = processed.location || '未知地点'
    processed.sport_type = processed.sport_type || '未知运动'
    processed.current_participants = processed.current_participants || 0
    processed.max_participants = processed.max_participants || 0
    
    return processed
  },

  // 单独加载创建者详细信息
  loadCreatorDetail(creatorId) {
    if (!creatorId) return
    
    console.log('🔄 单独加载创建者信息，用户ID:', creatorId)
    
    request({
      url: `/users/${creatorId}`,
      method: 'GET'
    }).then(res => {
      if (res.code === 200 && res.data) {
        console.log('✅ 获取到创建者详细信息:', res.data)
        
        // 处理用户信息
        const creatorInfo = this.processUserInfo(res.data)
        creatorInfo.displayLevel = this.getLevelText(creatorInfo.level)
        
        console.log('✅ 处理后的创建者详细信息:', creatorInfo)
        
        // 更新活动中的创建者信息
        this.setData({
          'activity.creator_info': creatorInfo
        })
        
      } else {
        console.warn('⚠️ 获取创建者详细信息失败:', res)
      }
    }).catch(err => {
      console.error('❌ 加载创建者信息失败:', err)
    })
  },

  // 头像加载失败处理 - 创建者头像
  onAvatarError(e) {
    console.log('❌ 创建者头像加载失败:', e.detail.errMsg)
    console.log('🔄 设置默认头像')
    
    if (this.data.activity && this.data.activity.creator_info) {
      this.setData({
        'activity.creator_info.avatar': '/images/default-avatar.png'
      })
    }
  },

  // 头像加载失败处理 - 评论者头像
  onCommentAvatarError(e) {
    console.log('❌ 评论者头像加载失败:', e.detail.errMsg)
    const commentId = e.currentTarget.dataset.commentId
    if (commentId) {
      const comments = this.data.comments.map(comment => {
        if (comment.id === commentId) {
          return {
            ...comment,
            user_avatar: '/images/default-avatar.png'
          }
        }
        return comment
      })
      this.setData({ comments })
    }
  },

  // 头像加载失败处理 - 回复者头像
  onReplyAvatarError(e) {
    console.log('❌ 回复者头像加载失败:', e.detail.errMsg)
    const replyId = e.currentTarget.dataset.replyId
    if (replyId && this.data.currentReplies) {
      const currentReplies = this.data.currentReplies.map(reply => {
        if (reply.id === replyId) {
          return {
            ...reply,
            user_avatar: '/images/default-avatar.png'
          }
        }
        return reply
      })
      this.setData({ currentReplies })
    }
  },

  // 强制更新视图
  forceUpdateView() {
    const { activity } = this.data
    if (activity && activity.creator_info) {
      const timestamp = Date.now()
      const currentAvatar = activity.creator_info.avatar
      let newAvatar = currentAvatar
      
      if (currentAvatar.includes('?')) {
        newAvatar = currentAvatar.split('?')[0] + '?t=' + timestamp
      } else {
        newAvatar = currentAvatar + '?t=' + timestamp
      }
      
      console.log('🔄 强制更新头像视图:', currentAvatar, '->', newAvatar)
      
      this.setData({
        'activity.creator_info.avatar': newAvatar
      })
    }
  },

  loadSensitiveWords: function() {
    var that = this
    return new Promise(function(resolve) {
      console.log('🔍 开始从后端加载敏感词列表...')
      
      request({
        url: '/api/sensitive-words',
        method: 'GET',
        data: {
          is_active: 1 // 只获取启用的敏感词
        }
      }).then(function(res) {
        if (res.code === 200 && res.data) {
          // 格式化敏感词数据，匹配数据库字段
          sensitiveWords = res.data.map(function(item) {
            return {
              word: item.word,
              replacement: item.replacement || '*'.repeat(item.word.length), // 默认用*替换
              level: item.level // 保留级别信息
            }
          })
          
          console.log('✅ 从后端加载敏感词成功，数量:', sensitiveWords.length)
          console.log('📋 敏感词列表:', sensitiveWords)
          
          that.setData({ sensitiveWordsLoaded: true })
          resolve(sensitiveWords)
        } else {
          console.warn('⚠️ 获取敏感词列表失败，使用默认空列表')
          sensitiveWords = []
          that.setData({ sensitiveWordsLoaded: true })
          resolve([])
        }
      }).catch(function(error) {
        console.error('❌ 加载敏感词列表失败:', error)
        sensitiveWords = []
        that.setData({ sensitiveWordsLoaded: true })
        resolve([])
      })
    })
  },
  // 安全获取当前用户信息
  getCurrentUserInfo() {
    return new Promise((resolve, reject) => {
      if (app.globalData && app.globalData.userInfo && app.globalData.userInfo.id) {
        console.log('从全局数据获取用户ID:', app.globalData.userInfo.id)
        resolve(app.globalData.userInfo.id)
        return
      }
      
      wx.getStorage({
        key: 'userInfo',
        success: (res) => {
          if (res.data && res.data.id) {
            console.log('从本地存储获取用户ID:', res.data.id)
            resolve(res.data.id)
          } else {
            console.log('用户未登录')
            resolve(null)
          }
        },
        fail: (err) => {
          console.log('未找到用户信息，用户可能未登录')
          resolve(null)
        }
      })
    })
  },

  onShow() {
    if (this.data.activityId) {
      console.log('页面显示，重新加载数据')
      this.loadAllData(this.data.activityId)
    }
  },

  // 加载所有数据
  loadAllData(activityId) {
    this.loadActivityDetail(activityId)
    this.loadComments(activityId)
    this.loadParticipants(activityId)
  },

  // 加载参与者列表
  loadParticipants(activityId) {
    console.log('加载参与者列表，活动ID:', activityId)
    return request({
      url: `/activity-participants?activity_id=${activityId}`,
      method: 'GET'
    }).then(res => {
      console.log('参与者列表响应:', res)
      if (res.code === 200) {
        const participants = (res.data || []).map(participant => {
          const processedParticipant = this.processUserInfo(participant)
          return {
            ...processedParticipant,
            displayLevel: this.getLevelText(participant.level)
          }
        })
        
        console.log('设置参与者列表:', participants)
        this.setData({ participants })
        
        const userId = this.data.currentUserId
        const isJoined = participants.some(participant => participant.id === userId)
        
        console.log('参与状态检查:', {
          userId,
          isJoined,
          participantsCount: participants.length
        })
        
        this.setData({ isJoined })
        return participants
      }
      return []
    }).catch(err => {
      console.error('加载参与者失败:', err)
      return []
    })
  },

  // 加载评论
  loadComments(activityId) {
    console.log('开始加载评论，活动ID:', activityId)
    
    request({
      url: `/activities/${activityId}/comments`,
      method: 'GET',
      data: {
        per_page: 20
      }
    }).then(res => {
      console.log('评论API响应:', res)
      if (res.code === 200) {
        const comments = res.data.comments || []
        console.log('成功加载评论数量:', comments.length)
        
        const processedComments = comments.map(comment => {
          let userAvatar = comment.user_avatar || '/images/default-avatar.png'
          userAvatar = this.processAvatarUrl(userAvatar)
          
          const previewReplies = (comment.preview_replies || []).map(reply => {
            let replyAvatar = reply.user_avatar || '/images/default-avatar.png'
            replyAvatar = this.processAvatarUrl(replyAvatar)
            
            return {
              ...reply,
              user_avatar: replyAvatar
            }
          })
          
          return {
            id: comment.id,
            activity_id: comment.activity_id,
            user_id: comment.user_id,
            parent_id: comment.parent_id,
            reply_to_user_id: comment.reply_to_user_id,
            root_id: comment.root_id,
            user_nickname: comment.user_nickname || '未知用户',
            user_avatar: userAvatar,
            reply_to_nickname: comment.reply_to_nickname,
            content: comment.content || '无内容',
            has_sensitive_words: comment.has_sensitive_words || false,
            is_edited: comment.is_edited || false,
            reply_count: comment.reply_count || 0,
            preview_replies: previewReplies,
            created_at: comment.created_at
          }
        })
        
        this.setData({ 
          comments: processedComments,
          totalComments: res.data.pagination?.total || comments.length
        })
        
      } else {
        console.error('获取评论失败:', res.message)
        this.setData({ comments: [], totalComments: 0 })
      }
    }).catch(err => {
      console.error('加载评论失败:', err)
      this.setData({ comments: [], totalComments: 0 })
    })
  },

  // 处理头像URL的通用方法
  processAvatarUrl(avatarUrl) {
    console.log('🔄 processAvatarUrl 输入:', avatarUrl)
    
    if (!avatarUrl) {
      console.log('🔄 头像URL为空，返回默认头像')
      return '/images/default-avatar.png'
    }
    
    if (avatarUrl.startsWith('tmp/') || avatarUrl.startsWith('http://tmp/')) {
      console.log('🔄 检测到临时头像路径，使用默认头像:', avatarUrl)
      return '/images/default-avatar.png'
    }
    else if (avatarUrl.startsWith('/avatars/') || avatarUrl.startsWith('avatars/')) {
      const baseURL = app.globalData.baseURL
      console.log('🔄 处理相对路径头像:', {
        相对路径: avatarUrl,
        baseURL: baseURL
      })
      if (baseURL) {
        let avatarPath = avatarUrl
        if (avatarPath.startsWith('/')) {
          avatarPath = avatarPath.substring(1)
        }
        const fullUrl = baseURL.replace(/\/$/, '') + '/' + avatarPath
        console.log('🔄 转换相对路径头像:', avatarUrl, '->', fullUrl)
        return fullUrl
      } else {
        console.warn('⚠️ baseURL未设置，使用默认头像')
        return '/images/default-avatar.png'
      }
    }
    else if (avatarUrl.startsWith('http')) {
      console.log('🔄 已经是完整URL，保持不变:', avatarUrl)
      return avatarUrl
    }
    else {
      console.warn('⚠️ 未知头像路径格式，使用默认头像:', avatarUrl)
      return '/images/default-avatar.png'
    }
  },

  // 加载评论的回复 - 修复头像URL处理
  loadCommentReplies(commentId) {
    const activityId = this.data.activityId;
    
    request({
      url: `/activities/${activityId}/comments/${commentId}/replies`,
      method: 'GET'
    }).then(res => {
      if (res.code === 200) {
        const replies = (res.data.replies || []).map(reply => {
          // 处理回复的头像URL
          let replyAvatar = reply.user_avatar || '/images/default-avatar.png'
          replyAvatar = this.processAvatarUrl(replyAvatar)
          
          return {
            ...reply,
            user_avatar: replyAvatar
          }
        })
        
        this.setData({
          currentReplies: replies
        });
      }
    }).catch(err => {
      console.error('加载回复失败:', err);
    });
  },

  // 回复评论
  onReplyComment(e) {
    const comment = e.currentTarget.dataset.comment;
    this.setData({
      replyingTo: {
        id: comment.id,
        user_id: comment.user_id,
        user_nickname: comment.user_nickname
      }
    });
    
    // 滚动到输入框
    setTimeout(() => {
      wx.pageScrollTo({
        scrollTop: 10000,
        duration: 300
      });
    }, 100);
  },

  // 回复回复
  onReplyToReply(e) {
    const reply = e.currentTarget.dataset.reply;
    this.setData({
      replyingTo: {
        id: reply.parent_id || reply.id,
        user_id: reply.user_id,
        user_nickname: reply.user_nickname
      }
    });
  },

  // 修改现有的取消回复方法
  onCancelReply() {
    this.setData({
      replyingTo: null
    });
  },

  // 查看回复详情
  onViewReplies(e) {
    const comment = e.currentTarget.dataset.comment;
    this.setData({
      currentComment: comment,
      showReplyDetail: true
    });
    
    this.loadCommentReplies(comment.id);
  },

  // 关闭回复详情
  onCloseReplyDetail() {
    this.setData({
      showReplyDetail: false,
      currentComment: null,
      currentReplies: []
    });
  },

  // 长按评论弹出操作菜单
  onCommentLongPress(e) {
    const commentId = e.currentTarget.dataset.commentId;
    const userId = e.currentTarget.dataset.userId;
    
    // 检查是否是自己的评论
    if (!this.isCurrentUser(userId)) {
      return; // 不是自己的评论，不显示操作菜单
    }
    
    const that = this;
    wx.showActionSheet({
      itemList: ['删除评论'],
      itemColor: '#FF4444',
      success(res) {
        const tapIndex = res.tapIndex;
        if (tapIndex === 0) {
          // 删除评论
          that.onDeleteComment(commentId);
        }
      },
      fail(res) {
        console.log('操作菜单取消', res)
      }
    });
  },

  // 修改删除评论方法，直接传入commentId
  onDeleteComment(commentId) {
    const comment = this.data.comments.find(c => c.id === commentId);
    
    if (!comment) {
      wx.showToast({
        title: '评论不存在',
        icon: 'none'
      })
      return;
    }

    wx.showModal({
      title: '确认删除',
      content: '确定要删除这条评论吗？',
      confirmColor: '#FF4444',
      success: (res) => {
        if (res.confirm) {
          this.deleteComment(commentId);
        }
      }
    });
  },

  // 实际删除评论
  deleteComment(commentId) {
    wx.showLoading({ title: '删除中...' });
    
    request({
      url: `/activities/${this.data.activity.id}/comments/${commentId}`,
      method: 'DELETE',
      data: {
        user_id: this.data.currentUserId  // 添加用户ID
      }
    }).then(res => {
      wx.hideLoading();
      if (res.code === 200) {
        wx.showToast({
          title: '删除成功',
          icon: 'success'
        });
        
        // 从评论列表中移除已删除的评论
        const updatedComments = this.data.comments.filter(comment => comment.id !== commentId);
        this.setData({
          comments: updatedComments
        });
        
      } else {
        wx.showToast({
          title: res.message || '删除失败',
          icon: 'none'
        });
      }
    }).catch(err => {
      wx.hideLoading();
      wx.showToast({
        title: '删除失败',
        icon: 'none'
      });
    });
  },

  // 在回复详情中回复主评论
  onReplyToMainComment(e) {
    const comment = e.currentTarget.dataset.comment;
    this.setData({
      replyingTo: {
        id: comment.id,
        user_id: comment.user_id,
        user_nickname: comment.user_nickname
      }
    });
  },

  // 在回复详情中回复其他回复
  onReplyInDetail(e) {
    const reply = e.currentTarget.dataset.reply;
    this.setData({
      replyingTo: {
        id: reply.parent_id || reply.id, // 如果是回复的回复，就回复到父评论
        user_id: reply.user_id,
        user_nickname: reply.user_nickname
      }
    });
  },
// 敏感词检测函数 - 仿照聊天页面的实现
detectSensitiveWords: function(content) {
  console.log('🔍 开始敏感词检测，原始内容:', content)
  
  // 如果敏感词列表为空，返回原始内容
  if (!sensitiveWords || sensitiveWords.length === 0) {
    console.log('⚠️ 敏感词列表为空，跳过检测')
    return {
      hasSensitiveWords: false,
      detectedWords: [],
      modifiedContent: content,
      originalContent: content
    }
  }
  
  let modifiedContent = content
  let hasSensitiveWords = false
  let detectedWords = []
  
  // 遍历敏感词列表进行检测和替换
  for (let i = 0; i < sensitiveWords.length; i++) {
    const sensitiveWord = sensitiveWords[i]
    
    if (content.indexOf(sensitiveWord.word) !== -1) {
      console.log('👀 检测到敏感词:', {
        敏感词: sensitiveWord.word,
        替换词: sensitiveWord.replacement,
        级别: sensitiveWord.level
      })
      
      // 使用正则表达式进行全局替换
      const regex = new RegExp(sensitiveWord.word, 'g')
      modifiedContent = modifiedContent.replace(regex, sensitiveWord.replacement)
      hasSensitiveWords = true
      
      detectedWords.push({
        word: sensitiveWord.word,
        replacement: sensitiveWord.replacement,
        level: sensitiveWord.level
      })
    }
  }
  
  const result = {
    hasSensitiveWords: hasSensitiveWords,
    detectedWords: detectedWords,
    modifiedContent: modifiedContent,
    originalContent: content
  }
  
  console.log('📊 敏感词检测结果:', {
    原始内容: content,
    处理后内容: modifiedContent,
    是否包含敏感词: hasSensitiveWords,
    检测到的敏感词: detectedWords
  })
  
  return result
},

// 显示敏感词警告
showSensitiveWordWarning: function(detectedWords) {
  if (!detectedWords || detectedWords.length === 0) return
  
  const wordsText = detectedWords.map(item => item.word).join('、')
  const message = `检测到敏感词: ${wordsText}，已自动过滤`
  
  wx.showToast({
    title: message,
    icon: 'none',
    duration: 3000
  })
},
  // 提交评论 - 修改为支持回复功能
  // 修改 onSubmitComment 函数中的敏感词检测部分
onSubmitComment() {
  const { newComment, activity, currentUserId, replyingTo } = this.data

  // 确保敏感词已加载
  if (!this.data.sensitiveWordsLoaded) {
    wx.showToast({
      title: '系统初始化中，请稍后',
      icon: 'none',
      duration: 1500
    })
    return
  }

  if (!newComment.trim()) {
    wx.showToast({
      title: '请输入评论内容',
      icon: 'none'
    })
    return
  }

  if (!currentUserId) {
    wx.showToast({
      title: '请先登录',
      icon: 'none'
    })
    return
  }

  if (!activity) {
    wx.showToast({
      title: '活动信息加载中',
      icon: 'none'
    })
    return
  }

  // 前端敏感词检测 - 使用新定义的函数
  const detectResult = this.detectSensitiveWords(newComment.trim())
  
  // 如果有敏感词，显示提示
  if (detectResult.hasSensitiveWords) {
    this.showSensitiveWordWarning(detectResult.detectedWords)
  }

  // 如果过滤后内容为空，不允许发布
  if (!detectResult.modifiedContent.trim()) {
    wx.showToast({
      title: '评论内容无效',
      icon: 'none'
    })
    return
  }

  // 构建请求数据 - 发送过滤后的内容
  const requestData = {
    user_id: currentUserId,
    content: detectResult.modifiedContent, // 发送过滤后的内容
    original_content: detectResult.originalContent // 可选：保存原始内容用于记录
  };
  
  // 如果是回复，添加父评论信息
  if (replyingTo) {
    requestData.parent_id = replyingTo.id;
    requestData.reply_to_user_id = replyingTo.user_id;
  }

  wx.showLoading({ title: replyingTo ? '回复中...' : '发表中...' });

  request({
    url: `/activities/${activity.id}/comments`,
    method: 'POST',
    data: requestData
  }).then(res => {
    wx.hideLoading();
    if (res.code === 200) {
      wx.showToast({
        title: replyingTo ? '回复成功' : '评论成功',
        icon: 'success'
      });
      
      this.setData({ 
        newComment: '',
        replyingTo: null
      });
      
      // 重新加载评论列表
      this.loadComments(activity.id);
      
      // 如果正在查看回复详情，也重新加载回复
      if (this.data.showReplyDetail && this.data.currentComment) {
        this.loadCommentReplies(this.data.currentComment.id);
      }
      
      // 滚动到底部查看新评论
      setTimeout(() => {
        wx.pageScrollTo({
          selector: '.comments-list',
          duration: 300
        })
      }, 500)
      
    } else {
      wx.showToast({
        title: res.message || (replyingTo ? '回复失败' : '评论失败'),
        icon: 'none'
      });
    }
  }).catch(err => {
    wx.hideLoading();
    wx.showToast({
      title: replyingTo ? '回复失败' : '评论失败',
      icon: 'none'
    });
  });
},
  // 查看用户信息
  onViewUserInfo(e) {
    const userId = e.currentTarget.dataset.userId
    const currentUserId = this.data.currentUserId
    
    console.log('查看用户信息:', { userId, currentUserId })
    
    // 查找用户信息
    let userData = this.findUserInfo(userId)
    
    if (!userData) {
      userData = {
        id: userId,
        nickname: `用户${userId}`,
        avatar: '/images/default-avatar.png',
        skilled_sport: '未知',
        level: 'beginner',
        department: '未知学院',
        total_activities: 0,
        total_sport_duration: 0,
        displayLevel: '未设置'
      }
    }
    
    console.log('传递的用户数据:', userData)
    
    // 跳转到用户信息页面，传递用户数据
    wx.navigateTo({
      url: `/pages/userProfile/index?userId=${userId}&userData=${encodeURIComponent(JSON.stringify(userData))}`
    })
  },

  // 查找用户信息
  findUserInfo(userId) {
    console.log('查找用户信息:', userId)
    
    // 1. 从参与者列表查找
    const participant = this.data.participants.find(p => p.id == userId)
    if (participant) {
      const userInfo = {
        id: participant.id,
        nickname: participant.nickname,
        avatar: participant.avatar,
        level: participant.level,
        department: participant.department,
        skilled_sport: participant.skilled_sport,
        total_sport_duration: participant.total_sport_duration || 0,
        total_activities: participant.total_activities || 0,
        displayLevel: this.getLevelText(participant.level)
      }
      console.log('从参与者找到用户:', userInfo)
      return userInfo
    }
    
    // 2. 从评论列表查找
    const commenter = this.data.comments.find(c => c.user_id == userId)
    if (commenter) {
      const userInfo = {
        id: commenter.user_id,
        nickname: commenter.user_nickname,
        avatar: commenter.user_avatar,
        level: commenter.user_level || '未知',
        department: commenter.user_department || '未知',
        skilled_sport: commenter.user_skilled_sport || '未知',
        total_sport_duration: 0,
        total_activities: 0,
        displayLevel: this.getLevelText(commenter.user_level)
      }
      console.log('从评论者找到用户:', userInfo)
      return userInfo
    }
    
    // 3. 如果是活动创建者
    if (this.data.activity && this.data.activity.creator_id == userId) {
      const creator = this.data.activity.creator_info
      const userInfo = {
        id: userId,
        nickname: creator?.nickname || `用户${userId}`,
        avatar: creator?.avatar || '/images/default-avatar.png',
        level: creator?.level || '未知',
        department: creator?.department || '未知',
        skilled_sport: creator?.skilled_sport || '未知',
        total_sport_duration: creator?.total_sport_duration || 0,
        total_activities: creator?.total_activities || 0,
        displayLevel: this.getLevelText(creator?.level)
      }
      console.log('从创建者找到用户:', userInfo)
      return userInfo
    }
    
    console.log('未找到用户信息:', userId)
    return null
  },

  // 判断是否是当前用户
  isCurrentUser(userId) {
    return userId === this.data.currentUserId
  },

  onCommentInput(e) {
    this.setData({ newComment: e.detail.value })
  },

  // 管理活动
  onManageActivity() {
    const { activity } = this.data
    console.log('管理活动:', activity.id)
    
    wx.showActionSheet({
      itemList: ['编辑活动', '查看报名详情', '删除活动'],
      success: (res) => {
        const tapIndex = res.tapIndex
        switch(tapIndex) {
          case 0: // 编辑活动
            this.onEditActivity()
            break
          case 1: // 查看报名详情
            this.onViewParticipants()
            break
          case 2: // 删除活动
            this.onDeleteActivity()
            break
        }
      }
    })
  },

  // 编辑活动
  onEditActivity() {
    const { activity } = this.data
    console.log('编辑活动:', activity.id)
    wx.navigateTo({
      url: `/pages/activityEdit/index?id=${activity.id}&mode=edit`
    })
  },

  // 查看报名详情
  onViewParticipants() {
    const { activity, participants } = this.data
    console.log('查看报名详情:', {
      activityId: activity.id,
      participantsCount: participants.length
    })
    
    wx.showModal({
      title: '报名详情',
      content: `当前有 ${participants.length} 人报名参加活动`,
      showCancel: false,
      confirmText: '确定'
    })
  },

  // 删除活动
  onDeleteActivity() {
    const { activity } = this.data
    console.log('删除活动:', activity.id)
    
    wx.showModal({
      title: '确认删除',
      content: '确定要删除这个活动吗？此操作不可恢复。',
      confirmColor: '#FF4444',
      success: (res) => {
        if (res.confirm) {
          this.deleteActivity()
        }
      }
    })
  },

  // 实际删除活动
  deleteActivity() {
    const { activity } = this.data
    wx.showLoading({ title: '删除中...' })
    
    request({
      url: `/activities/${activity.id}`,
      method: 'DELETE'
    }).then(res => {
      wx.hideLoading()
      if (res.code === 200) {
        wx.showToast({
          title: '删除成功',
          icon: 'success'
        })
        // 返回上一页
        setTimeout(() => {
          wx.navigateBack()
        }, 1500)
      } else {
        wx.showToast({
          title: res.message || '删除失败',
          icon: 'none'
        })
      }
    }).catch(err => {
      wx.hideLoading()
      wx.showToast({
        title: '删除失败',
        icon: 'none'
      })
    })
  },

  // 移除参与者
  onRemoveParticipant(e) {
    const userId = e.currentTarget.dataset.userId
    const { activity, participants } = this.data
    const participant = participants.find(p => p.id == userId)
    
    if (!participant) return
    
    wx.showModal({
      title: '移除参与者',
      content: `确定要移除 ${participant.nickname} 吗？`,
      confirmColor: '#FF4444',
      success: (res) => {
        if (res.confirm) {
          this.removeParticipant(userId)
        }
      }
    })
  },

  // 实际移除参与者
  removeParticipant(userId) {
    const { activity } = this.data
    wx.showLoading({ title: '移除中...' })
    
    request({
      url: '/activity-participants',
      method: 'DELETE',
      data: {
        activity_id: activity.id,
        user_id: userId
      }
    }).then(res => {
      wx.hideLoading()
      if (res.code === 200) {
        wx.showToast({
          title: '移除成功',
          icon: 'success'
        })
        // 重新加载参与者列表
        this.loadParticipants(activity.id)
        // 更新参与人数
        this.setData({
          'activity.current_participants': Math.max(0, activity.current_participants - 1)
        })
      } else {
        wx.showToast({
          title: res.message || '移除失败',
          icon: 'none'
        })
      }
    }).catch(err => {
      wx.hideLoading()
      wx.showToast({
        title: '移除失败',
        icon: 'none'
      })
    })
  },

  // 参加活动
  onJoinActivity() {
    if (this.data.isLoading) {
      console.log('正在加载中，忽略点击')
      return
    }
    
    const { activity, isCreator } = this.data
    const userId = this.data.currentUserId

    console.log('点击参加活动，当前状态:', {
      isJoined: this.data.isJoined,
      isCreator: isCreator,
      userId: userId,
      activity: activity
    })

    // 检查必要的条件
    if (!activity) {
      wx.showToast({
        title: '活动信息加载中',
        icon: 'none'
      })
      return
    }

    if (isCreator) {
      wx.showToast({
        title: '不能报名自己创建的活动',
        icon: 'none'
      })
      return
    }

    if (!userId) {
      wx.showToast({
        title: '请先登录',
        icon: 'none'
      })
      return
    }

    if (this.data.isJoined) {
      wx.showToast({
        title: '您已经参加了该活动',
        icon: 'none'
      })
      return
    }

    if (activity.current_participants >= activity.max_participants) {
      wx.showToast({
        title: '活动人数已满',
        icon: 'none'
      })
      return
    }

    this.setData({ isLoading: true })
    wx.showLoading({ title: '报名中...' })

    console.log('发送参加活动请求:', {
      activity_id: activity.id,
      user_id: userId
    })

    request({
      url: '/activity-participants',
      method: 'POST',
      data: {
        activity_id: activity.id,
        user_id: userId
      }
    }).then(res => {
      wx.hideLoading()
      this.setData({ isLoading: false })
      
      console.log('参加活动响应:', res)
      
      if (res.code === 200) {
        wx.showToast({
          title: '报名成功',
          icon: 'success'
        })
        
        // 重新加载参与者列表来更新状态
        this.loadParticipants(activity.id)
        
        // 更新活动参与人数
        this.setData({
          'activity.current_participants': activity.current_participants + 1,
          isJoined: true
        })
        
      } else {
        wx.showToast({
          title: res.message || '报名失败',
          icon: 'none'
        })
        
        // 如果是"已参加"错误，重新加载状态
        if (res.message && res.message.includes('已参加')) {
          console.log('检测到已参加错误，重新加载状态')
          this.loadParticipants(activity.id)
        }
      }
    }).catch(err => {
      wx.hideLoading()
      this.setData({ isLoading: false })
      console.error('参加活动失败:', err)
      wx.showToast({
        title: '报名失败',
        icon: 'none'
      })
    })
  },

  // 退出活动
  onLeaveActivity() {
    console.log('=== 点击退出按钮 ===')
    
    if (this.data.isLoading) {
      console.log('正在加载中，忽略点击')
      return
    }
    
    const { activity, isCreator, currentUserId } = this.data

    console.log('退出活动当前状态:', {
      activity: activity,
      isCreator: isCreator,
      currentUserId: currentUserId,
      isJoined: this.data.isJoined
    })

    if (!activity) {
      wx.showToast({
        title: '活动信息加载中',
        icon: 'none'
      })
      return
    }

    if (isCreator) {
      wx.showToast({
        title: '创建者不能退出活动',
        icon: 'none'
      })
      return
    }

    if (!this.data.isJoined) {
      wx.showToast({
        title: '您未参加该活动',
        icon: 'none'
      })
      return
    }

    wx.showModal({
      title: '确认退出',
      content: '确定要退出这个活动吗？',
      confirmColor: '#FF4444',
      success: (res) => {
        if (res.confirm) {
          this.setData({ isLoading: true })
          wx.showLoading({ title: '退出中...' })

          console.log('发送退出请求:', {
            activity_id: activity.id,
            user_id: currentUserId
          })

          request({
            url: '/activity-participants',
            method: 'DELETE',
            data: {
              activity_id: activity.id,
              user_id: currentUserId
            }
          }).then(res => {
            wx.hideLoading()
            this.setData({ isLoading: false })
            
            console.log('退出响应:', res)
            
            if (res.code === 200) {
              wx.showToast({
                title: '已退出活动',
                icon: 'success',
                duration: 2000
              })
              
              // 立即更新状态
              this.setData({ 
                isJoined: false,
                'activity.current_participants': Math.max(0, activity.current_participants - 1)
              })
              
              console.log('退出成功，更新状态: isJoined = false')
              
              // 重新加载参与者列表
              setTimeout(() => {
                this.loadParticipants(activity.id)
              }, 500)
              
            } else {
              wx.showToast({
                title: res.message || '退出失败',
                icon: 'none',
                duration: 3000
              })
            }
          }).catch(err => {
            wx.hideLoading()
            this.setData({ isLoading: false })
            console.error('退出请求失败:', err)
            wx.showToast({
              title: '网络错误，请重试',
              icon: 'none'
            })
          })
        }
      }
    })
  },

// 格式化活动时间
formatActivityTime(timeString) {
  if (!timeString) return '时间待定'
  try {
    const date = new Date(timeString.replace(' ', 'T'))
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).replace(/\//g, '-')
  } catch (e) {
    return timeString
  }
},

  // 格式化评论时间
  formatCommentTime(timeString) {
    if (!timeString) return ''
    try {
      const date = new Date(timeString.replace(' ', 'T'))
      const now = new Date()
      const diff = now - date
      
      if (diff < 60000) return '刚刚'
      if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`
      if (diff < 86400000) return `${Math.floor(diff / 3600000)}小时前`
      if (diff < 604800000) return `${Math.floor(diff / 86400000)}天前`
      
      return date.toLocaleDateString('zh-CN')
    } catch (e) {
      return timeString
    }
  },

  // 举报活动创建者
  onReportCreator() {
    const creatorId = this.data.activity.creator_id
    console.log('举报活动创建者，用户ID:', creatorId)
    
    this.navigateToReportPage(creatorId)
  },

  // 举报参与者
  onReportParticipant(e) {
    const userId = e.currentTarget.dataset.userId
    console.log('举报参与者，用户ID:', userId)
    
    this.navigateToReportPage(userId)
  },

  // 举报评论者
  onReportCommenter(e) {
    const userId = e.currentTarget.dataset.userId
    console.log('举报评论者，用户ID:', userId)
    
    this.navigateToReportPage(userId)
  },

  // 统一的跳转到举报页面方法
  navigateToReportPage(userId) {
    if (!userId) {
      wx.showToast({
        title: '用户信息错误',
        icon: 'none'
      })
      return
    }
    
    const url = `/pages/report/index?user_id=${userId}`
    console.log('跳转到举报页面:', url)
    
    wx.navigateTo({
      url: url,
      success: () => {
        console.log('举报页面跳转成功')
      },
      fail: (err) => {
        console.error('举报页面跳转失败:', err)
        wx.showToast({
          title: '跳转失败，请检查页面配置',
          icon: 'none'
        })
      }
    })
  },



// 等级转换方法
getLevelText(level) {
  if (level === null || level === undefined || level === '') {
    return '未设置'
  }
  
  const levelStr = String(level).toLowerCase().trim()
  
  const levelMap = {
    'beginner': '初级',
    'intermediate': '中级', 
    'advanced': '高级',
    'expert': '专家',
    'professional': '专业',
    'primary': '初级',
    'middle': '中级',
    'senior': '高级',
    '初级': '初级',
    '中级': '中级',
    '高级': '高级',
    '专家': '专家',
    '专业': '专业',
    '1': '初级',
    '2': '中级',
    '3': '高级',
    '4': '专家',
    '5': '专业',
    'novice': '初级',
    'amateur': '中级',
    'pro': '专业'
  }
  
  return levelMap[levelStr] || level || '未设置'
},

// 调试方法：检查数据状态
onDebugData() {
  console.log('=== 数据调试信息 ===')
  console.log('活动数据:', this.data.activity)
  console.log('创建者信息:', this.data.activity?.creator_info)
  console.log('当前用户ID:', this.data.currentUserId)
  console.log('是否是创建者:', this.data.isCreator)
  console.log('参与者列表:', this.data.participants)
  console.log('评论列表:', this.data.comments)
}
})