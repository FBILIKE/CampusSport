// pages/userProfile/index.js
const request = require('../../utils/request.js')
const app = getApp()

Page({
  data: {
    userId: null,
    userInfo: {},
    isCurrentUser: false,
    friendshipStatus: 'none',
    friendsCount: 0,
    isLoading: true,
    stats: {
      totalActivities: 0,
      totalDuration: 0,
      createdActivities: 0
    },
    recentActivities: [],
    sportRecords: [],
    displayLevel: '未设置',
    currentUserId: null
  },

  onLoad(options) {
    console.log('用户详情页面加载，参数:', options)
    
    // 安全获取当前用户信息
    this.getCurrentUserInfo().then(currentUserInfo => {
      const userId = options.userId || options.id
      const currentUserId = currentUserInfo?.id
      
      console.log('用户信息页面加载参数:', options)
      
      if (!userId) {
        wx.showToast({
          title: '用户不存在',
          icon: 'none'
        })
        wx.navigateBack()
        return
      }
    
      this.setData({ 
        userId: userId,
        currentUserId: currentUserId,
        isCurrentUser: userId == currentUserId
      })
      
      // 先尝试从页面参数获取
      if (options.userData) {
        try {
          const userData = JSON.parse(decodeURIComponent(options.userData))
          console.log('从页面参数获取用户数据:', userData)
          // 使用统一的头像处理函数
          const processedUserData = this.processUserInfo(userData)
          this.setData({ userInfo: processedUserData })
        } catch (e) {
          console.error('解析页面参数失败:', e)
        }
      }
      
      // 然后从API加载最新数据
      this.loadUserData(userId)
    })
  },

  // 安全获取当前用户信息
  getCurrentUserInfo() {
    return new Promise((resolve) => {
      try {
        const app = getApp()
        if (app && app.globalData && app.globalData.userInfo) {
          console.log('成功获取当前用户信息:', app.globalData.userInfo)
          resolve(app.globalData.userInfo)
        } else {
          // 尝试从本地存储获取
          try {
            const localUserInfo = wx.getStorageSync('userInfo')
            if (localUserInfo) {
              console.log('从本地存储获取当前用户信息:', localUserInfo)
              resolve(localUserInfo)
            } else {
              console.log('无法获取当前用户信息')
              resolve(null)
            }
          } catch (storageError) {
            console.error('读取本地存储失败:', storageError)
            resolve(null)
          }
        }
      } catch (error) {
        console.error('获取app实例失败:', error)
        resolve(null)
      }
    })
  },

  // 统一的头像处理函数（与user.js保持一致）
  processUserInfo(userInfo) {
    if (!userInfo) return userInfo
    
    const processed = {...userInfo}
    
    // 处理头像路径
    if (processed.avatar) {
      // 如果是临时路径，设置为默认头像
      if (processed.avatar.startsWith('tmp/') || processed.avatar.startsWith('http://tmp/')) {
        console.log('检测到临时头像路径，使用默认头像:', processed.avatar)
        processed.avatar = '/images/default-avatar.png'
      }
      // 如果是相对路径，添加baseURL
      else if (processed.avatar.startsWith('/avatars/')) {
        processed.avatar = app.globalData.baseURL + processed.avatar
      }
      // 如果已经是完整URL，保持不变
      else if (processed.avatar.startsWith('http')) {
        // 已经是完整URL，不做处理
      }
      // 其他情况使用默认头像
      else {
        processed.avatar = '/images/default-avatar.png'
      }
    } else {
      processed.avatar = '/images/default-avatar.png'
    }
    
    return processed
  },

  // 加载用户数据
  loadUserData(userId) {
    this.setData({ isLoading: true })
    
    // 并行加载所有数据
    Promise.all([
      this.loadUserInfoFromAPI(userId),
      this.loadFriendshipStatus(userId),
      this.loadFriendsCount(userId),
      this.loadUserStats(userId),
      this.loadRecentActivities(userId),
      this.loadSportRecords(userId)
    ]).then(() => {
      this.setData({ isLoading: false })
    }).catch(err => {
      console.error('加载用户数据失败:', err)
      this.setData({ isLoading: false })
    })
  },

  // 从API加载用户信息 - 简化版本
  loadUserInfoFromAPI(userId) {
    console.log('开始从API加载用户信息，用户ID:', userId)
    
    return new Promise((resolve, reject) => {
      request({
        url: `/users/${userId}`,
        method: 'GET'
      }).then(res => {
        console.log('用户信息API响应:', res)
        
        if (res.code === 200 && res.data) {
          console.log('成功获取用户信息:', res.data)
          // 使用统一的头像处理函数
          const processedUserData = this.processUserInfo(res.data)
          
          // 设置显示等级
          const displayLevel = this.getLevelText(processedUserData.level)
          
          this.setData({ 
            userInfo: processedUserData,
            displayLevel: displayLevel
          })
          resolve(processedUserData)
        } else {
          console.log('用户信息接口返回异常，尝试其他方式')
          this.tryGetUserFromActivities(userId).then(resolve).catch(reject)
        }
      }).catch(err => {
        console.error('用户信息接口失败:', err)
        this.tryGetUserFromActivities(userId).then(resolve).catch(reject)
      })
    })
  },

  // 尝试从活动数据中获取用户信息 - 简化版本
  tryGetUserFromActivities(userId) {
    return new Promise((resolve, reject) => {
      console.log('尝试从活动数据获取用户信息')
      
      request({
        url: `/activity-participants?user_id=${userId}`,
        method: 'GET'
      }).then(res => {
        if (res.code === 200 && res.data && res.data.length > 0) {
          // 从参与者信息中提取用户数据
          const participant = res.data[0]
          let userInfo = {
            id: userId,
            nickname: participant.nickname || `用户${userId}`,
            avatar: participant.avatar,
            level: participant.level || 'beginner',
            skilled_sport: participant.skilled_sport || '未知',
            department: participant.department || '未知学院',
            total_activities: res.data.length,
            total_sport_duration: 0
          }
          
          // 使用统一的头像处理函数
          userInfo = this.processUserInfo(userInfo)
          
          console.log('从活动数据构建的用户信息:', userInfo)
          
          // 设置显示等级
          const displayLevel = this.getLevelText(userInfo.level)
          
          this.setData({ 
            userInfo: userInfo,
            displayLevel: displayLevel
          })
          resolve(userInfo)
        } else {
          reject(new Error('无法获取用户信息'))
        }
      }).catch(err => {
        console.error('从活动数据获取用户信息失败:', err)
        reject(err)
      })
    })
  },

  // 其他方法保持不变...
  loadUserStats(userId) {
    return request({
      url: `/users/${userId}/stats`,
      method: 'GET'
    }).then(res => {
      console.log('用户统计信息响应:', res)
      if (res.code === 200) {
        this.setData({ stats: res.data })
      } else {
        this.setData({
          stats: {
            totalActivities: 0,
            totalDuration: 0,
            createdActivities: 0
          }
        })
      }
    }).catch(err => {
      console.error('加载用户统计失败:', err)
      this.setData({
        stats: {
          totalActivities: 0,
          totalDuration: 0,
          createdActivities: 0
        }
      })
    })
  },

  loadRecentActivities(userId) {
    return request({
      url: `/users/${userId}/activities?limit=3`,
      method: 'GET'
    }).then(res => {
      console.log('最近活动响应:', res)
      if (res.code === 200) {
        this.setData({ recentActivities: res.data || [] })
      } else {
        this.setData({ recentActivities: [] })
      }
    }).catch(err => {
      console.error('加载最近活动失败:', err)
      this.setData({ recentActivities: [] })
    })
  },

  loadSportRecords(userId) {
    return request({
      url: `/sport-records?user_id=${userId}&limit=3`,
      method: 'GET'
    }).then(res => {
      console.log('运动记录响应:', res)
      if (res.code === 200) {
        this.setData({ sportRecords: res.data || [] })
      } else {
        this.setData({ sportRecords: [] })
      }
    }).catch(err => {
      console.error('加载运动记录失败:', err)
      this.setData({ sportRecords: [] })
    })
  },

  loadFriendshipStatus(friendId) {
    const currentUserId = this.data.currentUserId
    if (!currentUserId || this.data.isCurrentUser) {
      return Promise.resolve()
    }

    return request({
      url: `/friendships/status?user_id=${currentUserId}&friend_id=${friendId}`,
      method: 'GET'
    }).then(res => {
      console.log('好友关系状态响应:', res)
      if (res.code === 200) {
        this.setData({ friendshipStatus: res.data.status || 'none' })
      }
    }).catch(err => {
      console.error('加载好友关系失败:', err)
    })
  },

  loadFriendsCount(userId) {
    return request({
      url: `/friendships/count?user_id=${userId}`,
      method: 'GET'
    }).then(res => {
      console.log('好友数量响应:', res)
      if (res.code === 200) {
        this.setData({ friendsCount: res.data.count || 0 })
      } else {
        this.setData({ friendsCount: 0 })
      }
    }).catch(err => {
      console.error('加载好友数量失败:', err)
      this.setData({ friendsCount: 0 })
    })
  },

  onFriendAction() {
    const { userId, friendshipStatus } = this.data
    
    if (friendshipStatus === 'none') {
      this.sendFriendRequest()
    } else if (friendshipStatus === 'accepted') {
      this.removeFriend()
    }
  },

  sendFriendRequest() {
    const currentUserId = this.data.currentUserId
    const friendId = this.data.userId

    if (!currentUserId) {
      wx.showToast({
        title: '请先登录',
        icon: 'none'
      })
      return
    }

    wx.showLoading({ title: '发送中...' })

    request({
      url: '/friends/requests',
      method: 'POST',
      data: {
        user_id: currentUserId,
        friend_id: friendId
      }
    }).then(res => {
      wx.hideLoading()
      console.log('发送好友请求响应:', res)
      if (res.code === 200) {
        wx.showToast({
          title: '好友请求已发送',
          icon: 'success'
        })
        this.setData({ friendshipStatus: 'pending' })
      } else {
        wx.showToast({
          title: res.message || '发送失败',
          icon: 'none'
        })
      }
    }).catch(err => {
      wx.hideLoading()
      console.error('发送好友请求失败:', err)
      wx.showToast({
        title: '发送失败',
        icon: 'none'
      })
    })
  },

  removeFriend() {
    wx.showModal({
      title: '确认移除',
      content: '确定要移除这位好友吗？',
      success: (res) => {
        if (res.confirm) {
          const currentUserId = this.data.currentUserId
          const friendId = this.data.userId

          if (!currentUserId) {
            wx.showToast({
              title: '请先登录',
              icon: 'none'
            })
            return
          }

          wx.showLoading({ title: '处理中...' })

          request({
            url: '/friendships',
            method: 'DELETE',
            data: {
              user_id: currentUserId,
              friend_id: friendId
            }
          }).then(res => {
            wx.hideLoading()
            console.log('移除好友响应:', res)
            if (res.code === 200) {
              wx.showToast({
                title: '已移除好友',
                icon: 'success'
              })
              this.setData({ friendshipStatus: 'none' })
              this.loadFriendsCount(currentUserId)
            } else {
              wx.showToast({
                title: res.message || '操作失败',
                icon: 'none'
              })
            }
          }).catch(err => {
            wx.hideLoading()
            console.error('移除好友失败:', err)
            wx.showToast({
              title: '操作失败',
              icon: 'none'
            })
          })
        }
      }
    })
  },

  onEditProfile() {
    wx.navigateTo({
      url: '/pages/user/edit'
    })
  },

  onViewUserActivities() {
    const userId = this.data.userId
    wx.navigateTo({
      url: `/pages/activityList/index?type=user&userId=${userId}`
    })
  },

  onViewUserSportRecords() {
    const userId = this.data.userId
    wx.navigateTo({
      url: `/pages/sportRecord/list?userId=${userId}`
    })
  },

  // 使用与user.js相同的等级转换方法
  getLevelText(level) {
    console.log('getLevelText 输入:', level, '类型:', typeof level)
    
    if (level === null || level === undefined || level === '') {
      return '未设置'
    }
    
    // 转换为字符串并清理
    const levelStr = String(level).toLowerCase().trim()
    console.log('清理后的level:', levelStr)
    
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
    
    const result = levelMap[levelStr] || level || '未设置'
    console.log('等级转换结果:', result)
    return result
  },

  onPullDownRefresh() {
    this.loadUserData(this.data.userId)
    wx.stopPullDownRefresh()
  },

  // 头像加载失败处理
  onAvatarError(e) {
    console.log('头像加载失败:', e.detail.errMsg)
    this.setData({
      'userInfo.avatar': '/images/default-avatar.png'
    })
  }
})