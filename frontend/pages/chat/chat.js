// pages/chat/chat.js
const app = getApp()
const request = require('../../utils/request.js')

// 敏感词列表（从后端数据库获取）
let sensitiveWords = []

Page({
  data: {
    friendInfo: {},
    myInfo: {},
    messages: [],
    inputText: '',
    scrollTop: 0,
    currentFriendId: null,
    loading: false,
    hasMore: true,
    page: 1,
    showMenu: false,
    loadingMore: false,
    showScrollToBottom: false,
    scrollHeight: 0,
    clientHeight: 0,
    // 添加敏感词加载状态
    sensitiveWordsLoaded: false,
    // 防止重复加载
    isRefreshing: false,
    lastScrollTop: 0
  },

  onLoad: function(options) {
    console.log('🚀 页面加载，参数:', options)
    this.initData(options)
    // 先加载敏感词，然后加载消息
    this.loadSensitiveWords().then(() => {
      this.loadMessages()
    })
  },

  onReady: function() {
    this.getScrollInfo()
  },

  // 统一的头像处理函数
  processAvatarUrl(avatarUrl) {
    console.log('🔄 processAvatarUrl 输入:', avatarUrl)
    
    if (!avatarUrl) {
      console.log('🔄 头像URL为空，返回默认头像')
      return '/images/default-avatar.png'
    }
    
    // 如果是临时路径，设置为默认头像
    if (avatarUrl.startsWith('tmp/') || avatarUrl.startsWith('http://tmp/')) {
      console.log('🔄 检测到临时头像路径，使用默认头像:', avatarUrl)
      return '/images/default-avatar.png'
    }
    // 如果是相对路径，添加baseURL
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
    // 如果已经是完整URL，保持不变
    else if (avatarUrl.startsWith('http')) {
      console.log('🔄 已经是完整URL，保持不变:', avatarUrl)
      return avatarUrl
    }
    // 其他情况使用默认头像
    else {
      console.warn('⚠️ 未知头像路径格式，使用默认头像:', avatarUrl)
      return '/images/default-avatar.png'
    }
  },

  // 处理用户信息
  processUserInfo(userInfo) {
    if (!userInfo) {
      return {
        id: 0,
        nickname: '未知用户',
        avatar: '/images/default-avatar.png',
        level: 'beginner'
      }
    }
    
    const processed = {...userInfo}
    
    // 处理头像
    if (processed.avatar) {
      processed.avatar = this.processAvatarUrl(processed.avatar)
    } else {
      processed.avatar = '/images/default-avatar.png'
    }
    
    // 确保必要字段
    processed.nickname = processed.nickname || '未知用户'
    processed.level = processed.level || 'beginner'
    
    return processed
  },

  // 从后端加载敏感词列表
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
              replacement: item.replacement || '*', // 如果没有替换词，默认用*
              level: item.level // 保留级别信息用于显示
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
        console.warn('⚠️ 使用默认空列表继续运行')
        sensitiveWords = []
        that.setData({ sensitiveWordsLoaded: true })
        resolve([])
      })
    })
  },

  // 前端敏感词预览检测（用于界面显示）
  previewSensitiveWords: function(content) {
    console.log('👀 前端敏感词预览检测，原始内容:', content)
    
    var modifiedContent = content
    var hasSensitiveWords = false
    var detectedWords = []
    
    // 如果敏感词列表为空，直接返回
    if (sensitiveWords.length === 0) {
      return {
        modifiedContent: modifiedContent,
        hasSensitiveWords: false,
        detectedWords: []
      }
    }
    
    // 处理所有敏感词的替换
    for (var i = 0; i < sensitiveWords.length; i++) {
      var sensitiveWord = sensitiveWords[i]
      if (content.indexOf(sensitiveWord.word) !== -1) {
        console.log('👀 前端预览替换:', sensitiveWord.word, '->', sensitiveWord.replacement, '级别:', sensitiveWord.level)
        // 使用全局替换
        var regex = new RegExp(sensitiveWord.word, 'g')
        modifiedContent = modifiedContent.replace(regex, sensitiveWord.replacement)
        hasSensitiveWords = true
        detectedWords.push({
          word: sensitiveWord.word,
          replacement: sensitiveWord.replacement,
          level: sensitiveWord.level
        })
      }
    }
    
    console.log('📊 前端预览结果:', {
      原始内容: content,
      预览内容: modifiedContent,
      是否包含敏感词: hasSensitiveWords
    })
    
    return {
      modifiedContent: modifiedContent,
      hasSensitiveWords: hasSensitiveWords,
      detectedWords: detectedWords
    }
  },

  // 初始化数据 - 修复版本
  initData: function(options) {
    var friendInfo = {}
    if (options.friendData) {
      try {
        friendInfo = JSON.parse(decodeURIComponent(options.friendData))
        console.log('🔍 解析好友数据:', friendInfo)
      } catch (err) {
        console.error('解析好友数据失败:', err)
      }
    }
    
    // 处理我的信息
    var myInfo = this.processUserInfo(app.globalData.userInfo || { 
      avatar: '/images/default-avatar.png',
      id: 'my_default_id',
      nickname: '我'
    })
    
    // 处理好友信息
    var processedFriendInfo = this.processUserInfo(friendInfo)
    
    var friendId = options.friendId || friendInfo.id
    
    this.setData({
      friendInfo: processedFriendInfo,
      myInfo: myInfo,
      currentFriendId: friendId
    })
    
    console.log('✅ 初始化完成:', {
      我的信息: myInfo,
      好友信息: processedFriendInfo,
      好友头像: processedFriendInfo.avatar
    })
  },

  // 头像加载失败处理
  onAvatarError(e) {
    const type = e.currentTarget.dataset.type // 'my' 或 'friend'
    console.log('❌ 头像加载失败:', type)
    
    if (type === 'my') {
      this.setData({
        'myInfo.avatar': '/images/default-avatar.png'
      })
    } else if (type === 'friend') {
      this.setData({
        'friendInfo.avatar': '/images/default-avatar.png'
      })
    }
  },

  // 获取滚动容器信息
  getScrollInfo: function() {
    var that = this
    var query = wx.createSelectorQuery()
    query.select('.chat-area').boundingClientRect()
    query.selectViewport().scrollOffset()
    query.exec(function(res) {
      if (res[0]) {
        that.setData({
          scrollHeight: res[0].height,
          clientHeight: res[0].height
        })
      }
    })
  },

  // 滚动事件处理 - 修复版本，防止重复触发
  onScroll: function(e) {
    var scrollTop = e.detail.scrollTop
    var scrollHeight = e.detail.scrollHeight
    var clientHeight = this.data.clientHeight
    
    var showScrollToBottom = scrollHeight - scrollTop - clientHeight > 200
    if (this.data.showScrollToBottom !== showScrollToBottom) {
      this.setData({ showScrollToBottom: showScrollToBottom })
    }
    
    // 保存滚动位置，用于判断是否真的滚动到了顶部
    this.setData({ lastScrollTop: scrollTop })
  },

  // 滚动到顶部事件 - 修复版本，防止重复加载
  onScrollToUpper: function() {
    if (this.data.loadingMore || this.data.isRefreshing || !this.data.hasMore) {
      return
    }
    
    // 防止连续触发
    if (this.data.lastScrollTop > 50) {
      return
    }
    
    console.log('⬆️ 滚动到顶部，加载更多消息')
    this.loadMoreMessages()
  },

  onScrollToLower: function() {
    this.setData({ showScrollToBottom: false })
  },

  // 加载更多消息 - 修复版本
  loadMoreMessages: function() {
    var that = this
    if (this.data.loadingMore || this.data.isRefreshing || !this.data.hasMore) {
      console.log('⏸️ 跳过加载更多：正在加载或没有更多数据')
      return
    }
    
    console.log('📥 开始加载更多消息，当前页码:', this.data.page)
    this.setData({ 
      loadingMore: true,
      isRefreshing: true
    })
    
    this.loadMoreServerMessages().then(function(moreMessages) {
      console.log('📥 加载到更多消息数量:', moreMessages.length)
      
      if (moreMessages.length > 0) {
        // 去重处理
        var existingIds = new Set(that.data.messages.map(msg => msg.id))
        var uniqueNewMessages = moreMessages.filter(msg => !existingIds.has(msg.id))
        
        console.log('🔄 去重后新消息数量:', uniqueNewMessages.length)
        
        if (uniqueNewMessages.length > 0) {
          var newMessages = uniqueNewMessages.concat(that.data.messages)
          that.setData({
            messages: newMessages,
            loadingMore: false,
            isRefreshing: false
          })
          that.saveMessages(newMessages)
        } else {
          console.log('⚠️ 没有新的唯一消息，跳过更新')
          that.setData({
            loadingMore: false,
            isRefreshing: false
          })
        }
      } else {
        console.log('📭 没有更多消息了')
        that.setData({
          hasMore: false,
          loadingMore: false,
          isRefreshing: false
        })
      }
    }).catch(function(error) {
      console.error('❌ 加载更多消息失败:', error)
      that.setData({ 
        loadingMore: false,
        isRefreshing: false 
      })
    })
  },

  // 从服务器加载更多消息 - 修复版本
  loadMoreServerMessages: function() {
    var that = this
    return new Promise(function(resolve) {
      try {
        var myId = that.data.myInfo.id
        var friendId = that.data.currentFriendId
        
        if (!myId || !friendId) {
          console.log('❌ 缺少用户ID或好友ID')
          resolve([])
          return
        }
        
        console.log('🌐 请求更多消息，页码:', that.data.page + 1)
        
        request({
          url: '/api/messages/history',
          method: 'GET',
          data: {
            user_id: parseInt(myId),
            friend_id: parseInt(friendId),
            page: that.data.page + 1,
            page_size: 20
          }
        }).then(function(res) {
          console.log('📨 更多消息响应:', res)
          
          if (res.code === 200 && res.data && res.data.length > 0) {
            that.setData({ page: that.data.page + 1 })
            
            var formattedMessages = res.data.map(function(msg) {
              return {
                id: msg.id,
                content: msg.content,
                created_at: msg.created_at,
                isMyMessage: msg.sender_id === parseInt(myId),
                sendStatus: 'sent',
                message_type: msg.message_type || 'text',
                is_read: msg.is_read || false,
                serverData: msg,
                // 处理服务器返回的敏感词信息
                hasSensitiveWords: msg.is_modified || false,
                originalContent: msg.original_content || null
              }
            })
            
            resolve(formattedMessages)
          } else {
            console.log('📭 服务器返回空数据或没有更多消息')
            resolve([])
          }
        }).catch(function(error) {
          console.error('❌ 加载更多服务器消息失败:', error)
          resolve([])
        })
        
      } catch (error) {
        console.error('❌ 加载更多服务器消息失败:', error)
        resolve([])
      }
    })
  },

  // 输入处理
  onInput: function(e) {
    console.log('📝 输入内容:', e.detail.value)
    this.setData({ 
      inputText: e.detail.value 
    })
  },

  // 加载消息 - 修复版本
  loadMessages: function() {
    var that = this
    if (this.data.loading || this.data.isRefreshing) {
      console.log('⏸️ 正在加载中，跳过')
      return
    }
    
    this.setData({ 
      loading: true,
      isRefreshing: true 
    })
    
    console.log('📥 开始加载消息')
    
    Promise.resolve().then(function() {
      var localMessages = that.getLocalMessages()
      console.log('📥 从本地加载消息:', localMessages.length)
      
      return that.loadServerMessages().then(function(serverMessages) {
        console.log('📥 从服务器加载消息:', serverMessages.length)
        
        // 合并消息并去重
        var allMessages = that.mergeAndDeduplicateMessages(localMessages, serverMessages)
        
        console.log('🔄 合并去重后消息数量:', allMessages.length)
        
        that.setData({ 
          messages: allMessages,
          loading: false,
          isRefreshing: false
        }, function() {
          console.log('✅ 消息设置完成，消息数:', that.data.messages.length)
          that.scrollToBottom()
          that.saveMessages(allMessages)
        })
      })
    }).catch(function(error) {
      console.error('❌ 加载消息失败:', error)
      that.setData({ 
        loading: false,
        isRefreshing: false 
      })
    })
  },

  // 从服务器加载消息
  loadServerMessages: function() {
    var that = this
    return new Promise(function(resolve) {
      try {
        var myId = that.data.myInfo.id
        var friendId = that.data.currentFriendId
        
        if (!myId || !friendId) {
          resolve([])
          return
        }
        
        request({
          url: '/api/messages/history',
          method: 'GET',
          data: {
            user_id: parseInt(myId),
            friend_id: parseInt(friendId),
            page: 1,
            page_size: 20
          }
        }).then(function(res) {
          if (res.code === 200 && res.data) {
            var formattedMessages = res.data.map(function(msg) {
              return {
                id: msg.id,
                content: msg.content,
                created_at: msg.created_at,
                isMyMessage: msg.sender_id === parseInt(myId),
                sendStatus: 'sent',
                message_type: msg.message_type || 'text',
                is_read: msg.is_read || false,
                serverData: msg,
                // 处理服务器返回的敏感词信息
                hasSensitiveWords: msg.is_modified || false,
                originalContent: msg.original_content || null
              }
            })
            resolve(formattedMessages)
          } else {
            resolve([])
          }
        }).catch(function(error) {
          console.error('❌ 加载服务器消息失败:', error)
          resolve([])
        })
        
      } catch (error) {
        console.error('❌ 加载服务器消息失败:', error)
        resolve([])
      }
    })
  },

  // 合并消息并去重 - 新增方法
  mergeAndDeduplicateMessages: function(localMessages, serverMessages) {
    var messageMap = new Map()
    
    // 先添加本地消息
    localMessages.forEach(function(msg) {
      if (msg.id && !messageMap.has(msg.id)) {
        messageMap.set(msg.id, msg)
      }
    })
    
    // 再添加服务器消息（服务器消息优先级更高）
    serverMessages.forEach(function(msg) {
      if (msg.id) {
        messageMap.set(msg.id, msg)
      }
    })
    
    // 转换为数组并按时间排序
    var messagesArray = Array.from(messageMap.values())
    
    return messagesArray.sort(function(a, b) {
      return new Date(a.created_at) - new Date(b.created_at)
    })
  },

  // 发送消息 - 修复版本
  sendMessage: function() {
    console.log('🔄 发送按钮被点击')
    
    // 确保敏感词已加载
    if (!this.data.sensitiveWordsLoaded) {
      console.log('❌ 敏感词未加载完成')
      wx.showToast({
        title: '系统初始化中，请稍后',
        icon: 'none',
        duration: 1500
      })
      return
    }

    var content = this.data.inputText.trim()
    console.log('📤 发送消息，原始内容:', content)
    
    if (!content) {
      console.log('❌ 消息内容为空')
      wx.showToast({
        title: '请输入消息',
        icon: 'none'
      })
      return
    }

    // 前端敏感词预览检测（用于界面显示）
    var previewResult = this.previewSensitiveWords(content)
    var previewContent = previewResult.modifiedContent
    
    // 创建临时消息对象（使用预览内容显示）
    var tempMessageId = 'temp_' + Date.now()
    var newMessage = {
      id: tempMessageId,
      content: previewContent, // 使用预览内容显示
      created_at: new Date().toISOString(),
      isMyMessage: true,
      sendStatus: 'sending',
      message_type: 'text',
      is_read: false,
      // 保存预览信息
      hasSensitiveWords: previewResult.hasSensitiveWords,
      detectedWords: previewResult.detectedWords,
      originalContent: content // 始终保存原始内容
    }

    console.log('🆕 创建新消息（预览）:', newMessage)

    // 更新界面
    var newMessages = this.data.messages.concat([newMessage])
    
    this.setData({
      messages: newMessages,
      inputText: ''
    })

    // 立即保存
    this.saveMessages(newMessages)
    
    // 滚动到底部
    this.scrollToBottom()
    
    // 发送到服务器（发送原始内容，由后端进行最终检测和替换）
    this.sendToServer(tempMessageId, content, previewResult)
  },

  // 发送到服务器 - 修复版本
  sendToServer: function(tempMessageId, originalContent, previewResult) {
    var that = this
    console.log('🌐 开始发送到服务器，原始内容:', originalContent)
    
    // 检查必要的参数
    if (!that.data.myInfo || !that.data.myInfo.id) {
      console.error('❌ 我的用户信息不存在')
      that.updateMessageStatus(tempMessageId, 'failed')
      wx.showToast({
        title: '用户信息错误',
        icon: 'none'
      })
      return
    }
    
    if (!that.data.currentFriendId) {
      console.error('❌ 好友ID不存在')
      that.updateMessageStatus(tempMessageId, 'failed')
      wx.showToast({
        title: '好友信息错误',
        icon: 'none'
      })
      return
    }
    
    console.log('📡 发送消息参数:', {
      sender_id: that.data.myInfo.id,
      receiver_id: that.data.currentFriendId,
      content: originalContent
    })
    
    request({
      url: '/api/messages',
      method: 'POST',
      data: {
        sender_id: parseInt(that.data.myInfo.id),
        receiver_id: parseInt(that.data.currentFriendId),
        content: originalContent, // 发送原始内容，由后端检测和替换
        message_type: 'text'
      }
    }).then(function(res) {
      console.log('📨 服务器响应:', res)
      
      if (res.code === 200 && res.data) {
        console.log('✅ 服务器发送成功')
        
        // 用服务器返回的消息替换临时消息
        var serverMessage = {
          id: res.data.id,
          content: res.data.content, // 使用服务器返回的最终内容
          created_at: res.data.created_at,
          isMyMessage: true,
          sendStatus: 'sent',
          message_type: res.data.message_type,
          is_read: res.data.is_read,
          serverData: res.data,
          // 处理服务器返回的敏感词信息
          hasSensitiveWords: res.data.is_modified || false,
          originalContent: res.data.original_content || originalContent,
          warning: res.data.warning // 保存警告信息
        }
        
        // 如果服务器返回了警告信息，显示给用户
        if (res.data.warning) {
          wx.showToast({
            title: res.data.warning,
            icon: 'none',
            duration: 2000
          })
        }
        
        // 替换临时消息
        var messages = that.data.messages.map(function(msg) {
          if (msg.id === tempMessageId) {
            return serverMessage
          }
          return msg
        })
        
        that.setData({ messages: messages })
        that.saveMessages(messages)
        
      } else {
        var errorMsg = res.message || '发送失败'
        console.error('❌ 发送失败:', errorMsg)
        that.updateMessageStatus(tempMessageId, 'failed')
        
        wx.showToast({
          title: errorMsg,
          icon: 'none',
          duration: 2000
        })
      }
    }).catch(function(error) {
      console.error('❌ 发送请求失败:', error)
      that.updateMessageStatus(tempMessageId, 'failed')
      
      wx.showToast({
        title: '网络错误，请重试',
        icon: 'none',
        duration: 2000
      })
    })
  },

  // 获取原始内容
  getOriginalContent: function(messageId) {
    var message = this.data.messages.find(function(msg) {
      return msg.id === messageId
    })
    return message ? message.originalContent : null
  },

  // 更新消息状态
  updateMessageStatus: function(messageId, status) {
    var that = this
    console.log('🔄 更新消息状态:', messageId, status)
    
    var messages = this.data.messages.map(function(msg) {
      if (msg.id === messageId) {
        var newMsg = {}
        for (var key in msg) {
          if (msg.hasOwnProperty(key)) {
            newMsg[key] = msg[key]
          }
        }
        newMsg.sendStatus = status
        return newMsg
      }
      return msg
    })
    
    this.setData({ messages: messages }, function() {
      that.saveMessages(messages)
    })
  },

  // 标记消息为已读
  markMessagesAsRead: function() {
    var that = this
    var myId = this.data.myInfo.id
    var friendId = this.data.currentFriendId
    
    if (!myId || !friendId) return
    
    // 标记未读消息为已读
    var unreadMessages = this.data.messages.filter(function(msg) {
      return !msg.isMyMessage && !msg.is_read
    })
    
    if (unreadMessages.length > 0) {
      var messageIds = unreadMessages.map(function(msg) {
        return msg.id
      })
      
      request({
        url: '/api/messages/read',
        method: 'POST',
        data: {
          user_id: parseInt(myId),
          message_ids: messageIds
        }
      }).then(function(res) {
        if (res.code === 200) {
          console.log('✅ 标记消息为已读成功')
        }
      }).catch(function(error) {
        console.error('标记消息为已读失败:', error)
      })
    }
  },

  onShow: function() {
    this.markMessagesAsRead()
  },

  showConversationMenu: function() {
    this.setData({ showMenu: true })
  },

  hideMenu: function() {
    this.setData({ showMenu: false })
  },

  stopPropagation: function() {
    // 阻止事件冒泡
  },

  clearConversation: function() {
    var that = this
    wx.showModal({
      title: '提示',
      content: '确定要清空聊天记录吗？',
      success: function(res) {
        if (res.confirm) {
          that.setData({ messages: [] })
          that.saveMessages([])
          that.hideMenu()
          wx.showToast({
            title: '已清空',
            icon: 'success'
          })
        }
      }
    })
  },

  deleteConversation: function() {
    var that = this
    wx.showModal({
      title: '提示',
      content: '确定要删除这个对话吗？',
      success: function(res) {
        if (res.confirm) {
          var myId = that.data.myInfo.id
          var friendId = that.data.currentFriendId
          
          request({
            url: '/api/messages/conversation',
            method: 'DELETE',
            data: {
              user_id: parseInt(myId),
              friend_id: parseInt(friendId)
            }
          }).then(function() {
            that.clearConversation()
            setTimeout(function() {
              wx.navigateBack()
            }, 1000)
          }).catch(function(error) {
            console.error('删除对话失败:', error)
            wx.showToast({
              title: '删除失败',
              icon: 'none'
            })
          })
        }
      }
    })
  },

  getStorageKey: function() {
    var myId = this.data.myInfo.id
    var friendId = this.data.currentFriendId
    
    if (!myId || !friendId) {
      console.log('❌ 无法生成存储key，我的ID:', myId, '好友ID:', friendId)
      return null
    }
    
    var key = 'chat_' + myId + '_' + friendId
    return key
  },

  getLocalMessages: function() {
    try {
      var key = this.getStorageKey()
      if (!key) return []
      
      var messages = wx.getStorageSync(key) || []
      return messages
    } catch (err) {
      console.error('❌ 读取消息失败:', err)
      return []
    }
  },

  saveMessages: function(messages) {
    try {
      var key = this.getStorageKey()
      if (!key) return false
      
      wx.setStorageSync(key, messages)
      return true
    } catch (err) {
      console.error('❌ 保存消息失败:', err)
      return false
    }
  },

  showTimeDivider: function(index) {
    if (index === 0) return true
    if (index >= this.data.messages.length) return false
    
    var currentMsg = this.data.messages[index]
    var prevMsg = this.data.messages[index - 1]
    
    if (!currentMsg || !prevMsg) return false
    
    var currentTime = new Date(currentMsg.created_at)
    var prevTime = new Date(prevMsg.created_at)
    
    return currentTime - prevTime > 5 * 60 * 1000
  },

  formatTime: function(timeString) {
    if (!timeString) return ''
    
    var date = new Date(timeString)
    var now = new Date()
    
    if (date.toDateString() === now.toDateString()) {
      return '今天 ' + date.getHours() + ':' + (date.getMinutes() < 10 ? '0' : '') + date.getMinutes()
    }
    
    return date.getMonth() + 1 + '月' + date.getDate() + '日 ' + 
           date.getHours() + ':' + (date.getMinutes() < 10 ? '0' : '') + date.getMinutes()
  },

  formatShortTime: function(timeString) {
    if (!timeString) return ''
    var date = new Date(timeString)
    return date.getHours() + ':' + (date.getMinutes() < 10 ? '0' : '') + date.getMinutes()
  },

  scrollToBottom: function() {
    var that = this
    setTimeout(function() {
      that.setData({ 
        scrollTop: 999999,
        showScrollToBottom: false
      })
    }, 200)
  },

  goBack: function() {
    wx.navigateBack()
  }
})