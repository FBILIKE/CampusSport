// pages/chat/list.js
const app = getApp()
const request = require('../../utils/request.js')

Page({
  data: {
    isLoading: false,
    chatList: [],
    refreshTimer: null,
    isRefreshing: false
  },

  onLoad() {
    console.log('🚀 聊天列表页面加载')
    this.loadChatList()
    this.startAutoRefresh()
  },

  onShow() {
    console.log('🔁 聊天列表页面显示')
    if (!this.data.isLoading && !this.data.isRefreshing) {
      this.loadChatList()
    }
  },

  onUnload() {
    console.log('🛑 聊天列表页面卸载')
    this.stopAutoRefresh()
  },

  onHide() {
    console.log('⏸️ 聊天列表页面隐藏')
    this.stopAutoRefresh()
  },

  // 统一的头像处理函数 - 修复版本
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

  // 处理好友信息 - 新增方法
  processFriendInfo(friendInfo) {
    if (!friendInfo) {
      return {
        id: 0,
        nickname: '未知用户',
        avatar: '/images/default-avatar.png',
        level: 'beginner'
      }
    }
    
    const processed = {...friendInfo}
    
    // 处理头像
    if (processed.avatar) {
      processed.avatar = this.processAvatarUrl(processed.avatar)
    } else {
      processed.avatar = '/images/default-avatar.png'
    }
    
    // 确保必要字段
    processed.nickname = processed.nickname || '未知用户'
    processed.level = processed.level || 'beginner'
    
    console.log('✅ 处理后的好友信息:', {
      id: processed.id,
      nickname: processed.nickname,
      avatar: processed.avatar
    })
    
    return processed
  },

  // 头像加载失败处理
  onAvatarError(e) {
    const index = e.currentTarget.dataset.index
    console.log('❌ 头像加载失败，索引:', index)
    
    // 直接设置为默认头像
    const key = `chatList[${index}].friend_info.avatar`
    this.setData({
      [key]: '/images/default-avatar.png'
    })
  },

  // 开始自动刷新
  startAutoRefresh() {
    if (this.data.refreshTimer) {
      clearInterval(this.data.refreshTimer)
    }
    
    this.data.refreshTimer = setInterval(() => {
      if (!this.data.isRefreshing) {
        console.log('🔄 自动刷新未读消息数')
        this.refreshUnreadCount()
      }
    }, 30000)
  },

  // 停止自动刷新
  stopAutoRefresh() {
    if (this.data.refreshTimer) {
      clearInterval(this.data.refreshTimer)
      this.data.refreshTimer = null
      console.log('🛑 停止自动刷新')
    }
  },

  // 刷新未读消息数
  async refreshUnreadCount() {
    if (this.data.isRefreshing) return
    
    this.data.isRefreshing = true
    
    try {
      const userInfo = app.globalData.userInfo
      if (!userInfo || !userInfo.id) {
        console.log('❌ 用户信息不存在，跳过刷新')
        return
      }

      console.log('🔄 开始刷新未读消息数')
      
      const res = await request({
        url: '/api/messages/conversations',
        method: 'GET',
        data: {
          user_id: parseInt(userInfo.id)
        }
      })

      if (res.code === 200 && res.data && Array.isArray(res.data)) {
        console.log('✅ 刷新未读消息数成功')
        
        const currentList = this.data.chatList || []
        const updatedList = currentList.map(item => {
          if (!item || !item.friend_id) return item
          
          const newItem = res.data.find(newItem => 
            newItem && newItem.friend_id === item.friend_id
          )
          if (newItem) {
            return {
              ...item,
              unread_count: newItem.unread_count || 0,
              last_message_content: newItem.last_message_content || item.last_message_content,
              last_message_time: newItem.last_message_time || item.last_message_time
            }
          }
          return item
        })
        
        if (JSON.stringify(updatedList) !== JSON.stringify(currentList)) {
          this.setData({ chatList: updatedList })
        }
        
        this.updateGlobalUnreadCount()
      }
    } catch (error) {
      console.error('❌ 刷新未读消息数失败:', error)
    } finally {
      this.data.isRefreshing = false
    }
  },

  // 更新全局未读消息总数
  updateGlobalUnreadCount() {
    const chatList = this.data.chatList
    if (!chatList || !Array.isArray(chatList)) {
      return
    }
    
    const totalUnread = chatList.reduce((total, item) => {
      if (item && item.unread_count) {
        return total + item.unread_count
      }
      return total
    }, 0)
    
    console.log('📊 总未读消息数:', totalUnread)
    
    try {
      if (totalUnread > 0) {
        wx.setTabBarBadge({
          index: 1,
          text: totalUnread > 99 ? '99+' : totalUnread.toString()
        })
      } else {
        wx.removeTabBarBadge({
          index: 1
        })
      }
    } catch (error) {
      console.error('更新TabBar红点失败:', error)
    }
  },

  // 加载聊天列表 - 修复版本
  async loadChatList() {
    if (this.data.isLoading) return
    
    console.log('📥 开始加载聊天列表')
    this.setData({ isLoading: true })
    
    try {
      const userInfo = app.globalData.userInfo
      if (!userInfo || !userInfo.id) {
        console.log('❌ 用户信息不存在')
        this.setData({ isLoading: false })
        return
      }

      const res = await request({
        url: '/api/messages/conversations',
        method: 'GET',
        data: {
          user_id: parseInt(userInfo.id)
        }
      })

      console.log('📨 聊天列表原始响应:', res)

      if (res.code === 200) {
        const chatList = Array.isArray(res.data) ? res.data.map(item => {
          console.log('🔍 处理聊天项:', {
            原始好友信息: item.friend_info,
            好友头像: item.friend_info?.avatar
          })
          
          // 处理好友信息
          const processedFriendInfo = this.processFriendInfo(item.friend_info)
          
          return {
            ...item,
            unread_count: item.unread_count || 0,
            friend_info: processedFriendInfo,
            last_message_content: item.last_message_content || '',
            last_message_time: item.last_message_time || new Date().toISOString()
          }
        }) : []

        console.log('✅ 设置聊天列表，数量:', chatList.length)
        console.log('📋 最终聊天列表:', chatList)
        
        this.setData({
          chatList: chatList,
          isLoading: false
        })
        
        this.updateGlobalUnreadCount()
      } else {
        throw new Error(res.message || '获取失败')
      }
    } catch (error) {
      console.error('❌ 加载聊天列表失败:', error)
      this.setData({ 
        chatList: [],
        isLoading: false 
      })
      wx.showToast({
        title: '加载失败',
        icon: 'none',
        duration: 2000
      })
    }
  },

  // 进入聊天
  onEnterChat(e) {
    const dataset = e.currentTarget.dataset
    const friendId = dataset.id
    const friendInfo = dataset.user
    
    if (!friendInfo || !friendId) {
      console.error('❌ 缺少必要的聊天参数')
      wx.showToast({
        title: '参数错误',
        icon: 'none'
      })
      return
    }
    
    console.log('💬 进入聊天:', friendId, friendInfo.nickname)
    console.log('🔍 好友头像信息:', friendInfo.avatar)
    
    this.clearUnreadCount(friendId)
    
    wx.navigateTo({
      url: `/pages/chat/chat?friendId=${friendId}&friendData=${encodeURIComponent(JSON.stringify(friendInfo))}`
    })
  },

  // 清除未读消息数
  clearUnreadCount(friendId) {
    console.log('🧹 清除未读消息数:', friendId)
    
    const chatList = this.data.chatList
    if (!chatList || !Array.isArray(chatList)) {
      return
    }
    
    const updatedList = chatList.map(item => {
      if (item && item.friend_id == friendId && item.unread_count > 0) {
        console.log('✅ 清除对话未读数:', item.friend_id)
        return {
          ...item,
          unread_count: 0
        }
      }
      return item
    })
    
    this.setData({ chatList: updatedList })
    this.updateGlobalUnreadCount()
  },

  // 删除聊天
  onDeleteChat(e) {
    const dataset = e.currentTarget.dataset
    const friendId = dataset.id
    const friendName = dataset.name
    
    if (!friendId || !friendName) {
      console.error('❌ 删除聊天缺少参数')
      return
    }
    
    console.log('🗑️ 删除聊天:', friendId, friendName)
    
    wx.showModal({
      title: '删除对话',
      content: `确定要删除与 ${friendName} 的对话吗？删除后聊天记录将清空`,
      confirmColor: '#ff3b30',
      success: async (res) => {
        if (res.confirm) {
          await this.deleteConversation(friendId)
        }
      }
    })
  },

  // 实际删除对话
  async deleteConversation(friendId) {
    try {
      const userInfo = app.globalData.userInfo
      if (!userInfo || !userInfo.id) {
        wx.showToast({
          title: '用户信息不存在',
          icon: 'none'
        })
        return
      }

      wx.showLoading({ title: '删除中...' })

      const res = await request({
        url: '/api/messages/conversation',
        method: 'DELETE',
        data: {
          user_id: parseInt(userInfo.id),
          friend_id: parseInt(friendId)
        }
      })

      wx.hideLoading()

      if (res.code === 200) {
        wx.showToast({
          title: '删除成功',
          icon: 'success'
        })
        // 重新加载聊天列表
        this.loadChatList()
      } else {
        wx.showToast({
          title: res.message || '删除失败',
          icon: 'none'
        })
      }
    } catch (error) {
      wx.hideLoading()
      console.error('删除对话失败:', error)
      wx.showToast({
        title: '删除失败',
        icon: 'none'
      })
    }
  },

  // 格式化时间
  formatTime(timeString) {
    if (!timeString) return ''
    
    try {
      const date = new Date(timeString)
      const now = new Date()
      
      if (date.toDateString() === now.toDateString()) {
        return date.getHours() + ':' + (date.getMinutes() < 10 ? '0' : '') + date.getMinutes()
      }
      
      const yesterday = new Date(now)
      yesterday.setDate(yesterday.getDate() - 1)
      if (date.toDateString() === yesterday.toDateString()) {
        return '昨天'
      }
      
      const diffDays = Math.floor((now - date) / (1000 * 60 * 60 * 24))
      if (diffDays < 7) {
        const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
        return days[date.getDay()]
      }
      
      return (date.getMonth() + 1) + '月' + date.getDate() + '日'
    } catch (e) {
      console.error('格式化时间错误:', e)
      return ''
    }
  },

  onPullDownRefresh() {
    console.log('⬇️ 下拉刷新')
    this.loadChatList()
    setTimeout(() => {
      wx.stopPullDownRefresh()
    }, 1500)
  },

  // 调试方法
  onDebugChatList() {
    console.log('=== 聊天列表调试信息 ===')
    console.log('聊天列表:', this.data.chatList)
    console.log('用户信息:', app.globalData.userInfo)
    console.log('baseURL:', app.globalData.baseURL)
    
    this.data.chatList.forEach((item, index) => {
      console.log(`聊天项 ${index}:`, {
        好友ID: item.friend_id,
        好友昵称: item.friend_info?.nickname,
        好友头像: item.friend_info?.avatar,
        原始头像: item.friend_info?._originalAvatar
      })
    })
  }
})