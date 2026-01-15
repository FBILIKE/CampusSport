// pages/friends/index.js
const request = require('../../utils/request.js')

Page({
  data: {
    currentTab: 'friends',
    friendsList: [],
    receivedRequests: [],
    sentRequests: [],
    isLoading: false,
    searchKeyword: '',
    userInfo: null
  },

  onLoad() {
    console.log('好友页面加载')
    this.initPage()
  },

  onShow() {
    console.log('好友页面显示')
    this.initPage()
  },

  onPullDownRefresh() {
    this.initPage().then(() => {
      wx.stopPullDownRefresh()
    })
  },

  // 初始化页面
  initPage() {
    return new Promise((resolve) => {
      this.loadUserInfo().then(userInfo => {
        if (userInfo) {
          this.loadFriendsData()
        }
        resolve()
      })
    })
  },

  // 加载用户信息
  loadUserInfo() {
    return new Promise((resolve) => {
      // 方法1: 尝试从本地存储直接获取
      try {
        const localUserInfo = wx.getStorageSync('userInfo')
        if (localUserInfo && localUserInfo.id) {
          console.log('从本地存储获取用户信息:', localUserInfo)
          this.setData({ userInfo: localUserInfo })
          resolve(localUserInfo)
          return
        }
      } catch (error) {
        console.error('读取本地存储失败:', error)
      }

      // 方法2: 尝试获取 app 实例
      try {
        const app = getApp()
        if (app && app.globalData && app.globalData.userInfo) {
          console.log('从 app 实例获取用户信息:', app.globalData.userInfo)
          this.setData({ userInfo: app.globalData.userInfo })
          resolve(app.globalData.userInfo)
          return
        }
      } catch (error) {
        console.error('获取 app 实例失败:', error)
      }

      // 方法3: 都没有获取到，跳转到登录页
      console.log('无法获取用户信息，跳转到登录页')
      wx.redirectTo({
        url: '/pages/login/index'
      })
      resolve(null)
    })
  },

  // 获取当前用户信息
  getCurrentUserInfo() {
    // 优先使用页面数据中的用户信息
    if (this.data.userInfo && this.data.userInfo.id) {
      return this.data.userInfo
    }
    
    // 其次尝试从本地存储获取
    try {
      const localUserInfo = wx.getStorageSync('userInfo')
      if (localUserInfo && localUserInfo.id) {
        this.setData({ userInfo: localUserInfo })
        return localUserInfo
      }
    } catch (error) {
      console.error('读取本地存储失败:', error)
    }
    
    return null
  },

  loadFriendsData() {
    const userInfo = this.getCurrentUserInfo()
    if (!userInfo || !userInfo.id) {
      console.log('用户信息不存在，无法加载好友数据')
      return Promise.resolve()
    }

    console.log('加载好友数据，用户ID:', userInfo.id)
    this.setData({ isLoading: true })

    return Promise.all([
      this.loadFriendsList(),
      this.loadReceivedRequests(),
      this.loadSentRequests()
    ]).then(() => {
      this.setData({ isLoading: false })
    }).catch(err => {
      console.error('加载好友数据失败:', err)
      this.setData({ isLoading: false })
    })
  },

  // 加载好友列表
  loadFriendsList() {
    const userInfo = this.getCurrentUserInfo()
    if (!userInfo) return Promise.resolve()

    return request({
      url: `/friends?user_id=${userInfo.id}`,
      method: 'GET'
    }).then(res => {
      console.log('好友列表响应:', res)
      if (res.code === 200) {
        this.setData({ friendsList: res.data || [] })
      } else {
        this.setData({ friendsList: [] })
      }
    }).catch(err => {
      console.error('加载好友列表失败:', err)
      this.setData({ friendsList: [] })
    })
  },

  // 加载收到的好友请求
  loadReceivedRequests() {
    const userInfo = this.getCurrentUserInfo()
    if (!userInfo) return Promise.resolve()

    return request({
      url: `/friends/received-requests?user_id=${userInfo.id}`,
      method: 'GET'
    }).then(res => {
      console.log('收到的好友请求响应:', res)
      if (res.code === 200) {
        this.setData({ receivedRequests: res.data || [] })
      } else {
        this.setData({ receivedRequests: [] })
      }
    }).catch(err => {
      console.error('加载收到的好友请求失败:', err)
      this.setData({ receivedRequests: [] })
    })
  },

  // 加载发送的好友请求
  loadSentRequests() {
    const userInfo = this.getCurrentUserInfo()
    if (!userInfo) return Promise.resolve()

    return request({
      url: `/friends/sent-requests?user_id=${userInfo.id}`,
      method: 'GET'
    }).then(res => {
      console.log('发送的好友请求响应:', res)
      if (res.code === 200) {
        this.setData({ sentRequests: res.data || [] })
      } else {
        this.setData({ sentRequests: [] })
      }
    }).catch(err => {
      console.error('加载发送的好友请求失败:', err)
      this.setData({ sentRequests: [] })
    })
  },

  // 切换标签页
  onTabChange(e) {
    const tab = e.currentTarget.dataset.tab
    this.setData({ currentTab: tab })
  },

  // 处理好友请求
  onHandleRequest(e) {
    const requestId = e.currentTarget.dataset.id
    const action = e.currentTarget.dataset.action
    
    wx.showModal({
      title: action === 'accept' ? '接受请求' : '拒绝请求',
      content: action === 'accept' ? '确定接受这个好友请求吗？' : '确定拒绝这个好友请求吗？',
      confirmColor: action === 'accept' ? '#34c759' : '#ff9500',
      success: (res) => {
        if (res.confirm) {
          this.handleFriendRequest(requestId, action)
        }
      }
    })
  },

  // 处理好友请求
  handleFriendRequest(requestId, action) {
    const userInfo = this.getCurrentUserInfo()
    if (!userInfo) {
      wx.showToast({
        title: '用户信息不存在',
        icon: 'none'
      })
      return
    }

    wx.showLoading({ title: '处理中...' })

    request({
      url: `/friends/requests/${requestId}/handle`,
      method: 'PUT',
      data: {
        status: action === 'accept' ? 'accepted' : 'rejected'
      }
    }).then(res => {
      wx.hideLoading()
      if (res.code === 200) {
        wx.showToast({
          title: action === 'accept' ? '已接受好友请求' : '已拒绝好友请求',
          icon: 'success'
        })
        this.loadFriendsData()
      } else {
        wx.showToast({
          title: res.message || '处理失败',
          icon: 'none'
        })
      }
    }).catch(err => {
      wx.hideLoading()
      console.error('处理好友请求失败:', err)
      wx.showToast({
        title: '处理失败',
        icon: 'none'
      })
    })
  },

  // 删除好友
  onDeleteFriend(e) {
    const friendId = e.currentTarget.dataset.id
    const friendName = e.currentTarget.dataset.name

    wx.showModal({
      title: '删除好友',
      content: `确定要删除好友 ${friendName} 吗？`,
      confirmColor: '#ff3b30',
      success: (res) => {
        if (res.confirm) {
          this.deleteFriend(friendId)
        }
      }
    })
  },

  // 删除好友
  deleteFriend(friendId) {
    const userInfo = this.getCurrentUserInfo()
    if (!userInfo) {
      wx.showToast({
        title: '用户信息不存在',
        icon: 'none'
      })
      return
    }

    wx.showLoading({ title: '删除中...' })

    request({
      url: `/friends/${friendId}`,
      method: 'DELETE',
      data: {
        user_id: userInfo.id
      }
    }).then(res => {
      wx.hideLoading()
      if (res.code === 200) {
        wx.showToast({
          title: '删除成功',
          icon: 'success'
        })
        this.loadFriendsList()
      } else {
        wx.showToast({
          title: res.message || '删除失败',
          icon: 'none'
        })
      }
    }).catch(err => {
      wx.hideLoading()
      console.error('删除好友失败:', err)
      wx.showToast({
        title: '删除失败',
        icon: 'none'
      })
    })
  },

  // 举报用户
  onReportUser(e) {
    const userId = e.currentTarget.dataset.id
    const userData = e.currentTarget.dataset.user
    
    console.log('举报用户:', { userId, userData })
    
    if (!userId) {
      wx.showToast({
        title: '用户信息错误',
        icon: 'none'
      })
      return
    }

    // 检查是否在举报自己
    const currentUser = this.getCurrentUserInfo()
    if (currentUser && currentUser.id === userId) {
      wx.showToast({
        title: '不能举报自己',
        icon: 'none'
      })
      return
    }

    wx.showActionSheet({
      itemList: ['举报该用户'],
      success: (res) => {
        if (res.tapIndex === 0) {
          console.log('跳转到举报页面，用户ID:', userId)
          wx.navigateTo({
            url: `/pages/report/index?user_id=${userId}`,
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
        }
      },
      fail: (err) => {
        console.log('用户取消举报', err)
      }
    })
  },

  // 查看用户资料
  onViewUserProfile(e) {
    const userId = e.currentTarget.dataset.id
    const userData = e.currentTarget.dataset.user
    
    if (userData) {
      wx.navigateTo({
        url: `/pages/userProfile/index?userId=${userId}&userData=${encodeURIComponent(JSON.stringify(userData))}`
      })
    } else {
      wx.navigateTo({
        url: `/pages/userProfile/index?userId=${userId}`
      })
    }
  },

  // 开始聊天
  onStartChat(e) {
    const friendId = e.currentTarget.dataset.id
    const friendData = e.currentTarget.dataset.user
    
    if (friendData) {
      wx.navigateTo({
        url: `/pages/chat/chat?friendId=${friendId}&friendData=${encodeURIComponent(JSON.stringify(friendData))}`
      })
    } else {
      wx.navigateTo({
        url: `/pages/chat/chat?friendId=${friendId}`
      })
    }
  },

  // 添加好友
  onAddFriend() {
    wx.navigateTo({
      url: '/pages/search/search'
    })
  },

  // 格式化时间
  formatTime(timeString) {
    if (!timeString) return ''
    
    try {
      const date = new Date(timeString)
      const now = new Date()
      const diff = now - date
      
      if (date.toDateString() === now.toDateString()) {
        return date.getHours() + ':' + (date.getMinutes() < 10 ? '0' : '') + date.getMinutes()
      }
      
      const yesterday = new Date(now)
      yesterday.setDate(yesterday.getDate() - 1)
      if (date.toDateString() === yesterday.toDateString()) {
        return '昨天'
      }
      
      if (diff < 7 * 24 * 60 * 60 * 1000) {
        const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
        return days[date.getDay()]
      }
      
      return (date.getMonth() + 1) + '月' + date.getDate() + '日'
    } catch (e) {
      return ''
    }
  }
})