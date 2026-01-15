// pages/friends/search.js
const app = getApp()
const request = require('../../utils/request.js')

Page({
  data: {
    searchKeyword: '',
    searchResult: null,
    isLoading: false,
    isFriend: false,
    currentUserId: null,
    friendshipStatus: {} // 存储好友关系状态
  },

  onLoad() {
    const currentUserId = app.globalData.userInfo?.id || null
    this.setData({ 
      currentUserId,
      friendshipStatus: {}
    })
  },

  onShow() {
    // 页面显示时重新检查好友状态
    if (this.data.searchResult) {
      this.checkFriendshipStatus(this.data.searchResult.id)
    }
  },

  // 返回上一页
  onGoBack() {
    wx.navigateBack()
  },

  // 搜索输入
  onSearchInput(e) {
    const value = e.detail.value
    this.setData({
      searchKeyword: value
    })
    
    // 实时搜索功能
    this.debounceSearch(value)
  },

  // 清空搜索
  onClearSearch() {
    this.setData({
      searchKeyword: '',
      searchResult: null,
      friendshipStatus: {}
    })
  },

  // 防抖搜索方法
  debounceSearch(keyword) {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer)
    }
    
    this.searchTimer = setTimeout(() => {
      const trimmedKeyword = keyword.trim()
      if (trimmedKeyword && !this.data.isLoading) {
        this.performSearch(trimmedKeyword)
      }
    }, 800)
  },

  // 执行搜索
  async performSearch(keyword) {
    if (this.data.isLoading) return
    
    this.setData({ isLoading: true })

    try {
      const searchRes = await request({
        url: '/api/users/search',
        method: 'GET',
        data: {
          keyword: keyword
        }
      })

      if (searchRes.code === 200 && searchRes.data) {
        const user = searchRes.data
        
        const adaptedUser = {
          id: user.id,
          nickname: user.nickname,
          avatar: user.avatar,
          department: user.department,
          student_id: user.username,
          skilled_sport: user.skilled_sport,
          level: user.level
        }
        
        this.setData({
          searchResult: adaptedUser
        })
        
        // 搜索成功后检查好友关系状态
        this.checkFriendshipStatus(user.id)
        
      } else {
        this.setData({
          searchResult: null,
          friendshipStatus: {}
        })
        wx.showToast({
          title: searchRes.message || '用户不存在',
          icon: 'none'
        })
      }
    } catch (error) {
      console.error('搜索用户失败:', error)
      wx.showToast({
        title: '搜索失败',
        icon: 'none'
      })
      this.setData({
        searchResult: null,
        friendshipStatus: {}
      })
    } finally {
      this.setData({ isLoading: false })
    }
  },

  // 搜索用户（按钮点击）
  async onSearch() {
    const keyword = this.data.searchKeyword.trim()
    
    if (!keyword) {
      wx.showToast({
        title: '请输入学号',
        icon: 'none'
      })
      return
    }

    await this.performSearch(keyword)
  },

  // 检查好友关系状态
  checkFriendshipStatus(friendId) {
    const currentUserId = this.data.currentUserId
    if (!currentUserId || !friendId) return

    console.log('检查好友关系:', { currentUserId, friendId })
    
    // 使用活动详情页中的好友状态检查接口
    request({
      url: `/friendships/status?user_id=${currentUserId}&friend_id=${friendId}`,
      method: 'GET'
    }).then(res => {
      console.log('好友关系状态响应:', res)
      if (res.code === 200) {
        const friendshipStatus = this.data.friendshipStatus
        friendshipStatus[friendId] = res.data.status || 'none'
        this.setData({ 
          friendshipStatus,
          isFriend: res.data.status === 'accepted' // 更新isFriend状态
        })
      } else {
        // 如果接口返回错误，默认设置为none
        const friendshipStatus = this.data.friendshipStatus
        friendshipStatus[friendId] = 'none'
        this.setData({ 
          friendshipStatus,
          isFriend: false
        })
      }
    }).catch(err => {
      console.error('检查好友关系失败:', err)
      // 如果接口调用失败，默认设置为none
      const friendshipStatus = this.data.friendshipStatus
      friendshipStatus[friendId] = 'none'
      this.setData({ 
        friendshipStatus,
        isFriend: false
      })
    })
  },

  // 获取好友关系状态文本
  getFriendshipStatusText(friendId) {
    const status = this.data.friendshipStatus[friendId]
    console.log('好友状态:', { friendId, status })
    
    const statusMap = {
      'none': '加好友',
      'pending': '请求中', 
      'accepted': '已好友',
      'rejected': '加好友'
    }
    return statusMap[status] || '加好友'
  },

  // 判断是否显示加好友按钮
  shouldShowAddFriend(friendId) {
    const status = this.data.friendshipStatus[friendId]
    console.log('是否显示加好友按钮:', { friendId, status })
    
    // 只有在none、rejected状态或状态未定义时才显示加好友按钮
    return !status || status === 'none' || status === 'rejected'
  },

  // 添加好友
  onAddFriend() {
    if (!this.data.searchResult) return

    const targetUser = this.data.searchResult
    const currentUserId = this.data.currentUserId

    console.log('点击添加好友:', { currentUserId, friendId: targetUser.id })

    if (!currentUserId) {
      wx.showToast({
        title: '请先登录',
        icon: 'none'
      })
      return
    }

    // 不能添加自己为好友
    if (targetUser.id === currentUserId) {
      wx.showToast({
        title: '不能添加自己为好友',
        icon: 'none'
      })
      return
    }

    wx.showModal({
      title: '添加好友',
      content: `确定要向 ${targetUser.nickname} 发送好友请求吗？`,
      confirmColor: '#007AFF',
      success: async (res) => {
        if (res.confirm) {
          await this.sendFriendRequest(targetUser.id)
        }
      }
    })
  },

  // 发送好友请求
  async sendFriendRequest(targetUserId) {
    wx.showLoading({ title: '发送中...' })

    try {
      const currentUserId = this.data.currentUserId

      // 使用活动详情页中的好友请求接口格式
      const res = await request({
        url: '/friends/requests',
        method: 'POST',
        data: {
          user_id: currentUserId,
          friend_id: targetUserId
          // 不需要message和status参数，使用后端默认值
        }
      })

      wx.hideLoading()
      console.log('添加好友响应:', res)
      
      if (res.code === 200) {
        wx.showToast({
          title: '好友请求已发送',
          icon: 'success'
        })
        
        // 更新好友关系状态
        const friendshipStatus = this.data.friendshipStatus
        friendshipStatus[targetUserId] = 'pending'
        this.setData({ 
          friendshipStatus,
          isFriend: false
        })
        
      } else {
        wx.showToast({
          title: res.message || '发送失败',
          icon: 'none'
        })
        
        // 调试信息
        console.log('发送好友请求失败详情:', {
          requestData: {
            user_id: currentUserId,
            friend_id: targetUserId
          },
          response: res
        })
      }
    } catch (error) {
      wx.hideLoading()
      console.error('发送好友请求失败:', error)
      wx.showToast({
        title: '网络错误，请重试',
        icon: 'none'
      })
    }
  },

  // 开始聊天（如果已经是好友）
  onStartChat() {
    if (!this.data.searchResult || !this.data.isFriend) return

    const friendData = this.data.searchResult
    wx.navigateTo({
      url: `/pages/chat/chat?friendId=${friendData.id}&friendData=${encodeURIComponent(JSON.stringify(friendData))}`
    })
  }
})