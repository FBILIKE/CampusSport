// pages/notifications/index.js
const app = getApp()

Page({
  data: {
    notifications: [],
    isLoading: true,
    loadError: false
  },

  onLoad() {
    this.loadNotifications()
  },

  onShow() {
    // 每次显示页面时重新加载，确保数据最新
    this.loadNotifications()
  },

  // 加载所有提醒
  loadNotifications() {
    const userInfo = app.globalData.userInfo
    if (!userInfo || !userInfo.id) {
      wx.redirectTo({
        url: '/pages/login/login'
      })
      return
    }

    this.setData({
      isLoading: true,
      loadError: false
    })

    wx.request({
      url: 'http://localhost:5000/api/notifications/match',
      method: 'GET',
      data: {
        user_id: userInfo.id
      },
      success: (res) => {
        console.log('提醒列表响应:', res)
        
        if (res.data && res.data.code === 200) {
          this.setData({
            notifications: res.data.data.notifications || [],
            isLoading: false,
            loadError: false
          })
          
          // 如果有提醒，显示成功提示
          if (res.data.data.notifications && res.data.data.notifications.length > 0) {
            wx.showToast({
              title: `发现 ${res.data.data.notifications.length} 条新提醒`,
              icon: 'success',
              duration: 2000
            })
          }
        } else {
          this.setData({
            isLoading: false,
            loadError: true
          })
          wx.showToast({
            title: res.data?.message || '加载失败',
            icon: 'none'
          })
        }
      },
      fail: (err) => {
        console.error('加载提醒失败:', err)
        this.setData({
          isLoading: false,
          loadError: true
        })
        wx.showToast({
          title: '网络错误，请重试',
          icon: 'none'
        })
      }
    })
  },

  // 查看活动
  onViewActivity(e) {
    const activityId = e.currentTarget.dataset.activityId
    const notificationId = e.currentTarget.dataset.notificationId
    
    console.log('查看活动:', activityId, '通知ID:', notificationId)
    
    if (notificationId) {
      this.markAsRead([notificationId])
    }
    
    if (activityId) {
      wx.navigateTo({
        url: `/pages/activityDetail/index?id=${activityId}`
      })
    } else {
      wx.showToast({
        title: '活动信息错误',
        icon: 'none'
      })
    }
  },

  // 标记为已读
  onMarkAsRead(e) {
    const notificationId = e.currentTarget.dataset.notificationId
    if (!notificationId) return
    
    wx.showLoading({
      title: '标记中...',
    })
    
    this.markAsRead([notificationId])
  },

  // 标记为已读
  markAsRead(notificationIds) {
    const userInfo = app.globalData.userInfo
    if (!userInfo || !userInfo.id) return

    wx.request({
      url: 'http://localhost:5000/api/notifications/match/mark-read',
      method: 'POST',
      header: {
        'content-type': 'application/json'
      },
      data: {
        user_id: userInfo.id,
        notification_ids: notificationIds
      },
      success: (res) => {
        wx.hideLoading()
        console.log('标记已读成功:', res)
        
        if (res.data && res.data.code === 200) {
          wx.showToast({
            title: '标记已读成功',
            icon: 'success'
          })
          // 重新加载列表
          this.loadNotifications()
        } else {
          wx.showToast({
            title: res.data?.message || '标记失败',
            icon: 'none'
          })
        }
      },
      fail: (err) => {
        wx.hideLoading()
        console.error('标记已读失败:', err)
        wx.showToast({
          title: '标记失败，请重试',
          icon: 'none'
        })
      }
    })
  },

  // 标记全部为已读
  onMarkAllAsRead() {
    const unreadNotifications = this.data.notifications.filter(item => !item.is_read)
    if (unreadNotifications.length === 0) {
      wx.showToast({
        title: '没有未读提醒',
        icon: 'none'
      })
      return
    }

    const notificationIds = unreadNotifications.map(item => item.id)
    this.markAsRead(notificationIds)
  },

  // 格式化时间
  formatTime(timeString) {
    if (!timeString) return '时间待定'
    try {
      const date = new Date(timeString)
      return date.toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      })
    } catch (e) {
      return timeString
    }
  },

  // 格式化相对时间
  formatRelativeTime(timeString) {
    if (!timeString) return ''
    try {
      const date = new Date(timeString)
      const now = new Date()
      const diff = now - date
      
      if (diff < 60000) return '刚刚'
      if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`
      if (diff < 86400000) return `${Math.floor(diff / 3600000)}小时前`
      if (diff < 604800000) return `${Math.floor(diff / 86400000)}天前`
      
      return this.formatTime(timeString)
    } catch (e) {
      return timeString
    }
  },

  // 返回
  onGoBack() {
    wx.navigateBack()
  },

  // 下拉刷新
  onPullDownRefresh() {
    this.loadNotifications()
    setTimeout(() => {
      wx.stopPullDownRefresh()
    }, 1000)
  }
})